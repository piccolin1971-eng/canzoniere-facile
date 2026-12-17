/**
 * HTML review: Loreto duplicates for manual decision (liturgical focus).
 * Run: npx tsx scripts/export-loreto-review-html.ts
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import type { Song, SongLine } from "../src/types.ts";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl.ts";
import { songLyricsBody, LITURGICAL_TITLE_RE } from "./song-match-utils.ts";

const REPORT_JSON = path.join(import.meta.dirname ?? __dirname, "import-loreto-merge-report.json");
const PARSED_JSON = path.join(import.meta.dirname ?? __dirname, "loreto-parsed.json");
const OUT_HTML = path.join(os.homedir(), "Desktop", "loreto-doppioni-revisione.html");

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function previewLines(song: { lines: SongLine[] }, max = 8): string {
  const lines: string[] = [];
  for (const ln of song.lines) {
    if (ln.type === "note") lines.push(`[${ln.text}]`);
    else if (ln.type === "chords") lines.push(ln.text);
    else lines.push(ln.text);
    if (lines.length >= max) break;
  }
  return esc(lines.join("\n"));
}

function linkButtons(audioUrl?: string, scoreUrl?: string): string {
  const parts: string[] = [];
  if (audioUrl) {
    parts.push(
      `<a class="btn audio" href="${esc(audioUrl)}" target="_blank" rel="noopener">▶ Ascolta</a>`,
    );
  }
  if (scoreUrl) {
    parts.push(
      `<a class="btn score" href="${esc(scoreUrl)}" target="_blank" rel="noopener">🎼 Spartito</a>`,
    );
  }
  return parts.length ? `<div class="links">${parts.join("")}</div>` : "<p class='muted'>Nessun link QR</p>";
}

function pairCard(
  leftTitle: string,
  left: { title: string; subtitle?: string; lines: SongLine[]; audioUrl?: string; scoreUrl?: string },
  rightTitle: string,
  right: typeof left,
  meta: string,
): string {
  return `
  <article class="pair">
    <p class="meta">${esc(meta)}</p>
    <div class="columns">
      <section>
        <h3>${esc(leftTitle)}</h3>
        <h4>${esc(left.title)}${left.subtitle ? ` <span class="sub">(${esc(left.subtitle)})</span>` : ""}</h4>
        ${linkButtons(left.audioUrl, left.scoreUrl)}
        <pre>${previewLines(left)}</pre>
      </section>
      <section>
        <h3>${esc(rightTitle)}</h3>
        <h4>${esc(right.title)}${right.subtitle ? ` <span class="sub">(${esc(right.subtitle)})</span>` : ""}</h4>
        ${linkButtons(right.audioUrl, right.scoreUrl)}
        <pre>${previewLines(right)}</pre>
      </section>
    </div>
  </article>`;
}

function main() {
  if (!fs.existsSync(REPORT_JSON)) {
    console.error("Run import-loreto-merge.ts first");
    process.exit(1);
  }
  const report = JSON.parse(fs.readFileSync(REPORT_JSON, "utf8"));
  const parsed = JSON.parse(fs.readFileSync(PARSED_JSON, "utf8")) as {
    songs: Array<{
      number: number;
      title: string;
      subtitle?: string;
      lines: SongLine[];
      audioUrl?: string;
      scoreUrl?: string;
    }>;
  };
  const loretoByNum = new Map(parsed.songs.map((s) => [s.number, s]));
  const catalogById = new Map(CATALOGO_SL_SONGS.map((s) => [s.id, s]));

  const manualLiturgical: string[] = [];
  const manualOther: string[] = [];
  for (const item of report.manualReview as Array<Record<string, unknown>>) {
    const cat = catalogById.get(String(item.catalogId));
    const loreto = loretoByNum.get(Number(item.loretoNumber));
    if (!cat || !loreto) continue;
    const meta = `Lyrics sim ${item.lyricsSimilarity} · Title sim ${item.titleSimilarity} · ${item.catalogCode} · sez. ${item.sectionId}`;
    const card = pairCard("Catalogo attuale", cat, "Loreto PDF", loreto, meta);
    const lit =
      LITURGICAL_TITLE_RE.test(cat.title) ||
      LITURGICAL_TITLE_RE.test(loreto.title) ||
      ["A", "B", "D", "E", "F", "G", "H", "L"].includes(cat.sectionId);
    if (lit) manualLiturgical.push(card);
    else manualOther.push(card);
  }

  const autoMerged: string[] = [];
  for (const item of (report.autoMerged as Array<Record<string, unknown>>).slice(0, 40)) {
    const loreto = loretoByNum.get(Number(item.loretoNumber));
    const cat = catalogById.get(String(item.catalogId));
    if (!loreto) continue;
    autoMerged.push(
      `<li><strong>${esc(String(item.catalogCode))}</strong> ${esc(String(item.catalogTitle))} → Loreto #${item.loretoNumber} ${esc(loreto.title)} (sim ${item.lyricsSimilarity})</li>`,
    );
  }

  const added: string[] = [];
  for (const item of report.loretoOnlyAdded as Array<Record<string, unknown>>) {
    added.push(
      `<li><strong>${esc(String(item.code))}</strong> ${esc(String(item.title))} ${item.audioUrl ? "🎵" : ""}${item.scoreUrl ? "📄" : ""}</li>`,
    );
  }

  const skipped: string[] = [];
  for (const item of (report.skipped as Array<Record<string, unknown>> | undefined) ?? []) {
    skipped.push(
      `<li><strong>#${item.loretoNumber}</strong> ${esc(String(item.title))}${item.subtitle ? ` (${esc(String(item.subtitle))})` : ""} — ${esc(String(item.reason))}</li>`,
    );
  }

  const html = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8"/>
  <title>Revisione merge Loreto</title>
  <style>
    body { font-family: "Segoe UI", system-ui, sans-serif; margin: 24px; background: #f5f5f0; color: #1a1a1a; }
    h1 { color: #5d4037; }
    h2 { margin-top: 2rem; border-bottom: 2px solid #8d6e63; padding-bottom: 4px; }
    .pair { background: #fff; border-radius: 8px; padding: 16px; margin: 16px 0; box-shadow: 0 1px 4px rgba(0,0,0,.08); }
    .columns { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    @media (max-width: 900px) { .columns { grid-template-columns: 1fr; } }
    pre { background: #faf8f5; padding: 12px; border-radius: 6px; font-size: 13px; white-space: pre-wrap; max-height: 220px; overflow: auto; }
    .meta { color: #666; font-size: 13px; }
    .sub { font-weight: normal; color: #555; }
    .btn { display: inline-block; margin: 4px 8px 4px 0; padding: 8px 14px; border-radius: 6px; text-decoration: none; font-weight: 600; }
    .btn.audio { background: #c62828; color: #fff; }
    .btn.score { background: #1565c0; color: #fff; }
    .links { margin: 8px 0; }
    .muted { color: #888; font-size: 13px; }
    .stats { background: #efebe9; padding: 12px 16px; border-radius: 8px; }
    ul { line-height: 1.6; }
    .warn { background: #fff3e0; padding: 12px; border-left: 4px solid #ff9800; margin: 12px 0; }
  </style>
</head>
<body>
  <h1>Revisione merge — Parrocchia Loreto</h1>
  <div class="stats">
    <p>Auto-unificati: <strong>${report.autoMerged?.length ?? 0}</strong> · Da revisionare: <strong>${report.manualReview?.length ?? 0}</strong> · Solo Loreto aggiunti: <strong>${report.loretoOnlyAdded?.length ?? 0}</strong> · Esclusi: <strong>${report.skipped?.length ?? 0}</strong></p>
  </div>
  <div class="warn">I canti liturgici (Santo, Alleluia, Gloria, Kyrie, …) e le sezioni messa A–L non sono stati sostituiti automaticamente: confronta le coppie sotto e decidi quale versione tenere.</div>

  <h2>Liturgici — revisione manuale (${manualLiturgical.length})</h2>
  ${manualLiturgical.join("") || "<p>Nessuna coppia in questa sezione.</p>"}

  <h2>Altri doppioni — revisione manuale (${manualOther.length})</h2>
  ${manualOther.join("") || "<p>Nessuna.</p>"}

  <h2>Auto-unificati (informativo, primi 40)</h2>
  <ul>${autoMerged.join("")}</ul>

  <h2>Nuovi canti solo Loreto (${added.length})</h2>
  <ul>${added.join("")}</ul>

  <h2>Esclusi dall'import (${skipped.length})</h2>
  <ul>${skipped.join("") || "<li>Nessuno.</li>"}</ul>

  <p class="muted">Generato ${new Date().toLocaleString("it-IT")}</p>
</body>
</html>`;

  fs.writeFileSync(OUT_HTML, html, "utf8");
  console.log(`HTML: ${OUT_HTML}`);
}

main();
