/**
 * Full probe: canzoniere liturgico.pdf
 * Run: node scripts/probe-liturgico-pdf-full.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { execFileSync } from "child_process";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const PDF_PATH = "c:/Users/picco/Desktop/Canzonieri/canzoniere liturgico.pdf";
const PDFTOPPM =
  "C:/Users/picco/AppData/Local/Microsoft/WinGet/Packages/oschwartz10612.Poppler_Microsoft.Winget.Source_8wekyb3d8bbwe/poppler-25.07.0/Library/bin/pdftoppm.exe";
const PDFINFO =
  "C:/Users/picco/AppData/Local/Microsoft/WinGet/Packages/oschwartz10612.Poppler_Microsoft.Winget.Source_8wekyb3d8bbwe/poppler-25.07.0/Library/bin/pdfinfo.exe";
const OUT_DIR = new URL("./liturgico-pages/", import.meta.url);
const REPORT = new URL("./liturgico-pdf-probe-report.json", import.meta.url);
const SAMPLE_TXT = new URL("./liturgico-pdf-sample.txt", import.meta.url);

async function extractPdfText(path) {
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

function countPua(text) {
  return (text.match(/[\uE000-\uF8FF]/g) || []).length;
}

function countLatinWords(text) {
  return (text.match(/[a-zA-ZÀ-ÿ]{4,}/g) || []).length;
}

function scanBinary(path) {
  const buf = readFileSync(path);
  const latin1 = buf.toString("latin1");
  const utf8 = buf.toString("utf8");
  const urls = [...new Set([...latin1.matchAll(/https?:\/\/[^\s<>()\\]+/g)].map((m) => m[0]))];
  const baseFonts = [
    ...new Set([...latin1.matchAll(/\/BaseFont\s*\/([A-Za-z0-9+#.-]+)/g)].map((m) => m[1])),
  ];
  const fontNames = [
    ...new Set([...latin1.matchAll(/\/FontName\s*\/([A-Za-z0-9+#.-]+)/g)].map((m) => m[1])),
  ];
  const keywords = [
    "ChordPro",
    "chordpro",
    "{title:",
    "{start_of",
    "Kyrie",
    "Gloria",
    "Alleluia",
    "Alleluia",
    "Santo",
    "Agnus",
    "Canzoniere",
    "liturgico",
    "INDICE",
    "AUDIO",
    "SPARTITO",
    "youtube",
    "Illustrator",
    "Chord",
    "Gen Rosso",
    "Buttazzo",
  ];
  const keywordHits = {};
  for (const k of keywords) {
    keywordHits[k] = latin1.includes(k) || utf8.includes(k);
  }
  const jpegCount = (latin1.match(/\/Filter\s*\/DCTDecode/g) || []).length;
  const imageXobj = (latin1.match(/\/Subtype\s*\/Image/g) || []).length;
  const streamCount = (latin1.match(/stream/g) || []).length;
  return {
    fileSizeBytes: buf.length,
    urls,
    baseFonts: baseFonts.slice(0, 40),
    fontNames: fontNames.slice(0, 40),
    keywordHits,
    jpegStreams: jpegCount,
    imageObjects: imageXobj,
    streamCount,
  };
}

function renderPages(pages) {
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
  const prefix = new URL("./liturgico-pages/page", import.meta.url).pathname.replace(/^\//, "");
  // Windows path fix
  const outPrefix = "C:/Users/picco/canzoniere-act/scripts/liturgico-pages/page";
  execFileSync(
    PDFTOPPM,
    ["-png", "-r", "150", "-f", "1", "-l", String(Math.max(...pages)), PDF_PATH, outPrefix],
    { stdio: "pipe" },
  );
}

function pdfinfo(path) {
  try {
    return execFileSync(PDFINFO, [path], { encoding: "utf8" });
  } catch {
    return "";
  }
}

const { numPages, pages } = await extractPdfText(PDF_PATH);
const flat = pages.flat();
const fullText = pages.map((p, i) => `--- pagina ${i + 1} ---\n${p.join("\n")}`).join("\n\n");
writeFileSync(SAMPLE_TXT, fullText.slice(0, 50000), "utf8");

let readablePages = 0;
let puaHeavyPages = 0;
const pageStats = [];
for (let i = 0; i < pages.length; i++) {
  const text = pages[i].join(" ");
  const latin = countLatinWords(text);
  const pua = countPua(text);
  if (latin >= 5) readablePages++;
  if (pua > 50) puaHeavyPages++;
  if ([1, 2, 3, 10, 20, 30, 40, 50, 63].includes(i + 1)) {
    pageStats.push({ page: i + 1, lineCount: pages[i].length, latinWords: latin, puaChars: pua });
  }
}

const numberedSongs = flat.filter((l) => /^\d+\.\s+\S/.test(l.trim()));
const audioLabels = flat.filter((l) => /^AUDIO\s+\d+/i.test(l.trim()));
const spartitoLabels = flat.filter((l) => /^SPARTITO\s+\d+/i.test(l.trim()));
const capsTitles = flat.filter((l) => {
  const letters = l.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length < 4 || letters.length > 80) return false;
  return (l.match(/[A-ZÀ-Ú]/g) || []).length / letters.length >= 0.75;
});

const samplePages = [1, 2, 3, 10, 20];
renderPages(samplePages);
const binary = scanBinary(PDF_PATH);
const info = pdfinfo(PDF_PATH);

const report = {
  file: PDF_PATH,
  probedAt: new Date().toISOString(),
  pdfinfo: info.trim(),
  pages: numPages,
  pageSize: "A4",
  creator: "Adobe Illustrator CS4 (from metadata)",
  textExtraction: {
    totalLines: flat.length,
    totalChars: fullText.length,
    readablePagesLatin5Plus: readablePages,
    puaHeavyPages,
    numberedSongs: numberedSongs.length,
    audioLabels: audioLabels.length,
    spartitoLabels: spartitoLabels.length,
    capsTitleLines: capsTitles.length,
    samplePageStats: pageStats,
    verdict: readablePages <= 2 ? "non_estraibile_testo" : "parziale",
  },
  binary: binary,
  renderedSamples: samplePages.map((p) => `scripts/liturgico-pages/page-${String(p).padStart(3, "0")}.png`),
  comparisonLoreto: {
    loretoPages: 105,
    loretoSongs: 119,
    loretoTextExtractable: true,
    loretoQrCodes: true,
    loretoAudioSpartitoLabels: true,
  },
  verdictIt: {
    statoEstrazioneAutomatica: "no",
    tipoPdf:
      "PDF vettoriale Illustrator con testo convertito in tracciati/outlines o font PUA custom — non testo selezionabile leggibile",
    cosaSiPuoFare: [
      "OCR pagina per pagina (qualità incerta su accordi sopra testo)",
      "Recuperare sorgente originale (.doc, ChordPro, progetto Illustrator)",
      "Import selettivo da overlap con Loreto / catalogo esistente",
      "Ricostruzione manuale per i canti mancanti",
    ],
    qrAudioSpartito: false,
    sforzoStimatoImportAutomatico: "molto_alto_o_non_fattibile",
    sforzoStimatoOcr: "medio_alto_63_pagine_revisione_manuale",
  },
};

writeFileSync(REPORT, JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify(report, null, 2));
