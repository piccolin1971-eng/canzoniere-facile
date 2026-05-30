/**
 * Estrae testo da .docx (word/document.xml) e analizza struttura.
 * Run: npx tsx scripts/extract-docx-text.ts [path.docx]
 */
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DOCX =
  process.argv[2] ??
  "c:/Users/picco/canzoniere-act/scripts/Canti-Genrosso.docx";

function readDocumentXml(docxPath: string): string {
  const extractDir = path.join(__dirname, "_docx-tmp");
  const zipPath = path.join(__dirname, "_docx-tmp.zip");
  fs.mkdirSync(extractDir, { recursive: true });
  fs.copyFileSync(docxPath, zipPath);
  fs.rmSync(path.join(extractDir, "word"), { recursive: true, force: true });
  execSync(
    `powershell -NoProfile -Command "Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force"`,
    { stdio: "pipe" },
  );
  return fs.readFileSync(path.join(extractDir, "word", "document.xml"), "utf8");
}

const xml = readDocumentXml(DOCX);

function xmlToText(raw: string): string {
  return raw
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

const text = xmlToText(xml);
const lines = text
  .split(/\n+/)
  .map((l) => l.replace(/\t+/g, "  ").replace(/\s+/g, " ").trim())
  .filter(Boolean);

const outTxt = path.join(import.meta.dirname ?? __dirname, "genrosso-docx.txt");
fs.writeFileSync(outTxt, lines.join("\n"), "utf8");

const chordLine = (l: string) =>
  /^(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|Mib|Dom|Sol-|Re-|Mi-|Fa-|La-|Do-|\d+\.)/i.test(l) ||
  /\b(Do|Re|Mi|Fa|Sol|La|Si)(?:#|b|-)?(?:\d+|maj|min|7|\s|$)/i.test(l);

const titleLike = (l: string) => {
  if (l.length > 65 || l.length < 2) return false;
  if (chordLine(l)) return false;
  if (/^(intro|rit\.|fin\.|parlato|index|footnote|gen rosso|work in progress|lavori in corso)/i.test(l)) return false;
  if (/^\d+\.?\s*$/.test(l)) return false;
  const words = l.split(" ");
  if (words.length > 10) return false;
  return /^[A-ZÀÈÉÌÒÙ"'(]/.test(l) || l === l.toUpperCase();
};

const titles: string[] = [];
for (let i = 0; i < lines.length; i += 1) {
  const l = lines[i];
  if (!titleLike(l)) continue;
  const next = lines[i + 1] ?? "";
  const next2 = lines[i + 2] ?? "";
  if (chordLine(next) || chordLine(next2) || /^\(in\s/i.test(next)) {
    titles.push(l);
  }
}

const uniqueTitles = [...new Set(titles)];

console.log("=== DOCX extraction ===");
console.log("File:", DOCX);
console.log("XML chars:", xml.length);
console.log("Text chars:", text.length);
console.log("Lines:", lines.length);
console.log("Titoli candidati (con accordi sotto):", uniqueTitles.length);
console.log("Output:", outTxt);
console.log("\n--- Prime 25 righe ---");
for (const l of lines.slice(0, 25)) console.log(l);
console.log("\n--- Primi 30 titoli ---");
for (const t of uniqueTitles.slice(0, 30)) console.log("•", t);
