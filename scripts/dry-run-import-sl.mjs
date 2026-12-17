/**
 * Dry-run: re-import Longarone + Seminario + L'Atteso only.
 * Dedupes within this batch (empty catalog), does not write files.
 * Run: node scripts/dry-run-import-sl.mjs
 */
import { writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Re-use import-doc module by dynamic import of its logic via forked copy:
// Import the main script's helpers by reading and eval is messy — inline minimal runner
// that imports docToText and duplicates the SL-only loop from import-doc.mjs.

import { docToText } from "./parse-doc.js";

const DOC_FILES = [
  {
    path: "c:/Users/picco/Desktop/Canzonieri/canzoniere coro Longarone.doc",
    source: "longarone",
    codePrefix: "LG",
    parser: "longarone",
    relaxedQuality: true,
  },
  {
    path: "c:/Users/picco/Desktop/Canzonieri/Libretto canti con accordi fatto in seminario.doc",
    source: "seminario",
    codePrefix: "SM",
    parser: "seminario",
  },
  {
    path: "c:/Users/picco/Desktop/Canzonieri/L'Atteso (accordi).doc",
    source: "atteso",
    codePrefix: "AT",
    parser: "single",
    defaultTitle: "L'Atteso",
  },
];

// --- copied helpers from import-doc.mjs (keep in sync) ---
const NOTE_PREFIX = /^(intro|intr\.?|finale|fin\.?|rit\.|rit:|parlato|\[|t:|f:|m:|strum|solista|tutti)/i;
const PAGE_MARK = /^(- \d+ -|\d+ of \d+--?|-- \d+ of \d+ --)$/;
const METADATA_RE =
  /Autore sconosciuto|20\d{2}-\d{2}-\d{2}T|Sistemare posizioni|Indice personalizzato|Creative Commons|altervista|Ultimo aggiornamento|Questo documento|scaricat|cfj@alcantarine|via Capitolo|CASA FRATE|^Canti$/i;
const LYRIC_TITLE_REJECT =
  /^[\*\s]|\.{2,}|\b2x\b$|,\s*(Signore|Cristo|alleluia|pietà|noi|tu|ti|di)\b|^(abbi|accogli|ti |noi |la |il |che |per |con |una |e |a )/i;
const SOLFEGE_ROOT = /^(Do|Re|Mi|Fa|Sol|La|Si)(?:#|b|-)?(?:\d+|\+|\(.*)?$/i;
const LATIN_CHORD = /^(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|Dom|L[ae])(?:#|b|-)?(?:\d+|maj|min|7|\+|\(.*)?$|^\/(Do|Re|Mi|Fa|Sol|La|Si)$/i;
const ROLE_TITLE_RE = /^(SOLISTA|CORO|DONNE|UOMINI|ENTRAMBI|TUTTI)\b/i;

function fixEncoding(s) {
  return s.replace(/\uFFFD/g, "'").replace(/�/g, "'").replace(/'/g, "'").replace(/'/g, "'").replace(/"/g, '"').replace(/"/g, '"').replace(/…/g, "...").trim();
}
function prepLine(raw) {
  return fixEncoding(raw).replace(/\t+/g, "  ").replace(/\b(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|L[ae])\s+-/gi, "$1-").replace(/\s+/g, " ").trim();
}
function normTitle(s) {
  return fixEncoding(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
function tokenIsChord(tok) {
  if (tok === "-" || tok === "–") return false;
  const cleaned = tok.replace(/^\//, "").replace(/^\(/, "").replace(/\)$/, "");
  if (SOLFEGE_ROOT.test(cleaned) || LATIN_CHORD.test(cleaned)) return true;
  if (tok.includes("/")) return tok.split("/").every((p) => { const x = p.replace(/^\(/, "").replace(/\)$/, ""); return SOLFEGE_ROOT.test(x) || LATIN_CHORD.test(x); });
  return false;
}
function isChordLine(line) {
  const t = prepLine(line);
  if (!t || NOTE_PREFIX.test(t)) return false;
  if (/^[a-zà-ù].*[,:;!?]$/.test(t) && !/^(do|re|mi|fa|sol|la|si)\b/i.test(t)) return false;
  const tokens = t.split(/\s+/).filter((x) => x !== "-" && x !== "–");
  if (!tokens.length || tokens.length > 28) return false;
  let chordish = 0;
  for (const tok of tokens) if (tokenIsChord(tok)) chordish++;
  return chordish > 0 && chordish / tokens.length >= 0.45;
}
function toActChordToken(tok) {
  const slashParts = tok.split("/");
  return slashParts.map((part) => {
    let p = part.replace(/^\(/, "").replace(/\)$/, "");
    const m = p.match(/^(\/)?([A-Za-z]{1,4})(#|b|-)?(\d+|\+|\(.*)?$/);
    if (!m) {
      const sol = p.match(/^(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab)(#|b|-)?(\d+)?$/i);
      if (sol) {
        const map = { do: "DO", re: "RE", mi: "MI", fa: "FA", sol: "SOL", la: "LA", si: "SI", sib: "SIB", lab: "LAB" };
        let out = map[sol[1].toLowerCase()] || sol[1].toUpperCase();
        if (sol[2] === "b") out += "b"; else if (sol[2] === "-") out += "-"; else if (sol[2] === "#") out += "#";
        if (sol[3]) out += sol[3];
        return out;
      }
      return p.toUpperCase();
    }
    const prefix = m[1] || "";
    let note = m[2];
    let acc = m[3] || "";
    const tail = m[4] || "";
    note = note.charAt(0).toUpperCase() + note.slice(1).toLowerCase();
    const map = { Do: "DO", Re: "RE", Mi: "MI", Fa: "FA", Sol: "SOL", La: "LA", Si: "SI" };
    let out = map[note] || note.toUpperCase();
    if (acc === "b") { const flatMap = { DO: "DO-", RE: "RE-", MI: "MI-", FA: "FA-", SOL: "SOL-", LA: "LA-", SI: "SI-" }; out = flatMap[out] || `${out}b`; }
    else if (acc === "-") out += "-"; else if (acc === "#") out += "#";
    return prefix + out + tail;
  }).join("/");
}
function formatChords(line) { return prepLine(line).split(/\s+/).filter((x) => x !== "-" && x !== "–").map(toActChordToken).join("  "); }
function classifyLine(line) {
  const t = prepLine(line);
  if (!t || PAGE_MARK.test(t) || METADATA_RE.test(t) || /^\d+\s*$/.test(t)) return null;
  if (ROLE_TITLE_RE.test(t)) return { type: "note", text: `[${t.replace(/:$/, "").toUpperCase()}]` };
  if (NOTE_PREFIX.test(t) || /^\[.+\]$/.test(t)) return { type: "note", text: t.startsWith("[") ? t : `[${t.replace(/:$/, "").toUpperCase()}]` };
  if (/^(intro|intr|finale|fin\.?|rit\.?):?\s/i.test(t)) return { type: "note", text: `[${t.replace(/:$/, "").toUpperCase()}]` };
  if (isChordLine(t)) return { type: "chords", text: formatChords(t) };
  return { type: "lyrics", text: t };
}
function splitTitle(raw) {
  const t = fixEncoding(raw);
  const paren = t.match(/^(.+?)\s*\((.+)\)\s*$/);
  if (paren) return { title: paren[1].trim(), subtitle: paren[2].trim() };
  return { title: t, subtitle: undefined };
}
function isAllCapsTitle(line) {
  const t = prepLine(line);
  if (!t || t.length < 4 || t.length > 90) return false;
  if (ROLE_TITLE_RE.test(t) || METADATA_RE.test(t) || isChordLine(t) || LYRIC_TITLE_REJECT.test(t)) return false;
  if (/[.!?]$/.test(t) || /,\s*[a-zà-ù]/.test(t)) return false;
  const letters = t.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length < 4) return false;
  return (t.match(/[A-ZÀ-Ú]/g) || []).length / letters.length >= 0.82;
}
function isSeminarioTitle(line) {
  const t = prepLine(line);
  if (!t || t.length > 120 || t.length < 3) return false;
  if (ROLE_TITLE_RE.test(t) || METADATA_RE.test(t) || isChordLine(t) || LYRIC_TITLE_REJECT.test(t)) return false;
  if (/[.!?]$/.test(t) || /,\s*[a-zà-ù]/.test(t)) return false;
  if (/^[A-ZÀ-Ú0-9 '"()-]+\([^)]+\)\s*$/.test(t)) return true;
  return isAllCapsTitle(t);
}
function parseLongarone(text, source) {
  const songs = []; let current = null;
  for (const raw of text.split("\n")) {
    const trimmed = prepLine(raw);
    if (!trimmed || METADATA_RE.test(trimmed)) continue;
    if (isAllCapsTitle(trimmed)) {
      if (current?.lines.length) songs.push(current);
      const { title, subtitle } = splitTitle(trimmed);
      current = { title, subtitle, lines: [], source };
      continue;
    }
    if (!current) continue;
    const cl = classifyLine(trimmed);
    if (cl) current.lines.push(cl);
  }
  if (current?.lines.length) songs.push(current);
  return songs;
}
function parseSeminario(text, source) {
  const songs = []; let current = null;
  for (const raw of text.split("\n")) {
    const trimmed = prepLine(raw);
    if (!trimmed || METADATA_RE.test(trimmed)) continue;
    if (isSeminarioTitle(trimmed)) {
      if (current?.lines.length) songs.push(current);
      const { title, subtitle } = splitTitle(trimmed);
      current = { title, subtitle, lines: [], source };
      continue;
    }
    if (!current) continue;
    const cl = classifyLine(trimmed);
    if (cl) current.lines.push(cl);
  }
  if (current?.lines.length) songs.push(current);
  return songs;
}
function parseSingleSong(text, source, defaultTitle) {
  const lines = text.split("\n");
  let title = defaultTitle; let start = 0;
  for (let i = 0; i < lines.length; i++) {
    const t = prepLine(lines[i]);
    if (!t) continue;
    if (!isChordLine(t) && t.length < 80) { title = splitTitle(t).title; start = i + 1; }
    break;
  }
  const song = { title, subtitle: undefined, lines: [], source };
  for (let i = start; i < lines.length; i++) {
    const cl = classifyLine(lines[i]);
    if (cl) song.lines.push(cl);
  }
  return song.lines.length ? [song] : [];
}
function parseDoc(text, spec) {
  switch (spec.parser) {
    case "longarone": return parseLongarone(text, spec.source);
    case "seminario": return parseSeminario(text, spec.source);
    case "single": return parseSingleSong(text, spec.source, spec.defaultTitle);
    default: return [];
  }
}
function songQualityOk(song, relaxed = false) {
  if (/^\([^)]+\)\s*$/.test(song.title.trim())) return "paren-only title";
  if (song.lines.length < 3) return "too few lines";
  const lyrics = song.lines.filter((l) => l.type === "lyrics");
  const chords = song.lines.filter((l) => l.type === "chords");
  if (lyrics.length < 2) return "too few lyrics";
  if (!relaxed && chords.length < 1) return "missing chords";
  if (LYRIC_TITLE_REJECT.test(song.title)) return "bad title";
  return null;
}
function isDuplicate(title, subtitle, existing) {
  const n = normTitle(title);
  const ns = subtitle ? normTitle(subtitle) : "";
  return existing.some((e) => {
    const en = normTitle(e.title);
    const es = e.subtitle ? normTitle(e.subtitle) : "";
    if (n !== en) return false;
    if (es && ns) return es === ns || ns.includes(es) || es.includes(ns);
    if (es || ns) return false;
    return true;
  });
}
function lyricsBodyHash(song) {
  return song.lines.filter((l) => l.type === "lyrics").map((l) => normTitle(l.text)).join("|");
}

// --- dry run ---
const existing = [];
const usedNormKeys = new Set();
const report = { sources: {}, added: [], skipped: [], totals: {} };

for (const spec of DOC_FILES) {
  const text = await docToText(spec.path);
  const parsed = parseDoc(text, spec);
  report.sources[spec.source] = { parsed: parsed.length, added: 0, skippedDuplicate: 0, skippedQuality: 0 };

  let seq = 1;
  for (const song of parsed) {
    const q = songQualityOk(song, spec.relaxedQuality);
    if (q) {
      report.skipped.push({ title: song.title, subtitle: song.subtitle, reason: q, source: spec.source });
      report.sources[spec.source].skippedQuality++;
      continue;
    }
    const key = `${normTitle(song.title)}|${normTitle(song.subtitle || "")}`;
    if (usedNormKeys.has(key) || isDuplicate(song.title, song.subtitle, existing)) {
      report.skipped.push({ title: song.title, subtitle: song.subtitle, reason: "duplicate", source: spec.source });
      report.sources[spec.source].skippedDuplicate++;
      continue;
    }
    usedNormKeys.add(key);
    existing.push({ title: song.title, subtitle: song.subtitle, source: spec.source });
    const code = `${spec.codePrefix}${String(seq++).padStart(3, "0")}`;
    report.added.push({ code, title: song.title, subtitle: song.subtitle, source: spec.source, lineCount: song.lines.length });
    report.sources[spec.source].added++;
  }
}

// Cross-source lyrics duplicates among added
const byLyrics = new Map();
for (const s of report.added) {
  // need full song for hash — re-parse is heavy; count title dupes only above
}
const parsedTotal = Object.values(report.sources).reduce((a, s) => a + s.parsed, 0);
report.totals = {
  parsedTotal,
  uniqueAfterDedup: report.added.length,
  skippedDuplicate: report.skipped.filter((s) => s.reason === "duplicate").length,
  skippedQuality: report.skipped.filter((s) => s.reason !== "duplicate").length,
  currentCatalogFiltered: 53,
};

const outPath = join(__dirname, "dry-run-import-sl-report.json");
writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");

console.log("=== Dry-run import SL + Atteso (catalogo vuoto, dedup interno) ===\n");
for (const [src, stats] of Object.entries(report.sources)) {
  console.log(`${src}: parsati=${stats.parsed}  unici=${stats.added}  doppi=${stats.skippedDuplicate}  scartati qualità=${stats.skippedQuality}`);
}
console.log(`\nTOTALE parsati: ${parsedTotal}`);
console.log(`TOTALE unici (catalogo nuovo): ${report.added.length}`);
console.log(`Doppi ignorati: ${report.totals.skippedDuplicate}`);
console.log(`Scartati qualità: ${report.totals.skippedQuality}`);
console.log(`\nConfronto: nel catalogo attuale restano ${report.totals.currentCatalogFiltered} canti da queste fonti`);
console.log(`Recuperabili con re-import: ${report.added.length - report.totals.currentCatalogFiltered}`);
console.log(`\nReport: ${outPath}`);
