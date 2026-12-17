/**
 * Excel doppioni per revisione manuale → Desktop/canti da controllare
 *
 * Colonne: Gruppo | Titolo | Testo con accordi | Cosa fare (vuota)
 *
 * Uso: npx tsx scripts/export-duplicates-desktop.ts
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import ExcelJS from "exceljs";
import { SONGS } from "../src/songs/index.ts";
import type { Song, SongLine } from "../src/types.ts";

const OUT_DIR = path.join(os.homedir(), "Desktop", "canti da controllare");
const OUT_FILE = path.join(OUT_DIR, "doppioni-revisione.xlsx");
const CHECK_REPORT = path.join(import.meta.dirname ?? __dirname, "check-songs-report.json");
const SCAN = path.join(import.meta.dirname ?? __dirname, "scan-duplicate-lyrics.json");
const EXCEL_CELL_MAX = 32767;
const COLS = 4;

const FONT_BODY = 13;
const FONT_HEADER = 12;
const STRIPE_A = "FFB3E5FC";
const STRIPE_B = "FFFFF9C4";
const FILL_ACTION = "FFFFFDE7";
const BORDER_COLOR = "FF546E7A";
const BORDER_HEADER = "FF37474F";

const GRID_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: BORDER_COLOR } },
  left: { style: "thin", color: { argb: BORDER_COLOR } },
  bottom: { style: "thin", color: { argb: BORDER_COLOR } },
  right: { style: "thin", color: { argb: BORDER_COLOR } },
};

type ScanGroup = {
  kind: string;
  similarity: number;
  songs: { code: string; id: string; title: string; subtitle?: string; chars: number }[];
};

type ReportSong = { id: string; code: string; title: string; subtitle?: string; lineCount?: number };

type ReviewGroup = {
  kind: string;
  detail: string;
  songIds: string[];
};

function solidFill(argb: string): ExcelJS.Fill {
  return { type: "pattern", pattern: "solid", fgColor: { argb }, bgColor: { argb } };
}

function stripeFill(i: number): ExcelJS.Fill {
  return solidFill(i % 2 === 0 ? STRIPE_A : STRIPE_B);
}

function paintCell(
  cell: ExcelJS.Cell,
  opts: {
    fill?: ExcelJS.Fill;
    bold?: boolean;
    italic?: boolean;
    fontSize?: number;
    fontName?: string;
    color?: string;
    hAlign?: ExcelJS.Alignment["horizontal"];
    vAlign?: ExcelJS.Alignment["vertical"];
    header?: boolean;
  } = {},
) {
  cell.fill = opts.fill ?? solidFill("FFFFFFFF");
  cell.border = opts.header
    ? { ...GRID_BORDER, bottom: { style: "medium", color: { argb: BORDER_HEADER } } }
    : GRID_BORDER;
  cell.alignment = {
    vertical: opts.vAlign ?? "top",
    horizontal: opts.hAlign ?? "left",
    wrapText: true,
    indent: 1,
  };
  cell.font = {
    size: opts.fontSize ?? FONT_BODY,
    bold: opts.bold ?? false,
    italic: opts.italic ?? false,
    name: opts.fontName ?? "Calibri",
    color: opts.color ? { argb: opts.color } : undefined,
  };
}

function textWithChords(lines: SongLine[]): string {
  const parts: string[] = [];
  for (const line of lines) {
    const t = line.text.trim();
    if (!t) continue;
    parts.push(line.type === "note" ? `(${t})` : t);
  }
  return parts.join("\n");
}

function songById(id: string): Song | undefined {
  return SONGS.find((s) => s.id === id);
}

function titleCell(song: Song): string {
  const lines = [song.title];
  if (song.subtitle) lines.push(song.subtitle);
  lines.push(`Codice: ${song.code} · ID: ${song.id}`);
  return lines.join("\n");
}

function existingIds(ids: string[]): string[] {
  return ids.filter((id) => songById(id));
}

function groupKey(ids: string[]): string {
  return [...ids].sort().join("|");
}

function loadReviewGroups(): ReviewGroup[] {
  if (!fs.existsSync(CHECK_REPORT)) {
    console.error("Manca check-songs-report.json — esegui: npm run check-songs");
    process.exit(1);
  }

  const report = JSON.parse(fs.readFileSync(CHECK_REPORT, "utf8")) as {
    duplicateTitles: { normalizedTitle: string; songs: ReportSong[] }[];
    crossTitleExactLyrics: { preview?: string; songs: ReportSong[] }[];
    crossTitleNearLyrics: { similarity?: number; kind?: string; a: ReportSong; b: ReportSong; preview?: string }[];
    duplicateLyricsFingerprint: { songs: ReportSong[] }[];
  };

  const raw: ReviewGroup[] = [];

  for (const d of report.duplicateTitles ?? []) {
    const ids = existingIds(d.songs.map((s) => s.id));
    if (ids.length >= 2) {
      raw.push({
        kind: "Stesso titolo",
        detail: `«${d.songs[0]?.title ?? d.normalizedTitle}» (${ids.length} versioni)`,
        songIds: ids,
      });
    }
  }

  for (const c of report.crossTitleExactLyrics ?? []) {
    const ids = existingIds(c.songs.map((s) => s.id));
    if (ids.length >= 2) {
      raw.push({
        kind: "Stesso testo, titolo diverso",
        detail: c.preview ? c.preview.slice(0, 72) + "…" : ids.map((id) => songById(id)!.title).join(" / "),
        songIds: ids,
      });
    }
  }

  for (const c of report.crossTitleNearLyrics ?? []) {
    const ids = existingIds([c.a?.id, c.b?.id].filter(Boolean) as string[]);
    if (ids.length >= 2) {
      raw.push({
        kind: "Testo quasi uguale",
        detail: c.preview
          ? c.preview.slice(0, 72) + "…"
          : `${c.a.title} ↔ ${c.b.title}${c.similarity ? ` (~${Math.round(c.similarity * 100)}%)` : ""}`,
        songIds: ids,
      });
    }
  }

  for (const d of report.duplicateLyricsFingerprint ?? []) {
    const ids = existingIds(d.songs.map((s) => s.id));
    if (ids.length >= 2) {
      raw.push({
        kind: "Fingerprint testo identico",
        detail: ids.map((id) => songById(id)!.title).join(" · "),
        songIds: ids,
      });
    }
  }

  if (fs.existsSync(SCAN)) {
    const scan = JSON.parse(fs.readFileSync(SCAN, "utf8")) as { groups: ScanGroup[] };
    for (const g of scan.groups) {
      const ids = existingIds(g.songs.map((s) => s.id));
      if (ids.length >= 2) {
        const kind =
          g.kind === "same_title"
            ? "Stesso titolo (scan)"
            : g.kind === "subset"
              ? "Testo incluso/troncato"
              : "Testo simile (scan)";
        raw.push({
          kind,
          detail: g.similarity ? `~${Math.round(g.similarity * 100)}%` : g.kind,
          songIds: ids,
        });
      }
    }
  }

  const seen = new Map<string, ReviewGroup>();
  for (const g of raw) {
    const key = groupKey(g.songIds);
    const prev = seen.get(key);
    if (!prev) {
      seen.set(key, g);
    } else {
      prev.kind = `${prev.kind} + ${g.kind}`;
    }
  }

  return [...seen.values()].sort(
    (a, b) => b.songIds.length - a.songIds.length || a.detail.localeCompare(b.detail, "it"),
  );
}

async function main() {
  const groups = loadReviewGroups();
  if (groups.length === 0) {
    console.log("Nessun gruppo doppioni trovato nel catalogo attuale.");
    process.exit(0);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const wb = new ExcelJS.Workbook();
  wb.creator = "Canzoniere Facile";
  wb.created = new Date();

  const ws = wb.addWorksheet("Doppioni", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = [
    { header: "Gruppo", key: "gruppo", width: 10 },
    { header: "Titolo", key: "titolo", width: 36 },
    { header: "Testo con accordi", key: "testo", width: 88 },
    { header: "Cosa fare", key: "azione", width: 28 },
  ];

  const header = ws.getRow(1);
  header.height = 36;
  for (let c = 1; c <= COLS; c += 1) {
    paintCell(header.getCell(c), {
      fill: solidFill("FFE3F2FD"),
      bold: true,
      fontSize: FONT_HEADER,
      vAlign: "middle",
      header: true,
    });
  }

  let rowIdx = 0;
  let songRows = 0;

  groups.forEach((group, gi) => {
    const songs = group.songIds.map((id) => songById(id)).filter(Boolean) as Song[];
    if (songs.length < 2) return;

    if (gi > 0) {
      const gap = ws.addRow({});
      gap.height = 6;
    }

    const banner = ws.addRow({
      gruppo: gi + 1,
      titolo: `— Gruppo ${gi + 1}: ${group.kind} — ${group.detail} —`,
      testo: "",
      azione: "",
    });
    banner.height = 24;
    for (let c = 1; c <= COLS; c += 1) {
      paintCell(banner.getCell(c), {
        fill: solidFill("FFCFD8DC"),
        bold: true,
        fontSize: 11,
        hAlign: "center",
        vAlign: "middle",
      });
    }

    for (const song of songs.sort((a, b) => a.code.localeCompare(b.code))) {
      const body = textWithChords(song.lines);
      const bodyClipped =
        body.length > EXCEL_CELL_MAX ? body.slice(0, EXCEL_CELL_MAX - 20) + "\n\n… [TRONCATO]" : body;

      const row = ws.addRow({
        gruppo: gi + 1,
        titolo: titleCell(song),
        testo: bodyClipped || "(nessun testo)",
        azione: "",
      });

      const lineCount = Math.max(3, bodyClipped.split("\n").length);
      row.height = Math.min(520, Math.max(56, lineCount * 15 + 24));

      const fill = stripeFill(rowIdx);
      paintCell(row.getCell(1), { fill, hAlign: "center", vAlign: "middle" });
      paintCell(row.getCell(2), { fill, fontSize: FONT_BODY });
      row.getCell(2).font = { ...row.getCell(2).font, bold: true, size: 14, color: { argb: "FF1A237E" } };
      paintCell(row.getCell(3), { fill, fontName: "Consolas", fontSize: FONT_BODY });
      paintCell(row.getCell(4), { fill: solidFill(FILL_ACTION), fontSize: FONT_BODY });

      rowIdx += 1;
      songRows += 1;
    }
  });

  const wsHelp = wb.addWorksheet("Come usare");
  wsHelp.getColumn(1).width = 92;
  const help = [
    "CANZONIERE FACILE — Revisione doppioni",
    "",
    `Generato: ${new Date().toLocaleString("it-IT")}`,
    `${groups.length} gruppi · ${songRows} canti da confrontare`,
    "",
    "Confronta le versioni nello stesso gruppo (titolo e testo con accordi affiancati).",
    "Nella colonna «Cosa fare» scrivi cosa preferisci: TENere, CANCELLAre, unificare, ecc.",
    "",
    "«Stesso titolo»: spesso tonalità o arrangiamenti diversi — non sempre vanno eliminati.",
    "«Stesso testo, titolo diverso»: possibile errore di catalogazione.",
    "",
    "Quando hai finito, inviami il file o le istruzioni per applicare le modifiche.",
  ];
  help.forEach((line, i) => {
    const row = wsHelp.getRow(i + 1);
    row.getCell(1).value = line;
    row.height = 22;
    if (i === 0) row.getCell(1).font = { bold: true, size: 14 };
  });

  await wb.xlsx.writeFile(OUT_FILE);
  console.log(`${songRows} canti in ${groups.length} gruppi → ${OUT_FILE}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
