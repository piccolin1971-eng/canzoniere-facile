/**
 * Shared helpers for Loreto PDF import (chords/lyrics + QR regions).
 */
import { createCanvas, loadImage } from "canvas";
import jsQR from "jsqr";

export const PDF_PATH =
  "c:/Users/picco/Desktop/Canzonieri/ParrocchiaDuomoLoreto_LibroCanti.pdf";
export const PDFTOPPM =
  "C:/Users/picco/AppData/Local/Microsoft/WinGet/Packages/oschwartz10612.Poppler_Microsoft.Winget.Source_8wekyb3d8bbwe/poppler-25.07.0/Library/bin/pdftoppm.exe";

export const LORETO_PAGE_HEADER = /^CANTI LITURGICI/i;
export const AUDIO_LABEL = /^AUDIO\s+(\d+)\s*$/i;
export const SPARTITO_LABEL = /^SPARTITO\s+(\d+)\s*$/i;
export const SONG_START = /^(\d+)\.\s+(.+)$/;

const NOTE_PREFIX = /^(intro|intr\.?|finale|fin\.?|rit\.|rit:|parlato|\[|t:|f:|m:|strum|solista|tutti)/i;
const PAGE_MARK = /^(- \d+ -|\d+ of \d+--?|-- \d+ of \d+ --)$/;
const METADATA_RE =
  /Autore sconosciuto|Parrocchia di S\. Maria|Belluno|CANTI LITURGICI/i;
const LYRIC_TITLE_REJECT =
  /^[\*\s]|\.{2,}|\b2x\b$|,\s*(Signore|Cristo|alleluia|pietà|noi|tu|ti|di)\b|^(abbi|accogli|ti |noi |la |il |che |per |con |una |e |a )/i;
const SOLFEGE_ROOT = /^(Do|Re|Mi|Fa|Sol|La|Si)(?:#|b|-)?(?:\d+|\+|\(.*)?$/i;
const LATIN_CHORD = /^(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|Dom|L[ae])(?:#|b|-)?(?:\d+|maj|min|7|\+|\(.*)?$|^\/(Do|Re|Mi|Fa|Sol|La|Si)$/i;
const ROLE_TITLE_RE = /^(SOLISTA|CORO|DONNE|UOMINI|ENTRAMBI|TUTTI)\b/i;

export function fixEncoding(s) {
  return s
    .replace(/\uFFFD/g, "'")
    .replace(/'/g, "'")
    .replace(/'/g, "'")
    .replace(/"/g, '"')
    .replace(/"/g, '"')
    .replace(/…/g, "...")
    .trim();
}

export function prepLine(raw) {
  return fixEncoding(raw)
    .replace(/\t+/g, "  ")
    .replace(/\b(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|L[ae])\s+-/gi, "$1-")
    .replace(/\s+/g, " ")
    .trim();
}

export function splitTitle(raw) {
  const t = fixEncoding(raw);
  const paren = t.match(/^(.+?)\s*\((.+)\)\s*$/);
  if (paren) return { title: paren[1].trim(), subtitle: paren[2].trim() };
  return { title: t, subtitle: undefined };
}

function tokenIsChord(tok) {
  if (tok === "-" || tok === "–") return false;
  const cleaned = tok.replace(/^\//, "").replace(/^\(/, "").replace(/\)$/, "");
  if (SOLFEGE_ROOT.test(cleaned) || LATIN_CHORD.test(cleaned)) return true;
  if (tok.includes("/")) {
    return tok.split("/").every((p) => {
      const x = p.replace(/^\(/, "").replace(/\)$/, "");
      return SOLFEGE_ROOT.test(x) || LATIN_CHORD.test(x);
    });
  }
  return false;
}

export function isChordLine(line) {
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
  return slashParts
    .map((part) => {
      let p = part.replace(/^\(/, "").replace(/\)$/, "");
      const m = p.match(/^(\/)?([A-Za-z]{1,4})(#|b|-)?(\d+|\+|\(.*)?$/);
      if (!m) {
        const sol = p.match(/^(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab)(#|b|-)?(\d+)?$/i);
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
      const acc = m[3] || "";
      const tail = m[4] || "";
      note = note.charAt(0).toUpperCase() + note.slice(1).toLowerCase();
      const map = { Do: "DO", Re: "RE", Mi: "MI", Fa: "FA", Sol: "SOL", La: "LA", Si: "SI" };
      let out = map[note] || note.toUpperCase();
      if (acc === "b") {
        const flatMap = {
          DO: "DO-",
          RE: "RE-",
          MI: "MI-",
          FA: "FA-",
          SOL: "SOL-",
          LA: "LA-",
          SI: "SI-",
        };
        out = flatMap[out] || `${out}b`;
      } else if (acc === "-") out += "-";
      else if (acc === "#") out += "#";
      return prefix + out + tail;
    })
    .join("/");
}

function formatChords(line) {
  return prepLine(line)
    .split(/\s+/)
    .filter((x) => x !== "-" && x !== "–")
    .map(toActChordToken)
    .join("  ");
}

export function classifyLine(line) {
  const t = prepLine(line);
  if (!t || PAGE_MARK.test(t) || /^\d+\s*$/.test(t)) return null;
  if (LORETO_PAGE_HEADER.test(t)) return null;
  if (ROLE_TITLE_RE.test(t)) return { type: "note", text: `[${t.replace(/:$/, "").toUpperCase()}]` };
  if (NOTE_PREFIX.test(t) || /^\[.+\]$/.test(t)) {
    return { type: "note", text: t.startsWith("[") ? t : `[${t.replace(/:$/, "").toUpperCase()}]` };
  }
  if (/^(intro|intr|finale|fin\.?|rit\.?):?\s/i.test(t)) {
    return { type: "note", text: `[${t.replace(/:$/, "").toUpperCase()}]` };
  }
  if (isChordLine(t)) return { type: "chords", text: formatChords(t) };
  return { type: "lyrics", text: t };
}

export function isYoutubeUrl(url) {
  return /youtube\.com|youtu\.be/i.test(url);
}

export function isScoreUrl(url) {
  if (!url) return false;
  if (isYoutubeUrl(url)) return false;
  return /drive\.google|docs\.google|dropbox|onedrive|pdf|spartito|musescore|flat\.io/i.test(url) || /^https?:\/\//i.test(url);
}

export function guessSection(title, subtitle) {
  const full = `${title} ${subtitle || ""}`.toLowerCase();
  if (/avvento|natale|adeste|stelle|bethlem|noel|pastor|presepe/.test(full)) return "N";
  if (/pasqua|risort|quaresima|croce|passion|venerdì santo/.test(full)) return "P";
  if (/ave maria|maria|marian|madre/.test(full)) return "M";
  if (/kyrie|pietà|peniten|perdon|scusa signore|confession/.test(full)) return "A";
  if (/^gloria|gloria,|gloria a|gloria in excelsis|il signore è la luce/.test(full)) return "B";
  if (/agnello di dio|agnus dei/.test(full)) return "L";
  if (/^santo[^a-z]|sanctus|santo il signore/.test(full)) return "G";
  if (/alleluia|halleluia/.test(full)) return "D";
  if (/offertorio|offriamo|mistero della fede|pane del ciel|su questo altare|accogli i nostri/.test(full)) return "E";
  if (/pace|shalom|scambio/.test(full)) return "H";
  if (/salmo|cantico|acclamate al signore|laudate|innalzate|i cieli narrano|magnificat/.test(full)) return "C";
  if (/lode|dossologia|amen/.test(full)) return "F";
  return "C";
}

/** Regions to scan on each rendered page (x, y, w, h as fractions 0–1). */
export const QR_REGIONS = [
  { id: "full", x: 0, y: 0, w: 1, h: 1 },
  { id: "top", x: 0, y: 0, w: 1, h: 0.5 },
  { id: "bottom", x: 0, y: 0.5, w: 1, h: 0.5 },
  { id: "tl", x: 0, y: 0, w: 0.5, h: 0.5 },
  { id: "tr", x: 0.5, y: 0, w: 0.5, h: 0.5 },
  { id: "bl", x: 0, y: 0.5, w: 0.5, h: 0.5 },
  { id: "br", x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
];

export function decodeQrRegion(img, rx, ry, rw, rh) {
  const x = Math.floor(img.width * rx);
  const y = Math.floor(img.height * ry);
  const w = Math.max(40, Math.floor(img.width * rw));
  const h = Math.max(40, Math.floor(img.height * rh));
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const code = jsQR(data.data, data.width, data.height, { inversionAttempts: "attemptBoth" });
  return code?.data || null;
}

export function decodeAllQrOnImage(img) {
  const found = new Map();
  for (const reg of QR_REGIONS) {
    const url = decodeQrRegion(img, reg.x, reg.y, reg.w, reg.h);
    if (url && !found.has(url)) found.set(url, reg.id);
  }
  return [...found.entries()].map(([url, region]) => ({ url, region }));
}
