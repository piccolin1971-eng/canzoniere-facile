/**
 * Estrae link/annotazioni dal PDF Loreto e prova URL AUDIO se presenti.
 */
import { readFileSync, writeFileSync } from "fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const PDF_PATH = "c:/Users/picco/Desktop/Canzonieri/ParrocchiaDuomoLoreto_LibroCanti.pdf";

const data = new Uint8Array(readFileSync(PDF_PATH));
const doc = await getDocument({ data, useSystemFonts: true }).promise;

const links = [];
const rawUrls = new Set();

for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  const annots = await page.getAnnotations();
  for (const a of annots) {
    if (a.url) {
      links.push({ page: i, url: a.url, type: a.subtype });
      rawUrls.add(a.url);
    }
    if (a.unsafeUrl) rawUrls.add(a.unsafeUrl);
  }
}

// Also scan text layer for URLs
for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  const content = await page.getTextContent();
  for (const item of content.items) {
    if (!("str" in item)) continue;
    const m = item.str.match(/https?:\/\/[^\s)]+/gi);
    if (m) m.forEach((u) => rawUrls.add(u));
  }
}

const urlList = [...rawUrls].sort();
console.log("Link annotazioni PDF:", links.length);
console.log("URL unici trovati:", urlList.length);
if (urlList.length) {
  console.log("\nPrimi 30 URL:");
  urlList.slice(0, 30).forEach((u) => console.log(" ", u));
}

writeFileSync(
  new URL("./loreto-pdf-urls.json", import.meta.url),
  JSON.stringify({ links, urlList }, null, 2),
  "utf8",
);
