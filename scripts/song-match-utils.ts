/**
 * Lyrics/title matching helpers (no catalog import).
 */
import { createHash } from "crypto";
import type { Song, SongLine } from "../src/types.ts";

export function normalizeTitle(title: string): string {
  return title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[''`´']/g, "'")
    .replace(/[^\w\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeLyricsContent(text: string): string {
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

export function songLyricsBody(song: { lines: SongLine[] }): string {
  return song.lines
    .filter((ln) => ln.type === "lyrics")
    .map((ln) => normalizeLyricsContent(ln.text))
    .filter(Boolean)
    .join(" ");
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

export function lyricsSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const dist = levenshtein(a, b);
  return 1 - dist / Math.max(a.length, b.length);
}

export function lyricsBodyHash(song: { lines: SongLine[] }): string {
  const body = songLyricsBody(song);
  if (body.length < 40) return "";
  return createHash("sha256").update(body).digest("hex").slice(0, 16);
}

export function titleSimilarity(a: string, b: string): number {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  return lyricsSimilarity(na, nb);
}

export const LITURGICAL_TITLE_RE =
  /\b(santo|alleluia|gloria|kyrie|agnus|sanctus)\b/i;

export const MANUAL_REVIEW_SECTIONS = new Set([
  "A",
  "B",
  "D",
  "E",
  "F",
  "G",
  "H",
  "L",
]);

export function needsManualReview(
  catalogSong: Song,
  loretoTitle: string,
): boolean {
  if (MANUAL_REVIEW_SECTIONS.has(catalogSong.sectionId)) return true;
  if (LITURGICAL_TITLE_RE.test(catalogSong.title)) return true;
  if (LITURGICAL_TITLE_RE.test(loretoTitle)) return true;
  return false;
}

/** Loreto PDF: ultimi due canti Strappazzon senza accordi — non importare. */
export const LORETO_SKIP_NUMBERS = new Set([118, 119]);

export function shouldSkipLoretoImport(loreto: LoretoParsedSong): string | null {
  if (LORETO_SKIP_NUMBERS.has(loreto.number)) {
    return "senza accordi (Strappazzon, escluso su richiesta)";
  }
  return null;
}

export type LoretoParsedSong = {
  number: number;
  title: string;
  subtitle?: string;
  lines: SongLine[];
  sectionId: string;
  audioUrl?: string;
  scoreUrl?: string;
  pages?: number[];
};

export function loretoToSong(
  parsed: LoretoParsedSong,
  id: string,
  code: string,
): Song {
  return {
    id,
    code,
    title: parsed.title,
    subtitle: parsed.subtitle,
    sectionId: parsed.sectionId,
    lines: parsed.lines,
    audioUrl: parsed.audioUrl,
    scoreUrl: parsed.scoreUrl,
  };
}

export function findCatalogMatch(
  loreto: LoretoParsedSong,
  catalog: Song[],
): { song: Song; lyricsSim: number; titleSim: number } | null {
  const loretoBody = songLyricsBody(loreto);
  const loretoHash = lyricsBodyHash(loreto);
  let best: { song: Song; lyricsSim: number; titleSim: number } | null = null;

  for (const c of catalog) {
    const body = songLyricsBody(c);
    const hash = lyricsBodyHash(c);
    const lsim = lyricsSimilarity(loretoBody, body);
    const tsim = titleSimilarity(loreto.title, c.title);
    const hashMatch =
      loretoHash.length >= 16 && hash === loretoHash && loretoHash.length > 0;
    const match =
      lsim >= 0.88 ||
      hashMatch ||
      (lsim >= 0.82 && tsim >= 0.85) ||
      (tsim >= 0.92 && lsim >= 0.72) ||
      (tsim >= 1 && lsim >= 0.65 && loretoBody.length >= 40);
    if (!match) continue;
    const score = lsim * 0.85 + tsim * 0.15;
    if (!best || score > best.lyricsSim * 0.85 + best.titleSim * 0.15) {
      best = { song: c, lyricsSim: lsim, titleSim: tsim };
    }
  }
  return best;
}
