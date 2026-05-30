/**
 * Scan doppioni per testo (esclude formulari liturgici fissi).
 * Run: npx tsx scripts/scan-duplicate-lyrics.ts
 */
import { createHash } from "crypto";
import { writeFileSync } from "fs";
import { join } from "path";
import { SONGS } from "../src/songs/index";
import type { Song } from "../src/types";
import { isLiturgicalExempt } from "./plan-duplicate-cleanup";

function normalizeLyricsContent(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[''`´']/g, "'")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[^\w\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function songLyricsBody(song: Song): string {
  return song.lines
    .filter((ln) => ln.type === "lyrics")
    .map((ln) => normalizeLyricsContent(ln.text))
    .filter(Boolean)
    .join(" ");
}

/** Solo strofe italiane: taglia testo inglese comune negli import. */
function italianCore(body: string): string {
  const cutMarkers = [
    " on eagle s wings ",
    " you who dwell ",
    " bear you on the breath ",
    " and he will raise you up ",
  ];
  let core = ` ${body} `;
  for (const m of cutMarkers) {
    const i = core.indexOf(m);
    if (i >= 0) core = core.slice(0, i);
  }
  return core.trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

function containsMost(shorter: string, longer: string): boolean {
  if (shorter.length < 120 || longer.length <= shorter.length) return false;
  if (longer.includes(shorter)) return true;
  return similarity(shorter, longer.slice(0, shorter.length + 60)) >= 0.93;
}

type DupGroup = {
  kind: "exact" | "near" | "same_title" | "subset";
  similarity: number;
  songs: { code: string; id: string; title: string; subtitle?: string; chars: number }[];
};

const entries = SONGS.filter((s) => !isLiturgicalExempt(s)).map((s) => {
  const body = songLyricsBody(s);
  const core = italianCore(body);
  return { song: s, body, core };
});

const groups: DupGroup[] = [];
const usedPairs = new Set<string>();

function pairKey(a: string, b: string) {
  return [a, b].sort().join("|");
}

// Stesso titolo normalizzato
const byTitle = new Map<string, typeof entries>();
for (const e of entries) {
  const t = e.song.title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!byTitle.has(t)) byTitle.set(t, []);
  byTitle.get(t)!.push(e);
}
for (const list of byTitle.values()) {
  if (list.length < 2) continue;
  groups.push({
    kind: "same_title",
    similarity: 1,
    songs: list.map(({ song, core }) => ({
      code: song.code,
      id: song.id,
      title: song.title,
      subtitle: song.subtitle,
      chars: core.length,
    })),
  });
}

// Hash esatto testo completo
const byHash = new Map<string, typeof entries>();
for (const e of entries) {
  if (e.body.length < 40) continue;
  const h = createHash("sha256").update(e.body).digest("hex");
  if (!byHash.has(h)) byHash.set(h, []);
  byHash.get(h)!.push(e);
}
for (const list of byHash.values()) {
  if (list.length < 2) continue;
  const ids = list.map((x) => x.song.id).sort().join("|");
  if (usedPairs.has(ids)) continue;
  usedPairs.add(ids);
  groups.push({
    kind: "exact",
    similarity: 1,
    songs: list.map(({ song, body }) => ({
      code: song.code,
      id: song.id,
      title: song.title,
      subtitle: song.subtitle,
      chars: body.length,
    })),
  });
}

// Bucket per prefisso core italiano → near / subset
const byPrefix = new Map<string, typeof entries>();
for (const e of entries) {
  if (e.core.length < 80) continue;
  const key = e.core.slice(0, 72);
  if (!byPrefix.has(key)) byPrefix.set(key, []);
  byPrefix.get(key)!.push(e);
}

for (const bucket of byPrefix.values()) {
  if (bucket.length < 2) continue;
  bucket.sort((a, b) => a.core.length - b.core.length);

  for (let i = 0; i < bucket.length; i++) {
    for (let j = i + 1; j < bucket.length; j++) {
      const a = bucket[i];
      const b = bucket[j];
      const pk = pairKey(a.song.id, b.song.id);
      if (usedPairs.has(pk)) continue;

      const sim = similarity(a.core, b.core);
      let kind: DupGroup["kind"] | null = null;
      if (sim >= 0.97) kind = "near";
      else if (containsMost(a.core, b.core) || containsMost(b.core, a.core)) kind = "subset";
      if (!kind) continue;

      usedPairs.add(pk);
      groups.push({
        kind,
        similarity: Math.round(sim * 1000) / 1000,
        songs: [a, b].map(({ song, core }) => ({
          code: song.code,
          id: song.id,
          title: song.title,
          subtitle: song.subtitle,
          chars: core.length,
        })),
      });
    }
  }
}

// Second pass: near duplicates with shared opening phrase (4+ words)
const byOpening = new Map<string, typeof entries>();
for (const e of entries) {
  if (e.core.length < 100) continue;
  const open = e.core.split(" ").slice(0, 8).join(" ");
  if (!byOpening.has(open)) byOpening.set(open, []);
  byOpening.get(open)!.push(e);
}
for (const bucket of byOpening.values()) {
  if (bucket.length < 2) continue;
  for (let i = 0; i < bucket.length; i++) {
    for (let j = i + 1; j < bucket.length; j++) {
      const a = bucket[i];
      const b = bucket[j];
      const pk = pairKey(a.song.id, b.song.id);
      if (usedPairs.has(pk)) continue;
      const sim = similarity(a.core, b.core);
      if (sim < 0.88) continue;
      usedPairs.add(pk);
      groups.push({
        kind: "near",
        similarity: Math.round(sim * 1000) / 1000,
        songs: [a, b].map(({ song, core }) => ({
          code: song.code,
          id: song.id,
          title: song.title,
          subtitle: song.subtitle,
          chars: core.length,
        })),
      });
    }
  }
}

groups.sort((a, b) => b.songs.length - a.songs.length || b.similarity - a.similarity);

const out = {
  generatedAt: new Date().toISOString(),
  totalSongs: SONGS.length,
  nonLiturgical: entries.length,
  duplicateGroups: groups.length,
  songsInGroups: new Set(groups.flatMap((g) => g.songs.map((s) => s.id))).size,
  groups,
};

const outPath = join(import.meta.dirname ?? __dirname, "scan-duplicate-lyrics.json");
writeFileSync(outPath, JSON.stringify(out, null, 2), "utf8");

console.log(`=== Doppioni per testo (${out.duplicateGroups} gruppi, ${out.songsInGroups} canti coinvolti) ===\n`);
for (const g of groups.slice(0, 40)) {
  console.log(`[${g.kind}] sim=${g.similarity}`);
  for (const s of g.songs) {
    console.log(`  ${s.code}  ${s.title}${s.subtitle ? ` (${s.subtitle})` : ""}  [${s.chars} char]`);
  }
  console.log("");
}
if (groups.length > 40) console.log(`... +${groups.length - 40} gruppi (vedi ${outPath})`);
