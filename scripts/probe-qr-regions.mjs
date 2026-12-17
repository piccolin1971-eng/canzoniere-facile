import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { createCanvas, loadImage } from "canvas";
import jsQR from "jsqr";

const dir = process.argv[2] || "scripts/loreto-pages";
const file = process.argv[3] || "page-001.png";
const img = await loadImage(join(dir, file));
const w = img.width;
const h = img.height;

function decodeRegion(x, y, rw, rh, label) {
  const canvas = createCanvas(rw, rh);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, x, y, rw, rh, 0, 0, rw, rh);
  const d = ctx.getImageData(0, 0, rw, rh);
  const code = jsQR(d.data, d.width, d.height, { inversionAttempts: "attemptBoth" });
  if (code?.data) console.log(label, code.data);
}

console.log("Full page", w, h);
decodeRegion(0, 0, w, h, "full");
// bottom 35% often has QR
decodeRegion(0, Math.floor(h * 0.55), w, Math.floor(h * 0.45), "bottom");
decodeRegion(0, Math.floor(h * 0.65), w, Math.floor(h * 0.35), "bottom2");
decodeRegion(0, 0, w, Math.floor(h * 0.5), "top");
// grid 2x2
const hw = Math.floor(w / 2);
const hh = Math.floor(h / 2);
decodeRegion(0, hh, hw, hh, "bl");
decodeRegion(hw, hh, hw, hh, "br");
