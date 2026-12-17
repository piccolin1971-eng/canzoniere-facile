/**
 * Applica decisioni manuali revisione Loreto (utente).
 * Run: npx tsx scripts/apply-loreto-manual-decisions.ts
 */
import * as fs from "fs";
import * as path from "path";
import type { Song, SongLine } from "../src/types.ts";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl.ts";
import { loretoToSong, type LoretoParsedSong } from "./song-match-utils.ts";

const ROOT = path.join(import.meta.dirname ?? __dirname, "..");
const PARSED_JSON = path.join(import.meta.dirname ?? __dirname, "loreto-parsed.json");
const CATALOG_PATH = path.join(ROOT, "src/songs/catalogo-sl.ts");
const REPORT_JSON = path.join(import.meta.dirname ?? __dirname, "apply-loreto-manual-decisions-report.json");

/** Santo Loreto già presenti come voci LR (numero PDF). */
const LORETO_SANTO_ALREADY = new Set([70, 76, 77]);

/** Santo da aggiungere come nuove voci (tieni tutti + catalogo esistente). */
const LORETO_SANTO_ADD = [67, 68, 69, 71, 72, 73, 74, 75];

const REPLACE_WITH_LORETO: Record<string, number> = {
  "wish-pace-sia-pace-a-voi-gen-v-gen-r": 55,
  "longarone-pane-del-cielo": 57,
};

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
  return `${title} ${subtitle ?? ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

function nextLrCode(catalog: Song[]): number {
  let max = 0;
  for (const s of catalog) {
    const m = s.code.match(/^LR(\d+)$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return max + 1;
}

function replaceWithLoreto(
  catalog: Song[],
  catalogId: string,
  loreto: LoretoParsedSong,
): void {
  const idx = catalog.findIndex((s) => s.id === catalogId);
  if (idx < 0) throw new Error(`Catalog entry not found: ${catalogId}`);
  const prev = catalog[idx];
  const merged = loretoToSong(loreto, prev.id, prev.code);
  merged.sectionId = prev.sectionId;
  merged.themes = prev.themes;
  if (prev.isCustom) merged.isCustom = true;
  catalog[idx] = merged;
}

function addLoretoSong(
  catalog: Song[],
  usedIds: Set<string>,
  loreto: LoretoParsedSong,
  lrSeq: { n: number },
): string {
  let baseId = `loreto-${slugify(loreto.title, loreto.subtitle)}`;
  let id = baseId;
  let suffix = 2;
  while (usedIds.has(id)) id = `${baseId}-${suffix++}`;
  usedIds.add(id);
  const code = `LR${String(lrSeq.n++).padStart(3, "0")}`;
  catalog.push(loretoToSong(loreto, id, code));
  return id;
}

function main() {
  const parsed = JSON.parse(fs.readFileSync(PARSED_JSON, "utf8")) as {
    songs: LoretoParsedSong[];
  };
  const byNum = new Map(parsed.songs.map((s) => [s.number, s]));
  const catalog: Song[] = JSON.parse(JSON.stringify(CATALOGO_SL_SONGS)) as Song[];
  const usedIds = new Set(catalog.map((s) => s.id));
  const lrSeq = { n: nextLrCode(catalog) };

  const report = {
    replaced: [] as Record<string, unknown>[],
    santoAdded: [] as Record<string, unknown>[],
    santoSkipped: [] as Record<string, unknown>[],
    catalogBefore: catalog.length,
    catalogAfter: 0,
  };

  for (const [catalogId, loretoNum] of Object.entries(REPLACE_WITH_LORETO)) {
    const loreto = byNum.get(loretoNum);
    if (!loreto) throw new Error(`Loreto #${loretoNum} not found`);
    replaceWithLoreto(catalog, catalogId, loreto);
    report.replaced.push({
      catalogId,
      loretoNumber: loretoNum,
      title: loreto.title,
      audioUrl: loreto.audioUrl,
      scoreUrl: loreto.scoreUrl,
    });
  }

  for (const num of LORETO_SANTO_ADD) {
    if (LORETO_SANTO_ALREADY.has(num)) {
      report.santoSkipped.push({ loretoNumber: num, reason: "already_in_catalog" });
      continue;
    }
    const loreto = byNum.get(num);
    if (!loreto) {
      report.santoSkipped.push({ loretoNumber: num, reason: "not_in_parsed" });
      continue;
    }
    const id = addLoretoSong(catalog, usedIds, loreto, lrSeq);
    report.santoAdded.push({
      id,
      loretoNumber: num,
      title: loreto.title,
      subtitle: loreto.subtitle,
      audioUrl: loreto.audioUrl,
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

  fs.writeFileSync(CATALOG_PATH, `${header}${catalog.map(serializeSong).join("\n")}\n];\n`, "utf8");
  fs.writeFileSync(REPORT_JSON, JSON.stringify(report, null, 2), "utf8");

  console.log("=== Decisioni manuali Loreto ===");
  console.log(`Sostituiti con Loreto: ${report.replaced.length}`);
  console.log(`Santo aggiunti (Loreto): ${report.santoAdded.length}`);
  console.log(`Catalogo: ${report.catalogBefore} → ${report.catalogAfter}`);
}

main();
