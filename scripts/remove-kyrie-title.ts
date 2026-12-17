/**
 * Remove songs whose title or subtitle contains "Kyrie" (case-insensitive).
 * Does NOT match Kyrie in line text only.
 *
 * Run: npx tsx scripts/remove-kyrie-title.ts
 */
import * as fs from "fs";
import * as path from "path";
import type { Song, SongLine } from "../src/types.ts";
import { SONGS } from "../src/songs/index.ts";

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

function matchesKyrieTitle(song: Song): boolean {
  const q = "kyrie";
  if (song.title.toLowerCase().includes(q)) return true;
  if (song.subtitle?.toLowerCase().includes(q)) return true;
  return false;
}

type RemovedEntry = {
  id: string;
  code: string;
  title: string;
  subtitle?: string;
  source: "index.ts" | "imported.ts";
  matchField: "title" | "subtitle";
};

function main() {
  const initialCount = SONGS.length;
  const matches: RemovedEntry[] = [];

  for (const song of SONGS) {
    if (!matchesKyrieTitle(song)) continue;
    const titleMatch = song.title.toLowerCase().includes("kyrie");
    matches.push({
      id: song.id,
      code: song.code,
      title: song.title,
      subtitle: song.subtitle,
      source: ORIGINAL_IDS.has(song.id) ? "index.ts" : "imported.ts",
      matchField: titleMatch ? "title" : "subtitle",
    });
  }

  console.log(`Catalogo iniziale: ${initialCount} canti`);
  console.log(`Match Kyrie in titolo/sottotitolo: ${matches.length}`);
  for (const m of matches) {
    const sub = m.subtitle ? ` / "${m.subtitle}"` : "";
    console.log(`  ${m.code} "${m.title}"${sub} (${m.id}) [${m.source}] match=${m.matchField}`);
  }

  const removeIds = new Set(matches.map((m) => m.id));
  const kept = SONGS.filter((s) => !removeIds.has(s.id));
  const originals = kept.filter((s) => ORIGINAL_IDS.has(s.id));
  const imported = kept.filter((s) => !ORIGINAL_IDS.has(s.id));

  const importedHeader = `import { Song, SongLine } from "../types";

const c = (text: string): SongLine => ({ type: "chords", text });
const l = (text: string): SongLine => ({ type: "lyrics", text });
const n = (text: string): SongLine => ({ type: "note", text });

export const IMPORTED_SONGS: Song[] = [
`;

  const indexHeader = `import { Song, SongLine } from "../types";
import { getThemeLabels } from "../themeRules";
import { buildThemeIndex } from "../themeIndex";
import { IMPORTED_SONGS } from "./imported";

const c = (text: string): SongLine => ({ type: "chords", text });
const l = (text: string): SongLine => ({ type: "lyrics", text });
const n = (text: string): SongLine => ({ type: "note", text });

export const SONGS: Song[] = [
`;

  const indexFooter = `  ...IMPORTED_SONGS,
];

export function getSong(id: string): Song | undefined {
  return SONGS.find((s) => s.id === id);
}

export function searchSongs(query: string): Song[] {
  const q = query.trim().toLowerCase();
  if (!q) return SONGS;
  return SONGS.filter(
    (s) =>
      s.title.toLowerCase().includes(q) ||
      s.code.toLowerCase().includes(q) ||
      (s.subtitle?.toLowerCase().includes(q) ?? false) ||
      (s.themes?.some((t) => t.toLowerCase().includes(q)) ?? false),
  );
}

export function getThemes(): string[] {
  return getThemeLabels();
}

let builtinThemeIndex: ReturnType<typeof buildThemeIndex> | null = null;

function getBuiltinThemeIndex() {
  if (!builtinThemeIndex) {
    builtinThemeIndex = buildThemeIndex(SONGS);
  }
  return builtinThemeIndex;
}

export function getSongsByTheme(theme: string): Song[] {
  return getBuiltinThemeIndex().getSongsByTheme(theme);
}

export function songsBySection(sectionId: string): Song[] {
  return SONGS.filter((s) => s.sectionId === sectionId);
}

export function songsAlphabetical(): Song[] {
  return [...SONGS].sort((a, b) => a.title.localeCompare(b.title, "it"));
}
`;

  const root = path.join(import.meta.dirname ?? __dirname, "..");
  const importedPath = path.join(root, "src/songs/imported.ts");
  const indexPath = path.join(root, "src/songs/index.ts");
  const reportPath = path.join(root, "scripts/remove-kyrie-title-report.json");

  fs.writeFileSync(
    importedPath,
    importedHeader + imported.map(serializeSong).join("\n") + "\n];\n",
    "utf8",
  );

  fs.writeFileSync(
    indexPath,
    indexHeader + originals.map(serializeSong).join("\n") + "\n" + indexFooter,
    "utf8",
  );

  const report = {
    appliedAt: new Date().toISOString(),
    initialCount,
    removedCount: matches.length,
    finalCount: kept.length,
    removed: matches,
    edgeCases: {
      subtitleOnlyMatches: matches.filter((m) => m.matchField === "subtitle"),
      lyricsOnlyExcluded: "Songs with Kyrie only in line text were not matched",
    },
  };

  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");

  console.log(`\nRimossi: ${matches.length}`);
  console.log(`Canti: ${initialCount} → ${kept.length}`);
  console.log(`Scritto: ${indexPath}`);
  console.log(`Scritto: ${importedPath}`);
  console.log(`Report: ${reportPath}`);
}

main();
