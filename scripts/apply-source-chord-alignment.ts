/**
 * Applica allineamento accordi dai .doc originali (spazi/colonne preservati)
 * al catalogo SL. Non sovrascrive i canti già corretti a mano (PROTECTED).
 *
 * Fonti: Desktop/Canzonieri/*.doc
 * Run: npx tsx scripts/apply-source-chord-alignment.ts
 * Dry: npx tsx scripts/apply-source-chord-alignment.ts --dry
 */
import { writeFileSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import WordExtractor from "word-extractor";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl";
import type { Song, SongLine } from "../src/types";

const DRY = process.argv.includes("--dry");
const CANZONIERI = join(homedir(), "Desktop", "Canzonieri");

/** Canti già allineati a mano — non toccare. */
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

const NOTE_PREFIX =
  /^(intro|intr\.?|finale|fin\.?|rit\.?|rit:|parlato|\[|t:|f:|m:|strum|solista|tutti|ponte|bridge)/i;
const PAGE_MARK = /^(- \d+ -|\d+ of \d+|-- \d+ of \d+ --)$/i;

const CHORD_TOKEN =
  /\/?(?:Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|Dom)(?:\s*[#b])?(?:\s*-)?(?:\d+|maj|min|7|\(.*?)?/gi;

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
    if (ch === "\t") {
      const pad = 4 - (out.length % 4);
      out += " ".repeat(pad);
    } else out += ch;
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

/** Converte riga accordi preservando le colonne (posizione inizio token). */
function convertChordLinePreserveColumns(raw: string): string {
  const line = tabsToSpaces(fixEncoding(raw));
  const matches: { start: number; end: number; act: string }[] = [];
  const re = new RegExp(CHORD_TOKEN.source, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    const act = toActChord(m[0]);
    if (act.length < 2 && !/^\/?[A-Z]/.test(act)) continue;
    matches.push({ start: m.index, end: m.index + m[0].length, act });
  }
  if (!matches.length) return line.trimEnd();

  const width = Math.max(line.length, ...matches.map((x) => x.start + x.act.length));
  const buf = Array.from({ length: width }, () => " ");
  for (const { start, act } of matches) {
    for (let i = 0; i < act.length; i++) {
      const idx = start + i;
      if (idx < buf.length) buf[idx] = act[i];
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
  if (!t || NOTE_PREFIX.test(t) || PAGE_MARK.test(t)) return false;
  if (/^[a-zà-ù].*[,:;!?….]$/i.test(t) && !/^(do|re|mi|fa|sol|la|si)\b/i.test(t)) return false;
  const tokens = t.split(/\s+/).filter((x) => x !== "-" && x !== "–");
  if (!tokens.length || tokens.length > 30) return false;
  let chordish = 0;
  for (const tok of tokens) {
    // "Fa#" + "-" already split: join heuristic
    if (tokenIsChord(tok) || tokenIsChord(tok.replace(/\s+/g, ""))) chordish++;
    else if (/^#$|^b$|^-$|^\d+$|^7$/.test(tok)) chordish += 0.5;
  }
  return chordish > 0 && chordish / tokens.length >= 0.5;
}

function isLikelyTitle(line: string): boolean {
  const t = fixEncoding(line).trim();
  if (!t || t.length > 70 || t.length < 3) return false;
  if (isChordLine(t)) return false;
  if (NOTE_PREFIX.test(t) || PAGE_MARK.test(t)) return false;
  if (/[,;:]$/.test(t)) return false;
  // titoli spesso MAIUSCOLO o Title Case corto
  const letters = t.replace(/[^A-Za-zÀ-ù]/g, "");
  if (letters.length < 3) return false;
  const upper = letters.replace(/[^A-ZÀ-Ù]/g, "").length;
  if (upper / letters.length >= 0.7) return true;
  // "Note di luce" style
  if (!/[.!?]$/.test(t) && t.split(/\s+/).length <= 8 && !/^(quando|come|tu |e |la |il |che )/i.test(t)) {
    return /^[A-ZÀ-Ù]/.test(t) && !isChordLine(t);
  }
  return false;
}

type ParsedSong = {
  title: string;
  source: string;
  pairs: { chords: string; lyrics: string }[];
  notes: string[];
};

function parseDocBody(body: string, source: string): ParsedSong[] {
  const rawLines = body.split(/\r?\n/).map((l) => l.replace(/\u00a0/g, " "));
  const songs: ParsedSong[] = [];
  let cur: ParsedSong | null = null;
  let pendingChords: string | null = null;

  const flush = () => {
    if (cur && (cur.pairs.length > 0 || cur.notes.length > 0)) songs.push(cur);
    cur = null;
    pendingChords = null;
  };

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    const trimmed = raw.trim();
    if (!trimmed) {
      pendingChords = null;
      continue;
    }
    if (PAGE_MARK.test(trimmed)) continue;

    if (isLikelyTitle(trimmed) && !isChordLine(raw)) {
      // nuovo canto se abbiamo già contenuto, oppure titolo iniziale
      const nextFew = rawLines.slice(i + 1, i + 6).map((l) => l.trim()).filter(Boolean);
      const hasMusicSoon = nextFew.some((l) => isChordLine(l) || NOTE_PREFIX.test(l));
      if (hasMusicSoon || (cur && cur.pairs.length > 2)) {
        flush();
        cur = { title: fixEncoding(trimmed), source, pairs: [], notes: [] };
        continue;
      }
    }

    if (!cur) {
      if (isLikelyTitle(trimmed)) {
        cur = { title: fixEncoding(trimmed), source, pairs: [], notes: [] };
      }
      continue;
    }

    if (NOTE_PREFIX.test(trimmed) || /^\[[^\]]+\]$/.test(trimmed)) {
      cur.notes.push(trimmed);
      pendingChords = null;
      continue;
    }

    if (isChordLine(raw)) {
      pendingChords = convertChordLinePreserveColumns(raw);
      continue;
    }

    // testo
    if (pendingChords != null) {
      cur.pairs.push({ chords: pendingChords, lyrics: fixEncoding(trimmed) });
      pendingChords = null;
    } else {
      // verso senza accordi sopra (ripete schema) — salta per allineamento
    }
  }
  flush();
  return songs;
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

function lyricKey(s: string): string {
  return normTitle(s).slice(0, 48);
}

function applyPairsToSong(
  song: Song,
  pairs: { chords: string; lyrics: string }[],
): { song: Song; replaced: number } {
  const byLyric = new Map<string, string>();
  for (const p of pairs) {
    const k = lyricKey(p.lyrics);
    if (k.length >= 8) byLyric.set(k, p.chords);
  }

  let replaced = 0;
  const out: SongLine[] = [];
  for (let i = 0; i < song.lines.length; i++) {
    const ln = song.lines[i];
    if (ln.type === "chords" && song.lines[i + 1]?.type === "lyrics") {
      const lyrics = song.lines[i + 1].text;
      const k = lyricKey(lyrics);
      const chords = byLyric.get(k);
      if (chords) {
        out.push({ type: "chords", text: chords });
        replaced++;
      } else {
        out.push(ln);
      }
    } else {
      out.push(ln);
    }
  }
  return {
    song: {
      ...song,
      alignedChords: song.alignedChords || replaced > 0,
      lines: out,
    },
    replaced,
  };
}

/**
 * Se il DOC ha abbastanza coppie, ricostruisce le linee del canto
 * dallo schema originale (spazi reali). Altrimenti prova sostituzione per testo.
 */
function applyDocToSong(
  song: Song,
  doc: ParsedSong,
): { song: Song; replaced: number; mode: string } {
  if (doc.pairs.length >= 4) {
    const lines: SongLine[] = [];
    for (const n of doc.notes.slice(0, 3)) {
      lines.push({ type: "note", text: n });
    }
    for (const p of doc.pairs) {
      lines.push({ type: "chords", text: p.chords });
      lines.push({ type: "lyrics", text: p.lyrics });
    }
    const docLyricKeys = new Set(doc.pairs.map((p) => lyricKey(p.lyrics)));
    let appending = false;
    for (let i = 0; i < song.lines.length; i++) {
      const ln = song.lines[i];
      if (ln.type === "lyrics" && ln.text.trim()) {
        const k = lyricKey(ln.text);
        if (!docLyricKeys.has(k) && k.length >= 12) {
          const covered = [...docLyricKeys].some(
            (dk) => dk.startsWith(k.slice(0, 20)) || k.startsWith(dk.slice(0, 20)),
          );
          if (!covered) {
            appending = true;
            if (song.lines[i - 1]?.type === "chords") {
              lines.push(song.lines[i - 1]);
            }
            lines.push(ln);
            continue;
          }
        }
      }
      if (appending && (ln.type === "note" || ln.type === "lyrics" || ln.type === "chords")) {
        lines.push(ln);
      }
    }

    return {
      song: { ...song, alignedChords: true, lines },
      replaced: doc.pairs.length,
      mode: "ricostruito-da-doc",
    };
  }

  const { song: updated, replaced } = applyPairsToSong(song, doc.pairs);
  return { song: updated, replaced, mode: replaced > 0 ? "sostituzione-testo" : "match-0" };
}

type ReportRow = {
  id: string;
  title: string;
  source: string;
  docTitle: string;
  pairsInDoc: number;
  replaced: number;
  status: string;
};

async function main() {
  const extractor = new WordExtractor();
  const parsedAll: ParsedSong[] = [];

  for (const src of DOC_SOURCES) {
    const path = join(CANZONIERI, src.file);
    try {
      const doc = await extractor.extract(path);
      const body = doc.getBody();
      const songs = parseDocBody(body, src.tag);
      console.log(`${src.tag}: ${songs.length} canti parsati (${body.length} chars)`);
      parsedAll.push(...songs);
    } catch (e) {
      console.warn(`Skip ${src.file}:`, e instanceof Error ? e.message : e);
    }
  }

  // indice DOC per titolo normalizzato (prima fonte vince; longarone preferito)
  const priority = ["longarone", "seminario", "atteso", "genrosso", "indice2007"];
  parsedAll.sort((a, b) => priority.indexOf(a.source) - priority.indexOf(b.source));

  const docByTitle = new Map<string, ParsedSong>();
  for (const s of parsedAll) {
    const k = normTitle(s.title);
    if (!k || s.pairs.length < 2) continue;
    const prev = docByTitle.get(k);
    // preferisci più coppie accordi/testo; a parità, priorità fonte
    if (
      !prev ||
      s.pairs.length > prev.pairs.length ||
      (s.pairs.length === prev.pairs.length &&
        priority.indexOf(s.source) < priority.indexOf(prev.source))
    ) {
      docByTitle.set(k, s);
    }
  }

  const report: ReportRow[] = [];
  const nextSongs = CATALOGO_SL_SONGS.map((song) => {
    if (PROTECTED_IDS.has(song.id)) {
      report.push({
        id: song.id,
        title: song.title,
        source: "—",
        docTitle: "—",
        pairsInDoc: 0,
        replaced: 0,
        status: "protetto (manuale ok)",
      });
      return song;
    }

    const candidates = [
      normTitle(song.title),
      song.subtitle ? normTitle(`${song.title} ${song.subtitle}`) : "",
    ].filter(Boolean);

    let docSong: ParsedSong | undefined;
    for (const c of candidates) {
      docSong = docByTitle.get(c);
      if (docSong) break;
      // match parziale: titolo catalogo contenuto nel DOC o viceversa
      for (const [k, v] of docByTitle) {
        if (k.includes(c) || c.includes(k)) {
          if (Math.min(k.length, c.length) >= 10) {
            docSong = v;
            break;
          }
        }
      }
      if (docSong) break;
    }

    if (!docSong) {
      report.push({
        id: song.id,
        title: song.title,
        source: "—",
        docTitle: "—",
        pairsInDoc: 0,
        replaced: 0,
        status: "nessun match DOC",
      });
      return song;
    }

    const { song: updated, replaced, mode } = applyDocToSong(song, docSong);
    report.push({
      id: song.id,
      title: song.title,
      source: docSong.source,
      docTitle: docSong.title,
      pairsInDoc: docSong.pairs.length,
      replaced,
      status:
        mode === "ricostruito-da-doc"
          ? "aggiornato (da DOC)"
          : mode === "sostituzione-testo"
            ? "aggiornato"
            : "match ma 0 sostituzioni",
    });
    return updated;
  });

  const updated = report.filter((r) => r.status.startsWith("aggiornato")).length;
  const protectedN = report.filter((r) => r.status.startsWith("protetto")).length;
  const unmatched = report.filter((r) => r.status === "nessun match DOC").length;

  const reportPath = join(__dirname, "apply-source-chord-alignment-report.json");
  writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");

  console.log("\n=== Riepilogo ===");
  console.log(`Catalogo: ${CATALOGO_SL_SONGS.length}`);
  console.log(`Aggiornati: ${updated}`);
  console.log(`Protetti: ${protectedN}`);
  console.log(`Senza match DOC: ${unmatched}`);
  console.log(`Report: ${reportPath}`);

  if (DRY) {
    console.log("(dry-run: catalogo NON modificato)");
    return;
  }

  const outPath = join(__dirname, "../src/songs/catalogo-sl.ts");
  const header = `import { Song, SongLine } from "../types";

/** Catalogo sperimentale: Longarone + Seminario + Atteso + wishlist + Loreto + backup import (${nextSongs.length} canti). */
const c = (text: string): SongLine => ({ type: "chords", text });
const l = (text: string): SongLine => ({ type: "lyrics", text });
const n = (text: string): SongLine => ({ type: "note", text });

export const CATALOGO_SL_SONGS: Song[] = [
`;
  writeFileSync(outPath, header + nextSongs.map(serializeSong).join("\n") + "\n];\n", "utf8");
  console.log(`Scritto: ${outPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
