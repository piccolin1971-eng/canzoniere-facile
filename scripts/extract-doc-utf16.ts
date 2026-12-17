/**
 * Estrae testo UTF-16LE da .doc OLE (fallback se word-extractor fallisce).
 */
import fs from "fs";

const path = process.argv[2] ?? "c:/Users/picco/Desktop/Canzonieri/Canti Genrosso.doc";
const buf = fs.readFileSync(path);
const out: string[] = [];

for (let i = 0; i < buf.length - 1; i += 2) {
  const c = buf.readUInt16LE(i);
  if (c >= 32 && c < 127) out.push(String.fromCharCode(c));
  else if (c === 10 || c === 13) out.push("\n");
  else if (c === 9) out.push("\t");
  else if (c >= 192 || c === 0xe0 || c === 0xf9 || c === 0xe8 || c === 0xe0) {
    // extended latin rough - skip isolated
  } else if (c > 127 && c < 256) out.push(String.fromCharCode(c));
  else if (c > 256) {
    try {
      out.push(String.fromCharCode(c));
    } catch {
      /* skip */
    }
  } else if (c === 0) {
    if (out.length && out[out.length - 1] !== "\n") out.push("\n");
  }
}

const raw = out.join("");
const lines = raw
  .split(/\n+/)
  .map((l) => l.replace(/\s+/g, " ").trim())
  .filter((l) => l.length > 1 && !/^[\x00-\x1f]+$/.test(l));

const filtered = lines.filter(
  (l) =>
    !/^(Root Entry|WordDocument|SummaryInformation|DocumentSummaryInformation|CompObj|Data)/i.test(l) &&
    l.length < 200 &&
    /[a-zA-ZàèéìòùÀÈÉÌÒÙ']/.test(l),
);

fs.writeFileSync("scripts/genrosso-doc.txt", filtered.join("\n"), "utf8");
console.log("lines", filtered.length);
console.log(filtered.slice(0, 40).join("\n"));
