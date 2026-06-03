/**
 * Rimuove dal catalogo attivo i canti elencati in plan-duplicate-cleanup.json.
 * Run: npm run apply-cleanup
 */
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import type { Song, SongLine } from "../src/types";
import { SONGS } from "../src/songs/index";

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

const planPath = join(__dirname, "plan-duplicate-cleanup.json");
const plan = JSON.parse(readFileSync(planPath, "utf8")) as {
  hideIds: string[];
  groups: { keep: { id: string; title: string }; remove: { id: string; title: string }[] }[];
};

const hideIds = new Set<string>(plan.hideIds ?? []);
if (!hideIds.size) {
  console.log("Nessun canto da rimuovere nel piano.");
  process.exit(0);
}

const indexSrc = readFileSync(join(__dirname, "../src/songs/index.ts"), "utf8");
const usesSlCatalog = indexSrc.includes("catalogo-sl");
const outPath = join(
  __dirname,
  usesSlCatalog ? "../src/songs/catalogo-sl.ts" : "../src/songs/imported.ts",
);
const exportName = usesSlCatalog ? "CATALOGO_SL_SONGS" : "IMPORTED_SONGS";

const beforeTotal = SONGS.length;
const removed: { id: string; title: string; code: string }[] = [];
const kept = SONGS.filter((s) => {
  if (hideIds.has(s.id)) {
    removed.push({ id: s.id, title: s.title, code: s.code });
    return false;
  }
  return true;
});

const header = `import { Song, SongLine } from "../types";

/** Catalogo sperimentale: Longarone + Seminario + Atteso + wishlist + Loreto + backup import (${kept.length} canti). */
const c = (text: string): SongLine => ({ type: "chords", text });
const l = (text: string): SongLine => ({ type: "lyrics", text });
const n = (text: string): SongLine => ({ type: "note", text });

export const ${exportName}: Song[] = [
`;

writeFileSync(outPath, header + kept.map(serializeSong).join("\n") + "\n];\n", "utf8");

console.log("=== Apply pulizia doppioni ===\n");
console.log(`Catalogo: ${outPath}`);
console.log(`Canti: ${beforeTotal} → ${kept.length}`);
console.log(`Rimossi: ${removed.length} (piano: ${plan.hideIds.length})`);
console.log("\n--- Rimossi ---");
for (const r of removed) {
  const g = plan.groups.find((gr) => gr.remove.some((x) => x.id === r.id));
  const keep = g?.keep;
  console.log(`  ${r.code} "${r.title}" (${r.id})  →  keep: "${keep?.title}" (${keep?.id})`);
}
