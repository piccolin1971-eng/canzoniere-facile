/**
 * Render Loreto PDF pages with pdftoppm and decode all QR codes per page/region.
 * Run: node scripts/decode-loreto-qr-pages.mjs
 */
import { execFileSync } from "child_process";
import { readdirSync, mkdirSync, writeFileSync, rmSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { loadImage } from "canvas";
import {
  PDF_PATH,
  PDFTOPPM,
  decodeAllQrOnImage,
  isYoutubeUrl,
  isScoreUrl,
} from "./loreto-shared.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "loreto-pages-ppm");
const OUT_JSON = join(__dirname, "loreto-qr-by-page.json");

const DPI = 200;
const prefix = join(OUT_DIR, "page");

if (existsSync(OUT_DIR)) rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

console.log("Rendering PDF with pdftoppm…");
execFileSync(
  PDFTOPPM,
  ["-png", "-r", String(DPI), PDF_PATH, prefix],
  { stdio: "inherit", maxBuffer: 50 * 1024 * 1024 },
);

const pngFiles = readdirSync(OUT_DIR)
  .filter((f) => f.endsWith(".png"))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

console.log(`Pages rendered: ${pngFiles.length}`);

const byPage = {};
let totalQr = 0;
let pagesWithQr = 0;

for (let i = 0; i < pngFiles.length; i++) {
  const pageNum = i + 1;
  const imgPath = join(OUT_DIR, pngFiles[i]);
  const img = await loadImage(imgPath);
  const decoded = decodeAllQrOnImage(img);
  const urls = decoded.map((d) => ({
    url: d.url,
    region: d.region,
    kind: isYoutubeUrl(d.url) ? "audio" : isScoreUrl(d.url) ? "score" : "other",
  }));
  byPage[String(pageNum)] = urls;
  if (urls.length) {
    pagesWithQr++;
    totalQr += urls.length;
  }
  if (pageNum <= 5 || urls.length) {
    console.log(
      `  p.${pageNum}: ${urls.length} QR — ${urls.map((u) => `${u.kind}:${u.url.slice(0, 50)}`).join(" | ") || "(none)"}`,
    );
  }
}

const uniqueUrls = new Set();
for (const list of Object.values(byPage)) for (const u of list) uniqueUrls.add(u.url);

const report = {
  pdfPath: PDF_PATH,
  dpi: DPI,
  pageCount: pngFiles.length,
  pagesWithQr,
  totalQrHits: totalQr,
  uniqueUrlCount: uniqueUrls.size,
  byPage,
  generatedAt: new Date().toISOString(),
};

writeFileSync(OUT_JSON, JSON.stringify(report, null, 2), "utf8");
console.log("\n=== QR decode summary ===");
console.log(`Pages: ${pngFiles.length}, with QR: ${pagesWithQr}, hits: ${totalQr}, unique URLs: ${uniqueUrls.size}`);
console.log(`Output: ${OUT_JSON}`);
