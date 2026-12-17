/** Aggiunge canti wishlist mancanti dal backup */
import * as fs from "fs";
import * as path from "path";
import type { Song, SongLine } from "../src/types.ts";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl.ts";
import { IMPORTED_SONGS } from "../src/songs/backup-2026-06-02/imported.ts";

const EXTRA_IDS = [
  "amo-il-signore-perche-ascolta-in-mi",
  "vieni-vieni-spirito-d-amore",
  "su-questo-altare",
];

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
  lines.push("    lines: [");
  for (const ln of song.lines) lines.push(lineFn(ln));
  lines.push("    ],");
  lines.push("  },");
  return lines.join("\n");
}

const have = new Set(CATALOGO_SL_SONGS.map((s) => s.id));
let seq = 100;
const blocks: string[] = [];
for (const id of EXTRA_IDS) {
  if (have.has(id) || have.has(`wish-${id}`)) continue;
  const s = IMPORTED_SONGS.find((x) => x.id === id);
  if (!s) continue;
  blocks.push(serializeSong({ ...s, id: `wish-${id}`, code: `WL${seq++}` }));
}

if (!blocks.length) {
  console.log("Nessun extra da aggiungere");
  process.exit(0);
}

const catalogPath = path.join(import.meta.dirname ?? __dirname, "../src/songs/catalogo-sl.ts");
let content = fs.readFileSync(catalogPath, "utf8").trimEnd();
content = content.slice(0, -2).trimEnd();
if (content.endsWith(",")) content = content.slice(0, -1);
content += ",\n" + blocks.join("\n") + "\n];\n";
fs.writeFileSync(catalogPath, content, "utf8");
console.log("Aggiunti:", blocks.length);
