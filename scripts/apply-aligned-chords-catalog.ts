/**
 * Applica a tutto il catalogo SL:
 * - alignedChords: true (dove ci sono accordi)
 * - ripetizione progressione sulla strofa/ritornello di riferimento
 * - riga vuota tra strofe e ritornello
 *
 * Run: npx tsx scripts/apply-aligned-chords-catalog.ts
 */
import { writeFileSync } from "fs";
import { join } from "path";
import type { Song, SongLine } from "../src/types";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl";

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
  if (song.alignedChords) lines.push(`    alignedChords: true,`);
  if (song.audioUrl) lines.push(`    audioUrl: "${escapeTs(song.audioUrl)}",`);
  if (song.scoreUrl) lines.push(`    scoreUrl: "${escapeTs(song.scoreUrl)}",`);
  if (song.themes?.length) {
    lines.push(`    themes: [${song.themes.map((t) => `"${escapeTs(t)}"`).join(", ")}],`);
  }
  lines.push("    lines: [");
  for (const ln of song.lines) lines.push(lineFn(ln));
  lines.push("    ],");
  lines.push("  },");
  return lines.join("\n");
}

function isSpacerLine(ln: SongLine): boolean {
  return ln.type === "lyrics" && ln.text.trim() === "";
}

function isRitNote(text: string): boolean {
  const t = text.trim();
  return /\[?\s*RIT(?:ORNELLO)?[\s.:]/i.test(t) || /^RIT\.\s/i.test(t);
}

function isIntroNote(text: string): boolean {
  return /\[?\s*INTR(?:O)?[\s.:]/i.test(text);
}

function isStructuralLine(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (/^\d+\.\s/.test(t)) return true;
  if (t.length < 80 && t === t.toUpperCase() && /[A-ZÀÈÉÌÒÙ]{5,}/.test(t) && !/\d/.test(t)) return true;
  return false;
}

function collectPattern(
  lines: SongLine[],
  start: number,
  stopOnRit: boolean,
): { pattern: string[]; end: number } {
  const pattern: string[] = [];
  let orphanRun = 0;
  let i = start;
  for (; i < lines.length; i++) {
    const ln = lines[i];
    if (ln.type === "note") {
      if (stopOnRit && isRitNote(ln.text)) break;
      if (!stopOnRit && isRitNote(ln.text)) break;
      orphanRun = 0;
      continue;
    }
    if (isSpacerLine(ln)) break;
    if (ln.type === "chords") {
      let j = i;
      let chord = ln.text;
      while (lines[j + 1]?.type === "chords") {
        j++;
        chord = `${chord}  ${lines[j].text}`;
      }
      if (lines[j + 1]?.type === "lyrics") {
        pattern.push(chord);
        orphanRun = 0;
        i = j + 1;
        continue;
      }
      continue;
    }
    if (ln.type === "lyrics" && ln.text.trim()) {
      if (isStructuralLine(ln.text)) {
        orphanRun = 0;
        continue;
      }
      orphanRun++;
      if (orphanRun >= 2) break;
    }
  }
  return { pattern, end: i };
}

function extractVersePattern(lines: SongLine[]): string[] {
  return collectPattern(lines, 0, true).pattern;
}

function extractRefrainPattern(lines: SongLine[]): string[] {
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].type === "note" && isRitNote(lines[i].text)) {
      return collectPattern(lines, i + 1, false).pattern;
    }
  }
  return [];
}

function mergeChordLines(lines: SongLine[], start: number): { chord: string; end: number } {
  let chord = lines[start].text;
  let end = start;
  while (lines[end + 1]?.type === "chords") {
    end++;
    chord = `${chord}  ${lines[end].text}`;
  }
  return { chord, end };
}

function isOrphanLyric(lines: SongLine[], i: number): boolean {
  const ln = lines[i];
  if (ln.type !== "lyrics" || isStructuralLine(ln.text) || !ln.text.trim()) return false;
  const prev = lines[i - 1];
  return !prev || prev.type !== "chords";
}

function nextIsOrphanLyric(lines: SongLine[], i: number): boolean {
  for (let j = i + 1; j < lines.length; j++) {
    const ln = lines[j];
    if (ln.type === "note" || isSpacerLine(ln)) return false;
    if (ln.type === "chords") return false;
    if (ln.type === "lyrics") return isOrphanLyric(lines, j);
  }
  return false;
}

function pickFillPattern(snap: string[]): string[] {
  if (snap.length > 10) return snap.slice(-10);
  if (snap.length > 6) return snap.slice(-6);
  return [...snap];
}

function dedupeSpacers(lines: SongLine[]): SongLine[] {
  const out: SongLine[] = [];
  for (const ln of lines) {
    if (isSpacerLine(ln) && out.length && isSpacerLine(out[out.length - 1])) continue;
    out.push(ln);
  }
  return out;
}

export type TransformStats = {
  id: string;
  filledLyrics: number;
  spacersAdded: number;
  aligned: boolean;
};

const SKIP_TRANSFORM_IDS = new Set(["longarone-tu-sei", "atteso-l-atteso"]);

export function transformSong(song: Song): { song: Song; stats: TransformStats } {
  const stats: TransformStats = {
    id: song.id,
    filledLyrics: 0,
    spacersAdded: 0,
    aligned: false,
  };

  const lines = song.lines;
  const hasChords = lines.some((l) => l.type === "chords");
  if (!hasChords) return { song, stats };
  if (SKIP_TRANSFORM_IDS.has(song.id)) {
    return { song: { ...song, alignedChords: true }, stats: { ...stats, aligned: true } };
  }

  const versePattern = extractVersePattern(lines);
  const refrainPattern = extractRefrainPattern(lines);

  const out: SongLine[] = [];
  let mode: "verse" | "refrain" = "verse";
  let blockPattern: string[] = [];
  let fillPattern: string[] = [];
  let patIdx = 0;
  let orphanRun = 0;
  let inFillRun = false;

  const pushSpacer = () => {
    if (out.length && !isSpacerLine(out[out.length - 1])) {
      out.push({ type: "lyrics", text: "" });
      stats.spacersAdded++;
    }
  };

  const activeFillPattern = (): string[] => {
    if (mode === "refrain" && refrainPattern.length) return refrainPattern;
    if (fillPattern.length) return fillPattern;
    return versePattern;
  };

  const resetBlock = () => {
    blockPattern = [];
    patIdx = 0;
    orphanRun = 0;
    inFillRun = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];

    if (isSpacerLine(ln)) {
      out.push(ln);
      resetBlock();
      fillPattern = [];
      continue;
    }

    if (ln.type === "note") {
      if (isRitNote(ln.text)) {
        pushSpacer();
        mode = "refrain";
        resetBlock();
        fillPattern = [];
      } else if (mode === "refrain" && !isIntroNote(ln.text)) {
        pushSpacer();
        mode = "verse";
        resetBlock();
        fillPattern = [];
      } else {
        resetBlock();
        fillPattern = [];
      }
      out.push(ln);
      continue;
    }

    if (ln.type === "chords") {
      const { chord, end } = mergeChordLines(lines, i);
      i = end;
      const next = lines[i + 1];
      if (next?.type === "lyrics" && next.text.trim() && !isStructuralLine(next.text)) {
        orphanRun = 0;
        if (inFillRun) {
          blockPattern = [chord];
          inFillRun = false;
        } else {
          blockPattern.push(chord);
        }
        fillPattern = [...blockPattern];
        out.push({ type: "chords", text: chord });
        out.push(next);
        i += 1;
        continue;
      }
      continue;
    }

    if (ln.type === "lyrics") {
      if (isStructuralLine(ln.text)) {
        orphanRun = 0;
        out.push(ln);
        continue;
      }

      const prev = lines[i - 1];
      const isOrphan = isOrphanLyric(lines, i);

      if (isOrphan) {
        orphanRun++;

        const upcomingOrphan = nextIsOrphanLyric(lines, i);
        const snap = blockPattern.length ? blockPattern : fillPattern;
        if (!inFillRun && orphanRun === 1 && upcomingOrphan && snap.length) {
          inFillRun = true;
          fillPattern = pickFillPattern(snap);
          blockPattern = [];
          patIdx = 0;
        } else if (orphanRun >= 2 && !inFillRun) {
          inFillRun = true;
          fillPattern = pickFillPattern(snap.length ? snap : versePattern);
          blockPattern = [];
          patIdx = 0;
          if (mode === "refrain") {
            pushSpacer();
            mode = "verse";
            fillPattern = versePattern.length ? [...versePattern] : fillPattern;
            patIdx = 0;
          }
        }

        let chord: string | undefined;
        if (orphanRun === 1 && blockPattern.length && !inFillRun) {
          chord = blockPattern[blockPattern.length - 1];
        } else {
          const pat = activeFillPattern();
          if (pat.length) {
            chord = pat[patIdx % pat.length];
            patIdx++;
          }
        }

        if (chord) {
          out.push({ type: "chords", text: chord });
          stats.filledLyrics++;
        }
      } else {
        orphanRun = 0;
      }

      out.push(ln);
      continue;
    }
  }

  stats.aligned = true;
  return {
    song: { ...song, alignedChords: true, lines: dedupeSpacers(out) },
    stats,
  };
}

const report: TransformStats[] = [];
const songs = CATALOGO_SL_SONGS.map((s) => {
  const { song, stats } = transformSong(s);
  if (stats.aligned || stats.filledLyrics || stats.spacersAdded) report.push(stats);
  return song;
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

const reportPath = join(__dirname, "apply-aligned-chords-report.json");
writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");

const aligned = songs.filter((s) => s.alignedChords).length;
const filled = report.reduce((a, r) => a + r.filledLyrics, 0);
const spacers = report.reduce((a, r) => a + r.spacersAdded, 0);

console.log("=== Accordi allineati — catalogo SL ===");
console.log(`Canti totali: ${songs.length}`);
console.log(`Con alignedChords: ${aligned}`);
console.log(`Righe testo con accordi aggiunti: ${filled}`);
console.log(`Spaziature inserite: ${spacers}`);
console.log(`Report: ${reportPath}`);
console.log(`Scritto: ${outPath}`);
