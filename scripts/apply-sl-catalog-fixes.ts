/**
 * Correzione di massa qualità catalogo SL (accordi, underscore, refusi, sottotitoli).
 * Run: npm run apply-sl-catalog-fixes
 */
import { writeFileSync } from "fs";
import { join } from "path";
import type { Song, SongLine } from "../src/types";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl";

const CHORD_CHARS = /^[\s/0-9A-Za-z#b\-+°dimmajMAJaug susadd()[\]—–]+$/;
const CHORD_LINE_RE = /^[A-G][#b]?(?:m|maj|min|dim|aug|sus)?(?:\d+|\+|-|\s|\/|\.)*$/i;
const IT_CHORD_TOKEN =
  /^(?:DO|RE|MI|FA|SOL|LA|SI|SIB|MIB|LAB|SOLB|REB|DO#|FA#|SOL#|LA#|SI#|RE#|MI#)(?:#|\+|b|-)?(?:\d+|\+|-)?(?:m|M|maj|min|dim|aug|sus|add|°|º)?(?:\/[A-Za-z#b-]+)?$/i;

const TYPO_REPLACEMENTS: { re: RegExp; rep: string; skip?: boolean }[] = [
  { re: /\bai sui angeli\b/gi, rep: "ai suoi angeli" },
  { re: /\bai sui\b(?= angeli)/gi, rep: "ai suoi" },
  { re: /\bsuo angeli\b/gi, rep: "suoi angeli" },
  { re: /\bcosi'/gi, rep: "così" },
  { re: /\b[Dd]ov'e\b/g, rep: "Dov'è" },
  { re: /\bperche'/gi, rep: "perché" },
  { re: /\bperche\b(?!')/gi, rep: "perché" },
  { re: /\bcosi\b(?!')/gi, rep: "così" },
  { re: /\bgiu\b/gi, rep: "giù" },
  { re: /\bpiu\b/gi, rep: "più" },
  { re: /perchè/g, rep: "perché" },
  { re: /Perchè/g, rep: "Perché" },
];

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

function isSectionHeaderLine(text: string): boolean {
  const t = text.trim();
  if (t.length < 5) return false;
  if (/^(SPARTITO|AUDIO)\s+\d+/i.test(t)) return true;
  if (/^(?:DO|RE|MI|FA|SOL|LA|SI|SIB|MIB|LAB)[#+\-\d]/i.test(t)) return false;
  if (/^[A-ZÀÉÌÒÙ][A-ZÀÉÌÒÙ\s]{4,}$/.test(t) && !/[#+\-\d]/.test(t)) return true;
  return false;
}

function isSingleChordToken(token: string): boolean {
  const t = token.replace(/^[(\[]|[)\]]$/g, "").trim();
  if (!t) return true;
  if (CHORD_LINE_RE.test(t)) return true;
  if (IT_CHORD_TOKEN.test(t)) return true;
  if (/^\d+\s+\d+$/.test(t)) return true;
  return false;
}

function lineLooksLikeChordOnly(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 120) return false;
  if (/^\([^)]+\)$/.test(t) && !/\d|[#+\-]/.test(t)) return false;
  if (isSectionHeaderLine(t)) return false;
  if (/[a-zàèéìòù]{4,}/i.test(t) && !/^[\s/0-9A-G#b\-+°]+$/i.test(t)) {
    const stripped = t.replace(
      /(?:DO|RE|MI|FA|SOL|LA|SI|SIB|MIB|LAB|SOLB|REB)[#+\-\d\s/.[\]()—–]*/gi,
      "",
    );
    if (/[a-zàèéìòù]{4,}/i.test(stripped)) return false;
  }
  if (CHORD_CHARS.test(t.replace(/\s+/g, " "))) return true;
  const tokens = t.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  if (tokens.every(isSingleChordToken)) return true;
  return false;
}

function fixUnderscoreArtifacts(text: string): string {
  if (/https?:\/\//i.test(text)) return text;
  let t = text;
  let prev: string;
  do {
    prev = t;
    t = t.replace(/([a-zàèéìòùA-ZÀÉÌÒÙ])_+([a-zàèéìòùA-ZÀÉÌÒÙ])/g, "$1$2");
    t = t.replace(/_+(?=[,.;:!?)])/g, "");
    t = t.replace(/_+(?=\s)/g, " ");
    t = t.replace(/\s_+/g, " ");
    t = t.replace(/_+/g, "");
  } while (t !== prev);
  return t.replace(/\s{2,}/g, " ").trimEnd();
}

function fixTypoText(text: string): string {
  let t = text;
  for (const { re, rep } of TYPO_REPLACEMENTS) {
    t = t.replace(re, rep);
  }
  if (t === "per amore del suo nom") t = "per amore del suo nome";
  return t;
}

function fixSubtitle(subtitle: string): string {
  let s = fixTypoText(subtitle);
  if (/^\s*in [A-Za-z#+-]+\)/.test(s) && !s.trimStart().startsWith("(")) {
    s = `(${s.trimStart()}`;
    const open = (s.match(/\(/g) ?? []).length;
    const close = (s.match(/\)/g) ?? []).length;
    if (open > close) s = `${s})`;
  }
  return s;
}

function reclassifyLine(ln: SongLine): SongLine {
  if (ln.type !== "lyrics") return ln;
  const t = ln.text.trim();
  if (/^fa#-$/i.test(t)) return { type: "chords", text: t.toUpperCase() };
  if (/^[\d+\s]+$/.test(t) && /\d/.test(t)) {
    return { type: "note", text: `[pos. ${t.trim()}]` };
  }
  if (lineLooksLikeChordOnly(ln.text)) {
    return { type: "chords", text: ln.text.trim() };
  }
  return ln;
}

function fixLine(ln: SongLine): SongLine {
  if (ln.type === "chords" || ln.type === "note") return ln;
  let text = fixTypoText(ln.text);
  text = fixUnderscoreArtifacts(text);
  return reclassifyLine({ ...ln, text });
}

function dropDuplicateConsecutive(lines: SongLine[]): SongLine[] {
  const out: SongLine[] = [];
  for (const ln of lines) {
    const prev = out[out.length - 1];
    if (prev && prev.type === ln.type && prev.text === ln.text) continue;
    out.push(ln);
  }
  return out;
}

const report = {
  songsTouched: 0,
  chordsReclassified: 0,
  underscoreLines: 0,
  typoLines: 0,
  subtitlesFixed: 0,
  dedupedLines: 0,
};

const songs = CATALOGO_SL_SONGS.map((song) => {
  let touched = false;
  let subtitle = song.subtitle;
  if (subtitle) {
    const fixed = fixSubtitle(subtitle);
    if (fixed !== subtitle) {
      subtitle = fixed;
      report.subtitlesFixed++;
      touched = true;
    }
  }

  const lines = song.lines.map((ln) => {
    const before = ln.text;
    const beforeType = ln.type;
    const fixed = fixLine(ln);
    if (fixed.text !== before) {
      touched = true;
      if (before.includes("_")) report.underscoreLines++;
      if (fixTypoText(before) !== before) report.typoLines++;
    }
    if (beforeType === "lyrics" && fixed.type === "chords") {
      report.chordsReclassified++;
      touched = true;
    }
    return fixed;
  });

  const deduped = dropDuplicateConsecutive(lines);
  if (deduped.length !== lines.length) {
    report.dedupedLines += lines.length - deduped.length;
    touched = true;
  }

  if (touched) report.songsTouched++;
  return { ...song, subtitle, lines: deduped };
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

const reportPath = join(__dirname, "apply-sl-catalog-fixes-report.json");
writeFileSync(reportPath, JSON.stringify({ ...report, totalSongs: songs.length }, null, 2), "utf8");

console.log("=== Correzione di massa catalogo SL ===\n");
console.log(JSON.stringify(report, null, 2));
console.log(`\nScritto: ${outPath}`);
console.log(`Report: ${reportPath}`);
