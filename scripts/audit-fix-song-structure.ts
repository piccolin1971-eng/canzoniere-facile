/**
 * Audit + riparazione struttura canti (strofe / ritornelli / doppioni).
 * 1) Riscansiona i DOC con parser corretto (Rit. + testo, strofe senza accordi)
 * 2) Ricostruisce i canti non protetti dal DOC migliore
 * 3) Pulisce doppioni di righe accordi nel catalogo intero
 *
 * Run: npx tsx scripts/audit-fix-song-structure.ts
 * Dry: npx tsx scripts/audit-fix-song-structure.ts --dry
 */
import { writeFileSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import WordExtractor from "word-extractor";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl";
import type { Song, SongLine } from "../src/types";

const DRY = process.argv.includes("--dry");
const CANZONIERI = join(homedir(), "Desktop", "Canzonieri");

const PROTECTED_IDS = new Set([
  "atteso-l-atteso",
  "camminiamo-sulla-strada",
  "longarone-note-di-luce",
  "longarone-pane-del-cielo",
]);

const DOC_SOURCES = [
  { file: "canzoniere coro Longarone.doc", tag: "longarone" },
  { file: "Libretto canti con accordi fatto in seminario.doc", tag: "seminario" },
  { file: "L'Atteso (accordi).doc", tag: "atteso" },
  { file: "Canti Genrosso.docx", tag: "genrosso" },
  { file: "canti-con-accordi-con-indice-2007.doc", tag: "indice2007" },
];

const PAGE_MARK = /^(- \d+ -|\d+ of \d+|-- \d+ of \d+ --)$/i;
/** Solo marker puri, NON "Rit. Tu sei forza…" */
const PURE_NOTE =
  /^(intro|intr\.?|finale|fin\.?|rit\.?|rit:|parlato|strum|solista|tutti|ponte|bridge|coro|donne|uomini)[:.]?\s*$/i;
const ROLE_ONLY = /^(SOLISTA|CORO|DONNE|UOMINI|ENTRAMBI|TUTTI)(\s+FEMMINILE|\s+MASCHILE)?\s*:?\s*$/i;

const CHORD_TOKEN =
  /\/?(?:Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|Dom)(?:\s*[#b])?(?:\s*-)?(?:\d+|maj|min|7|\(.*?)?/gi;

type Block =
  | { kind: "pair"; chords: string; lyrics: string }
  | { kind: "lyrics"; text: string }
  | { kind: "note"; text: string }
  | { kind: "spacer" };

type ParsedSong = {
  title: string;
  source: string;
  blocks: Block[];
};

function normTitle(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function fixEncoding(s: string): string {
  return s
    .replace(/\uFFFD/g, "'")
    .replace(/�/g, "'")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\u00a0/g, " ");
}

function tabsToSpaces(line: string): string {
  let out = "";
  for (const ch of line) {
    if (ch === "\t") out += " ".repeat(4 - (out.length % 4));
    else out += ch;
  }
  return out;
}

function toActChord(raw: string): string {
  let t = raw.replace(/\s+/g, "");
  t = t.replace(/maj/i, "").replace(/min/i, "-");
  const m = t.match(/^(\/)?(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|Dom)([#b-])?(\d+|\(.*)?$/i);
  if (!m) return t.toUpperCase();
  const slash = m[1] || "";
  const map: Record<string, string> = {
    do: "DO",
    re: "RE",
    mi: "MI",
    fa: "FA",
    sol: "SOL",
    la: "LA",
    si: "SI",
    sib: "SIB",
    lab: "LAB",
    dom: "DOM",
  };
  let note = map[m[2].toLowerCase()] || m[2].toUpperCase();
  const acc = m[3] || "";
  const tail = m[4] || "";
  if (acc === "b") {
    const flat: Record<string, string> = {
      DO: "DO-",
      RE: "RE-",
      MI: "MI-",
      FA: "FA-",
      SOL: "SOL-",
      LA: "LA-",
      SI: "SI-",
    };
    note = flat[note] || `${note}b`;
  } else if (acc === "-") note += "-";
  else if (acc === "#") note += "#";
  return slash + note + tail;
}

function convertChordLine(raw: string): string {
  const line = tabsToSpaces(fixEncoding(raw));
  const matches: { start: number; act: string }[] = [];
  const re = new RegExp(CHORD_TOKEN.source, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    const act = toActChord(m[0]);
    if (act.length >= 2 || /^\/?[A-Z]/.test(act)) matches.push({ start: m.index, act });
  }
  if (!matches.length) return line.trimEnd();
  const width = Math.max(line.length, ...matches.map((x) => x.start + x.act.length));
  const buf = Array.from({ length: width }, () => " ");
  for (const { start, act } of matches) {
    for (let i = 0; i < act.length; i++) {
      if (start + i < buf.length) buf[start + i] = act[i];
    }
  }
  return buf.join("").replace(/\s+$/g, "");
}

function tokenIsChord(tok: string): boolean {
  const cleaned = tok.replace(/^\//, "").replace(/^\(/, "").replace(/\)$/, "");
  return /^(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|Dom)([#b-])?(\d+)?$/i.test(cleaned.replace(/\s+/g, ""));
}

function isChordLine(line: string): boolean {
  const t = fixEncoding(line).replace(/\t+/g, " ").trim();
  if (!t || PURE_NOTE.test(t) || PAGE_MARK.test(t) || ROLE_ONLY.test(t)) return false;
  if (/^rit\.?\s+\S+/i.test(t)) return false; // "Rit. Tu sei…" = testo
  if (/^[a-zà-ù].*[,:;!?….]$/i.test(t) && !/^(do|re|mi|fa|sol|la|si)\b/i.test(t)) return false;
  const tokens = t.split(/\s+/).filter((x) => x !== "-" && x !== "–");
  if (!tokens.length || tokens.length > 30) return false;
  let chordish = 0;
  for (const tok of tokens) {
    if (tokenIsChord(tok) || tokenIsChord(tok.replace(/\s+/g, ""))) chordish++;
    else if (/^#$|^b$|^-$|^\d+$|^7$/.test(tok)) chordish += 0.5;
  }
  return chordish > 0 && chordish / tokens.length >= 0.5;
}

function isLikelyTitle(line: string): boolean {
  const t = fixEncoding(line).trim();
  if (!t || t.length > 70 || t.length < 3) return false;
  if (isChordLine(t) || PURE_NOTE.test(t) || PAGE_MARK.test(t) || ROLE_ONLY.test(t)) return false;
  if (/^rit\.?\s+/i.test(t)) return false;
  if (/[,;]$/.test(t)) return false;
  const letters = t.replace(/[^A-Za-zÀ-ù]/g, "");
  if (letters.length < 3) return false;
  const upper = letters.replace(/[^A-ZÀ-Ù]/g, "").length;
  if (upper / letters.length >= 0.7) return true;
  if (
    !/[.!?]$/.test(t) &&
    t.split(/\s+/).length <= 8 &&
    !/^(quando|come|tu |e |la |il |che |nel |per )/i.test(t)
  ) {
    return /^[A-ZÀ-Ù]/.test(t) && !isChordLine(t);
  }
  return false;
}

/** "Rit. Tu sei forza…" → note [RIT] + lyrics */
function splitRitLyric(trimmed: string): { note?: string; lyrics: string } {
  const m = trimmed.match(/^rit\.?\s*[:.]?\s*(.+)$/i);
  if (m && m[1].trim().length > 0) {
    return { note: "[RIT]", lyrics: fixEncoding(m[1].trim()) };
  }
  return { lyrics: fixEncoding(trimmed) };
}

function parseDocBody(body: string, source: string): ParsedSong[] {
  const rawLines = body.split(/\r?\n/).map((l) => l.replace(/\u00a0/g, " "));
  const songs: ParsedSong[] = [];
  let cur: ParsedSong | null = null;
  let pendingChords: string | null = null;
  let blankRun = 0;

  const flush = () => {
    if (cur && cur.blocks.some((b) => b.kind === "pair" || b.kind === "lyrics")) {
      songs.push(cur);
    }
    cur = null;
    pendingChords = null;
    blankRun = 0;
  };

  const pushSpacer = () => {
    if (!cur) return;
    const last = cur.blocks[cur.blocks.length - 1];
    if (last && last.kind !== "spacer") cur.blocks.push({ kind: "spacer" });
  };

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    const trimmed = raw.trim();
    if (!trimmed) {
      blankRun++;
      pendingChords = null;
      if (blankRun === 1 && cur) pushSpacer();
      continue;
    }
    blankRun = 0;
    if (PAGE_MARK.test(trimmed) || ROLE_ONLY.test(trimmed)) continue;

    if (isLikelyTitle(trimmed) && !isChordLine(raw)) {
      const nextFew = rawLines
        .slice(i + 1, i + 8)
        .map((l) => l.trim())
        .filter(Boolean);
      const hasMusicSoon = nextFew.some(
        (l) => isChordLine(l) || PURE_NOTE.test(l) || /^rit\.?\s+/i.test(l),
      );
      if (hasMusicSoon || (cur && cur.blocks.filter((b) => b.kind === "pair").length >= 2)) {
        flush();
        cur = { title: fixEncoding(trimmed), source, blocks: [] };
        continue;
      }
    }

    if (!cur) {
      if (isLikelyTitle(trimmed)) {
        cur = { title: fixEncoding(trimmed), source, blocks: [] };
      }
      continue;
    }

    if (PURE_NOTE.test(trimmed) || (/^\[[^\]]+\]$/.test(trimmed) && trimmed.length < 40)) {
      cur.blocks.push({ kind: "note", text: trimmed.startsWith("[") ? trimmed : `[${trimmed}]` });
      pendingChords = null;
      continue;
    }

    if (isChordLine(raw)) {
      pendingChords = convertChordLine(raw);
      continue;
    }

    // Testo (eventualmente "Rit. …")
    const { note, lyrics } = splitRitLyric(trimmed);
    if (note) cur.blocks.push({ kind: "note", text: note });

    if (pendingChords != null) {
      cur.blocks.push({ kind: "pair", chords: pendingChords, lyrics });
      pendingChords = null;
    } else {
      cur.blocks.push({ kind: "lyrics", text: lyrics });
    }
  }
  flush();
  return songs;
}

function blocksToLines(blocks: Block[]): SongLine[] {
  const lines: SongLine[] = [];
  for (const b of blocks) {
    if (b.kind === "spacer") {
      if (lines.length && !(lines[lines.length - 1].type === "lyrics" && lines[lines.length - 1].text === "")) {
        lines.push({ type: "lyrics", text: "" });
      }
    } else if (b.kind === "note") {
      lines.push({ type: "note", text: b.text });
    } else if (b.kind === "lyrics") {
      lines.push({ type: "lyrics", text: b.text });
    } else {
      lines.push({ type: "chords", text: b.chords });
      lines.push({ type: "lyrics", text: b.lyrics });
    }
  }
  // togli spacer finali multipli
  while (lines.length && lines[lines.length - 1].type === "lyrics" && lines[lines.length - 1].text === "") {
    lines.pop();
  }
  return lines;
}

function pairCount(blocks: Block[]): number {
  return blocks.filter((b) => b.kind === "pair").length;
}

function lyricCount(blocks: Block[]): number {
  return blocks.filter((b) => b.kind === "pair" || b.kind === "lyrics").length;
}

/** Punteggio qualità parsing DOC */
function scoreParsed(p: ParsedSong): number {
  const pairs = pairCount(p.blocks);
  const lyrics = lyricCount(p.blocks);
  const hasRit = p.blocks.some(
    (b) =>
      (b.kind === "note" && /rit/i.test(b.text)) ||
      (b.kind === "pair" && /^tu sei forza/i.test(b.lyrics)),
  );
  const orphanLyrics = p.blocks.filter((b) => b.kind === "lyrics").length;
  return pairs * 10 + lyrics * 2 + (hasRit ? 5 : 0) + orphanLyrics * 3;
}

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

/** Rimuove c("x") duplicati consecutivi e note "Rit. testo lungo". */
function cleanCatalogSong(song: Song): { song: Song; fixes: string[] } {
  const fixes: string[] = [];
  const out: SongLine[] = [];

  for (let i = 0; i < song.lines.length; i++) {
    const ln = song.lines[i];

    // Nota che è in realtà "Rit. + testo"
    if (ln.type === "note") {
      const m = ln.text.match(/^rit\.?\s*[:.]?\s*(.+)$/i);
      if (m && m[1].trim().length > 8 && !m[1].trim().startsWith("[")) {
        out.push({ type: "note", text: "[RIT]" });
        // se la prossima non è già quel testo, inserisci lyrics
        const next = song.lines[i + 1];
        if (!(next?.type === "lyrics" && normTitle(next.text) === normTitle(m[1]))) {
          out.push({ type: "lyrics", text: fixEncoding(m[1].trim()) });
          fixes.push(`nota Rit.→[RIT]+testo`);
        } else {
          fixes.push(`nota Rit.→[RIT]`);
        }
        continue;
      }
    }

    // Doppione accordo identico consecutivo
    if (
      ln.type === "chords" &&
      out.length &&
      out[out.length - 1].type === "chords" &&
      out[out.length - 1].text === ln.text
    ) {
      fixes.push(`doppione accordo rimosso`);
      continue;
    }

    out.push(ln);
  }

  return { song: { ...song, lines: out }, fixes };
}

type Issue = {
  id: string;
  title: string;
  issues: string[];
};

function auditSong(song: Song): string[] {
  const issues: string[] = [];
  const lines = song.lines;

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (ln.type === "chords" && lines[i + 1]?.type === "chords" && ln.text === lines[i + 1].text) {
      issues.push(`accordi duplicati @${i}`);
    }
    if (ln.type === "note" && /^rit\.?\s+\S{8,}/i.test(ln.text)) {
      issues.push(`nota con testo ritornello: "${ln.text.slice(0, 40)}…"`);
    }
    if (ln.type === "chords" && i === lines.length - 1) {
      issues.push(`accordo finale senza testo`);
    }
  }

  // Pattern Note-di-luce: dopo 3–5 pair consecutive, una pair il cui testo
  // inizia tipicamente il RIT senza [RIT] e senza strofa orfana in mezzo
  let streak = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].type === "chords" && lines[i + 1]?.type === "lyrics") {
      streak++;
      i++;
    } else if (lines[i].type === "lyrics" && lines[i].text.trim() === "") {
      streak = 0;
    } else if (lines[i].type === "note") {
      streak = 0;
    } else if (lines[i].type === "lyrics" && lines[i].text.trim()) {
      // strofa senza accordi — ok
      streak = 0;
    }
  }

  const lyricTexts = lines.filter((l) => l.type === "lyrics" && l.text.trim()).map((l) => l.text);
  const firstCome = lyricTexts.findIndex((t) => /^come un canto/i.test(t.trim()));
  const firstTuSei = lyricTexts.findIndex((t) => /^tu sei forza/i.test(t.trim()));
  if (firstCome >= 0 && firstTuSei >= 0 && firstCome < firstTuSei) {
    issues.push(`"come un canto" prima di "Tu sei forza" (ritornello spezzato)`);
  }
  if (firstCome === 4 && firstTuSei < 0) {
    issues.push(`possibile ritornello attaccato alla strofa (come in Note di luce)`);
  }

  return issues;
}

async function main() {
  const extractor = new WordExtractor();
  const parsedAll: ParsedSong[] = [];

  for (const src of DOC_SOURCES) {
    const path = join(CANZONIERI, src.file);
    try {
      const doc = await extractor.extract(path);
      const songs = parseDocBody(doc.getBody(), src.tag);
      console.log(`${src.tag}: ${songs.length} canti`);
      parsedAll.push(...songs);
    } catch (e) {
      console.warn(`Skip ${src.file}:`, e instanceof Error ? e.message : e);
    }
  }

  const docByTitle = new Map<string, ParsedSong>();
  for (const s of parsedAll) {
    const k = normTitle(s.title);
    if (!k || pairCount(s.blocks) < 2) continue;
    const prev = docByTitle.get(k);
    if (!prev || scoreParsed(s) > scoreParsed(prev)) docByTitle.set(k, s);
  }

  const rebuildReport: {
    id: string;
    source: string;
    pairs: number;
    lyrics: number;
    action: string;
  }[] = [];
  const auditBefore: Issue[] = [];
  const auditAfter: Issue[] = [];

  let next = CATALOGO_SL_SONGS.map((song) => {
    const before = auditSong(song);
    if (before.length) auditBefore.push({ id: song.id, title: song.title, issues: before });

    if (PROTECTED_IDS.has(song.id)) {
      const { song: cleaned, fixes } = cleanCatalogSong(song);
      rebuildReport.push({
        id: song.id,
        source: "protetto",
        pairs: 0,
        lyrics: 0,
        action: fixes.length ? `protetto+clean:${fixes.join(",")}` : "protetto",
      });
      return cleaned;
    }

    const keys = [normTitle(song.title), song.subtitle ? normTitle(`${song.title} ${song.subtitle}`) : ""].filter(
      Boolean,
    );
    let docSong: ParsedSong | undefined;
    for (const c of keys) {
      docSong = docByTitle.get(c);
      if (docSong) break;
      for (const [k, v] of docByTitle) {
        if ((k.includes(c) || c.includes(k)) && Math.min(k.length, c.length) >= 10) {
          docSong = v;
          break;
        }
      }
      if (docSong) break;
    }

    if (docSong && pairCount(docSong.blocks) >= 3 && lyricCount(docSong.blocks) >= 4) {
      const lines = blocksToLines(docSong.blocks);
      const updated: Song = { ...song, alignedChords: true, lines };
      const { song: cleaned, fixes } = cleanCatalogSong(updated);
      rebuildReport.push({
        id: song.id,
        source: docSong.source,
        pairs: pairCount(docSong.blocks),
        lyrics: lyricCount(docSong.blocks),
        action: `ricostruito${fixes.length ? "+clean" : ""}`,
      });
      return cleaned;
    }

    const { song: cleaned, fixes } = cleanCatalogSong(song);
    rebuildReport.push({
      id: song.id,
      source: "—",
      pairs: 0,
      lyrics: 0,
      action: fixes.length ? `clean-only:${fixes.join(",")}` : "invariato",
    });
    return cleaned;
  });

  for (const song of next) {
    const after = auditSong(song);
    if (after.length) auditAfter.push({ id: song.id, title: song.title, issues: after });
  }

  // Verifica specifica Note di luce
  const ndl = next.find((s) => s.id === "longarone-note-di-luce");
  if (ndl) {
    const texts = ndl.lines.filter((l) => l.type === "lyrics" && l.text.trim()).map((l) => l.text);
    console.log("\n=== NOTE DI LUCE (prime 8 righe testo) ===");
    texts.slice(0, 8).forEach((t, i) => console.log(`${i + 1}. ${t}`));
  }

  const summary = {
    rebuilt: rebuildReport.filter((r) => r.action.startsWith("ricostruito")).length,
    cleaned: rebuildReport.filter((r) => r.action.includes("clean")).length,
    protected: rebuildReport.filter((r) => r.action.startsWith("protetto")).length,
    issuesBefore: auditBefore.length,
    issuesAfter: auditAfter.length,
  };

  const reportPath = join(__dirname, "audit-fix-song-structure-report.json");
  writeFileSync(
    reportPath,
    JSON.stringify({ summary, rebuildReport, auditBefore, auditAfter }, null, 2),
    "utf8",
  );

  console.log("\n=== Riepilogo ===");
  console.log(summary);
  console.log(`Report: ${reportPath}`);
  if (auditAfter.length) {
    console.log(`\nAnomalie residue (${auditAfter.length}):`);
    for (const a of auditAfter.slice(0, 25)) {
      console.log(`- ${a.id}: ${a.issues.join("; ")}`);
    }
  }

  if (DRY) {
    console.log("(dry-run: catalogo NON scritto)");
    return;
  }

  const outPath = join(__dirname, "../src/songs/catalogo-sl.ts");
  const header = `import { Song, SongLine } from "../types";

/** Catalogo sperimentale: Longarone + Seminario + Atteso + wishlist + Loreto + backup import (${next.length} canti). */
const c = (text: string): SongLine => ({ type: "chords", text });
const l = (text: string): SongLine => ({ type: "lyrics", text });
const n = (text: string): SongLine => ({ type: "note", text });

export const CATALOGO_SL_SONGS: Song[] = [
`;
  writeFileSync(outPath, header + next.map(serializeSong).join("\n") + "\n];\n", "utf8");
  console.log(`Scritto: ${outPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
