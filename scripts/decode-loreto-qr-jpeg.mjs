/** Estrae JPEG dal PDF e tenta decode QR */
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createCanvas, loadImage } from "canvas";
import jsQR from "jsqr";

const PDF_PATH = "c:/Users/picco/Desktop/Canzonieri/ParrocchiaDuomoLoreto_LibroCanti.pdf";
const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "loreto-qr-images");

const buf = readFileSync(PDF_PATH);
const jpegs = [];
for (let i = 0; i < buf.length - 1; i++) {
  if (buf[i] === 0xff && buf[i + 1] === 0xd8) {
    for (let j = i + 2; j < buf.length - 1; j++) {
      if (buf[j] === 0xff && buf[j + 1] === 0xd9) {
        jpegs.push(Buffer.from(buf.subarray(i, j + 2)));
        i = j + 1;
        break;
      }
    }
  }
}

mkdirSync(OUT_DIR, { recursive: true });
console.log("JPEG embedded trovati:", jpegs.length);

const qrUrls = new Map();
let idx = 0;
for (const jpeg of jpegs) {
  idx++;
  if (jpeg.length < 200 || jpeg.length > 500000) continue;
  try {
    const img = await loadImage(jpeg);
    if (img.width < 40 || img.height < 40) continue;
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height);
    const code = jsQR(data.data, data.width, data.height, { inversionAttempts: "attemptBoth" });
    if (code?.data) {
      qrUrls.set(code.data, (qrUrls.get(code.data) || 0) + 1);
      writeFileSync(join(OUT_DIR, `qr-${idx}.jpg`), jpeg);
      console.log(`QR #${idx} (${img.width}x${img.height}): ${code.data}`);
    }
  } catch {
    /* skip bad jpeg */
  }
}

console.log("\nURL QR unici:", qrUrls.size);
for (const [url, count] of qrUrls) console.log(`  [x${count}] ${url}`);

const checks = [];
for (const url of qrUrls.keys()) {
  if (!/^https?:\/\//i.test(url)) {
    checks.push({ url, status: "non-http" });
    continue;
  }
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000) });
    checks.push({ url, status: res.status, type: res.headers.get("content-type") });
    console.log(`  HTTP ${res.status} ${url.slice(0, 70)}`);
  } catch (e) {
    checks.push({ url, status: "error", error: e instanceof Error ? e.message : String(e) });
    console.log(`  ERR ${url.slice(0, 70)}`);
  }
}

writeFileSync(join(__dirname, "loreto-qr-report.json"), JSON.stringify({ jpegCount: jpegs.length, qrUrls: [...qrUrls.entries()], checks }, null, 2));
