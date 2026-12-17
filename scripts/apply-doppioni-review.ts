/**
 * Legge doppioni-revisione.xlsx (colonna «Cosa fare») e applica al catalogo.
 *
 * Run: npx tsx scripts/apply-doppioni-review.ts [path.xlsx]
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import ExcelJS from "exceljs";
import type { Song, SongLine } from "../src/types.ts";
import { SONGS } from "../src/songs/index.ts";

const DEFAULT_XLSX = path.join(
  os.homedir(),
  "Desktop",
  "Canti da controllare",
  "doppioni-revisione.xlsx",
);
const FALLBACK_XLSX = path.join(
  os.homedir(),
  "Desktop",
  "canti da controllare",
  "doppioni-revisione.xlsx",
);

const ORIGINAL_IDS = new Set([
  "a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "a10", "a11",
  "b1", "b2", "b3", "b4", "b5", "b5mi", "b6", "b7", "b8", "b9",
]);

function escapeTs(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function lineFn(ln: SongLine): string {
  const t = escapeTs(ln.text);
  if (ln.type === "chords") return `      c("${t}"),`;
  if (ln.type === "note") return `      n("${t}"),`;
  return `      l("${t}"),`;
}

function serializeSong(song: Song): string {
  const lines: string[] = ["  {"];
  lines.push(`    id: "${escapeTs(song.id)}",`);
  lines.push(`    code: "${escapeTs(song.code)}",`);
  lines.push(`    title: "${escapeTs(song.title)}",`);
  if (song.subtitle) lines.push(`    subtitle: "${escapeTs(song.subtitle)}",`);
  lines.push(`    sectionId: "${escapeTs(song.sectionId)}",`);
  if (song.themes?.length) {
    lines.push(`    themes: [${song.themes.map((t) => `"${escapeTs(t)}"`).join(", ")}],`);
  }
  lines.push("    lines: [");
  for (const ln of song.lines) lines.push(lineFn(ln));
  lines.push("    ],");
  lines.push("  },");
  return lines.join("\n");
}

function cellText(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v).trim();
  if (typeof v === "object" && "text" in v && v.text) return String(v.text).trim();
  if (typeof v === "object" && "richText" in v && Array.isArray(v.richText)) {
    return v.richText.map((r) => r.text).join("").trim();
  }
  if (typeof v === "object" && "result" in v && v.result != null) return String(v.result).trim();
  return String(v).trim();
}

function parseIdFromTitolo(titolo: string): string | null {
  const m = titolo.match(/ID:\s*([^\s·]+)/i);
  return m ? m[1].trim() : null;
}

function isDeleteAction(action: string): boolean {
  const a = action.toLowerCase();
  return (
    /\bcancell/.test(a) ||
    /\belimin/.test(a) ||
    /\brimuov/.test(a) ||
    /\bhide\b/.test(a) ||
    /^c$/i.test(a) ||
    /^x$/i.test(a) ||
    /\bs[iì]\b/.test(a) ||
    /\bno\b/.test(a) && /\btieni\b/.test(a) === false
  );
}

function isKeepAction(action: string): boolean {
  const a = action.toLowerCase();
  if (isDeleteAction(action)) return false;
  return /\btieni\b/.test(a) || /\bkeep\b/.test(a) || /\btenere\b/.test(a) || /^t$/i.test(a);
}

function cleanParsedTitle(raw: string): string {
  return raw.trim().replace(/^["']|["']$/g, "").trim();
}

/** Estrae nuovo titolo da istruzioni in «Cosa fare» (solo keep/rename, mai delete). */
function parseNewTitle(action: string): string | null {
  if (isDeleteAction(action)) return null;

  const patterns = [
    /da\s+salvare\s+con\s+(?:il\s+)?titolo\s+(.+)$/i,
    /salva(?:re)?\s+con\s+(?:il\s+)?titolo\s+(.+)$/i,
    /cambia(?:re)?\s+(?:il\s+)?titolo\s+(?:in|a)\s+(.+)$/i,
    /titolo\s+diverso\s*[:=]?\s*(.+)$/i,
    /rinomina\s+(?:in|come|a)\s+(.+)$/i,
    /nuovo\s+titolo\s*[:=]\s*(.+)$/i,
    /tieni\s+(?:con\s+)?titolo\s*[:=]?\s*(.+)$/i,
    /titolo\s*[:=]\s*(.+)$/i,
  ];
  for (const re of patterns) {
    const m = action.match(re);
    if (m) return cleanParsedTitle(m[1]);
  }
  return null;
}

type RowAction = {
  id: string;
  title: string;
  action: string;
  gruppo: string;
};

async function loadActions(xlsxPath: string): Promise<RowAction[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(xlsxPath);
  const ws = wb.getWorksheet("Doppioni");
  if (!ws) throw new Error('Foglio "Doppioni" non trovato');

  const out: RowAction[] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const gruppo = cellText(row.getCell(1));
    const titolo = cellText(row.getCell(2));
    const azione = cellText(row.getCell(4));
    if (!azione || titolo.startsWith("— Gruppo")) return;
    const id = parseIdFromTitolo(titolo);
    if (!id) return;
    out.push({ id, title: titolo.split("\n")[0], action: azione, gruppo });
  });
  return out;
}

function resolveXlsxPath(arg?: string): string {
  if (arg && fs.existsSync(arg)) return arg;
  if (fs.existsSync(DEFAULT_XLSX)) return DEFAULT_XLSX;
  if (fs.existsSync(FALLBACK_XLSX)) return FALLBACK_XLSX;
  throw new Error(`File non trovato: ${DEFAULT_XLSX}`);
}

async function main() {
  const xlsxPath = resolveXlsxPath(process.argv[2]);
  const actions = await loadActions(xlsxPath);

  const deleteIds = new Set<string>();
  const titleUpdates = new Map<string, string>();
  const keepNotes: RowAction[] = [];

  for (const row of actions) {
    const newTitle = parseNewTitle(row.action);
    if (newTitle) {
      titleUpdates.set(row.id, newTitle);
      keepNotes.push(row);
      continue;
    }
    if (isDeleteAction(row.action)) {
      deleteIds.add(row.id);
      continue;
    }
    if (isKeepAction(row.action) || row.action.trim()) {
      keepNotes.push(row);
    }
  }

  console.log(`File: ${xlsxPath}`);
  console.log(`Righe con istruzioni: ${actions.length}`);
  console.log(`Da cancellare: ${deleteIds.size}`);
  console.log(`Rinomina titolo: ${titleUpdates.size}`);

  if (deleteIds.size === 0 && titleUpdates.size === 0) {
    console.log("\nNessuna modifica riconosciuta. Azioni lette:");
    for (const a of actions.slice(0, 30)) {
      console.log(`  ${a.id}: "${a.action}"`);
    }
    process.exit(0);
  }

  const skippedOriginals = [...deleteIds].filter((id) => ORIGINAL_IDS.has(id));
  for (const id of skippedOriginals) deleteIds.delete(id);

  const removed: { id: string; title: string; code: string }[] = [];
  const renamed: { id: string; from: string; to: string }[] = [];
  const notFound: string[] = [];

  for (const id of [...deleteIds, ...titleUpdates.keys()]) {
    if (!SONGS.find((s) => s.id === id)) notFound.push(id);
  }

  const updated = SONGS.map((song) => {
    if (deleteIds.has(song.id)) {
      if (ORIGINAL_IDS.has(song.id)) return song;
      removed.push({ id: song.id, title: song.title, code: song.code });
      return null;
    }
    const newTitle = titleUpdates.get(song.id);
    if (newTitle && song.title !== newTitle) {
      renamed.push({ id: song.id, from: song.title, to: newTitle });
      return { ...song, title: newTitle };
    }
    return song;
  }).filter(Boolean) as Song[];

  const importedOnly = updated.filter((s) => !ORIGINAL_IDS.has(s.id));
  const header = `import { Song, SongLine } from "../types";

const c = (text: string): SongLine => ({ type: "chords", text });
const l = (text: string): SongLine => ({ type: "lyrics", text });
const n = (text: string): SongLine => ({ type: "note", text });

export const IMPORTED_SONGS: Song[] = [
`;

  const outPath = path.join(import.meta.dirname ?? __dirname, "../src/songs/imported.ts");
  fs.writeFileSync(outPath, header + importedOnly.map(serializeSong).join("\n") + "\n];\n", "utf8");

  const reportPath = path.join(import.meta.dirname ?? __dirname, "apply-doppioni-review-report.json");
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        appliedAt: new Date().toISOString(),
        source: xlsxPath,
        removed,
        renamed,
        skippedOriginals,
        notFound,
        keepNotes: keepNotes.filter((r) => !deleteIds.has(r.id)),
      },
      null,
      2,
    ),
    "utf8",
  );

  console.log("\n=== Applicato ===");
  console.log(`Canti: ${SONGS.length} → ${updated.length}`);
  console.log(`Rimossi da imported.ts: ${removed.length}`);
  for (const r of removed) console.log(`  − ${r.code} "${r.title}" (${r.id})`);
  for (const r of renamed) console.log(`  ✎ "${r.from}" → "${r.to}" (${r.id})`);
  if (skippedOriginals.length) console.log(`Saltati (index.ts): ${skippedOriginals.join(", ")}`);
  if (notFound.length) console.log(`ID non trovati: ${notFound.join(", ")}`);
  console.log(`\nReport: ${reportPath}`);
  console.log(`Scritto: ${outPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
