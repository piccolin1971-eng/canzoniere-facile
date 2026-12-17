/**
 * Esporta Excel per revisione manuale (Desktop).
 *
 * Cartella: ~/Desktop/canti da controllare
 * - parti-fisse-messa.xlsx
 * - canti-mariani.xlsx
 * - canti-{Lettera}.xlsx (solo lettere con almeno un canto)
 *
 * Uso: npx tsx scripts/export-review-desktop.ts
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import ExcelJS from "exceljs";
import { SONGS } from "../src/songs/index.ts";
import { SECTIONS } from "../src/sections.ts";
import { classifySongThemes } from "../src/themeRules.ts";
import type { Song, SongLine } from "../src/types.ts";

const OUT_DIR = path.join(os.homedir(), "Desktop", "canti da controllare");
const LIST_SHEET = "Elenco";
const TEXT_SHEET = "Testi";
const EXCEL_CELL_MAX = 32767;
const LIST_COLS = 5;

const FIXED_MASS_SECTION_IDS = new Set(["A", "B", "D", "E", "F", "G", "H", "L"]);
const MARIAN_SECTION_ID = "M";

const FONT_BODY = 13;
const FONT_HEADER = 12;
const FONT_LINK = 12;
const STRIPE_A = "FFB3E5FC";
const STRIPE_B = "FFFFF9C4";
const BORDER_COLOR = "FF546E7A";
const BORDER_HEADER = "FF37474F";

const GRID_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: BORDER_COLOR } },
  left: { style: "thin", color: { argb: BORDER_COLOR } },
  bottom: { style: "thin", color: { argb: BORDER_COLOR } },
  right: { style: "thin", color: { argb: BORDER_COLOR } },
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
    ? {
        ...GRID_BORDER,
        bottom: { style: "medium", color: { argb: BORDER_HEADER } },
      }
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

function extractAutore(subtitle?: string): string {
  if (!subtitle) return "";
  return subtitle.replace(/(?:—|-)\s*tonalit[àa]\s*.+$/i, "").trim();
}

function themeLabels(song: Song): string {
  const fromRules = classifySongThemes(song).map((t) => t.label);
  const meta = song.themes ?? [];
  return [...new Set([...fromRules, ...meta])].filter(Boolean).join(", ");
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

function firstLetter(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) return "#";
  const ch = trimmed[0].toUpperCase();
  if (/[A-ZÀÁÂÄÈÉÊËÌÍÎÏÒÓÔÖÙÚÛÜ]/.test(ch)) {
    return ch.normalize("NFD").replace(/\p{M}/gu, "") || ch;
  }
  return "#";
}

function styleListHeader(row: ExcelJS.Row) {
  row.height = 36;
  for (let col = 1; col <= LIST_COLS; col += 1) {
    paintCell(row.getCell(col), {
      fill: solidFill("FFE3F2FD"),
      bold: true,
      fontSize: FONT_HEADER,
      vAlign: "middle",
      header: true,
    });
  }
}

function styleListDataRow(row: ExcelJS.Row, dataIndex: number) {
  row.height = Math.max(34, row.height ?? 0);
  const fill = stripeFill(dataIndex);
  for (let col = 1; col <= LIST_COLS; col += 1) {
    paintCell(row.getCell(col), { fill, fontSize: FONT_BODY });
  }
  row.getCell(4).dataValidation = {
    type: "list",
    allowBlank: true,
    formulae: ['"Sì,No"'],
    showErrorMessage: true,
    errorTitle: "Valore non valido",
    error: "Scegli Sì o No",
  };
}

async function writeWorkbook(filePath: string, songs: Song[]) {
  const sorted = [...songs].sort((a, b) =>
    a.title.localeCompare(b.title, "it", { sensitivity: "base" }),
  );

  const wb = new ExcelJS.Workbook();
  wb.creator = "Canzoniere Facile";
  wb.created = new Date();

  const wsList = wb.addWorksheet(LIST_SHEET, {
    views: [{ state: "frozen", ySplit: 1, activeCell: "A2" }],
  });
  wsList.properties.defaultRowHeight = 20;
  wsList.columns = [
    { header: "Nome del canto", key: "title", width: 38 },
    { header: "Autore", key: "autore", width: 28 },
    { header: "Tematiche", key: "themes", width: 36 },
    { header: "Da cancellare (Sì/No)", key: "delete", width: 22 },
    { header: "Apri testo", key: "link", width: 16 },
  ];
  styleListHeader(wsList.getRow(1));

  const wsText = wb.addWorksheet(TEXT_SHEET, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  wsText.properties.tabColor = { argb: "FF5C6BC0" };
  wsText.columns = [
    { header: "Canto", key: "canto", width: 32 },
    { header: "Testo con accordi", key: "body", width: 110 },
    { header: "Torna elenco", key: "back", width: 16 },
  ];
  const textHeader = wsText.getRow(1);
  textHeader.height = 36;
  for (let col = 1; col <= 3; col += 1) {
    paintCell(textHeader.getCell(col), {
      fill: solidFill("FFE8EAF6"),
      bold: true,
      fontSize: FONT_HEADER,
      vAlign: "middle",
      header: true,
    });
  }

  /** song.id → riga colonna B con testo+accordi */
  const bodyRowById = new Map<string, number>();

  for (const song of sorted) {
    const body = textWithChords(song.lines);
    const bodyClipped =
      body.length > EXCEL_CELL_MAX ? body.slice(0, EXCEL_CELL_MAX - 20) + "\n\n… [TRONCATO]" : body;

    const titleRow = wsText.addRow({
      canto: song.title,
      body: extractAutore(song.subtitle) || "—",
      back: "",
    });
    titleRow.height = 28;
    paintCell(titleRow.getCell(1), { fill: solidFill("FFECEFF1"), bold: true, fontSize: 14, color: "FF1A237E" });
    paintCell(titleRow.getCell(2), { fill: solidFill("FFECEFF1"), italic: true, fontSize: 12, color: "FF616161" });
    paintCell(titleRow.getCell(3), { fill: solidFill("FFECEFF1") });

    const bodyRow = wsText.addRow({
      canto: "",
      body: bodyClipped || "(nessun testo)",
      back: "",
    });
    const bodyRowNum = bodyRow.number;
    bodyRowById.set(song.id, bodyRowNum);
    bodyRow.height = Math.min(600, Math.max(52, bodyClipped.split("\n").length * 16 + 20));
    paintCell(bodyRow.getCell(1), { fill: solidFill("FFFFFFFF") });
    paintCell(bodyRow.getCell(2), { fill: solidFill("FFFFFFFF"), fontName: "Consolas", fontSize: FONT_BODY });
    bodyRow.getCell(2).alignment = { wrapText: true, vertical: "top", indent: 1 };

    const backCell = bodyRow.getCell(3);
    backCell.value = {
      text: "← Elenco",
      hyperlink: `#${LIST_SHEET}!A1`,
      tooltip: "Torna all'elenco canti",
    };
    paintCell(backCell, {
      fill: solidFill("FFFFFFFF"),
      fontSize: FONT_LINK,
      color: "FF1565C0",
      hAlign: "center",
    });
    backCell.font = { ...backCell.font, underline: true, bold: true };

    const spacer = wsText.addRow({});
    spacer.height = 8;
    for (let col = 1; col <= 3; col += 1) {
      const c = spacer.getCell(col);
      c.border = { bottom: { style: "thin", color: { argb: "FFB0BEC5" } } };
    }
  }

  let listIdx = 0;
  for (const song of sorted) {
    const bodyRowNum = bodyRowById.get(song.id) ?? 2;
    const row = wsList.addRow({
      title: song.title,
      autore: extractAutore(song.subtitle),
      themes: themeLabels(song),
      delete: "",
      link: "",
    });
    styleListDataRow(row, listIdx);
    listIdx += 1;

    const linkCell = row.getCell(5);
    linkCell.value = {
      text: "▶ Testo",
      hyperlink: `#${TEXT_SHEET}!B${bodyRowNum}`,
      tooltip: `${song.title} — testo con accordi`,
    };
    paintCell(linkCell, {
      fill: stripeFill(listIdx - 1),
      fontSize: FONT_LINK,
      color: "FF1565C0",
      hAlign: "center",
      vAlign: "middle",
    });
    linkCell.font = { ...linkCell.font, underline: true, bold: true };
  }

  await wb.xlsx.writeFile(filePath);
  return sorted.length;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const fixed = SONGS.filter((s) => FIXED_MASS_SECTION_IDS.has(s.sectionId));
  const marian = SONGS.filter((s) => s.sectionId === MARIAN_SECTION_ID);
  const other = SONGS.filter(
    (s) => !FIXED_MASS_SECTION_IDS.has(s.sectionId) && s.sectionId !== MARIAN_SECTION_ID,
  );

  const byLetter = new Map<string, Song[]>();
  for (const song of other) {
    const letter = firstLetter(song.title);
    const list = byLetter.get(letter) ?? [];
    list.push(song);
    byLetter.set(letter, list);
  }

  const fixedPath = path.join(OUT_DIR, "parti-fisse-messa.xlsx");
  const marianPath = path.join(OUT_DIR, "canti-mariani.xlsx");
  const nFixed = await writeWorkbook(fixedPath, fixed);
  const nMarian = await writeWorkbook(marianPath, marian);

  const letterCounts: string[] = [];
  for (const letter of [...byLetter.keys()].sort((a, b) => a.localeCompare(b, "it"))) {
    const songs = byLetter.get(letter)!;
    const safeLetter = letter === "#" ? "altro" : letter;
    const filePath = path.join(OUT_DIR, `canti-${safeLetter}.xlsx`);
    const n = await writeWorkbook(filePath, songs);
    letterCounts.push(`canti-${safeLetter}.xlsx: ${n} canti`);
    console.log(`Scritto: ${filePath} (${n} canti)`);
  }

  const sectionNames = SECTIONS.filter((s) => FIXED_MASS_SECTION_IDS.has(s.id))
    .map((s) => `${s.id} ${s.name}`)
    .join(", ");

  const readme = [
    "CANZONIERE FACILE — Canti da controllare",
    `Generato: ${new Date().toLocaleString("it-IT")}`,
    "",
    `Totale catalogo: ${SONGS.length} canti`,
    `parti-fisse-messa.xlsx: ${nFixed} canti (${sectionNames})`,
    `canti-mariani.xlsx: ${nMarian} canti (sezione M)`,
    `Per lettera (${other.length} canti, esclusi fissi e mariani):`,
    ...letterCounts.map((l) => `  ${l}`),
    "",
    "Colonne: Nome | Autore | Tematiche | Da cancellare (Sì/No) | Apri testo",
    "Foglio «Elenco»: griglia e menu Sì/No.",
    "Clic «▶ Testo» → foglio «Testi» (tab in basso), cella con accordi.",
    "«← Elenco» nel foglio Testi torna all'elenco.",
  ].join("\n");

  fs.writeFileSync(path.join(OUT_DIR, "LEGGIMI.txt"), readme, "utf8");

  console.log(`Scritto: ${fixedPath} (${nFixed} canti)`);
  console.log(`Scritto: ${marianPath} (${nMarian} canti)`);
  console.log(`File per lettera: ${byLetter.size}`);
  console.log(`Cartella: ${OUT_DIR}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
