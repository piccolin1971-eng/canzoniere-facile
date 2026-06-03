/**
 * Fix qualità mirati sul catalogo SL (accordi classificati come testo, righe duplicate).
 * Run: npx tsx scripts/apply-sl-quality-fixes.ts
 */
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import type { Song, SongLine } from "../src/types";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl";

const CHORD_LYRIC = /^(?:[A-G](?:#|b)?(?:-|\+|m|maj|min|dim|aug|sus\d*)?(?:\s|$)|\d+\s+\d+)/i;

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
  if (song.audioUrl) lines.push(`    audioUrl: "${escapeTs(song.audioUrl)}",`);
  if (song.themes?.length) {
    lines.push(`    themes: [${song.themes.map((t) => `"${escapeTs(t)}"`).join(", ")}],`);
  }
  lines.push("    lines: [");
  for (const ln of song.lines) lines.push(lineFn(ln));
  lines.push("    ],");
  lines.push("  },");
  return lines.join("\n");
}

function reclassifyChordLyrics(song: Song): Song {
  const lines = song.lines.map((ln) => {
    if (ln.type !== "lyrics") return ln;
    const t = ln.text.trim();
    if (/^fa#-$/i.test(t)) return { type: "chords" as const, text: t.toUpperCase() };
    if (/^[\d+\s]+$/.test(t) && /\d/.test(t)) return { type: "note" as const, text: `[pos. ${t.trim()}]` };
    if (CHORD_LYRIC.test(t) && t.length < 40 && !/[a-zàèéìòù]{4,}/i.test(t)) {
      return { type: "chords" as const, text: t };
    }
    return ln;
  });
  return { ...song, lines };
}

function dropDuplicateConsecutive(song: Song): Song {
  const lines: SongLine[] = [];
  for (const ln of song.lines) {
    const prev = lines[lines.length - 1];
    if (prev && prev.type === ln.type && prev.text === ln.text) continue;
    lines.push(ln);
  }
  return { ...song, lines };
}

const FIX_IDS = new Set([
  "longarone-santo-s-gregorio",
  "wish-emmanuel",
  "wish-ave-maria-m-balduzzi-c-casucci-verbum-panis",
  "loreto-vieni-spirito-forza-dall-alto-rns",
]);

let fixCount = 0;
const songs = CATALOGO_SL_SONGS.map((s) => {
  if (!FIX_IDS.has(s.id)) return s;
  fixCount++;
  let out = reclassifyChordLyrics(s);
  if (s.id === "longarone-santo-s-gregorio") out = dropDuplicateConsecutive(out);
  return out;
});

const outPath = join(__dirname, "../src/songs/catalogo-sl.ts");
const header = `import { Song, SongLine } from "../types";

/** Catalogo sperimentale: Longarone + Seminario + Atteso + wishlist + Loreto + backup import (${songs.length} canti). */
const c = (text: string): SongLine => ({ type: "chords", text });
const l = (text: string): SongLine => ({ type: "lyrics", text });
const n = (text: string): SongLine => ({ type: "note", text });

export const CATALOGO_SL_SONGS: Song[] = [
`;

writeFileSync(outPath, header + songs.map(serializeSong).join("\n") + "\n];\n", "utf8");
console.log(`=== Fix qualità SL ===\nCanti corretti: ${fixCount}\nScritto: ${outPath}`);
