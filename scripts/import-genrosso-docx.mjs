/**
 * Importa canti Gen Rosso da Canti Genrosso.docx e aggiorna attribuzioni.
 * Run: node scripts/import-genrosso-docx.mjs [--dry-run]
 */
import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync, rmSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const DRY_RUN = process.argv.includes("--dry-run");

const DOCX_CANDIDATES = [
  join(__dirname, "Canti-Genrosso.docx"),
  "c:/Users/picco/canzoniere-act/scripts/Canti-Genrosso.docx",
  "c:/Users/picco/Desktop/Canzonieri/Canti Genrosso.docx",
];
const TXT_PATH = join(__dirname, "genrosso-docx.txt");

/** Canti nel doc senza riga "Gen Rosso" ma presenti nell'indice. */
const UNTAGGED_TITLES = [
  "Making space",
  "Gennaro",
  "Metropolitana",
  "Videomania",
  "Tu cosa fai",
  "Free",
  "Give love",
  "Liberati saremo",
  "Lavori in corso",
  "Mother Earth",
  "Boomerang",
  "Tutto è ok",
  "Secure",
  "What's going down",
  "Desolata",
  "Tu cosa fai",
  "Ricominciare",
  "La legge della vita",
  "Pace",
  "Controcorrente",
  "Come un grande fiume",
  "Dall'aurora del mattino",
  "Ci sarà un domani",
  "Una storia che cambia",
  "Madre dolcissima",
  "Signore pietà",
  "Cantate al Signore",
  "Sei Dio",
  "Cosa avremo in cambio",
  "Dove tu sei",
  "Guardando lontano",
  "Se siamo uniti ('87)",
  "Che gioia ci dà",
  "Ho tanta gioia",
  "Grazie mamma",
  "Ama e capirai",
  "Venite alla festa",
  "My life for you",
  "Se un giorno",
  "And the day will dawn",
  "Sei lì",
  "Vorrei che il tempo si fermasse",
  "Constellation",
  "Matin d'un monde nouveau",
  "Prisme",
  "Chercher avec toi, Marie",
];

const NOTE_PREFIX = /^(intro|intr\.?|finale|fin\.?|rit\.|rit:|parlato|\[|t:|f:|m:|strum|solista|tutti|note strofa)/i;
const PAGE_MARK = /^(- \d+ -|\d+ of \d+--?|-- \d+ of \d+ --)$/;
const METADATA_RE =
  /^(gen rosso|genrosso|work in progress|lavori in corso|20 anni di gen rosso|index|footnote)$/i;

const SOLFEGE_ROOT = /^(Do|Re|Mi|Fa|Sol|La|Si)(?:#|b|-)?(?:\d+|\+|\(.*)?$/i;
const LATIN_CHORD =
  /^(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|Dom|L[ae]|Mib|Fa#|Do#|Sol#|Re#|La#|Mi#)(?:#|b|-)?(?:\d+|maj|min|7|\+|\(.*)?$|^\/(Do|Re|Mi|Fa|Sol|La|Si)$/i;

function fixEncoding(s) {
  return s
    .replace(/\uFFFD/g, "'")
    .replace(/�/g, "'")
    .replace(/'/g, "'")
    .replace(/'/g, "'")
    .replace(/"/g, '"')
    .replace(/"/g, '"')
    .replace(/…/g, "...")
    .trim();
}

function prepLine(raw) {
  return fixEncoding(raw)
    .replace(/\t+/g, "  ")
    .replace(/\b(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|L[ae]|Mib)\s+-/gi, "$1-")
    .replace(/\s+/g, " ")
    .trim();
}

function normTitle(s) {
  return fixEncoding(s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[''`´']/g, "'")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const UNTAGGED_NORM = new Set(UNTAGGED_TITLES.map(normTitle));
const LYRIC_ONLY_TITLES = new Set(["making space", "gennaro"].map(normTitle));

function normLyrics(s) {
  return normTitle(s);
}

function cleanTitle(raw) {
  let t = fixEncoding(raw).trim();
  const paren = t.match(/^\((.+)\)$/);
  if (paren) t = paren[1].trim();
  return t;
}

function slugify(title) {
  return normTitle(title).replace(/\s+/g, "-").slice(0, 48) || "canto";
}

function hasGenRossoAttr(subtitle) {
  return Boolean(subtitle && /gen\s*rosso|gen\s*r\.?\b/i.test(subtitle));
}

function mergeGenRossoSubtitle(existing) {
  if (!existing?.trim()) return "Gen Rosso";
  if (hasGenRossoAttr(existing)) {
    const ton = existing.match(/\(in\s[^)]+\)/i)?.[0];
    const rest = existing
      .replace(/gen\s*rosso|gen\s*r\.?/gi, "")
      .replace(/\(in\s[^)]+\)/i, "")
      .trim();
    if (ton && rest) return `Gen Rosso ${ton} — ${rest}`;
    if (ton) return `Gen Rosso ${ton}`;
    if (rest) return `Gen Rosso — ${rest}`;
    return "Gen Rosso";
  }
  if (/^in\s/i.test(existing.trim())) return `Gen Rosso (${existing.trim()})`;
  if (/^\([^)]+\)$/.test(existing.trim())) return `Gen Rosso ${existing.trim()}`;
  if (/fanelli|frisina|buttazzo|giombini|ricci|verde|sequeri|auricchio|marani|machetta|sansoni|chieffo/i.test(existing)) {
    return null;
  }
  return `Gen Rosso (${existing.trim()})`;
}

function extractDocxText(docxPath) {
  const extractDir = join(__dirname, "_genrosso-import-docx");
  const zipPath = join(__dirname, "_genrosso-import.zip");
  mkdirSync(extractDir, { recursive: true });
  copyFileSync(docxPath, zipPath);
  rmSync(join(extractDir, "word"), { recursive: true, force: true });
  execSync(
    `powershell -NoProfile -Command "Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force"`,
    { stdio: "pipe" },
  );
  const xml = readFileSync(join(extractDir, "word", "document.xml"), "utf8");
  return xml
    .replace(/<w:tab[^/]*\/>/g, "\t")
    .replace(/<w:br[^/]*\/>/g, "\n")
    .replace(/<w:p[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\r/g, "");
}

function ensureLines() {
  const docxPath = DOCX_CANDIDATES.find((p) => existsSync(p));
  if (docxPath) {
    const text = extractDocxText(docxPath);
    const lines = text
      .split(/\n+/)
      .map((l) => prepLine(l.replace(/\t+/g, "  ")))
      .filter(Boolean);
    writeFileSync(TXT_PATH, lines.join("\n"), "utf8");
    return lines;
  }
  if (!existsSync(TXT_PATH)) throw new Error("Manca il file docx e genrosso-docx.txt");
  return readFileSync(TXT_PATH, "utf8")
    .split(/\n/)
    .map((l) => prepLine(l))
    .filter(Boolean);
}

function tokenIsChord(tok) {
  if (tok === "-" || tok === "–") return false;
  const cleaned = tok.replace(/^\//, "").replace(/^\(/, "").replace(/\)$/, "");
  if (SOLFEGE_ROOT.test(cleaned)) return true;
  if (LATIN_CHORD.test(cleaned)) return true;
  if (tok.includes("/")) {
    return tok.split("/").every((p) => {
      const x = p.replace(/^\(/, "").replace(/\)$/, "");
      return SOLFEGE_ROOT.test(x) || LATIN_CHORD.test(x);
    });
  }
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
  if (chordish === 0) return false;
  return chordish / tokens.length >= 0.45;
}

function toActChordToken(tok) {
  const slashParts = tok.split("/");
  return slashParts
    .map((part) => {
      let p = part.replace(/^\(/, "").replace(/\)$/, "");
      const m = p.match(/^(\/)?([A-Za-z#]{1,5})(#|b|-)?(\d+|\+|\(.*)?$/);
      if (!m) {
        const sol = p.match(/^(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|Mib|Fa#|Do#|Sol#|Re#|La#|Mi#)(#|b|-)?(\d+)?$/i);
        if (sol) {
          const map = {
            do: "DO",
            re: "RE",
            mi: "MI",
            fa: "FA",
            sol: "SOL",
            la: "LA",
            si: "SI",
            sib: "SIB",
            lab: "LAB",
            mib: "MIB",
            "fa#": "FA#",
            "do#": "DO#",
            "sol#": "SOL#",
            "re#": "RE#",
            "la#": "LA#",
            "mi#": "MI#",
          };
          let out = map[sol[1].toLowerCase()] || sol[1].toUpperCase();
          if (sol[2] === "b") out += "b";
          else if (sol[2] === "-") out += "-";
          else if (sol[2] === "#") out += "#";
          if (sol[3]) out += sol[3];
          return out;
        }
        return p.toUpperCase();
      }
      const prefix = m[1] || "";
      let note = m[2];
      let acc = m[3] || "";
      const tail = m[4] || "";
      const map = { Do: "DO", Re: "RE", Mi: "MI", Fa: "FA", Sol: "SOL", La: "LA", Si: "SI" };
      let out = map[note.replace(/#|-/g, "")] || note.toUpperCase();
      if (acc === "b") {
        const flatMap = { DO: "DO-", RE: "RE-", MI: "MI-", FA: "FA-", SOL: "SOL-", LA: "LA-", SI: "SI-" };
        out = flatMap[out] || `${out}b`;
      } else if (acc === "-") out += "-";
      else if (acc === "#") out += "#";
      return prefix + out + tail;
    })
    .join("/");
}

function formatChords(line) {
  const tokens = prepLine(line).split(/\s+/).filter((x) => x !== "-" && x !== "–");
  return tokens.map(toActChordToken).join("  ");
}

function classifyLine(line) {
  const t = prepLine(line);
  if (!t || PAGE_MARK.test(t) || METADATA_RE.test(t)) return null;
  if (/^\d+\s*$/.test(t)) return null;
  if (NOTE_PREFIX.test(t) || /^\[.+\]$/.test(t)) {
    const note = t.startsWith("[") ? t : `[${t.replace(/:$/, "").toUpperCase()}]`;
    return { type: "note", text: note };
  }
  if (/^(intro|intr|finale|fin\.?|rit\.?):?\s/i.test(t)) {
    return { type: "note", text: `[${t.replace(/:$/, "").toUpperCase()}]` };
  }
  if (isChordLine(t)) return { type: "chords", text: formatChords(t) };
  return { type: "lyrics", text: t };
}

function findSongStarts(lines) {
  const starts = new Map();
  for (let i = 0; i < lines.length; i++) {
    if (/^gen\s*rosso$/i.test(lines[i]) && i > 0) {
      const title = cleanTitle(lines[i - 1]);
      if (title && !METADATA_RE.test(title)) starts.set(i - 1, { index: i - 1, title, tagged: true });
    }
  }
  for (let i = 0; i < lines.length; i++) {
    const title = cleanTitle(lines[i]);
    if (!UNTAGGED_NORM.has(normTitle(title))) continue;
    if (starts.has(i)) continue;
    const near = lines.slice(i + 1, i + 5).map(prepLine).filter(Boolean);
    let ok = near.some(isChordLine) || near.some((x) => /^gen\s*rosso$/i.test(x));
    if (!ok && LYRIC_ONLY_TITLES.has(normTitle(title)) && near.some((x) => x.length > 8)) ok = true;
    if (!ok) continue;
    starts.set(i, { index: i, title, tagged: false });
  }
  return [...starts.values()].sort((a, b) => a.index - b.index);
}

function isLyricLike(line) {
  const t = prepLine(line);
  if (!t) return true;
  if (/^[a-zà-ù]/.test(t)) return true;
  if (/[,:;!?]$/.test(t) && !/^(do|re|mi|fa|sol|la|si)\b/i.test(t)) return true;
  if (/\.\.\.$/.test(t)) return true;
  if (t.split(" ").length > 10 && /[a-zà-ù]/.test(t)) return true;
  return false;
}

function isBoundaryTitle(line, currentTitle) {
  const t = cleanTitle(line);
  const n = normTitle(t);
  if (!n || n === normTitle(currentTitle)) return false;
  if (!UNTAGGED_NORM.has(n)) return false;
  return prepLine(line).length <= 55 && !isLyricLike(line);
}

function parseSongBody(lines, startIdx, endIdx, currentTitle) {
  let i = startIdx + 1;
  if (i < endIdx && /^gen\s*rosso$/i.test(lines[i])) i++;
  if (i < endIdx && /^\([A-Za-z#-]+\)$/.test(lines[i])) i++;
  if (i < endIdx && /^\(in\s/i.test(lines[i])) i++;
  const body = [];
  for (; i < endIdx; i++) {
    if (body.length > 8 && isBoundaryTitle(lines[i], currentTitle)) break;
    const cl = classifyLine(lines[i]);
    if (cl) body.push(cl);
  }
  return body;
}

function parseGenRossoSongs(lines) {
  const starts = findSongStarts(lines);
  const songs = [];
  for (let s = 0; s < starts.length; s++) {
    const start = starts[s];
    const end = s + 1 < starts.length ? starts[s + 1].index : lines.length;
    const body = parseSongBody(lines, start.index, end, start.title);
    if (body.length < 3) continue;
    const lyrics = body.filter((l) => l.type === "lyrics");
    if (lyrics.length < 2 && !/making space/i.test(start.title)) continue;
    songs.push({
      title: start.title,
      subtitle: "Gen Rosso",
      lines: body,
      firstLyric: lyrics[0]?.text ?? "",
      lyricsText: lyrics.map((l) => l.text).join(" "),
      tagged: start.tagged,
    });
  }
  const best = new Map();
  for (const song of songs) {
    const key = normTitle(song.title);
    const score = song.lines.length;
    const prev = best.get(key);
    if (!prev || score > prev.score) best.set(key, { song, score });
  }
  return [...best.values()].map((x) => x.song);
}

function guessSection(title) {
  const full = title.toLowerCase();
  if (/avvento|natale|nascer|maria|madre|desolata/.test(full)) return "M";
  if (/pasqua|resurrezione|croce/.test(full)) return "P";
  if (/gloria|agnello|santo|alleluia|kyrie|pietà|signore pietà/.test(full)) return "B";
  if (/pane del ciel|offertorio/.test(full)) return "E";
  if (/pace|hopes of peace/.test(full)) return "H";
  return "C";
}

function loadCatalog() {
  const catalog = [];
  for (const rel of ["src/songs/index.ts", "src/songs/imported.ts"]) {
    const text = readFileSync(join(ROOT, rel), "utf8");
    for (const block of text.split(/\n  \{/).slice(1)) {
      const idM = block.match(/^\s*id:\s*"([^"]+)"/m);
      const codeM = block.match(/^\s*code:\s*"([^"]+)"/m);
      const titleM = block.match(/^\s*title:\s*"((?:\\.|[^"\\])*)"/m);
      const subM = block.match(/^\s*subtitle:\s*"((?:\\.|[^"\\])*)"/m);
      if (!idM || !titleM) continue;
      const lyrics = [...block.matchAll(/^\s*l\("((?:\\.|[^"\\])*)"\)/gm)].map((m) => m[1].replace(/\\"/g, '"'));
      catalog.push({
        id: idM[1],
        code: codeM?.[1] ?? "",
        title: titleM[1].replace(/\\"/g, '"'),
        subtitle: subM?.[1]?.replace(/\\"/g, '"'),
        file: rel,
        firstLyric: lyrics[0] ?? "",
        lyricsText: lyrics.join(" "),
      });
    }
  }
  return catalog;
}

function lyricsSimilarity(a, b) {
  const na = normLyrics(a);
  const nb = normLyrics(b);
  if (!na || !nb) return 0;
  if (na.includes(nb.slice(0, 30)) || nb.includes(na.slice(0, 30))) return 0.95;
  const aw = na.split(" ").filter((w) => w.length > 3);
  const bw = new Set(nb.split(" "));
  if (!aw.length) return 0;
  return aw.filter((w) => bw.has(w)).length / aw.length;
}

function findCatalogMatch(song, catalog) {
  const tn = normTitle(song.title);
  const byTitle = catalog.filter((c) => normTitle(c.title) === tn);
  if (!byTitle.length) return null;
  if (byTitle.length === 1) return { match: byTitle[0], score: lyricsSimilarity(song.lyricsText, byTitle[0].lyricsText) };
  let best = byTitle[0];
  let bestScore = 0;
  for (const c of byTitle) {
    const score = lyricsSimilarity(song.lyricsText, c.lyricsText);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return { match: best, score: bestScore };
}

function songQualityOk(song) {
  if (/^\([^)]+\)\s*$/.test(song.title.trim())) return "paren-only title";
  const lyrics = song.lines.filter((l) => l.type === "lyrics");
  const chords = song.lines.filter((l) => l.type === "chords");
  if (lyrics.length < 2) return "too few lyrics";
  if (chords.length < 1 && !LYRIC_ONLY_TITLES.has(normTitle(song.title))) return "missing chords";
  return null;
}

function esc(s) {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function genSongBlock(song, id, sectionId, code) {
  const lines = song.lines
    .map((l) => {
      if (l.type === "chords") return `      c("${esc(l.text)}"),`;
      if (l.type === "note") return `      n("${esc(l.text)}"),`;
      return `      l("${esc(l.text)}"),`;
    })
    .join("\n");
  return `  {
    id: "${id}",
    code: "${code}",
    title: "${esc(song.title)}",
    subtitle: "Gen Rosso",
    sectionId: "${sectionId}",
    lines: [
${lines}
    ],
  },`;
}

function appendToImported(blocks) {
  const path = join(ROOT, "src/songs/imported.ts");
  let content = readFileSync(path, "utf8").trimEnd();
  if (!content.endsWith("];")) throw new Error("imported.ts non termina con ];");
  content = content.slice(0, -2).trimEnd();
  if (content.endsWith(",")) content = content.slice(0, -1);
  writeFileSync(path, `${content},\n${blocks.join("\n")}\n];\n`, "utf8");
}

function patchSubtitle(relPath, id, subtitle) {
  const path = join(ROOT, relPath);
  const parts = readFileSync(path, "utf8").split(/\n  \{/);
  let ok = false;
  for (let i = 1; i < parts.length; i++) {
    if (!parts[i].match(new RegExp(`^\\s*id:\\s*"${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`))) continue;
    if (/^\s*subtitle:/m.test(parts[i])) {
      parts[i] = parts[i].replace(/^\s*subtitle:\s*"((?:\\.|[^"\\])*)",\n/m, `    subtitle: "${esc(subtitle)}",\n`);
    } else {
      parts[i] = parts[i].replace(/^(\s*title:[^\n]+\n)/m, `$1    subtitle: "${esc(subtitle)}",\n`);
    }
    ok = true;
    break;
  }
  if (!ok) throw new Error(`id ${id} non trovato`);
  writeFileSync(path, parts.join("\n  {"), "utf8");
}

const lines = ensureLines();
const parsed = parseGenRossoSongs(lines);
const catalog = loadCatalog();
const usedIds = new Set(catalog.map((s) => s.id));
const usedCodes = new Set(catalog.map((s) => s.code));
function nextGrCode(usedCodes) {
  let n = 1;
  while (usedCodes.has(`GR${String(n).padStart(3, "0")}`)) n += 1;
  const code = `GR${String(n).padStart(3, "0")}`;
  usedCodes.add(code);
  return code;
}

const report = {
  dryRun: DRY_RUN,
  sourceLines: lines.length,
  parsed: parsed.length,
  imported: [],
  updated: [],
  skipped: [],
};

const toImport = [];
const toUpdate = [];

for (const song of parsed) {
  const q = songQualityOk(song);
  if (q) {
    report.skipped.push({ title: song.title, reason: q });
    continue;
  }

  const matchInfo = findCatalogMatch(song, catalog);
  if (matchInfo && matchInfo.score >= 0.35) {
    const { match, score } = matchInfo;
    const newSub = mergeGenRossoSubtitle(match.subtitle);
    if (newSub === null) {
      report.skipped.push({ title: song.title, reason: "other_author", catalogId: match.id });
      continue;
    }
    if (match.subtitle === newSub) {
      report.skipped.push({ title: song.title, reason: "already_attributed", catalogId: match.id });
      continue;
    }
    if (hasGenRossoAttr(match.subtitle) && mergeGenRossoSubtitle(match.subtitle) === match.subtitle) {
      report.skipped.push({ title: song.title, reason: "already_attributed", catalogId: match.id });
      continue;
    }
    toUpdate.push({ match, newSubtitle: newSub, score, docTitle: song.title });
    continue;
  }

  if (matchInfo && matchInfo.score < 0.35) {
    report.skipped.push({
      title: song.title,
      reason: "title_match_low_lyrics",
      catalogId: matchInfo.match.id,
      score: matchInfo.score,
    });
    continue;
  }

  let id = `genrosso-${slugify(song.title)}`;
  let n = 2;
  while (usedIds.has(id)) id = `genrosso-${slugify(song.title)}-${n++}`;
  usedIds.add(id);
  const code = nextGrCode(usedCodes);
  toImport.push({ song, id, code, sectionId: guessSection(song.title) });
}

if (!DRY_RUN) {
  for (const u of toUpdate) patchSubtitle(u.match.file, u.match.id, u.newSubtitle);
  if (toImport.length) appendToImported(toImport.map((x) => genSongBlock(x.song, x.id, x.sectionId, x.code)));
}

report.imported = toImport.map((x) => ({ id: x.id, code: x.code, title: x.song.title, lines: x.song.lines.length }));
report.updated = toUpdate.map((u) => ({
  id: u.match.id,
  code: u.match.code,
  title: u.match.title,
  oldSubtitle: u.match.subtitle,
  newSubtitle: u.newSubtitle,
  score: u.score,
  docTitle: u.docTitle,
}));

writeFileSync(join(__dirname, "import-genrosso-docx-report.json"), JSON.stringify(report, null, 2), "utf8");

console.log("=== Import Gen Rosso DOCX ===");
console.log(`Righe sorgente: ${report.sourceLines}`);
console.log(`Parsati: ${report.parsed}`);
console.log(`Importati: ${report.imported.length}`);
console.log(`Attribuzioni aggiornate: ${report.updated.length}`);
console.log(`Saltati: ${report.skipped.length}`);
if (DRY_RUN) console.log("(dry-run)");
console.log("\n--- IMPORTATI ---");
for (const s of report.imported) console.log(`• ${s.code} ${s.title}`);
console.log("\n--- AGGIORNATI ---");
for (const s of report.updated) console.log(`• ${s.code} «${s.title}»: «${s.oldSubtitle ?? ""}» → «${s.newSubtitle}»`);
