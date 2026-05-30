/**
 * Excel revisione doppioni: colonna "Cancellare / Tenere" da compilare a mano.
 *
 * Run: npm run export-duplicate-review-xlsx
 */
import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";
import { SONGS } from "../src/songs/index";
import type { Song } from "../src/types";

const SCAN = path.join(import.meta.dirname ?? __dirname, "scan-duplicate-lyrics.json");
const OUT = path.join(process.env.USERPROFILE ?? "", "Desktop", "canzoniere-doppioni-revisione.xlsx");
const OUT_FALLBACK = path.join(
  process.env.USERPROFILE ?? "",
  "Desktop",
  "canzoniere-doppioni-revisione-nuovo.xlsx",
);

const STRIPE_A = "FFB3E5FC";
const STRIPE_B = "FFFFF9C4";
const BORDER_ROW = { bottom: { style: "thin" as const, color: { argb: "FFDCE4EC" } } };
const FILL_ACTION = "FFFFFDE7";

type ScanGroup = {
  kind: string;
  similarity: number;
  songs: { code: string; id: string; title: string; subtitle?: string; chars: number }[];
};

function solidFill(argb: string): ExcelJS.Fill {
  return { type: "pattern", pattern: "solid", fgColor: { argb }, bgColor: { argb } };
}

function stripeFill(i: number): ExcelJS.Fill {
  return solidFill(i % 2 === 0 ? STRIPE_A : STRIPE_B);
}

function scoreKeeper(song: Song): number {
  let score = song.lines.length;
  if (song.subtitle) score += 5;
  if (!/^(longarone|seminario|frate-jacopa|atteso)-/.test(song.id)) score += 20;
  if (song.code && !/^L[GSM]|^FJ/.test(song.code)) score += 10;
  return score;
}

function songById(id: string): Song | undefined {
  return SONGS.find((s) => s.id === id);
}

function sourceLabel(song: Song): string {
  if (song.id.startsWith("longarone-") || song.code.startsWith("LA")) return "Longarone";
  if (song.id.startsWith("frate-jacopa-") || song.code.startsWith("FJ")) return "Frate Jacopa";
  if (song.code.startsWith("LG")) return "Longarone (LG)";
  if (song.code.startsWith("SP")) return "Solo per te";
  if (song.code.startsWith("DG")) return "Diamogusto";
  if (song.code.startsWith("SM")) return "Seminario";
  return "Catalogo";
}

function unionFind(ids: string[], pairs: [string, string][]) {
  const parent = new Map<string, string>();
  for (const id of ids) parent.set(id, id);
  function find(x: string): string {
    let p = parent.get(x)!;
    while (p !== parent.get(p)) p = parent.get(p)!;
    let cur = x;
    while (cur !== p) {
      const next = parent.get(cur)!;
      parent.set(cur, p);
      cur = next;
    }
    return p;
  }
  function unite(a: string, b: string) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  }
  for (const [a, b] of pairs) unite(a, b);
  const clusters = new Map<string, string[]>();
  for (const id of ids) {
    const r = find(id);
    if (!clusters.has(r)) clusters.set(r, []);
    clusters.get(r)!.push(id);
  }
  return [...clusters.values()].filter((c) => c.length > 1);
}

function styleHeader(row: ExcelJS.Row, fill: string, cols: number) {
  row.height = 32;
  for (let c = 1; c <= cols; c += 1) {
    const cell = row.getCell(c);
    cell.font = { bold: true, size: 12 };
    cell.fill = solidFill(fill);
    cell.alignment = { vertical: "middle", wrapText: true, indent: 1 };
    cell.border = { bottom: { style: "medium", color: { argb: "FF90A4AE" } } };
  }
}

function applyRow(row: ExcelJS.Row, idx: number, cols: number, actionCol: number) {
  row.height = 30;
  for (let c = 1; c <= cols; c += 1) {
    const cell = row.getCell(c);
    cell.fill = c === actionCol ? solidFill(FILL_ACTION) : stripeFill(idx);
    cell.alignment = { vertical: "top", wrapText: true, indent: 1 };
    cell.font = { size: 12 };
    cell.border = BORDER_ROW;
  }
}

async function main() {
  if (!fs.existsSync(SCAN)) {
    console.error("Manca scan-duplicate-lyrics.json — esegui prima: npx tsx scripts/scan-duplicate-lyrics.ts");
    process.exit(1);
  }

  const scan = JSON.parse(fs.readFileSync(SCAN, "utf8")) as { groups: ScanGroup[] };
  const pairs: [string, string][] = [];
  const metaById = new Map<string, { kind: string; similarity: number }>();

  for (const g of scan.groups) {
    for (let i = 1; i < g.songs.length; i += 1) {
      pairs.push([g.songs[0].id, g.songs[i].id]);
    }
    for (const s of g.songs) {
      const prev = metaById.get(s.id);
      const rank = (k: string) => (k === "same_title" ? 3 : k === "subset" ? 2 : 1);
      if (!prev || rank(g.kind) > rank(prev.kind)) {
        metaById.set(s.id, { kind: g.kind, similarity: g.similarity });
      }
    }
  }

  // Terza copia Su ali d'aquila (Fa7+) non intercettata dallo scan
  pairs.push(["m-joncas-rns-su-ali-d-aquila-in-fa7", "su-ali-d-aquila-m-joncas-in-re7"]);

  const allIds = new Set<string>();
  for (const g of scan.groups) for (const s of g.songs) allIds.add(s.id);
  allIds.add("m-joncas-rns-su-ali-d-aquila-in-fa7");

  const clusters = unionFind([...allIds], pairs);
  clusters.sort((a, b) => b.length - a.length || a[0].localeCompare(b[0]));

  type Row = {
    gruppo: number;
    tipo: string;
    similitudine: string;
    codice: string;
    titolo: string;
    sottotitolo: string;
    id: string;
    origine: string;
    righe: number;
    charsTesto: number;
    altriCodici: string;
    suggerimento: string;
    azione: string;
    note: string;
  };

  const rows: Row[] = [];

  clusters.forEach((cluster, gi) => {
    const songs = cluster.map((id) => songById(id)).filter(Boolean) as Song[];
    if (songs.length < 2) return;
    const keeper = [...songs].sort((a, b) => scoreKeeper(b) - scoreKeeper(a))[0];
    const codes = songs.map((s) => s.code).sort();
    const kind = metaById.get(songs[0].id)?.kind ?? "near";
    const sim = metaById.get(songs[0].id)?.similarity ?? 0;

    for (const song of songs.sort((a, b) => a.code.localeCompare(b.code))) {
      const others = codes.filter((c) => c !== song.code).join(", ");
      const isKeeper = song.id === keeper.id;
      rows.push({
        gruppo: gi + 1,
        tipo: kind,
        similitudine: sim ? `${Math.round(sim * 100)}%` : "",
        codice: song.code,
        titolo: song.title,
        sottotitolo: song.subtitle ?? "",
        id: song.id,
        origine: sourceLabel(song),
        righe: song.lines.length,
        charsTesto: metaById.has(song.id)
          ? scan.groups.flatMap((g) => g.songs).find((s) => s.id === song.id)?.chars ?? 0
          : 0,
        altriCodici: others,
        suggerimento: isKeeper ? "Tieni" : "Candidato cancellazione",
        azione: "",
        note: isKeeper ? "Versione più completa (suggerita)" : "",
      });
    }
  });

  const headers = [
    "Gruppo",
    "Tipo doppione",
    "Similitudine",
    "Codice",
    "Titolo",
    "Sottotitolo",
    "ID",
    "Origine import",
    "Righe (tot)",
    "Chars testo",
    "Altri codici nel gruppo",
    "Suggerimento",
    "Cancellare / Tenere",
    "Note",
  ];

  const wb = new ExcelJS.Workbook();
  wb.creator = "Canzoniere Facile";
  wb.created = new Date();

  const ws = wb.addWorksheet("Revisione doppioni", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = [
    { header: "Gruppo", key: "gruppo", width: 8 },
    { header: "Tipo doppione", key: "tipo", width: 14 },
    { header: "Similitudine", key: "similitudine", width: 12 },
    { header: "Codice", key: "codice", width: 10 },
    { header: "Titolo", key: "titolo", width: 34 },
    { header: "Sottotitolo", key: "sottotitolo", width: 28 },
    { header: "ID", key: "id", width: 36 },
    { header: "Origine import", key: "origine", width: 14 },
    { header: "Righe (tot)", key: "righe", width: 10 },
    { header: "Chars testo", key: "charsTesto", width: 11 },
    { header: "Altri codici nel gruppo", key: "altriCodici", width: 22 },
    { header: "Suggerimento", key: "suggerimento", width: 22 },
    { header: "Cancellare / Tenere", key: "azione", width: 20 },
    { header: "Note", key: "note", width: 28 },
  ];

  const actionCol = headers.indexOf("Cancellare / Tenere") + 1;
  styleHeader(ws.getRow(1), "FFE3F2FD", headers.length);
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };

  rows.forEach((r, i) => {
    const row = ws.addRow(r);
    applyRow(row, i, headers.length, actionCol);
    const actionCell = row.getCell(actionCol);
    actionCell.fill = solidFill(FILL_ACTION);
    actionCell.protection = { locked: false };
  });

  const wsHelp = wb.addWorksheet("Come usare");
  wsHelp.getColumn(1).width = 95;
  const help = [
    "CANZONIERE FACILE — Revisione doppioni",
    "",
    `Generato: ${new Date().toLocaleString("it-IT")} — ${clusters.length} gruppi, ${rows.length} canti da controllare`,
    "",
    "1. Ordina/filtra per colonna «Gruppo»: canti con lo stesso numero vanno decisi insieme.",
    "2. Colonna «Cancellare / Tenere»: scrivi TENere o CANCELLAre (o T / C) per ogni riga.",
    "3. «Suggerimento» indica la versione più completa da tenere (non vincolante).",
    "4. In ogni gruppo conviene tenere almeno una versione; le altre si possono nascondere.",
    "5. Formulari liturgici fissi (Gloria, Kyrie, Santo…) non sono in questo elenco.",
    "",
    "Quando hai finito, invia il file o dimmi di applicare le tue scelte al catalogo.",
  ];
  help.forEach((line, i) => {
    const row = wsHelp.getRow(i + 1);
    row.getCell(1).value = line;
    row.height = 22;
    if (i === 0) row.getCell(1).font = { bold: true, size: 14 };
  });

  try {
    await wb.xlsx.writeFile(OUT);
    console.log(`${rows.length} canti in ${clusters.length} gruppi → ${OUT}`);
  } catch (e: unknown) {
    const err = e as NodeJS.ErrnoException;
    if (err.code === "EBUSY") {
      await wb.xlsx.writeFile(OUT_FALLBACK);
      console.log(`File aperto — scritto in alternativa → ${OUT_FALLBACK}`);
    } else throw e;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
