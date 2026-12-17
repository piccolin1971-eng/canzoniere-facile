/**
 * HTML review: new songs from canzoniere liturgico.pdf vs catalog.
 * Run: npm run export-liturgico-new-html
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import sharp from "sharp";

const ESTIMATE_JSON = path.join(import.meta.dirname ?? __dirname, "liturgico-new-songs-estimate.json");
const PAGES_DIR = path.join(import.meta.dirname ?? __dirname, "liturgico-pages");
const OUT_HTML = path.join(os.homedir(), "Desktop", "liturgico-canti-nuovi.html");

type MatchEntry = {
  pdfTitle: string;
  normalized: string;
  page: number;
  region?: string;
  confidence?: string;
  status: string;
  titleSim?: number;
  catalogId?: string;
  catalogTitle?: string;
  catalogCode?: string;
  note?: string;
};

type Report = {
  pdfPath: string;
  generatedAt: string;
  method: Record<string, string> | string;
  catalogCount: number;
  summary: {
    estimatedPdfTotal: number;
    likelyNew: number;
    uncertain: number;
    exactMatches: number;
    fuzzyMatches: number;
    liturgicalFamilyMatches: number;
    matchRatePct?: number;
  };
  caveats?: string[];
  matches: MatchEntry[];
};

const REGION_CROP: Record<string, { x: number; y: number; w: number; h: number }> = {
  TL: { x: 0, y: 0, w: 0.5, h: 0.5 },
  TR: { x: 0.5, y: 0, w: 0.5, h: 0.5 },
  BL: { x: 0, y: 0.5, w: 0.5, h: 0.5 },
  BR: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
};

const thumbCache = new Map<string, string>();

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function pagePng(page: number): string {
  const candidates = [
    path.join(PAGES_DIR, `page-${String(page).padStart(3, "0")}.png`),
    path.join(PAGES_DIR, `page-${String(page).padStart(2, "0")}.png`),
    path.join(PAGES_DIR, `lit-page-${String(page).padStart(2, "0")}.png`),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? candidates[0];
}

async function thumbFor(entry: MatchEntry): Promise<string> {
  const key = `${entry.page}-${entry.region ?? "full"}`;
  if (thumbCache.has(key)) return thumbCache.get(key)!;
  const png = pagePng(entry.page);
  if (!fs.existsSync(png)) return "";
  try {
    const meta = await sharp(png).metadata();
    const w = meta.width ?? 1200;
    const h = meta.height ?? 1600;
    const reg = REGION_CROP[entry.region ?? "TL"] ?? { x: 0, y: 0, w: 0.5, h: 0.35 };
    const buf = await sharp(png)
      .extract({
        left: Math.floor(w * reg.x),
        top: Math.floor(h * reg.y),
        width: Math.floor(w * reg.w),
        height: Math.floor(h * Math.min(reg.h, 0.38)),
      })
      .resize(240)
      .png()
      .toBuffer();
    const data = `data:image/png;base64,${buf.toString("base64")}`;
    thumbCache.set(key, data);
    return data;
  } catch {
    return "";
  }
}

function reasonText(entry: MatchEntry): string {
  if (entry.note) return entry.note;
  switch (entry.status) {
    case "likely_new":
      return `Nessun match catalogo (sim max ${Math.round((entry.titleSim ?? 0) * 100)}%)`;
    case "exact":
      return `Match esatto titolo (${Math.round((entry.titleSim ?? 1) * 100)}%)`;
    case "fuzzy":
      return `Match fuzzy — verificare OCR (${Math.round((entry.titleSim ?? 0) * 100)}%)`;
    case "liturgical_family":
      return entry.catalogTitle
        ? `Famiglia liturgica in catalogo: ${entry.catalogTitle}`
        : "Titolo liturgico generico già coperto";
    case "uncertain":
      return `Ambiguo (${Math.round((entry.titleSim ?? 0) * 100)}%) — revisione manuale`;
    default:
      return entry.status;
  }
}

function badge(status: string): string {
  if (status === "likely_new") return `<span class="badge new">Nuovo</span>`;
  if (status === "exact" || status === "fuzzy") return `<span class="badge ok">In catalogo</span>`;
  if (status === "liturgical_family") return `<span class="badge lit">Liturgico</span>`;
  return `<span class="badge warn">Incerto</span>`;
}

function songCard(entry: MatchEntry, thumb: string): string {
  const region = entry.region ? ` · ${esc(entry.region)}` : "";
  const conf = entry.confidence ? ` · conf. ${esc(entry.confidence)}` : "";
  const matchRow =
    entry.catalogTitle && entry.status !== "likely_new"
      ? `<tr><th>Catalogo</th><td>${entry.catalogCode ? `<strong>${esc(entry.catalogCode)}</strong> ` : ""}${esc(entry.catalogTitle)}</td></tr>`
      : "";
  const img = thumb
    ? `<img class="thumb" src="${thumb}" alt="Pag. ${entry.page}" loading="lazy"/>`
    : "";
  return `
  <article class="card status-${esc(entry.status)}">
    <div class="card-head">
      ${img}
      <div class="card-body">
        <header>
          <h3>${esc(entry.pdfTitle)}</h3>
          ${badge(entry.status)}
        </header>
        <table class="meta-table">
          <tr><th>Pagina PDF</th><td>${entry.page}${region}${conf}</td></tr>
          <tr><th>Motivo</th><td>${esc(reasonText(entry))}</td></tr>
          ${matchRow}
        </table>
      </div>
    </div>
  </article>`;
}

function compactRow(entry: MatchEntry): string {
  const code = entry.catalogCode ? `<strong>${esc(entry.catalogCode)}</strong> ` : "";
  const cat = entry.catalogTitle ? ` → ${code}${esc(entry.catalogTitle)}` : "";
  return `<tr>
    <td>${esc(entry.pdfTitle)}</td>
    <td>${entry.page}</td>
    <td>${esc(reasonText(entry))}${cat}</td>
  </tr>`;
}

async function main() {
  if (!fs.existsSync(ESTIMATE_JSON)) {
    console.error("Esegui prima: npm run estimate-liturgico-new-songs");
    process.exit(1);
  }

  const report = JSON.parse(fs.readFileSync(ESTIMATE_JSON, "utf8")) as Report;
  const s = report.summary;
  const matched = report.matches.filter(
    (m) => m.status === "exact" || m.status === "fuzzy" || m.status === "liturgical_family",
  );
  const newSongs = report.matches.filter((m) => m.status === "likely_new");
  const uncertain = report.matches.filter((m) => m.status === "uncertain");

  const inCatalog = s.exactMatches + s.fuzzyMatches + s.liturgicalFamilyMatches;

  const newCards: string[] = [];
  for (const e of newSongs.sort((a, b) => a.pdfTitle.localeCompare(b.pdfTitle, "it"))) {
    newCards.push(songCard(e, await thumbFor(e)));
  }

  const uncertainCards: string[] = [];
  for (const e of uncertain.sort((a, b) => a.pdfTitle.localeCompare(b.pdfTitle, "it"))) {
    uncertainCards.push(songCard(e, await thumbFor(e)));
  }

  const matchedRows = matched
    .sort((a, b) => a.pdfTitle.localeCompare(b.pdfTitle, "it"))
    .map(compactRow)
    .join("");

  const methodText =
    typeof report.method === "string"
      ? report.method
      : Object.entries(report.method)
          .map(([k, v]) => `${k}: ${v}`)
          .join(" · ");

  const caveats =
    report.caveats?.map((c) => `<li>${esc(c)}</li>`).join("") ??
    "<li>OCR su PDF Illustrator — possibili errori di lettura titoli.</li>";

  const html = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8"/>
  <title>Liturgico — canti nuovi (revisione)</title>
  <style>
    :root {
      --bg: #f5f5f0;
      --card: #fff;
      --brown: #5d4037;
      --green: #2e7d32;
      --orange: #e65100;
      --blue: #1565c0;
      --purple: #6a1b9a;
    }
    body { font-family: "Segoe UI", system-ui, sans-serif; margin: 24px; background: var(--bg); color: #1a1a1a; line-height: 1.45; }
    h1 { color: var(--brown); margin-bottom: 6px; }
    h2 { margin-top: 2rem; border-bottom: 2px solid #8d6e63; padding-bottom: 6px; color: #4e342e; }
    .sub { color: #666; font-size: 14px; margin-bottom: 16px; }
    .stats { display: flex; flex-wrap: wrap; gap: 12px; margin: 16px 0 24px; }
    .stat { background: #efebe9; padding: 12px 18px; border-radius: 8px; min-width: 120px; }
    .stat strong { display: block; font-size: 1.6rem; line-height: 1.1; }
    .stat.new strong { color: var(--green); }
    .stat.warn strong { color: var(--orange); }
    .stat.ok strong { color: var(--blue); }
    .warn-box { background: #fff8e1; border-left: 4px solid #ffc107; padding: 14px 18px; border-radius: 8px; margin-bottom: 24px; font-size: 14px; }
    .warn-box ul { margin: 8px 0 0 18px; }
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 16px; }
    @media (max-width: 900px) { .cards { grid-template-columns: 1fr; } }
    .card { background: var(--card); border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 4px rgba(0,0,0,.08); border-top: 4px solid #ccc; }
    .card.status-likely_new { border-top-color: var(--green); }
    .card.status-uncertain { border-top-color: var(--orange); }
    .card.status-liturgical_family { border-top-color: var(--purple); }
    .card-head { display: flex; gap: 14px; align-items: flex-start; }
    .thumb { width: 120px; height: auto; border-radius: 6px; border: 1px solid #ddd; flex-shrink: 0; }
    .card-body { flex: 1; min-width: 0; }
    .card header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 8px; }
    .card h3 { margin: 0; font-size: 15px; }
    .meta-table { width: 100%; font-size: 13px; border-collapse: collapse; }
    .meta-table th { text-align: left; width: 32%; color: #555; padding: 3px 8px 3px 0; vertical-align: top; }
    .meta-table td { padding: 3px 0; }
    .badge { font-size: 11px; padding: 3px 8px; border-radius: 4px; font-weight: 600; }
    .badge.new { background: #e8f5e9; color: var(--green); }
    .badge.ok { background: #e3f2fd; color: var(--blue); }
    .badge.lit { background: #f3e5f5; color: var(--purple); }
    .badge.warn { background: #fff3e0; color: var(--orange); }
    details { background: #fff; border-radius: 8px; padding: 12px 16px; margin-top: 1rem; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
    summary { cursor: pointer; font-weight: 600; color: var(--brown); }
    .compact-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 12px; }
    .compact-table th { text-align: left; background: #efebe9; padding: 8px; }
    .compact-table td { padding: 6px 8px; border-bottom: 1px solid #eee; vertical-align: top; }
    .muted { color: #888; font-size: 13px; margin-top: 2rem; }
  </style>
</head>
<body>
  <h1>Canzoniere liturgico — canti nuovi</h1>
  <p class="sub">Confronto OCR vs catalogo ACT · ${esc(new Date(report.generatedAt).toLocaleString("it-IT"))}</p>

  <div class="stats">
    <div class="stat"><strong>${s.estimatedPdfTotal}</strong>Totale PDF stimato</div>
    <div class="stat ok"><strong>${inCatalog}</strong>Già in catalogo</div>
    <div class="stat new"><strong>${s.likelyNew}</strong>Probabilmente nuovi</div>
    <div class="stat warn"><strong>${s.uncertain}</strong>Da verificare</div>
  </div>

  <div class="warn-box">
    <strong>Metodo:</strong> ${esc(methodText)} · Catalogo: ${report.catalogCount} canti
    ${s.matchRatePct != null ? ` · Match rate ~${s.matchRatePct}%` : ""}
    <ul>${caveats}</ul>
  </div>

  <h2>Canti probabilmente nuovi (${s.likelyNew})</h2>
  <div class="cards">${newCards.join("") || "<p class='muted'>Nessuno.</p>"}</div>

  <h2>Da verificare (${s.uncertain})</h2>
  <div class="cards">${uncertainCards.join("") || "<p class='muted'>Nessuna voce ambigua.</p>"}</div>

  <details>
    <summary>Già in catalogo (${inCatalog}) — clicca per espandere</summary>
    <p class="muted" style="margin-top:8px">Exact: ${s.exactMatches} · Fuzzy: ${s.fuzzyMatches} · Famiglia liturgica: ${s.liturgicalFamilyMatches}</p>
    <table class="compact-table">
      <thead><tr><th>Titolo PDF (OCR)</th><th>Pag.</th><th>Match</th></tr></thead>
      <tbody>${matchedRows || "<tr><td colspan='3'>Nessuno</td></tr>"}</tbody>
    </table>
  </details>

  <p class="muted">PDF: ${esc(report.pdfPath)} · npm run export-liturgico-new-html</p>
</body>
</html>`;

  fs.writeFileSync(OUT_HTML, html, "utf8");
  console.log(`HTML: ${OUT_HTML}`);
  console.log(`Nuovi: ${s.likelyNew} | In catalogo: ${inCatalog} | Incerti: ${s.uncertain}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
