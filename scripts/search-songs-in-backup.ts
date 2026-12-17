/**
 * Search lyric/title phrases in backup-2026-06-02 and catalogo-sl.ts.
 * Writes markdown report to Desktop (and scripts backup copy).
 *
 * Run:
 *   npx tsx scripts/search-songs-in-backup.ts
 *   npx tsx scripts/search-songs-in-backup.ts "altro testo" "seconda query"
 *   npx tsx scripts/search-songs-in-backup.ts --out-only scripts/ricerca-canti-vecchio-catalogo.md
 */
import { writeFileSync } from "fs";
import { join } from "path";
import type { Song } from "../src/types";
import { SONGS as BACKUP_BUILTIN } from "../src/songs/backup-2026-06-02/index";
import { IMPORTED_SONGS } from "../src/songs/backup-2026-06-02/imported";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl";
import {
  normalizeLyricsContent,
  normalizeTitle,
  songLyricsBody,
  lyricsSimilarity,
  titleSimilarity,
} from "./song-match-utils";

const DEFAULT_QUERIES = [
  "camminiamo sulla strada",
  "che gioia ci hai dato",
  "con il mio canto dolce signore",
  "dove due o tre",
  "e la mia strada che porta a te",
  "Evenu shalom",
  "Guardaci Tu Signore siamo tuoi",
  "Ma Il vostro posto é là",
  "madonna nera",
  "madre io vorrei",
  "quanto amore chiede questa lunga attesa",
  "segni nuovi oggi nascono già",
  "stasera sono a mani vuote o Dio",
];

const DESKTOP_REPORT = "C:\\Users\\picco\\Desktop\\ricerca-canti-vecchio-catalogo.md";
const SCRIPTS_REPORT = join(import.meta.dirname ?? __dirname, "ricerca-canti-vecchio-catalogo.md");

const BACKUP_SONGS: Song[] = [...BACKUP_BUILTIN, ...IMPORTED_SONGS];

function normQuery(q: string): string {
  return normalizeLyricsContent(q);
}

function songSearchBlob(song: Song): string {
  return `${normalizeTitle(song.title)} ${song.subtitle ? normalizeTitle(song.subtitle) : ""} ${songLyricsBody(song)}`;
}

type Hit = { song: Song; kind: "title" | "lyrics" | "both"; sim: number };

function findHits(corpus: Song[], query: string, minSim = 0.22): Hit[] {
  const nq = normQuery(query);
  const words = nq.split(" ").filter((w) => w.length >= 3);
  const hits: Hit[] = [];

  for (const song of corpus) {
    const blob = songSearchBlob(song);
    const titleNorm = normalizeTitle(song.title);
    const inTitle =
      titleNorm.includes(nq) ||
      (words.length >= 2 && words.every((w) => titleNorm.includes(w)));
    const inLyrics = blob.includes(nq) || (words.length >= 4 && words.every((w) => blob.includes(w)));
    if (!inTitle && !inLyrics) {
      const body = songLyricsBody(song);
      const sim = Math.max(lyricsSimilarity(body, nq), titleSimilarity(song.title, query));
      if (sim < minSim) continue;
      hits.push({ song, kind: "lyrics", sim });
      continue;
    }
    const body = songLyricsBody(song);
    const sim = Math.max(lyricsSimilarity(body, nq), titleSimilarity(song.title, query));
    hits.push({
      song,
      kind: inTitle && inLyrics ? "both" : inTitle ? "title" : "lyrics",
      sim,
    });
  }

  hits.sort((a, b) => b.sim - a.sim);
  const seen = new Set<string>();
  return hits.filter((h) => {
    if (seen.has(h.song.id)) return false;
    seen.add(h.song.id);
    return true;
  });
}

function statusLabel(backup: Hit[], current: Hit[]): string {
  const b = backup.length > 0;
  const c = current.length > 0;
  if (b && c) return "FOUND";
  if (b && !c) return "FOUND (backup only)";
  if (!b && c) return "FOUND (current only)";
  if (!b && !c) return "NOT FOUND";
  return "PARTIAL";
}

function excerptLine(song: Song, query: string): string {
  const nq = normQuery(query);
  for (const ln of song.lines) {
    if (ln.type !== "lyrics") continue;
    const t = normalizeLyricsContent(ln.text);
    if (t.includes(nq) || nq.split(" ").filter((w) => w.length >= 4).some((w) => t.includes(w))) {
      return ln.text.trim().slice(0, 120);
    }
  }
  return "—";
}

function buildReport(queries: string[]): string {
  const date = new Date().toLocaleDateString("it-IT", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const lines: string[] = [
    "# Ricerca canti nel vecchio catalogo (backup 2026-06-02)",
    "",
    "**Progetto:** `C:\\Users\\picco\\canzoniere-act`  ",
    `**Data ricerca:** ${date}  `,
    "**Metodo:** `scripts/search-songs-in-backup.ts` + `song-match-utils.ts` (titolo e testi normalizzati).",
    "",
    "## Fonti",
    "",
    "| Priorità | Percorso | Canti |",
    "|----------|----------|-------|",
    `| 1 | backup-2026-06-02 (index + imported) | ${BACKUP_SONGS.length} |`,
    `| 2 | catalogo-sl.ts | ${CATALOGO_SL_SONGS.length} |`,
    "",
    "## Riepilogo",
    "",
    "| # | Query | Backup | Catalogo attuale |",
    "|---|--------|--------|------------------|",
  ];

  const details: string[] = [];

  queries.forEach((query, i) => {
    const backupHits = findHits(BACKUP_SONGS, query);
    const currentHits = findHits(CATALOGO_SL_SONGS, query);
    const backupStatus =
      backupHits.length === 0
        ? "NOT FOUND"
        : backupHits[0].kind === "title" || backupHits[0].sim >= 0.5
          ? "FOUND"
          : "PARTIAL";
    const currentStatus =
      currentHits.length === 0
        ? "NOT FOUND"
        : currentHits[0].kind === "title" || currentHits[0].sim >= 0.5
          ? "FOUND"
          : "PARTIAL";
    lines.push(
      `| ${i + 1} | ${query} | **${backupStatus}** (${backupHits.length}) | **${currentStatus}** (${currentHits.length}) |`,
    );

    details.push(`### ${i + 1}. ${query}`, "");
    details.push(`- **Backup:** ${statusLabel(backupHits, [])}`);
    for (const h of backupHits.slice(0, 5)) {
      details.push(
        `  - \`${h.song.id}\` · **${h.song.code}** · ${h.song.title}${h.song.subtitle ? ` (${h.song.subtitle})` : ""} · sim ${(h.sim * 100).toFixed(0)}%`,
      );
      const ex = excerptLine(h.song, query);
      if (ex !== "—") details.push(`    - «${ex}»`);
    }
    details.push(`- **Catalogo attuale:** ${statusLabel([], currentHits)}`);
    for (const h of currentHits.slice(0, 5)) {
      details.push(
        `  - \`${h.song.id}\` · **${h.song.code}** · ${h.song.title}${h.song.subtitle ? ` (${h.song.subtitle})` : ""} · sim ${(h.sim * 100).toFixed(0)}%`,
      );
      const ex = excerptLine(h.song, query);
      if (ex !== "—") details.push(`    - «${ex}»`);
    }
    details.push("");
  });

  lines.push("", "## Dettaglio", "", ...details);
  lines.push("---", "", "*Report generato da search-songs-in-backup.ts; nessuna modifica al catalogo.*");
  return lines.join("\n");
}

function main() {
  const args = process.argv.slice(2);
  let queries = DEFAULT_QUERIES;
  const outPaths: string[] = [DESKTOP_REPORT, SCRIPTS_REPORT];

  if (args[0] === "--out-only" && args[1]) {
    outPaths.length = 0;
    outPaths.push(args[1]);
    queries = args.slice(2).length ? args.slice(2) : DEFAULT_QUERIES;
  } else if (args.length && args[0] !== "--regenerate") {
    queries = args;
  }

  const report = buildReport(queries);
  for (const p of outPaths) {
    writeFileSync(p, report, "utf8");
    console.log(`Wrote ${p} (${report.length} bytes)`);
  }
}

main();
