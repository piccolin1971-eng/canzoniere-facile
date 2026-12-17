/**
 * HTML review: distinguish all Santo / section G entries in the app.
 * Run: npm run export-santo-differentiation
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import type { Song, SongLine } from "../src/types.ts";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl.ts";
import {
  lyricsBodyHash,
  lyricsSimilarity,
  normalizeLyricsContent,
  songLyricsBody,
} from "./song-match-utils.ts";

const OUT_HTML = path.join(os.homedir(), "Desktop", "santo-differenziazione.html");
const OUT_REPORT = path.join(__dirname, "apply-santo-subtitles-report.json");
const SANTO_TITLE_RE = /\bsanto\b/i;

type SourceGroup =
  | "longarone"
  | "seminario"
  | "loreto"
  | "wishlist"
  | "catalogo"
  | "altro";

type SantoEntry = {
  song: Song;
  source: SourceGroup;
  sourceLabel: string;
  fingerprint: string;
  distinctiveLine: string;
  proposal: { title: string; subtitle: string; note?: string };
};

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function detectSource(id: string): { group: SourceGroup; label: string } {
  if (id.startsWith("longarone-")) return { group: "longarone", label: "Longarone" };
  if (id.startsWith("seminario-")) return { group: "seminario", label: "Seminario" };
  if (id.startsWith("loreto-")) return { group: "loreto", label: "Loreto PDF" };
  if (id.startsWith("wish-")) return { group: "wishlist", label: "Wishlist" };
  return { group: "altro", label: "Catalogo" };
}

/** Single-letter provenance from id prefix or catalog code (SM/LR/LG/WL). */
function sourceInitial(id: string, code?: string): string {
  const c = (code ?? "").toUpperCase();
  if (id.startsWith("seminario-") || c.startsWith("SM")) return "S";
  if (id.startsWith("loreto-") || c.startsWith("LR")) return "R";
  if (id.startsWith("longarone-") || c.startsWith("LG")) return "G";
  if (id.startsWith("wish-") || c.startsWith("WL")) return "W";
  return "";
}

function stripProvenanceSuffix(s: string): string {
  return s
    .replace(/\s+\((Seminario|Loreto PDF|Loreto|Longarone|Wishlist)\)\s*$/i, "")
    .replace(/\s+\([A-Z]\)\s*$/i, "")
    .trim();
}

function variantFromId(id: string): string {
  const slug = id.replace(/^(longarone|seminario|loreto|wish)-santo-?/, "");
  if (!slug || slug === "santo") return "";
  return slug
    .replace(/-/g, " ")
    .replace(/\bgen rosso\b/i, "Gen Rosso")
    .replace(/\bgen verde\b/i, "Gen Verde")
    .replace(/\bs gregorio\b/i, "S. Gregorio")
    .replace(/\bf buttazzo\b/i, "F. Buttazzo")
    .replace(/\bd ricci\b/i, "D. Ricci")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/Gen Rosso Gen Verde/i, "Gen Rosso + Gen Verde")
    .trim();
}

function firstLyricLines(song: Song, max = 8): string[] {
  const out: string[] = [];
  for (const ln of song.lines) {
    if (ln.type === "note") out.push(`[${ln.text}]`);
    else if (ln.type === "chords") continue;
    else {
      const t = ln.text.trim();
      if (t) out.push(t);
    }
    if (out.length >= max) break;
  }
  return out;
}

function distinctiveLyricLine(song: Song): string {
  for (const ln of song.lines) {
    if (ln.type !== "lyrics") continue;
    const t = ln.text.trim();
    if (!t) continue;
    const n = normalizeLyricsContent(t);
    if (n.length < 12) continue;
    if (/^santo[,\s]/i.test(t) && n.includes("signore dio")) continue;
    if (/^osanna/i.test(t)) continue;
    return t.length > 72 ? `${t.slice(0, 69)}…` : t;
  }
  const lines = firstLyricLines(song, 3);
  return lines.find((l) => !l.startsWith("[")) ?? lines[0] ?? "—";
}

function variantFromLyricsHint(song: Song): string {
  for (const ln of song.lines) {
    if (ln.type !== "note" && ln.type !== "lyrics") continue;
    const m = ln.text.match(/^\(([^)]+)\)\s*$/);
    if (m) return m[1].trim();
  }
  return "";
}

function normalizeVariantKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function titleCaseVariant(s: string): string {
  if (!s) return "";
  const special: Record<string, string> = {
    "gen rosso": "Gen Rosso",
    "gen verde": "Gen Verde",
    "gen rosso gen verde": "Gen Rosso + Gen Verde",
    "s gregorio": "S. Gregorio",
    "f buttazzo": "F. Buttazzo",
    "d ricci": "D. Ricci",
    canone: "canone",
    rock: "Rock",
  };
  const key = s.toLowerCase().trim();
  if (special[key]) return special[key];
  return s
    .split(/\s+/)
    .map((w) => (w.length <= 2 ? w : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(" ");
}

function baseVariant(song: Song): string {
  if (song.subtitle?.trim()) {
    return titleCaseVariant(stripProvenanceSuffix(song.subtitle.trim()));
  }
  const fromId = variantFromId(song.id);
  if (fromId) return titleCaseVariant(fromId);
  const hint = variantFromLyricsHint(song);
  if (hint) return titleCaseVariant(hint);
  return titleCaseVariant(distinctiveLyricLine(song).slice(0, 40));
}

function proposeDisplay(song: Song, all: SantoEntry[]): SantoEntry["proposal"] {
  const initial = sourceInitial(song.id, song.code);
  const variant = baseVariant(song);
  const vKey = normalizeVariantKey(variant);

  const sameVariantElsewhere = all.filter(
    (e) =>
      e.song.id !== song.id &&
      normalizeVariantKey(baseVariant(e.song)) === vKey &&
      vKey.length > 0,
  );
  const hasNonLoretoTwin =
    song.id.startsWith("loreto-") &&
    sameVariantElsewhere.some((e) => !e.song.id.startsWith("loreto-"));

  let subtitle = variant;
  if (hasNonLoretoTwin) {
    subtitle = `${variant} (R)`;
  } else if (initial) {
    subtitle = `${variant} (${initial})`;
  }

  const title = "SANTO";
  let note: string | undefined;
  if (!song.subtitle?.trim() && song.id === "longarone-santo") {
    note = "Senza sottotitolo in catalogo; hint «(Gen rosso)» nel testo.";
  }
  if (song.id === "wish-santo-osanna-nelle-altezze") {
    note = "Melodia distinta (incipit «Sa—Santo»); non confondere con Sanctus classico.";
  }

  return { title, subtitle, note };
}

function filterSantoSongs(): Song[] {
  return CATALOGO_SL_SONGS.filter(
    (s) => s.sectionId === "G" || SANTO_TITLE_RE.test(s.title),
  );
}

function buildEntries(songs: Song[]): SantoEntry[] {
  const raw = songs.map((song) => {
    const { group, label } = detectSource(song.id);
    const body = songLyricsBody(song);
    const hash = lyricsBodyHash(song);
    return {
      song,
      source: group,
      sourceLabel: label,
      fingerprint: hash || body.slice(0, 48),
      distinctiveLine: distinctiveLyricLine(song),
      proposal: { title: "SANTO", subtitle: "" },
    };
  });
  for (const e of raw) {
    e.proposal = proposeDisplay(e.song, raw);
  }
  return raw;
}

type MelodyCluster = {
  ids: string[];
  maxSim: number;
  label: "same" | "similar" | "different";
};

function clusterMelodies(entries: SantoEntry[]): Map<string, MelodyCluster> {
  const byId = new Map<string, MelodyCluster>();
  for (const a of entries) {
    let bestSim = 0;
    let bestId = "";
    const bodyA = songLyricsBody(a.song);
    const hashA = lyricsBodyHash(a.song);
    for (const b of entries) {
      if (a.song.id === b.song.id) continue;
      const bodyB = songLyricsBody(b.song);
      const hashB = lyricsBodyHash(b.song);
      const sim = lyricsSimilarity(bodyA, bodyB);
      const hashMatch = hashA.length >= 16 && hashA === hashB;
      if (hashMatch || sim > bestSim) {
        bestSim = hashMatch ? 1 : sim;
        bestId = b.song.id;
      }
    }
    let label: MelodyCluster["label"] = "different";
    if (bestSim >= 0.92) label = "same";
    else if (bestSim >= 0.78) label = "similar";
    byId.set(a.song.id, {
      ids: bestId ? [bestId] : [],
      maxSim: bestSim,
      label,
    });
  }
  return byId;
}

function melodyBadge(cluster: MelodyCluster | undefined): string {
  if (!cluster || cluster.label === "different") {
    return `<span class="badge diff">Melodia distinta</span>`;
  }
  if (cluster.label === "same") {
    return `<span class="badge same">≈ stessa melodia/testo (${Math.round(cluster.maxSim * 100)}%)</span>`;
  }
  return `<span class="badge sim">Melodia affine (${Math.round(cluster.maxSim * 100)}%)</span>`;
}

function linkButtons(audioUrl?: string, scoreUrl?: string): string {
  const parts: string[] = [];
  if (audioUrl) {
    parts.push(
      `<a class="btn audio" href="${esc(audioUrl)}" target="_blank" rel="noopener">▶ Audio</a>`,
    );
  }
  if (scoreUrl) {
    parts.push(
      `<a class="btn score" href="${esc(scoreUrl)}" target="_blank" rel="noopener">🎼 Spartito</a>`,
    );
  }
  return parts.length
    ? `<div class="links">${parts.join("")}</div>`
    : `<span class="muted">—</span>`;
}

function songCard(entry: SantoEntry, cluster: MelodyCluster | undefined): string {
  const s = entry.song;
  const lines = firstLyricLines(s, 8);
  const currentSub = s.subtitle ? esc(s.subtitle) : "<em class='muted'>—</em>";
  return `
  <article class="card source-${entry.source}" id="${esc(s.id)}">
    <header>
      <span class="code">${esc(s.code)}</span>
      <span class="id">${esc(s.id)}</span>
      ${melodyBadge(cluster)}
    </header>
    <table class="meta-table">
      <tr><th>Titolo attuale</th><td><strong>${esc(s.title)}</strong></td></tr>
      <tr><th>Sottotitolo attuale</th><td>${currentSub}</td></tr>
      <tr><th>Proposta titolo</th><td><strong class="prop">${esc(entry.proposal.title)}</strong></td></tr>
      <tr><th>Proposta sottotitolo</th><td><strong class="prop">${esc(entry.proposal.subtitle)}</strong></td></tr>
      ${entry.proposal.note ? `<tr><th>Nota</th><td>${esc(entry.proposal.note)}</td></tr>` : ""}
      <tr><th>Linea distintiva</th><td class="distinct">${esc(entry.distinctiveLine)}</td></tr>
      <tr><th>Media</th><td>${linkButtons(s.audioUrl, s.scoreUrl)}</td></tr>
    </table>
    <pre class="lyrics">${esc(lines.join("\n"))}</pre>
  </article>`;
}

function duplicatePairsSection(entries: SantoEntry[]): string {
  const pairs: string[] = [];
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i];
      const b = entries[j];
      const sim = lyricsSimilarity(songLyricsBody(a.song), songLyricsBody(b.song));
      const hashMatch =
        lyricsBodyHash(a.song) === lyricsBodyHash(b.song) &&
        lyricsBodyHash(a.song).length >= 16;
      if (sim < 0.78 && !hashMatch) continue;
      const kind = sim >= 0.92 || hashMatch ? "Stessa melodia / testo" : "Melodia affine";
      pairs.push(
        `<li><strong>${kind}</strong> (${Math.round(sim * 100)}%): ${esc(a.song.code)} ↔ ${esc(b.song.code)} — ${esc(baseVariant(a.song))} / ${esc(baseVariant(b.song))}</li>`,
      );
    }
  }
  return pairs.length
    ? `<ul class="pairs">${pairs.join("")}</ul>`
    : "<p class='muted'>Nessuna coppia ad alta similarità rilevata.</p>";
}

function groupOrder(g: SourceGroup): number {
  const o: Record<SourceGroup, number> = {
    longarone: 0,
    seminario: 1,
    wishlist: 2,
    loreto: 3,
    catalogo: 4,
    altro: 5,
  };
  return o[g];
}

function main() {
  const songs = filterSantoSongs();
  const entries = buildEntries(songs);
  const clusters = clusterMelodies(entries);

  const bySource = new Map<SourceGroup, SantoEntry[]>();
  for (const e of entries) {
    const list = bySource.get(e.source) ?? [];
    list.push(e);
    bySource.set(e.source, list);
  }

  const counts: Record<string, number> = {};
  for (const e of entries) counts[e.sourceLabel] = (counts[e.sourceLabel] ?? 0) + 1;

  const sections: string[] = [];
  const sortedGroups = [...bySource.keys()].sort((a, b) => groupOrder(a) - groupOrder(b));
  for (const group of sortedGroups) {
    const list = bySource.get(group)!;
    const label = list[0].sourceLabel;
    const cards = list
      .sort((a, b) => a.song.code.localeCompare(b.song.code))
      .map((e) => songCard(e, clusters.get(e.song.id)))
      .join("");
    sections.push(`
    <section class="group source-${group}">
      <h2>${esc(label)} <span class="count">(${list.length})</span></h2>
      <div class="cards">${cards}</div>
    </section>`);
  }

  const html = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8"/>
  <title>Santo — differenziazione catalogo</title>
  <style>
    :root {
      --longarone: #5d4037;
      --seminario: #2e7d32;
      --loreto: #1565c0;
      --wishlist: #6a1b9a;
      --altro: #455a64;
      --bg: #f5f5f0;
      --card: #fff;
    }
    body { font-family: "Segoe UI", system-ui, sans-serif; margin: 24px; background: var(--bg); color: #1a1a1a; line-height: 1.45; }
    h1 { color: #4e342e; margin-bottom: 8px; }
    h2 { margin-top: 2rem; padding: 8px 12px; border-radius: 6px; color: #fff; }
    .group.source-longarone h2 { background: var(--longarone); }
    .group.source-seminario h2 { background: var(--seminario); }
    .group.source-loreto h2 { background: var(--loreto); }
    .group.source-wishlist h2 { background: var(--wishlist); }
    .group.source-altro h2 { background: var(--altro); }
    .count { font-weight: normal; opacity: 0.9; }
    .convention { background: #fff8e1; border-left: 4px solid #ffc107; padding: 16px 20px; border-radius: 8px; margin: 16px 0 24px; }
    .stats { display: flex; flex-wrap: wrap; gap: 12px; margin: 16px 0; }
    .stat { background: #efebe9; padding: 10px 16px; border-radius: 8px; font-size: 14px; }
    .stat strong { font-size: 1.25rem; display: block; }
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 16px; }
    @media (max-width: 900px) { .cards { grid-template-columns: 1fr; } }
    .card { background: var(--card); border-radius: 8px; padding: 14px 16px; box-shadow: 0 1px 4px rgba(0,0,0,.08); border-top: 4px solid #ccc; }
    .card.source-longarone { border-top-color: var(--longarone); }
    .card.source-seminario { border-top-color: var(--seminario); }
    .card.source-loreto { border-top-color: var(--loreto); }
    .card.source-wishlist { border-top-color: var(--wishlist); }
    .card header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 10px; }
    .code { font-weight: 700; font-size: 15px; }
    .id { font-family: ui-monospace, monospace; font-size: 12px; color: #666; }
    .meta-table { width: 100%; font-size: 13px; border-collapse: collapse; }
    .meta-table th { text-align: left; width: 38%; color: #555; padding: 4px 8px 4px 0; vertical-align: top; }
    .meta-table td { padding: 4px 0; }
    .prop { color: #1b5e20; }
    .distinct { font-style: italic; color: #37474f; }
    pre.lyrics { background: #faf8f5; padding: 10px 12px; border-radius: 6px; font-size: 12px; white-space: pre-wrap; max-height: 200px; overflow: auto; margin: 10px 0 0; }
    .btn { display: inline-block; margin-right: 8px; padding: 6px 12px; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 13px; }
    .btn.audio { background: #c62828; color: #fff; }
    .btn.score { background: #1565c0; color: #fff; }
    .badge { font-size: 11px; padding: 3px 8px; border-radius: 4px; font-weight: 600; }
    .badge.same { background: #e8f5e9; color: #2e7d32; }
    .badge.sim { background: #fff3e0; color: #e65100; }
    .badge.diff { background: #eceff1; color: #546e7a; }
    .pairs { line-height: 1.7; }
    .muted { color: #888; }
    .pairs-section { background: #fff; padding: 16px; border-radius: 8px; margin-bottom: 24px; }
    .legend { display: flex; flex-wrap: wrap; gap: 10px; font-size: 13px; margin-top: 8px; }
    .legend span { padding: 4px 10px; border-radius: 4px; color: #fff; }
    .leg-longarone { background: var(--longarone); }
    .leg-seminario { background: var(--seminario); }
    .leg-loreto { background: var(--loreto); }
    .leg-wishlist { background: var(--wishlist); }
  </style>
</head>
<body>
  <h1>Santo — proposta di differenziazione</h1>
  <p>Generato ${esc(new Date().toLocaleString("it-IT"))} · <strong>${entries.length}</strong> voci (sezione G o titolo con «Santo»)</p>

  <div class="stats">
    <div class="stat"><strong>${entries.length}</strong>Totale Santo</div>
    ${Object.entries(counts)
      .map(([k, n]) => `<div class="stat"><strong>${n}</strong>${esc(k)}</div>`)
      .join("")}
  </div>

  <div class="legend">
    <span class="leg-longarone">Longarone</span>
    <span class="leg-seminario">Seminario</span>
    <span class="leg-wishlist">Wishlist</span>
    <span class="leg-loreto">Loreto PDF</span>
  </div>

  <div class="convention">
    <h3>Convenzione di denominazione proposta</h3>
    <ul>
      <li><strong>Titolo</strong>: restare <code>SANTO</code> per coerenza liturgica (sezione G).</li>
      <li><strong>Sottotitolo</strong>: variante (autore/melodia) + iniziale fonte tra parentesi — es. <em>Gen Rosso (S)</em>, <em>Bonfitto (R)</em>.</li>
      <li>Iniziali: <strong>S</strong> Seminario (seminario- / SM), <strong>R</strong> Loreto PDF (loreto- / LR), <strong>G</strong> Longarone (longarone- / LG), <strong>W</strong> Wishlist (wish- / WL).</li>
      <li>Stessa variante in catalogo e Loreto: es. <em>Bonfitto (S)</em> vs <em>Bonfitto (R)</em> — non rimuovere voci.</li>
      <li>Se il sottotitolo manca: usare hint nel testo (es. «Gen rosso»), slug id, o prima riga distintiva del testo.</li>
      <li>Varianti chiaramente diverse (Dio del cielo, Osanna eh, canone, Buttazzo, …): sottotitolo esplicito; badge «melodia distinta».</li>
      <li><strong>Non unificare</strong> né eliminare voci — solo etichette di visualizzazione nell’app.</li>
    </ul>
  </div>

  <div class="pairs-section">
    <h2>Coppie probabili (stesso testo / melodia affine)</h2>
    ${duplicatePairsSection(entries)}
  </div>

  ${sections.join("")}

  <p class="muted" style="margin-top:2rem">Script: scripts/export-santo-differentiation-html.ts</p>
</body>
</html>`;

  fs.writeFileSync(OUT_HTML, html, "utf8");

  const report = entries.map((e) => ({
    id: e.song.id,
    oldSubtitle: e.song.subtitle ?? "",
    newSubtitle: e.proposal.subtitle,
  }));
  fs.writeFileSync(OUT_REPORT, JSON.stringify(report, null, 2), "utf8");

  const updated = report.filter((r) => r.oldSubtitle !== r.newSubtitle).length;
  console.log(`HTML: ${OUT_HTML}`);
  console.log(`Report: ${OUT_REPORT}`);
  console.log(`Santo entries: ${entries.length}`);
  console.log(`Subtitle changes in report: ${updated}`);
  for (const [k, n] of Object.entries(counts)) console.log(`  ${k}: ${n}`);
}

main();
