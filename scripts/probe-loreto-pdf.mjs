import { readFileSync, writeFileSync } from "fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const PDF_PATH = "c:/Users/picco/Desktop/Canzonieri/ParrocchiaDuomoLoreto_LibroCanti.pdf";
const OUT_TXT = new URL("./loreto-libro-canti-full.txt", import.meta.url);
const OUT_SAMPLE = new URL("./loreto-libro-canti-sample.txt", import.meta.url);

async function extractPdf(path) {
  const data = new Uint8Array(readFileSync(path));
  const doc = await getDocument({ data, useSystemFonts: true }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const lines = [];
    let currentY = null;
    let currentLine = [];
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const y = Math.round(item.transform[5]);
      if (currentY !== null && Math.abs(y - currentY) > 2) {
        if (currentLine.length) lines.push(currentLine.join(" ").trim());
        currentLine = [];
      }
      currentY = y;
      if (item.str.trim()) currentLine.push(item.str);
    }
    if (currentLine.length) lines.push(currentLine.join(" ").trim());
    pages.push(lines.filter(Boolean));
  }
  return { numPages: doc.numPages, pages };
}

const { numPages, pages } = await extractPdf(PDF_PATH);
const flat = pages.flat();
const text = pages.map((p, i) => `--- pagina ${i + 1} ---\n${p.join("\n")}`).join("\n\n");

writeFileSync(OUT_TXT, pages.map((p) => p.join("\n")).join("\n\n"), "utf8");
writeFileSync(OUT_SAMPLE, text.slice(0, 30000), "utf8");

// Heuristic: count likely song titles (ALL CAPS lines)
const capsTitles = flat.filter((l) => {
  const letters = l.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length < 4 || letters.length > 80) return false;
  const upper = (l.match(/[A-ZÀ-Ú]/g) || []).length;
  return upper / letters.length >= 0.75 && !/^\d+$/.test(l.trim());
});

// Chord-like lines
const chordish = flat.filter((l) => /\b(Do|Re|Mi|Fa|Sol|La|Si)[#b-]?\b/i.test(l) && l.split(/\s+/).length <= 20);

console.log("=== Parrocchia Duomo Loreto PDF ===");
console.log("Pagine:", numPages);
console.log("Righe testo:", flat.length);
console.log("Caratteri:", text.length);
console.log("Titoli probabili (MAIUSCOLO):", capsTitles.length);
console.log("Righe con accordi (solfege):", chordish.length);
console.log("\nPrime 25 righe:");
pages[0].slice(0, 25).forEach((l, i) => console.log(`${i + 1}. ${l.slice(0, 90)}`));
console.log("\nEsempio titoli:");
capsTitles.slice(0, 20).forEach((t) => console.log(" -", t));
console.log("\nScritto:", OUT_TXT.pathname);
