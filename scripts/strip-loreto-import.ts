/**
 * Remove LR* / loreto-* entries from catalogo-sl (undo loreto-only adds, keep in-place merges).
 * Run before re-import: npx tsx scripts/strip-loreto-import.ts
 */
import * as fs from "fs";
import * as path from "path";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl.ts";

const CATALOG_PATH = path.join(import.meta.dirname ?? __dirname, "../src/songs/catalogo-sl.ts");

function escapeTs(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function serializeSong(song: (typeof CATALOGO_SL_SONGS)[0]): string {
  const lines: string[] = ["  {"];
  lines.push(`    id: "${escapeTs(song.id)}",`);
  lines.push(`    code: "${escapeTs(song.code)}",`);
  lines.push(`    title: "${escapeTs(song.title)}",`);
  if (song.subtitle) lines.push(`    subtitle: "${escapeTs(song.subtitle)}",`);
  lines.push(`    sectionId: "${escapeTs(song.sectionId)}",`);
  if (song.themes?.length) {
    lines.push(`    themes: [${song.themes.map((t) => `"${escapeTs(t)}"`).join(", ")}],`);
  }
  if (song.audioUrl) lines.push(`    audioUrl: "${escapeTs(song.audioUrl)}",`);
  if (song.scoreUrl) lines.push(`    scoreUrl: "${escapeTs(song.scoreUrl)}",`);
  lines.push("    lines: [");
  for (const ln of song.lines) {
    const t = escapeTs(ln.text);
    if (ln.type === "chords") lines.push(`      c("${t}"),`);
    else if (ln.type === "note") lines.push(`      n("${t}"),`);
    else lines.push(`      l("${t}"),`);
  }
  lines.push("    ],");
  lines.push("  },");
  return lines.join("\n");
}

const kept = CATALOGO_SL_SONGS.filter(
  (s) => !s.id.startsWith("loreto-") && !s.code.startsWith("LR"),
);
const removed = CATALOGO_SL_SONGS.length - kept.length;

const header = `import { Song, SongLine } from "../types";

/** Catalogo sperimentale (${kept.length} canti). */
const c = (text: string): SongLine => ({ type: "chords", text });
const l = (text: string): SongLine => ({ type: "lyrics", text });
const n = (text: string): SongLine => ({ type: "note", text });

export const CATALOGO_SL_SONGS: Song[] = [
`;

fs.writeFileSync(CATALOG_PATH, `${header}${kept.map(serializeSong).join("\n")}\n];\n`, "utf8");
console.log(`Removed ${removed} loreto-only entries; catalog now ${kept.length} songs.`);
