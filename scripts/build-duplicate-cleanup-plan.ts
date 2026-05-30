/**
 * Genera plan-duplicate-cleanup.json dai gruppi dello scan (stessa logica dell'Excel revisione).
 * Run: npx tsx scripts/build-duplicate-cleanup-plan.ts
 */
import { writeFileSync, readFileSync } from "fs";
import { join } from "path";
import { SONGS } from "../src/songs/index";
import type { Song } from "../src/types";

type ScanGroup = {
  kind: string;
  similarity: number;
  songs: { code: string; id: string; title: string; subtitle?: string; chars: number }[];
};

function scoreKeeper(song: Song): number {
  let score = song.lines.length;
  if (song.subtitle) score += 5;
  if (!/^(longarone|seminario|frate-jacopa|atteso)-/.test(song.id)) score += 20;
  if (song.code && !/^L[GSM]|^FJ/.test(song.code)) score += 10;
  return score;
}

function unionFind(ids: string[], pairs: [string, string][]) {
  const parent = new Map<string, string>();
  for (const id of ids) parent.set(id, id);
  function find(x: string): string {
    let p = parent.get(x)!;
    while (p !== parent.get(p)) p = parent.get(p)!;
    let cur = x;
    while (cur !== p) {
      const next = parent.get(cur)!;
      parent.set(cur, p);
      cur = next;
    }
    return p;
  }
  function unite(a: string, b: string) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  }
  for (const [a, b] of pairs) unite(a, b);
  const clusters = new Map<string, string[]>();
  for (const id of ids) {
    const r = find(id);
    if (!clusters.has(r)) clusters.set(r, []);
    clusters.get(r)!.push(id);
  }
  return [...clusters.values()].filter((c) => c.length > 1);
}

const scanPath = join(import.meta.dirname ?? __dirname, "scan-duplicate-lyrics.json");
const scan = JSON.parse(readFileSync(scanPath, "utf8")) as { groups: ScanGroup[] };

const pairs: [string, string][] = [];
for (const g of scan.groups) {
  for (let i = 1; i < g.songs.length; i += 1) pairs.push([g.songs[0].id, g.songs[i].id]);
}
pairs.push(["m-joncas-rns-su-ali-d-aquila-in-fa7", "su-ali-d-aquila-m-joncas-in-re7"]);

const allIds = new Set<string>();
for (const g of scan.groups) for (const s of g.songs) allIds.add(s.id);
allIds.add("m-joncas-rns-su-ali-d-aquila-in-fa7");

const clusters = unionFind([...allIds], pairs);
const groups: {
  reason: string;
  keep: { id: string; code: string; title: string; subtitle?: string; lines: number };
  remove: { id: string; code: string; title: string; subtitle?: string; lines: number }[];
  preview: string;
  skippedLiturgical: boolean;
}[] = [];
const hideIds = new Set<string>();

for (const cluster of clusters) {
  const songs = cluster.map((id) => SONGS.find((s) => s.id === id)).filter(Boolean) as Song[];
  if (songs.length < 2) continue;
  const keeper = [...songs].sort((a, b) => scoreKeeper(b) - scoreKeeper(a))[0];
  const toRemove = songs.filter((s) => s.id !== keeper.id);
  for (const s of toRemove) hideIds.add(s.id);
  groups.push({
    reason: "duplicate_review",
    keep: {
      id: keeper.id,
      code: keeper.code,
      title: keeper.title,
      subtitle: keeper.subtitle,
      lines: keeper.lines.length,
    },
    remove: toRemove.map((s) => ({
      id: s.id,
      code: s.code,
      title: s.title,
      subtitle: s.subtitle,
      lines: s.lines.length,
    })),
    preview: keeper.title,
    skippedLiturgical: false,
  });
}

const plan = {
  generatedAt: new Date().toISOString(),
  totalSongs: SONGS.length,
  groupsToClean: groups.length,
  songsToHide: hideIds.size,
  groups,
  hideIds: [...hideIds].sort(),
};

const outPath = join(import.meta.dirname ?? __dirname, "plan-duplicate-cleanup.json");
writeFileSync(outPath, JSON.stringify(plan, null, 2), "utf8");
console.log(`Piano: ${groups.length} gruppi, ${hideIds.size} canti da rimuovere → ${outPath}`);
for (const g of groups) {
  console.log(`  KEEP ${g.keep.code} "${g.keep.title}" → rimuovi ${g.remove.map((r) => r.code).join(", ")}`);
}
