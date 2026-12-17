/**
 * Merge Loreto parsed songs into catalogo-sl.ts (prefer Loreto for duplicates with URLs).
 * Run: npx tsx scripts/import-loreto-merge.ts
 */
import * as fs from "fs";
import * as path from "path";
import type { Song, SongLine } from "../src/types.ts";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl.ts";
import {
  findCatalogMatch,
  loretoToSong,
  needsManualReview,
  shouldSkipLoretoImport,
  type LoretoParsedSong,
} from "./song-match-utils.ts";

const ROOT = path.join(import.meta.dirname ?? __dirname, "..");
const PARSED_JSON = path.join(import.meta.dirname ?? __dirname, "loreto-parsed.json");
const REPORT_JSON = path.join(import.meta.dirname ?? __dirname, "import-loreto-merge-report.json");
const CATALOG_PATH = path.join(ROOT, "src/songs/catalogo-sl.ts");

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
  if (song.audioUrl) lines.push(`    audioUrl: "${escapeTs(song.audioUrl)}",`);
  if (song.scoreUrl) lines.push(`    scoreUrl: "${escapeTs(song.scoreUrl)}",`);
  lines.push("    lines: [");
  for (const ln of song.lines) lines.push(lineFn(ln));
  lines.push("    ],");
  lines.push("  },");
  return lines.join("\n");
}

function slugify(title: string, subtitle?: string): string {
  const base = `${title} ${subtitle ?? ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return base || "canto";
}

function main() {
  if (!fs.existsSync(PARSED_JSON)) {
    console.error("Missing loreto-parsed.json — run parse-loreto-pdf.mjs first");
    process.exit(1);
  }

  const parsed = JSON.parse(fs.readFileSync(PARSED_JSON, "utf8")) as {
    songs: LoretoParsedSong[];
  };
  const loretoSongs = parsed.songs;
  const catalog: Song[] = JSON.parse(JSON.stringify(CATALOGO_SL_SONGS)) as Song[];
  const usedIds = new Set(catalog.map((s) => s.id));
  let lrSeq = 1;

  const report = {
    loretoCount: loretoSongs.length,
    catalogBefore: catalog.length,
    autoMerged: [] as Record<string, unknown>[],
    manualReview: [] as Record<string, unknown>[],
    loretoOnlyAdded: [] as Record<string, unknown>[],
    skipped: [] as Record<string, unknown>[],
    unmatchedLoreto: [] as Record<string, unknown>[],
    catalogAfter: 0,
  };

  for (const loreto of loretoSongs) {
    const skipReason = shouldSkipLoretoImport(loreto);
    if (skipReason) {
      report.skipped.push({
        loretoNumber: loreto.number,
        title: loreto.title,
        subtitle: loreto.subtitle,
        reason: skipReason,
      });
      continue;
    }

    const match = findCatalogMatch(loreto, catalog);

    if (match) {
      const { song: cat, lyricsSim, titleSim } = match;
      const merged = loretoToSong(loreto, cat.id, cat.code);
      merged.themes = cat.themes;
      if (cat.isCustom) merged.isCustom = true;

      const entry = {
        loretoNumber: loreto.number,
        catalogId: cat.id,
        catalogCode: cat.code,
        catalogTitle: cat.title,
        loretoTitle: loreto.title,
        lyricsSimilarity: Math.round(lyricsSim * 1000) / 1000,
        titleSimilarity: Math.round(titleSim * 1000) / 1000,
        audioUrl: loreto.audioUrl,
        scoreUrl: loreto.scoreUrl,
        sectionId: cat.sectionId,
      };

      if (needsManualReview(cat, loreto.title)) {
        report.manualReview.push({ ...entry, action: "pending_review" });
        continue;
      }

      const idx = catalog.findIndex((s) => s.id === cat.id);
      if (idx >= 0) catalog[idx] = merged;
      report.autoMerged.push({ ...entry, action: "replaced_with_loreto" });
      continue;
    }

    let baseId = `loreto-${slugify(loreto.title, loreto.subtitle)}`;
    let id = baseId;
    let n = 2;
    while (usedIds.has(id)) id = `${baseId}-${n++}`;
    usedIds.add(id);
    const code = `LR${String(lrSeq++).padStart(3, "0")}`;
    const song = loretoToSong(loreto, id, code);
    catalog.push(song);
    report.loretoOnlyAdded.push({
      id,
      code,
      loretoNumber: loreto.number,
      title: loreto.title,
      audioUrl: loreto.audioUrl,
      scoreUrl: loreto.scoreUrl,
    });
  }

  report.catalogAfter = catalog.length;

  const header = `import { Song, SongLine } from "../types";

/** Catalogo sperimentale: Longarone + Seminario + Atteso + wishlist + Loreto (${catalog.length} canti). */
const c = (text: string): SongLine => ({ type: "chords", text });
const l = (text: string): SongLine => ({ type: "lyrics", text });
const n = (text: string): SongLine => ({ type: "note", text });

export const CATALOGO_SL_SONGS: Song[] = [
`;

  const body = catalog.map(serializeSong).join("\n");
  fs.writeFileSync(CATALOG_PATH, `${header}${body}\n];\n`, "utf8");
  fs.writeFileSync(REPORT_JSON, JSON.stringify(report, null, 2), "utf8");

  console.log("=== Import Loreto merge ===");
  console.log(`Loreto songs: ${loretoSongs.length}`);
  console.log(`Auto-merged (replaced): ${report.autoMerged.length}`);
  console.log(`Manual review (not merged): ${report.manualReview.length}`);
  console.log(`Loreto-only added: ${report.loretoOnlyAdded.length}`);
  console.log(`Skipped: ${report.skipped.length}`);
  console.log(`Catalog: ${report.catalogBefore} → ${report.catalogAfter}`);
  console.log(`Report: ${REPORT_JSON}`);
  console.log(`Catalog: ${CATALOG_PATH}`);
}

main();
