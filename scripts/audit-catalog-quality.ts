/**
 * Audit qualità catalogo SL: underscore, accordi in l(), sottotitoli, refusi liturgici.
 * Run: npm run audit-catalog
 */
import { writeFileSync } from "fs";
import { join } from "path";
import type { Song, SongLine } from "../src/types";
import { SONGS } from "../src/songs/index";

export type IssueType =
  | "underscore_artifact"
  | "chord_stored_as_lyrics"
  | "truncated_subtitle"
  | "liturgical_typo"
  | "lyrics_looks_like_chords";

export interface CatalogIssue {
  issueType: IssueType;
  songCode: string;
  songId: string;
  title: string;
  lineIndex: number | null;
  snippet: string;
  detail?: string;
}

/** Caratteri tipici righe accordi (solfege italiano + notazione anglosassone). */
const CHORD_CHARS =
  /^[\s/0-9A-Za-z#b\-+°dimmajMAJaug susadd()[\]—–]+$/;

const CHORD_LINE_RE =
  /^[A-G][#b]?(?:m|maj|min|dim|aug|sus)?(?:\d+|\+|-|\s|\/|\.)*$/i;

const IT_CHORD_TOKEN =
  /^(?:DO|RE|MI|FA|SOL|LA|SI|SIB|MIB|LAB|SOLB|REB|DO#|FA#|SOL#|LA#|SI#|RE#|MI#)(?:#|\+|b|-)?(?:\d+|\+|-)?(?:m|M|maj|min|dim|aug|sus|add|°|º)?(?:\/[A-Za-z#b-]+)?$/i;

const LITURGICAL_TYPOS: {
  id: string;
  re: RegExp;
  suggestion: string;
}[] = [
  { id: "ai_sui_angeli", re: /\bai sui angeli\b/i, suggestion: "ai suoi angeli" },
  { id: "ai_sui", re: /\bai sui\b(?! angeli)/i, suggestion: "ai suoi" },
  { id: "suo_angeli", re: /\bsuo angeli\b/i, suggestion: "suoi angeli" },
  { id: "cosi_apostrophe", re: /\bcosi'/i, suggestion: "così" },
  { id: "dove_apostrophe", re: /\b[Dd]ov'e\b/, suggestion: "Dov'è" },
  { id: "perche_apostrophe", re: /\bperche'/i, suggestion: "perché" },
  { id: "perche_no_accent", re: /\bperche\b(?!')/i, suggestion: "perché" },
  { id: "cosi_no_accent", re: /\bcosi\b(?!')/i, suggestion: "così" },
  { id: "giu_no_accent", re: /\bgiu\b/i, suggestion: "giù" },
  { id: "piu_no_accent", re: /\bpiu\b/i, suggestion: "più" },
  { id: "cristo_signore_merged", re: /Gesù Cristo, Signore Dio, Agnello/i, suggestion: "verificare punteggiatura Crede" },
];

function isSectionHeaderLine(text: string): boolean {
  const t = text.trim();
  if (t.length < 5) return false;
  if (/^(SPARTITO|AUDIO)\s+\d+/i.test(t)) return true;
  const solfegeChord = /^(?:DO|RE|MI|FA|SOL|LA|SI|SIB|MIB|LAB)[#+\-\d]/i;
  if (solfegeChord.test(t)) return false;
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

function hasUnderscoreArtifact(text: string): boolean {
  if (/[a-zàèéìòù]{1,6}_[a-zàèéìòù]{1,6}/i.test(text)) return true;
  if (/[a-zàèéìòù]_+[a-zàèéìòù]/i.test(text)) return true;
  if (/__[.!?,;:\s]/.test(text)) return true;
  if (/[a-zàèéìòù]{2,}__+[a-zàèéìòù]{0,3}/i.test(text)) return true;
  return false;
}

function subtitleIssues(subtitle: string): { detail: string; snippet: string }[] {
  const issues: { detail: string; snippet: string }[] = [];
  const open = (subtitle.match(/\(/g) ?? []).length;
  const close = (subtitle.match(/\)/g) ?? []).length;
  if (open !== close) {
    issues.push({
      detail: `parentesi non bilanciate (${open} aperte, ${close} chiuse)`,
      snippet: subtitle.slice(0, 120),
    });
  }
  if (/^\s*in [A-Za-z#+-]+\)/.test(subtitle)) {
    issues.push({
      detail: "sottotitolo inizia con frammento tonale 'in X)' — probabile taglio iniziale",
      snippet: subtitle.slice(0, 120),
    });
  }
  if (subtitle.endsWith("(") || subtitle.endsWith("（")) {
    issues.push({ detail: "sottotitolo termina con '(' aperta", snippet: subtitle });
  }
  if (subtitle.length > 90 && !subtitle.trimEnd().endsWith(")") && open > close) {
    issues.push({
      detail: "sottotitolo lungo con parentesi aperte non chiuse",
      snippet: subtitle.slice(0, 120),
    });
  }
  return issues;
}

function scanSong(song: Song): CatalogIssue[] {
  const issues: CatalogIssue[] = [];
  const base = {
    songCode: song.code,
    songId: song.id,
    title: song.title,
  };

  if (song.subtitle) {
    for (const sub of subtitleIssues(song.subtitle)) {
      issues.push({
        ...base,
        issueType: "truncated_subtitle",
        lineIndex: null,
        snippet: sub.snippet,
        detail: sub.detail,
      });
    }
    for (const typo of LITURGICAL_TYPOS) {
      if (typo.re.test(song.subtitle)) {
        issues.push({
          ...base,
          issueType: "liturgical_typo",
          lineIndex: null,
          snippet: song.subtitle.slice(0, 100),
          detail: `${typo.id}: suggerito «${typo.suggestion}»`,
        });
      }
    }
  }

  for (let i = 0; i < song.lines.length; i++) {
    const ln = song.lines[i];
    const text = ln.text;

    if (ln.type === "lyrics") {
      if (hasUnderscoreArtifact(text)) {
        issues.push({
          ...base,
          issueType: "underscore_artifact",
          lineIndex: i,
          snippet: text.slice(0, 100),
        });
      }

      if (lineLooksLikeChordOnly(text)) {
        issues.push({
          ...base,
          issueType: "chord_stored_as_lyrics",
          lineIndex: i,
          snippet: text.slice(0, 100),
          detail: "type=lyrics ma contenuto solo accordi (dovrebbe essere c()); non trasporrà",
        });
      } else if (
        /^[\s/0-9A-G#b\-+°]+$/i.test(text.trim()) &&
        text.trim().length > 2
      ) {
        issues.push({
          ...base,
          issueType: "lyrics_looks_like_chords",
          lineIndex: i,
          snippet: text.slice(0, 100),
        });
      }

      for (const typo of LITURGICAL_TYPOS) {
        if (typo.re.test(text)) {
          issues.push({
            ...base,
            issueType: "liturgical_typo",
            lineIndex: i,
            snippet: text.slice(0, 100),
            detail: `${typo.id}: suggerito «${typo.suggestion}»`,
          });
        }
      }
    }
  }

  return issues;
}

function dedupeIssues(list: CatalogIssue[]): CatalogIssue[] {
  const seen = new Set<string>();
  return list.filter((x) => {
    const key = `${x.issueType}|${x.songId}|${x.lineIndex ?? "sub"}|${x.snippet.slice(0, 40)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// --- run ---
const allIssues: CatalogIssue[] = [];
for (const song of SONGS) {
  allIssues.push(...scanSong(song));
}
const issues = dedupeIssues(allIssues);

const countsByType: Record<IssueType, number> = {
  underscore_artifact: 0,
  chord_stored_as_lyrics: 0,
  truncated_subtitle: 0,
  liturgical_typo: 0,
  lyrics_looks_like_chords: 0,
};
for (const iss of issues) {
  countsByType[iss.issueType]++;
}

const songScore = new Map<string, { song: Song; count: number; types: Set<IssueType> }>();
for (const iss of issues) {
  const cur = songScore.get(iss.songId) ?? {
    song: SONGS.find((s) => s.id === iss.songId)!,
    count: 0,
    types: new Set<IssueType>(),
  };
  cur.count++;
  cur.types.add(iss.issueType);
  songScore.set(iss.songId, cur);
}

const worstOffenders = [...songScore.values()]
  .sort((a, b) => b.count - a.count || b.types.size - a.types.size)
  .slice(0, 10)
  .map(({ song, count, types }) => ({
    code: song.code,
    id: song.id,
    title: song.title,
    subtitle: song.subtitle,
    issueCount: count,
    issueTypes: [...types],
  }));

const songsWithIssues = new Set(issues.map((i) => i.songId)).size;

const report = {
  generatedAt: new Date().toISOString(),
  catalog: "catalogo-sl via SONGS",
  totalSongs: SONGS.length,
  totalIssues: issues.length,
  songsWithIssues,
  countsByType,
  worstOffenders,
  issues,
};

const outPath = join(__dirname, "audit-catalog-quality-report.json");
writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");

console.log("=== Audit qualità catalogo SL ===\n");
console.log(`Canti scansionati: ${report.totalSongs}`);
console.log(`Issue totali: ${report.totalIssues}`);
console.log(`Canti con almeno un issue: ${songsWithIssues}`);
console.log("\n--- Conteggi per tipo ---");
for (const [type, n] of Object.entries(countsByType).sort((a, b) => b[1] - a[1])) {
  if (n > 0) console.log(`  ${type}: ${n}`);
}
console.log("\n--- Top 10 canti (più issue) ---");
for (const w of worstOffenders) {
  console.log(
    `  ${w.issueCount}× [${w.code}] ${w.title}${w.subtitle ? ` — ${w.subtitle}` : ""} (${w.issueTypes.join(", ")})`,
  );
}
console.log(`\nReport JSON: ${outPath}`);

// Sample highlights
const chordLyrics = issues.filter((i) => i.issueType === "chord_stored_as_lyrics").slice(0, 8);
if (chordLyrics.length) {
  console.log("\n--- Esempi accordi in l() ---");
  for (const i of chordLyrics) {
    console.log(`  [${i.songCode}] riga ${i.lineIndex}: ${i.snippet}`);
  }
}
const underscores = issues.filter((i) => i.issueType === "underscore_artifact").slice(0, 5);
if (underscores.length) {
  console.log("\n--- Esempi underscore ---");
  for (const i of underscores) {
    console.log(`  [${i.songCode}] riga ${i.lineIndex}: ${i.snippet.slice(0, 70)}`);
  }
}
