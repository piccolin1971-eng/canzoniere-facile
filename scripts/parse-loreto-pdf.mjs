/**
 * Parse Loreto PDF into numbered songs with audioUrl/scoreUrl from QR mapping.
 * Run: node scripts/parse-loreto-pdf.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  PDF_PATH,
  LORETO_PAGE_HEADER,
  AUDIO_LABEL,
  SPARTITO_LABEL,
  SONG_START,
  classifyLine,
  splitTitle,
  guessSection,
  isYoutubeUrl,
  isScoreUrl,
} from "./loreto-shared.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const QR_JSON = join(__dirname, "loreto-qr-by-page.json");
const OUT_JSON = join(__dirname, "loreto-parsed.json");

async function extractPdfPages(path) {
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
    pages.push({ pageNum: i, lines: lines.filter(Boolean) });
  }
  return pages;
}

function loadQrByPage() {
  if (!existsSync(QR_JSON)) {
    console.warn("Missing", QR_JSON, "— run decode-loreto-qr-pages.mjs first");
    return {};
  }
  const raw = JSON.parse(readFileSync(QR_JSON, "utf8"));
  return raw.byPage || raw;
}

function urlsOnPage(qrByPage, pageNum) {
  const key = String(pageNum);
  return (qrByPage[key] || []).map((e) => (typeof e === "string" ? { url: e } : e));
}

function collectNearbyUrls(qrByPage, pageNum) {
  const out = [];
  for (const p of [pageNum, pageNum - 1, pageNum + 1]) {
    if (p < 1) continue;
    for (const u of urlsOnPage(qrByPage, p)) {
      if (!out.some((x) => x.url === u.url)) out.push({ ...u, fromPage: p });
    }
  }
  return out;
}

function pickUrlForLabel(nearby, kind, usedUrls) {
  const pool = nearby.filter((u) => !usedUrls.has(u.url));
  if (kind === "audio") {
    const yt = pool.filter((u) => isYoutubeUrl(u.url));
    if (yt.length) return yt[0].url;
  }
  if (kind === "score") {
    const sc = pool.filter((u) => isScoreUrl(u.url) && !isYoutubeUrl(u.url));
    if (sc.length) return sc[0].url;
    const nonYt = pool.filter((u) => !isYoutubeUrl(u.url));
    if (nonYt.length) return nonYt[0].url;
    return undefined;
  }
  if (kind === "audio" && pool.length) return pool[0].url;
  return undefined;
}

function parseSongsFromPages(pages) {
  const songs = [];
  const labels = [];
  let current = null;

  for (const { pageNum, lines } of pages) {
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;

      const audioM = line.match(AUDIO_LABEL);
      if (audioM) {
        labels.push({ kind: "audio", num: parseInt(audioM[1], 10), page: pageNum });
        continue;
      }
      const spartM = line.match(SPARTITO_LABEL);
      if (spartM) {
        labels.push({ kind: "score", num: parseInt(spartM[1], 10), page: pageNum });
        continue;
      }
      if (LORETO_PAGE_HEADER.test(line)) continue;

      const startM = line.match(SONG_START);
      if (startM) {
        if (current?.lines?.length) songs.push(current);
        const num = parseInt(startM[1], 10);
        const { title, subtitle } = splitTitle(startM[2]);
        current = {
          number: num,
          title,
          subtitle,
          lines: [],
          pages: [pageNum],
          sectionId: guessSection(title, subtitle),
        };
        continue;
      }

      if (!current) continue;
      if (!current.pages.includes(pageNum)) current.pages.push(pageNum);
      const cl = classifyLine(line);
      if (cl) current.lines.push(cl);
    }
  }
  if (current?.lines?.length) songs.push(current);
  return { songs, labels };
}

function assignUrls(songs, labels, qrByPage) {
  const usedAudio = new Set();
  const usedScore = new Set();
  const byNum = new Map(songs.map((s) => [s.number, s]));
  const labelsByNum = new Map();
  for (const label of labels) {
    if (!labelsByNum.has(label.num)) labelsByNum.set(label.num, []);
    labelsByNum.get(label.num).push(label);
  }

  for (const song of songs) {
    const songLabels = labelsByNum.get(song.number) || [];
    for (const label of songLabels) {
      const nearby = collectNearbyUrls(qrByPage, label.page);
      const used = label.kind === "audio" ? usedAudio : usedScore;
      const url = pickUrlForLabel(nearby, label.kind, used);
      if (!url) continue;
      used.add(url);
      if (label.kind === "audio") song.audioUrl = url;
      else song.scoreUrl = url;
    }

    const pages = [...new Set(songLabels.map((l) => l.page))];
    const pool = [];
    for (const p of pages) pool.push(...collectNearbyUrls(qrByPage, p));
    if (!song.audioUrl) {
      const yt = pool.find((u) => isYoutubeUrl(u.url) && !usedAudio.has(u.url));
      if (yt) {
        song.audioUrl = yt.url;
        usedAudio.add(yt.url);
      }
    }
    if (!song.scoreUrl) {
      const sc = pool.find(
        (u) => isScoreUrl(u.url) && !isYoutubeUrl(u.url) && !usedScore.has(u.url),
      );
      if (sc) {
        song.scoreUrl = sc.url;
        usedScore.add(sc.url);
      }
    }
  }
}

const qrByPage = loadQrByPage();
const pages = await extractPdfPages(PDF_PATH);
const { songs, labels } = parseSongsFromPages(pages);
assignUrls(songs, labels, qrByPage);

const withAudio = songs.filter((s) => s.audioUrl).length;
const withScore = songs.filter((s) => s.scoreUrl).length;
const withBoth = songs.filter((s) => s.audioUrl && s.scoreUrl).length;

const report = {
  songCount: songs.length,
  labelCount: labels.length,
  withAudioUrl: withAudio,
  withScoreUrl: withScore,
  withBoth,
  songs,
};

writeFileSync(OUT_JSON, JSON.stringify(report, null, 2), "utf8");

console.log("=== Parse Loreto PDF ===");
console.log(`Songs: ${songs.length}, labels: ${labels.length}`);
console.log(`audioUrl: ${withAudio}, scoreUrl: ${withScore}, both: ${withBoth}`);
console.log(`Output: ${OUT_JSON}`);

if (songs.length !== 119) {
  console.warn(`Expected 119 songs, got ${songs.length}`);
  const nums = songs.map((s) => s.number).sort((a, b) => a - b);
  const missing = [];
  for (let n = 1; n <= 119; n++) if (!nums.includes(n)) missing.push(n);
  if (missing.length) console.warn("Missing numbers:", missing.slice(0, 20).join(", "));
}
