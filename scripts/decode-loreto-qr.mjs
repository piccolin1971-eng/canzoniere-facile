/**
 * Decodifica QR code dalle pagine del PDF Loreto.
 * Run: node scripts/decode-loreto-qr.mjs
 */
import { readFileSync, writeFileSync } from "fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createCanvas, Canvas, Image } from "canvas";
import jsQR from "jsqr";

globalThis.Image = Image;
globalThis.HTMLCanvasElement = Canvas;
globalThis.HTMLImageElement = Image;

class NodeCanvasFactory {
  create(width, height) {
    const canvas = createCanvas(width, height);
    const context = canvas.getContext("2d");
    return { canvas, context };
  }
  reset({ canvas }, width, height) {
    canvas.width = width;
    canvas.height = height;
  }
  destroy({ canvas }) {
    canvas.width = 0;
    canvas.height = 0;
  }
}

const canvasFactory = new NodeCanvasFactory();

const PDF_PATH = "c:/Users/picco/Desktop/Canzonieri/ParrocchiaDuomoLoreto_LibroCanti.pdf";
const SCALE = 3;

const data = new Uint8Array(readFileSync(PDF_PATH));
const doc = await getDocument({ data, useSystemFonts: true }).promise;

const found = [];
const pagesWithAudioLabel = new Set();

// Find pages mentioning AUDIO N
for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  const content = await page.getTextContent();
  const text = content.items.map((it) => ("str" in it ? it.str : "")).join(" ");
  if (/AUDIO\s+\d+/i.test(text)) pagesWithAudioLabel.add(i);
}

console.log(`Pagine con etichetta AUDIO: ${pagesWithAudioLabel.size}`);

for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  const viewport = page.getViewport({ scale: SCALE });
  const canvas = createCanvas(viewport.width, viewport.height);
  const ctx = canvas.getContext("2d");
  await page.render({ canvasContext: ctx, viewport, canvasFactory }).promise;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
  if (code?.data) {
    found.push({ page: i, url: code.data, hasAudioLabel: pagesWithAudioLabel.has(i) });
  }
}

const uniqueUrls = [...new Set(found.map((f) => f.url))];
console.log(`QR decodificati: ${found.length} (URL unici: ${uniqueUrls.length})`);

if (found.length) {
  console.log("\nPrimi 15:");
  for (const f of found.slice(0, 15)) console.log(`  p.${f.page}: ${f.url}`);
}

// HTTP check unique URLs
const checks = [];
for (const url of uniqueUrls.slice(0, 30)) {
  let status = "skip";
  let note = "";
  if (/^https?:\/\//i.test(url)) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 12000);
      const res = await fetch(url, { method: "HEAD", redirect: "follow", signal: ctrl.signal });
      clearTimeout(t);
      status = String(res.status);
      note = res.headers.get("content-type") || "";
      if (status === "405" || status === "403") {
        const res2 = await fetch(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(12000) });
        status = String(res2.status);
        note = res2.headers.get("content-type") || note;
      }
    } catch (e) {
      status = "error";
      note = e instanceof Error ? e.message : String(e);
    }
  } else {
    note = "non-http";
  }
  checks.push({ url, status, note });
  console.log(`  [${status}] ${url.slice(0, 80)}${url.length > 80 ? "…" : ""}`);
}

const report = {
  pages: doc.numPages,
  pagesWithAudioLabel: [...pagesWithAudioLabel],
  qrFound: found,
  uniqueUrls,
  urlChecks: checks,
};
writeFileSync(new URL("./loreto-qr-report.json", import.meta.url), JSON.stringify(report, null, 2), "utf8");
console.log("\nReport: scripts/loreto-qr-report.json");
