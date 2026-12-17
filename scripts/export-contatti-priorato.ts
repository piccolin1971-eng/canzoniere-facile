/**
 * Converte contatti priorato.csv → Excel con fogli Rubrica (pulito) e Completo (fedele).
 *
 * Uso: npm run export-contatti-priorato
 */
import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";

const CSV = path.join(process.env.USERPROFILE ?? "", "Desktop", "contatti priorato.csv");
const OUT = path.join(process.env.USERPROFILE ?? "", "Desktop", "contatti priorato.xlsx");
const OUT_FALLBACK = path.join(process.env.USERPROFILE ?? "", "Desktop", "contatti priorato-nuovo.xlsx");

const STRIPE_A_AZZURRO = "FFB3E5FC";
const STRIPE_B_GIALLO = "FFFFF9C4";
const BORDER_ROW = { bottom: { style: "thin" as const, color: { argb: "FFDCE4EC" } } };
const FONT_BODY = 12;
const FONT_HEADER = 12;

const RUBRICA_COLUMNS: { header: string; key: string; width: number }[] = [
  { header: "Nome", key: "nome", width: 22 },
  { header: "Cognome", key: "cognome", width: 18 },
  { header: "Email", key: "email", width: 30 },
  { header: "Email 2", key: "email2", width: 26 },
  { header: "Telefono", key: "telefono", width: 18 },
  { header: "Città", key: "citta", width: 18 },
  { header: "Regione", key: "regione", width: 16 },
  { header: "Azienda / Parrocchia", key: "azienda", width: 30 },
  { header: "Famiglia / Note", key: "famiglia", width: 28 },
  { header: "Chiesa", key: "chiesa", width: 24 },
  { header: "Newsletter", key: "newsletter", width: 18 },
  { header: "Origine", key: "origine", width: 20 },
];

function solidFill(argb: string): ExcelJS.Fill {
  return { type: "pattern", pattern: "solid", fgColor: { argb }, bgColor: { argb } };
}

function stripeFill(dataIndex: number): ExcelJS.Fill {
  return solidFill(dataIndex % 2 === 0 ? STRIPE_A_AZZURRO : STRIPE_B_GIALLO);
}

function cleanCell(value: string): string {
  return value.replace(/^\uFEFF/, "").replace(/;+$/g, "").trim();
}

function cleanHeader(value: string): string {
  const h = cleanCell(value);
  if (h.startsWith("periodo arrivo")) return "periodo arrivo";
  return h;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let i = 0;
  let inQuotes = false;

  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === ",") {
      row.push(field);
      field = "";
      i += 1;
      continue;
    }
    if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 1;
      continue;
    }
    if (ch === "\r") {
      i += 1;
      continue;
    }
    field += ch;
    i += 1;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function styleHeaderRow(row: ExcelJS.Row, fillArgb: string, lastCol: number) {
  row.height = 32;
  for (let col = 1; col <= lastCol; col += 1) {
    const cell = row.getCell(col);
    cell.font = { bold: true, size: FONT_HEADER };
    cell.fill = solidFill(fillArgb);
    cell.alignment = { vertical: "middle", wrapText: true, indent: 1 };
    cell.border = { bottom: { style: "medium", color: { argb: "FF90A4AE" } } };
  }
}

function applyReadableRow(
  row: ExcelJS.Row,
  dataIndex: number,
  lastCol: number,
  opts: { minHeight?: number; fontSize?: number } = {},
) {
  const minHeight = opts.minHeight ?? 30;
  row.height = Math.max(minHeight, row.height ?? 0);
  const fill = stripeFill(dataIndex);
  for (let col = 1; col <= lastCol; col += 1) {
    const cell = row.getCell(col);
    cell.fill = fill;
    cell.alignment = { vertical: "top", wrapText: true, indent: 1 };
    const prev = cell.font ?? {};
    cell.font = { ...prev, size: prev.size ?? opts.fontSize ?? FONT_BODY };
    cell.border = BORDER_ROW;
  }
}

function recordFromRow(headers: string[], values: string[]): Record<string, string> {
  const rec: Record<string, string> = {};
  for (let i = 0; i < headers.length; i += 1) {
    rec[headers[i]] = cleanCell(values[i] ?? "");
  }
  return rec;
}

function rubricaFromRecord(rec: Record<string, string>) {
  return {
    nome: rec["Nome"] ?? "",
    cognome: rec["Cognome"] ?? "",
    email: rec["Email 1"] ?? "",
    email2: rec["Email 2"] ?? "",
    telefono: rec["Telefono 1"] ?? rec["Telefono 2"] ?? "",
    citta: rec["Indirizzo 1 - Città"] ?? "",
    regione: rec["Indirizzo 1 - Stato/Regione"] ?? "",
    azienda: rec["Azienda"] ?? "",
    famiglia: [rec["Famiglia"], rec["Posizione"], rec["DECEDUTO"] ? `DECEDUTO: ${rec["DECEDUTO"]}` : ""]
      .filter(Boolean)
      .join(" · "),
    chiesa: rec["Chiesa 2"] ?? "",
    newsletter: rec["Stato iscrizione alla newsletter"] ?? "",
    origine: rec["Origine"] ?? "",
  };
}

function addDataSheet(
  wb: ExcelJS.Workbook,
  name: string,
  headers: string[],
  rows: Record<string, string>[],
  headerColor: string,
  columnWidths?: number[],
) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = headers.map((header, idx) => ({
    header,
    key: header,
    width: columnWidths?.[idx] ?? Math.min(36, Math.max(12, header.length + 4)),
  }));

  const headerRow = ws.getRow(1);
  styleHeaderRow(headerRow, headerColor, headers.length);
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: headers.length },
  };

  let rowIndex = 0;
  for (const data of rows) {
    const values: Record<string, string> = {};
    for (const h of headers) {
      values[h] = data[h] ?? "";
    }
    const row = ws.addRow(values);
    const longText = headers.some((h) => (values[h]?.length ?? 0) > 80);
    applyReadableRow(row, rowIndex, headers.length, { minHeight: longText ? 40 : 30 });
    rowIndex += 1;
  }

  return ws;
}

async function main() {
  if (!fs.existsSync(CSV)) {
    console.error(`File non trovato: ${CSV}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(CSV, "utf8");
  const parsed = parseCsv(raw);
  if (parsed.length < 2) {
    console.error("CSV vuoto o senza dati.");
    process.exit(1);
  }

  const headers = parsed[0].map(cleanHeader);
  const dataRows = parsed
    .slice(1)
    .filter((r) => r.some((c) => cleanCell(c)))
    .map((r) => {
      while (r.length < headers.length) r.push("");
      return recordFromRow(headers, r.slice(0, headers.length));
    });

  const rubricaRows = dataRows.map((rec) => {
    const r = rubricaFromRecord(rec);
    const out: Record<string, string> = {};
    for (const col of RUBRICA_COLUMNS) {
      out[col.header] = r[col.key as keyof typeof r] ?? "";
    }
    return out;
  });

  const completoRows = dataRows.map((rec) => {
    const out: Record<string, string> = {};
    for (const h of headers) out[h] = rec[h] ?? "";
    return out;
  });

  const wb = new ExcelJS.Workbook();
  wb.creator = "Priorato Saint-Pierre";
  wb.created = new Date();

  const wsRubrica = wb.addWorksheet("Rubrica", { views: [{ state: "frozen", ySplit: 1 }] });
  wsRubrica.columns = RUBRICA_COLUMNS.map((c) => ({ header: c.header, key: c.header, width: c.width }));
  styleHeaderRow(wsRubrica.getRow(1), "FFE3F2FD", RUBRICA_COLUMNS.length);
  wsRubrica.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: RUBRICA_COLUMNS.length },
  };

  let rubricaIdx = 0;
  for (const row of rubricaRows) {
    const excelRow = wsRubrica.addRow(row);
    applyReadableRow(excelRow, rubricaIdx, RUBRICA_COLUMNS.length);
    rubricaIdx += 1;
  }

  const completoWidths = headers.map((h) => {
    if (h === "Etichette") return 48;
    if (h.startsWith("Indirizzo") || h === "Azienda" || h === "Famiglia") return 28;
    if (h.startsWith("Email") || h.startsWith("Telefono")) return 18;
    return Math.min(24, Math.max(10, h.length + 2));
  });
  addDataSheet(wb, "Completo", headers, completoRows, "FFFFF3E0", completoWidths);

  try {
    await wb.xlsx.writeFile(OUT);
    console.log(`Scritti ${dataRows.length} contatti → ${OUT}`);
  } catch (e: unknown) {
    const err = e as NodeJS.ErrnoException;
    if (err.code === "EBUSY") {
      await wb.xlsx.writeFile(OUT_FALLBACK);
      console.log(`File principale aperto — scritto in alternativa → ${OUT_FALLBACK}`);
    } else {
      throw e;
    }
  }
  console.log("Fogli: Rubrica, Completo");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
