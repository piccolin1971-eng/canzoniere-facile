import { readFileSync, writeFileSync } from "fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const PDF_PATH = process.argv[2] || "c:/Users/picco/Desktop/Canzonieri/canzoniere liturgico.pdf";
const OUT_SAMPLE = new URL("./liturgico-pdf-sample.txt", import.meta.url);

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

writeFileSync(OUT_SAMPLE, text.slice(0, 45000), "utf8");

const numberedSongs = flat.filter((l) => /^\d+\.\s+\S/.test(l.trim()));
const audioLabels = flat.filter((l) => /^AUDIO\s+\d+/i.test(l.trim()));
const spartitoLabels = flat.filter((l) => /^SPARTITO\s+\d+/i.test(l.trim()));
const httpInText = flat.filter((l) => /https?:\/\//i.test(l));

const capsTitles = flat.filter((l) => {
  const letters = l.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length < 4 || letters.length > 80) return false;
  const upper = (l.match(/[A-ZÀ-Ú]/g) || []).length;
  return upper / letters.length >= 0.75 && !/^\d+\./.test(l.trim());
});

const chordish = flat.filter(
  (l) => /\b(Do|Re|Mi|Fa|Sol|La|Si)[#b-]?\d*\b/i.test(l) && l.split(/\s+/).length <= 24,
);
const angloChords = flat.filter(
  (l) => /\b[A-G][#b]?(?:m|maj|min|dim|sus|add)?\d*\b/.test(l) && l.split(/\s+/).length <= 24,
);

const emptyPages = pages.filter((p) => p.length === 0).length;
const sparsePages = pages.filter((p) => p.length > 0 && p.length < 5).length;

console.log("=== Probe PDF ===");
console.log("File:", PDF_PATH);
console.log("Pagine:", numPages);
console.log("Pagine vuote:", emptyPages);
console.log("Pagine sparse (<5 righe):", sparsePages);
console.log("Righe testo:", flat.length);
console.log("Caratteri:", text.length);
console.log("Canti numerati (N. titolo):", numberedSongs.length);
console.log("Label AUDIO N:", audioLabels.length);
console.log("Label SPARTITO N:", spartitoLabels.length);
console.log("URL nel testo:", httpInText.length);
console.log("Righe solfege (Do/Re/...):", chordish.length);
console.log("Righe accordi anglo (Am/C/...):", angloChords.length);
console.log("Titoli MAIUSCOLO (euristica):", capsTitles.length);

console.log("\n--- Primi 30 righe pagina 1 ---");
pages[0].slice(0, 30).forEach((l, i) => console.log(`${i + 1}. ${l.slice(0, 100)}`));

console.log("\n--- Esempi canti numerati ---");
numberedSongs.slice(0, 15).forEach((t) => console.log(" -", t.slice(0, 90)));

if (numberedSongs.length) {
  const nums = numberedSongs.map((l) => parseInt(l.match(/^(\d+)\./)[1], 10)).sort((a, b) => a - b);
  const missing = [];
  for (let n = 1; n <= nums[nums.length - 1]; n++) if (!nums.includes(n)) missing.push(n);
  console.log("\nNumerazione: da", nums[0], "a", nums[nums.length - 1], "| buchi:", missing.slice(0, 15).join(", ") || "nessuno");
}

console.log("\n--- Indice / sezioni (prime occorrenze) ---");
const sectionLike = flat.filter((l) =>
  /^(INDICE|PARTE|SEZIONE|MESSA|KYRIE|GLORIA|ALLELUIA|SANTO|AGNE|COMUNIONE|MARIA|AVVENTO|PASQUA)/i.test(l.trim()),
);
sectionLike.slice(0, 25).forEach((t) => console.log(" -", t.slice(0, 90)));

console.log("\nSample:", OUT_SAMPLE.pathname);
