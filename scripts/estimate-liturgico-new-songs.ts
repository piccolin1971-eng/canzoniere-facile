/**
 * Estimate new songs in canzoniere liturgico.pdf vs catalog (OCR + title match).
 * Run: npx tsx scripts/estimate-liturgico-new-songs.ts
 */
import { execFileSync } from "child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { tmpdir } from "os";
import { SONGS } from "../src/songs/index.ts";
import {
  normalizeTitle,
  titleSimilarity,
  LITURGICAL_TITLE_RE,
} from "./song-match-utils.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PAGES_DIR = join(__dirname, "liturgico-pages");
const PDF_PATH = "c:/Users/picco/Desktop/Canzonieri/canzoniere liturgico.pdf";
const PDFTOPPM =
  "C:/Users/picco/AppData/Local/Microsoft/WinGet/Packages/oschwartz10612.Poppler_Microsoft.Winget.Source_8wekyb3d8bbwe/poppler-25.07.0/Library/bin/pdftoppm.exe";
const TESSERACT_CANDIDATES = [
  "C:/Program Files/Tesseract-OCR/tesseract.exe",
  "C:/Program Files (x86)/Tesseract-OCR/tesseract.exe",
];
const OUT_JSON = join(__dirname, "liturgico-new-songs-estimate.json");
const OUT_MD_DESKTOP =
  "c:/Users/picco/Desktop/liturgico-new-songs-estimate.md";

const FUZZY_THRESHOLD = 0.85;
const DPI = 150;

const SOLFEGE_CHORD =
  /^(Do|Re|Mi|Fa|Sol|La|Si|DO|RE|MI|FA|SOL|LA|SI)(?:#|b|-|\d|\.|\+|\(|\/|\s|$)|^[A-G][#b]?m?\d|^\s*LA\s*\.|^\/[A-G]/i;
const NOT_TITLE =
  /^(RIT:|intro|finale|Amen!|Amen\b|—|-\s*\d+|tutti|solista|coro|\d+\s*v\.)/i;

type ExtractedTitle = {
  raw: string;
  normalized: string;
  page: number;
  region: string;
  confidence: "high" | "medium" | "low";
};

type MatchResult = {
  pdfTitle: string;
  normalized: string;
  page: number;
  region: string;
  confidence: string;
  status: "exact" | "fuzzy" | "liturgical_family" | "likely_new" | "uncertain";
  catalogId?: string;
  catalogTitle?: string;
  titleSim?: number;
  note?: string;
};

function findTesseract(): string {
  for (const p of TESSERACT_CANDIDATES) {
    if (existsSync(p)) return p;
  }
  throw new Error("tesseract.exe not found");
}

function ensurePagesRendered(): string[] {
  mkdirSync(PAGES_DIR, { recursive: true });
  const existing = readdirSync(PAGES_DIR)
    .filter((f) => /^page-\d+\.png$/i.test(f))
    .map((f) => join(PAGES_DIR, f));
  if (existing.length >= 63) {
    return existing.sort((a, b) => pageNum(a) - pageNum(b));
  }
  const outPrefix = join(PAGES_DIR, "page");
  execFileSync(PDFTOPPM, ["-png", "-r", String(DPI), PDF_PATH, outPrefix], {
    stdio: "inherit",
  });
  return readdirSync(PAGES_DIR)
    .filter((f) => /^page-\d+\.png$/i.test(f))
    .map((f) => join(PAGES_DIR, f))
    .sort((a, b) => pageNum(a) - pageNum(b));
}

function pageNum(path: string): number {
  const m = path.match(/page-0*(\d+)\.png$/i);
  return m ? parseInt(m[1], 10) : 0;
}

const TESSDATA_PREFIX = join(__dirname, "tessdata");

function ocrPng(tesseract: string, pngPath: string): string {
  const env = { ...process.env, TESSDATA_PREFIX };
  try {
    return execFileSync(tesseract, [pngPath, "stdout", "-l", "ita+eng", "--psm", "6"], {
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
      env,
    });
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string };
    return (err.stdout ?? "") + (err.stderr ?? "");
  }
}

function imageSize(imgPath: string): { w: number; h: number } {
  const script = `
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile('${imgPath.replace(/'/g, "''")}')
Write-Output "$($img.Width) $($img.Height)"
$img.Dispose()
`;
  const out = execFileSync(
    "powershell",
    ["-NoProfile", "-Command", script],
    { encoding: "utf8" },
  ).trim();
  const [w, h] = out.split(/\s+/).map(Number);
  return { w, h };
}

function cropRegionToFile(
  imgPath: string,
  outPath: string,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const script = `
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile('${imgPath.replace(/'/g, "''")}')
$rect = New-Object System.Drawing.Rectangle(${x}, ${y}, ${w}, ${h})
$bmp = New-Object System.Drawing.Bitmap(${w}, ${h})
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.DrawImage($src, 0, 0, $rect, [System.Drawing.GraphicsUnit]::Pixel)
$bmp.Save('${outPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose(); $src.Dispose()
`;
  execFileSync("powershell", ["-NoProfile", "-Command", script], { stdio: "pipe" });
}

function tempPngPath(): string {
  return join(tmpdir(), `lit-ocr-${Date.now()}-${Math.random().toString(36).slice(2)}.png`);
}

function fixOcrTitle(s: string): string {
  return s
    .replace(/\s+/g, " ")
    .replace(/[''`]/g, "'")
    .replace(/\bl\b/g, "I")
    .replace(/\bverita\b/gi, "verità")
    .replace(/\bgit\b/gi, "qui")
    .trim();
}

function looksLikeTitle(line: string): boolean {
  const t = fixOcrTitle(line);
  if (t.length < 4 || t.length > 85) return false;
  if (/[®©@#|{}[\]\\<>]/.test(t)) return false;
  if ((t.match(/[^A-Za-zÀ-ÿ\s'\-–,]/g) || []).length > 2) return false;
  if (NOT_TITLE.test(t)) return false;
  if (SOLFEGE_CHORD.test(t)) return false;
  if (/[0-9]{2,}/.test(t)) return false;
  if (/\.{3,}|_{2,}/.test(t)) return false;
  const letters = (t.match(/[A-Za-zÀ-ÿ]/g) || []).length;
  if (letters < t.length * 0.45) return false;
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length > 14) return false;
  if (/^[A-ZÀ-Ú][A-ZÀ-Ú\s'\-–]+$/.test(t) && words.length >= 2) return true;
  if (/^[A-ZÀ-Ú]/.test(t) && words.length >= 2 && words.length <= 12) {
    const lowerish = words.filter((w) => /^[a-zà-ù]/.test(w)).length;
    if (lowerish <= words.length * 0.6) return true;
  }
  if (words.length >= 3 && /^[A-ZÀ-Ú]/.test(t)) return true;
  return false;
}

function titleConfidence(line: string): "high" | "medium" | "low" {
  const t = line.trim();
  if (/^[A-ZÀ-Ú][A-ZÀ-Ú\s'\-–]{6,}$/.test(t)) return "high";
  if (looksLikeTitle(t)) return "medium";
  return "low";
}

function extractTitleFromRegionText(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => fixOcrTitle(l))
    .filter((l) => l.length > 0);
  for (const line of lines.slice(0, 8)) {
    if (looksLikeTitle(line)) return line;
  }
  for (const line of lines) {
    if (looksLikeTitle(line) && line.length < 50) return line;
  }
  return null;
}

function ocrPageRegions(
  tesseract: string,
  pagePath: string,
  pageNo: number,
): ExtractedTitle[] {
  const { w, h } = imageSize(pagePath);
  const marginX = Math.floor(w * 0.03);
  const marginY = Math.floor(h * 0.02);
  const colW = Math.floor((w - marginX * 3) / 2);
  const rowH = Math.floor((h - marginY * 3) / 2);
  const regions: { name: string; x: number; y: number; cw: number; ch: number }[] = [
    { name: "TL", x: marginX, y: marginY, cw: colW, ch: rowH },
    { name: "BL", x: marginX, y: marginY * 2 + rowH, cw: colW, ch: rowH },
    { name: "TR", x: marginX * 2 + colW, y: marginY, cw: colW, ch: rowH },
    { name: "BR", x: marginX * 2 + colW, y: marginY * 2 + rowH, cw: colW, ch: rowH },
  ];
  const found: ExtractedTitle[] = [];
  for (const r of regions) {
    const tmp = tempPngPath();
    try {
      cropRegionToFile(pagePath, tmp, r.x, r.y, r.cw, r.ch);
      const text = ocrPng(tesseract, tmp);
      const title = extractTitleFromRegionText(text);
      if (title) {
        found.push({
          raw: title,
          normalized: normalizeTitle(title),
          page: pageNo,
          region: r.name,
          confidence: titleConfidence(title),
        });
      }
    } finally {
      try {
        unlinkSync(tmp);
      } catch {
        /* ignore */
      }
    }
  }
  return found;
}

function dedupeTitles(items: ExtractedTitle[]): ExtractedTitle[] {
  const byNorm = new Map<string, ExtractedTitle>();
  const rank = { high: 3, medium: 2, low: 1 };
  for (const it of items) {
    const key = it.normalized;
    if (!key || key.length < 3) continue;
    const prev = byNorm.get(key);
    if (!prev || rank[it.confidence] > rank[prev.confidence]) {
      byNorm.set(key, it);
    }
  }
  return [...byNorm.values()].sort((a, b) =>
    a.normalized.localeCompare(b.normalized, "it"),
  );
}

function catalogEntries(): { id: string; title: string; subtitle?: string; norm: string }[] {
  return SONGS.map((s) => ({
    id: s.id,
    title: s.title,
    subtitle: s.subtitle,
    norm: normalizeTitle(s.title),
  }));
}

function liturgicalFamily(norm: string): string | null {
  const m = norm.match(/\b(santo|alleluia|gloria|kyrie|agnus|sanctus)\b/);
  return m ? m[1] : null;
}

function matchToCatalog(
  pdf: ExtractedTitle,
  catalog: ReturnType<typeof catalogEntries>,
): MatchResult {
  const base: MatchResult = {
    pdfTitle: pdf.raw,
    normalized: pdf.normalized,
    page: pdf.page,
    region: pdf.region,
    confidence: pdf.confidence,
    status: "uncertain",
  };
  if (!pdf.normalized || pdf.normalized.length < 3) {
    return { ...base, status: "uncertain", note: "titolo OCR troppo corto" };
  }

  let best: { id: string; title: string; sim: number } | null = null;
  for (const c of catalog) {
    const sim = titleSimilarity(pdf.raw, c.title);
    if (!best || sim > best.sim) best = { id: c.id, title: c.title, sim };
    if (c.subtitle) {
      const simSub = titleSimilarity(pdf.raw, `${c.title} ${c.subtitle}`);
      if (!best || simSub > best.sim) best = { id: c.id, title: c.title, sim: simSub };
    }
  }

  if (best && best.sim >= 0.98) {
    return {
      ...base,
      status: "exact",
      catalogId: best.id,
      catalogTitle: best.title,
      titleSim: best.sim,
    };
  }
  if (best && best.sim >= FUZZY_THRESHOLD) {
    return {
      ...base,
      status: "fuzzy",
      catalogId: best.id,
      catalogTitle: best.title,
      titleSim: best.sim,
      note: best.sim < 0.95 ? "match fuzzy — verificare titolo OCR" : undefined,
    };
  }

  const pdfLit = liturgicalFamily(pdf.normalized);
  if (pdfLit || LITURGICAL_TITLE_RE.test(pdf.raw)) {
    const familyHits = catalog.filter((c) => liturgicalFamily(c.norm) === pdfLit || (pdfLit && c.norm.includes(pdfLit)));
    if (familyHits.length > 0) {
      return {
        ...base,
        status: "liturgical_family",
        catalogTitle: familyHits.map((h) => h.title).slice(0, 3).join(" | "),
        titleSim: best?.sim,
        note: `${familyHits.length} versioni in catalogo (titolo generico)`,
      };
    }
  }

  if (pdf.confidence === "low" || (best && best.sim >= 0.72)) {
    return {
      ...base,
      status: "uncertain",
      catalogTitle: best?.title,
      titleSim: best?.sim,
      note: best ? `possibile parentela (${(best.sim * 100).toFixed(0)}%)` : "OCR debole",
    };
  }

  return {
    ...base,
    status: "likely_new",
    titleSim: best?.sim,
    note: best && best.sim >= 0.6 ? `miglior candidato catalogo debole: ${best.title}` : undefined,
  };
}

function isOcrGarbage(title: string): boolean {
  const w = title.trim().split(/\s+/);
  if (w.length < 2 && title.length < 14) return true;
  if (/^(A|Do|Re|Mi|Fa|Sol|La|SI|DO|RE|MI)\s/i.test(title) && w.length <= 4) return true;
  if (/FASO|AZIO|GUSTO|\bREM\b|^\s*A\s+so\b/i.test(title)) return true;
  if (/^[A-Z]\s+[A-Z]{2,}\s+(RE|MI|SOL)/i.test(title)) return true;
  if ((title.match(/[^A-Za-zÀ-ÿ\s'\-–,]/g) || []).length > 1) return true;
  return false;
}

function buildMarkdown(report: Record<string, unknown>): string {
  const s = report.summary as Record<string, number | string | number[]>;
  const caveats = report.caveats as string[];
  const samples = report.samples as { likelyNew: string[]; uncertain: string[] };
  const catalogCount = report.catalogCount as number;
  const clean = s.likelyNewClean as number | undefined;
  const range = s.adjustedLikelyNewRange as number[] | undefined;
  return `# Canzoniere liturgico — stima canti nuovi

**Data analisi:** ${report.generatedAt}  
**PDF:** ${report.pdfPath}  
**Catalogo ACT:** ${catalogCount} canti (post-merge Loreto)

## Sintesi

| Metrica | Valore |
|---------|--------|
| Canti stimati nel PDF (OCR) | **${s.estimatedPdfTotal}** |
| Match titolo esatto | ${s.exactMatches} |
| Match titolo fuzzy (≥${FUZZY_THRESHOLD}) | ${s.fuzzyMatches} |
| Già presenti (famiglia liturgica generica) | ${s.liturgicalFamilyMatches} |
| **Probabilmente nuovi (grezzo OCR)** | **${s.likelyNew}** |
| Probabilmente nuovi (titoli OCR puliti) | **${clean ?? "—"}** |
| Intervallo realistico stimato | **${range ? `${range[0]}–${range[1]}` : "—"}** |
| Da revisione manuale | ${s.uncertain} |
| Tasso di copertura titoli (esatto+fuzzy+liturgico) | **${s.matchRatePct}%** |
| Sovrapposizione titoli con catalogo | ${s.overlapWithCatalog ?? "—"} / ${s.estimatedPdfTotal} |

## Interpretazione

Il PDF ha **63 pagine** in ordine alfabetico (A→V), layout a **2 colonne** (~3–4 canti/pagina). Il testo vettoriale Illustrator non è estraibile via pdfjs (glifi PUA); i titoli sono stati ricavati con **OCR Tesseract** (${DPI} dpi) su regioni a 4 quadranti per pagina.

- **Probabilmente nuovi:** titoli OCR con confidenza sufficiente e nessun match titolo ≥${FUZZY_THRESHOLD} nel catalogo.
- **Famiglia liturgica:** titoli tipo SANTO/ALLELUIA/GLORIA contati come “già coperti” se esiste almeno una versione in catalogo (non confronto testo/accordi).
- **Incerti:** OCR debole o similarità titolo intermedia (60–85%).

## Campioni

### Alcuni titoli probabilmente nuovi (${samples.likelyNew.length} mostrati)
${samples.likelyNew.map((t) => `- ${t}`).join("\n") || "- (nessuno)"}

### Da verificare manualmente (${samples.uncertain.length} mostrati)
${samples.uncertain.map((t) => `- ${t}`).join("\n") || "- (nessuno)"}

## Avvertenze

${caveats.map((c) => `- ${c}`).join("\n")}

---
Generato da \`scripts/estimate-liturgico-new-songs.ts\` in canzoniere-act.
`;
}

function main() {
  const tesseract = findTesseract();
  const pages = ensurePagesRendered();
  const catalog = catalogEntries();
  const allExtracted: ExtractedTitle[] = [];

  console.log(`OCR ${pages.length} pagine…`);
  for (const pagePath of pages) {
    const n = pageNum(pagePath);
    const items = ocrPageRegions(tesseract, pagePath, n);
    allExtracted.push(...items);
    if (n % 10 === 0) console.log(`  pagina ${n}/${pages.length}`);
  }

  const deduped = dedupeTitles(allExtracted);
  const matches = deduped.map((d) => matchToCatalog(d, catalog));

  const exactMatches = matches.filter((m) => m.status === "exact").length;
  const fuzzyMatches = matches.filter((m) => m.status === "fuzzy").length;
  const liturgicalFamilyMatches = matches.filter((m) => m.status === "liturgical_family").length;
  const likelyNew = matches.filter((m) => m.status === "likely_new");
  const uncertain = matches.filter((m) => m.status === "uncertain");
  const matchedTotal = exactMatches + fuzzyMatches + liturgicalFamilyMatches;
  const matchRatePct =
    deduped.length > 0 ? Math.round((matchedTotal / deduped.length) * 1000) / 10 : 0;
  const likelyNewMatches = matches.filter((m) => m.status === "likely_new");
  const likelyNewClean = likelyNewMatches.filter((m) => !isOcrGarbage(m.pdfTitle));
  const likelyNewOcrGarbage = likelyNewMatches.length - likelyNewClean.length;

  const report = {
    generatedAt: new Date().toISOString(),
    pdfPath: PDF_PATH,
    method: {
      render: `pdftoppm ${DPI}dpi`,
      ocr: "Tesseract 5 ita+eng, PSM 6, 4 quadrants/page",
      matching: `normalizeTitle + titleSimilarity fuzzy >= ${FUZZY_THRESHOLD}`,
    },
    catalogCount: catalog.length,
    pagesProcessed: pages.length,
    rawExtractions: allExtracted.length,
    summary: {
      estimatedPdfTotal: deduped.length,
      rawQuadrantHits: allExtracted.length,
      exactMatches,
      fuzzyMatches,
      liturgicalFamilyMatches,
      likelyNew: likelyNew.length,
      likelyNewClean: likelyNewClean.length,
      likelyNewOcrGarbage,
      overlapWithCatalog: matchedTotal,
      adjustedLikelyNewRange: [
        Math.max(0, likelyNewClean.length - 10),
        likelyNewClean.length + 25,
      ],
      uncertain: uncertain.length,
      matchRatePct,
      heuristicPageRange: "150-220 (probe) vs OCR dedupe",
    },
    caveats: [
      "OCR può fondere colonne o troncare titoli; i quadranti riducono ma non eliminano gli errori.",
      "Titoli liturgici ripetuti (SANTO, ALLELUIA, …) possono essere contati come coperti anche con testo/tonalità diversi.",
      "Il conteggio deduplicato per titolo normalizzato può essere inferiore al numero reale di arrangiamenti nel PDF.",
      "Canti senza titolo OCR riconosciuto non entrano nel totale (sottostima possibile).",
      "Non è stato confrontato il testo dei versi — solo il titolo.",
    ],
    samples: {
      likelyNew: likelyNewClean.slice(0, 25).map((m) => m.pdfTitle),
      uncertain: uncertain.slice(0, 20).map((m) => `${m.pdfTitle} (p.${m.page})`),
    },
    titles: deduped,
    matches,
  };

  writeFileSync(OUT_JSON, JSON.stringify(report, null, 2), "utf8");
  writeFileSync(OUT_MD_DESKTOP, buildMarkdown(report), "utf8");
  console.log("\n--- Risultato ---");
  console.log(JSON.stringify(report.summary, null, 2));
  console.log(`\nJSON: ${OUT_JSON}`);
  console.log(`MD:   ${OUT_MD_DESKTOP}`);
}

try {
  main();
} catch (e) {
  console.error(e);
  process.exit(1);
}
