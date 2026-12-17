/**
 * Corregge match dubbi dell'import wishlist nel catalogo-sl.
 * Run: npx tsx scripts/fix-wishlist-matches.ts
 */
import * as fs from "fs";
import * as path from "path";
import type { Song, SongLine } from "../src/types.ts";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl.ts";
import { IMPORTED_SONGS } from "../src/songs/backup-2026-06-02/imported.ts";

const REMOVE_IDS = new Set([
  "wish-sotto-la-tua-protezione-m-zambuto", // Tezè errato
]);

const ADD_FROM_BACKUP: { id: string; wishId?: string; code?: string; note: string }[] = [
  { id: "bonum-est", wishId: "wish-bonum-est-taize", code: "WL005", note: "Tezè (Bonum est confidere)" },
  { id: "insieme-e-piu-bello", wishId: "wish-insieme-e-piu-bello", note: "≠ INSIEME : (Longarone)" },
  { id: "ave-maria-di-lourdes", wishId: "wish-ave-maria-di-lourdes", note: "≠ LG039 De Andrè" },
  { id: "benedici-o-signore-gen-r-in-la", wishId: "wish-benedici-o-signore", note: "≠ LG043 Spoladore" },
];

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function firstLyric(s: Song, len = 30): string {
  const l = s.lines.find((x) => x.type === "lyrics");
  return l ? norm(l.text).slice(0, len) : "";
}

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

function songKey(s: Song): string {
  return `${norm(s.title)}|${norm(s.subtitle || "")}|${firstLyric(s, 22)}`;
}

const report = {
  removed: [] as string[],
  added: [] as { id: string; title: string; note: string }[],
  skipped: [] as string[],
};

let songs = CATALOGO_SL_SONGS.filter((s) => {
  if (REMOVE_IDS.has(s.id)) {
    report.removed.push(`${s.code} ${s.title} (${s.id})`);
    return false;
  }
  return true;
});

const keys = new Set(songs.map(songKey));
const usedIds = new Set(songs.map((s) => s.id));
let seq = 200;

for (const spec of ADD_FROM_BACKUP) {
  const src = IMPORTED_SONGS.find((s) => s.id === spec.id);
  if (!src) {
    report.skipped.push(`${spec.id} non trovato nel backup`);
    continue;
  }
  const copy: Song = {
    ...src,
    id: spec.wishId ?? `wish-${spec.id}`,
    code: spec.code ?? `WL${seq++}`,
    lines: src.lines.map((l) => ({ ...l })),
  };
  const key = songKey(copy);
  if (keys.has(key) || usedIds.has(copy.id)) {
    report.skipped.push(`${copy.title} già presente`);
    continue;
  }
  songs.push(copy);
  keys.add(key);
  usedIds.add(copy.id);
  report.added.push({ id: copy.id, title: copy.title, note: spec.note });
}

const header = `import { Song, SongLine } from "../types";

/** Catalogo sperimentale: Longarone + Seminario + Atteso + wishlist (${songs.length} canti). */
const c = (text: string): SongLine => ({ type: "chords", text });
const l = (text: string): SongLine => ({ type: "lyrics", text });
const n = (text: string): SongLine => ({ type: "note", text });

export const CATALOGO_SL_SONGS: Song[] = [
`;

const outPath = path.join(import.meta.dirname ?? __dirname, "../src/songs/catalogo-sl.ts");
fs.writeFileSync(outPath, header + songs.map(serializeSong).join("\n") + "\n];\n", "utf8");

const reportPath = path.join(import.meta.dirname ?? __dirname, "fix-wishlist-matches-report.json");
fs.writeFileSync(reportPath, JSON.stringify({ ...report, finalCount: songs.length }, null, 2), "utf8");

console.log("=== Fix match dubbi ===");
console.log("Rimossi:", report.removed.length);
for (const r of report.removed) console.log("  −", r);
console.log("Aggiunti:", report.added.length);
for (const a of report.added) console.log(`  + ${a.title} (${a.note})`);
if (report.skipped.length) console.log("Saltati:", report.skipped.join("; "));
console.log(`Catalogo: ${songs.length} canti`);
