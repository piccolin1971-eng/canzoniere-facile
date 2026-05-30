/**
 * Estrae stringhe leggibili da .doc OLE e individua titoli canto.
 */
import fs from "fs";

const DOC = process.argv[2] ?? "c:/Users/picco/canzoniere-act/scripts/Canti-Genrosso.doc";
const buf = fs.readFileSync(DOC);

function extractUtf16Strings(b: Buffer, minLen = 4): string[] {
  const out: string[] = [];
  let cur = "";
  for (let i = 0; i < b.length - 1; i += 2) {
    const c = b.readUInt16LE(i);
    if (
      (c >= 32 && c <= 126) ||
      c === 10 ||
      c === 13 ||
      c === 9 ||
      (c >= 0xc0 && c <= 0x24f) ||
      c === 0x2019 ||
      c === 0x2018 ||
      c === 0x2013
    ) {
      cur += c <= 126 ? String.fromCharCode(c) : String.fromCharCode(c);
    } else {
      if (cur.length >= minLen) out.push(cur);
      cur = "";
    }
  }
  if (cur.length >= minLen) out.push(cur);
  return out;
}

function extractLatin1Runs(b: Buffer, minLen = 6): string[] {
  const s = b.toString("latin1");
  return [...s.matchAll(/[\x20-\x7e\u00c0-\u00ff]{6,}/g)].map((m) => m[0]);
}

const utf16 = extractUtf16Strings(buf, 3);
const latin = extractLatin1Runs(buf, 5);
const all = [...new Set([...utf16, ...latin])]
  .map((s) => s.replace(/\0/g, "").replace(/\s+/g, " ").trim())
  .filter((s) => s.length >= 3 && /[a-zA-ZàèéìòùÀÈÉÌÒÙ]/.test(s));

const noise =
  /^(Root Entry|WordDocument|GenRosso|Work in progress|Lavori in corso|Normal|Default|Times|Arial|Calibri|Cambria|Microsoft|Windows|Helv|Courier|Symbol|Page|Heading|Body Text|Footer|Header|\d+|\d+ of \d+)/i;

const titleLike = all.filter((s) => {
  if (noise.test(s)) return false;
  if (s.length > 70) return false;
  if (/^(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|Mib|Dom|Sol-|Re-|Mi-|Fa-|La-|Do-|Sib|Lab)/i.test(s)) return false;
  if (/^[A-G][#b]?(?:m|maj|7|dim|sus|\d)*(\s|$)/i.test(s)) return false;
  if (/^\d+\s*$/.test(s)) return false;
  if (/^[\d\s\-\/\\]+$/.test(s)) return false;
  // title candidates: short lines, often title case or all caps
  const words = s.split(" ").filter(Boolean);
  if (words.length > 12) return false;
  if (words.length <= 8 && /^[A-ZÀÈÉÌÒÙ]/.test(s)) return true;
  if (s === s.toUpperCase() && s.length >= 4 && /[A-Z]/.test(s)) return true;
  return false;
});

// Known Gen Rosso discography / doc headers from strings scan
const knownFromScan = all.filter((s) =>
  /^(Making space|Cerco la tua voce|Al centro del presente|Cosa resta di me|Boomerang|Immagini|Vorrei|Oltre l|Secure|Costellazioni|Resta qui|Dove tu sei|Cantate al Signore|Lodate Dio|Come Maria|Servo per amore|Maria tu sei|Infinito|Desolata|Cronaca bianca|Dall'aurora|Per me|Resurrezione|Noi veniamo|Madre dolcissima|Davide e Golia|Chi\?|Signore piet|Gloria|Alleluia|Agnello|Pane del cielo|Padre mio|Sei Dio|Hopes of peace|Guardando lontano|Nascer|Vieni e seguimi|A te vorrei dire|Benedici o signore|Controcorrente|Come un grande fiume|Dio sei l'amore|E' bello|Grandi cose|La casa|La Madre|La vita)/i.test(
    s,
  ),
);

const titles = [...new Set([...titleLike, ...knownFromScan])].sort((a, b) => a.localeCompare(b, "it"));

fs.writeFileSync("scripts/genrosso-doc-parsed.json", JSON.stringify({ totalStrings: all.length, titles, sample: all.slice(0, 300) }, null, 2), "utf8");

console.log("Stringhe utili:", all.length);
console.log("Titoli candidati:", titles.length);
console.log("\n--- TITOLI ---");
for (const t of titles) console.log(t);
