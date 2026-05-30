/**
 * Confronta titoli estratti da Canti Genrosso.docx col catalogo.
 * Run: npx tsx scripts/compare-genrosso-docx.ts
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { SONGS } from "../src/songs/index";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function norm(t: string) {
  return t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[''`´']/g, "'")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isGenRossoTagged(s: { title: string; subtitle?: string; id: string }): boolean {
  const t = `${s.title} ${s.subtitle ?? ""} ${s.id}`.toLowerCase();
  return /gen\s*rosso|gen\s*r\.?\b|dove tu sei|se siamo uniti|hopes of peace|the reason|making space|boomerang|costellazioni|servo per amore|resta qui|vieni e seguimi|cantate al signore|lodate dio|come maria|padre mio|sei dio|cosa avremo|pane del cielo|cronaca bianca|desolata|infinito|controcorrente|grandi cose|ci sara un domani|una storia che cambia|ricominciare|guardando lontano|naschera|nascer|cerco la tua voce|a te vorrei dire|benedici o signore|per me|resurrezione|madre dolcissima|davide e golia|chi e costui|come mai|come un grande fiume|dio sei l amore|al centro del presente|cosa resta di me|immagini|tu cosa fai|secure|oltre l invisibile|vorrei|maria tu sei|rimani con me|give love|homeward|world tour|in concerto per la pace/i.test(
    t,
  );
}

function findInCatalog(refTitle: string) {
  const rn = norm(refTitle);
  const hits = SONGS.filter((s) => {
    const sn = norm(`${s.title} ${s.subtitle ?? ""}`);
    if (sn.includes(rn) || rn.includes(sn)) return true;
    const rw = rn.split(" ").filter((w) => w.length > 2);
    const sw = new Set(sn.split(" "));
    return rw.length >= 1 && rw.filter((w) => sw.has(w)).length / rw.length >= 0.75;
  }).map((s) => ({
    code: s.code,
    title: s.title,
    subtitle: s.subtitle,
    genRosso: isGenRossoTagged(s),
  }));
  const gen = hits.filter((h) => h.genRosso);
  const other = hits.filter((h) => !h.genRosso);
  let stato: "ok_gen" | "solo_altra" | "mancante" = "mancante";
  if (gen.length) stato = "ok_gen";
  else if (other.length) stato = "solo_altra";
  return { stato, gen, other };
}

const txtPath = path.join(__dirname, "genrosso-docx.txt");
if (!fs.existsSync(txtPath)) {
  console.error("Manca genrosso-docx.txt — esegui prima: npx tsx scripts/extract-docx-text.ts");
  process.exit(1);
}

const lines = fs.readFileSync(txtPath, "utf8").split(/\n/).map((l) => l.trim()).filter(Boolean);

const chordLine = (l: string) =>
  /^(Do|Re|Mi|Fa|Sol|La|Si|Sib|Lab|Mib|Dom|Sol-|Re-|Mi-|Fa-|La-|Do-|\d+\.)/i.test(l) ||
  /\b(Do|Re|Mi|Fa|Sol|La|Si)(?:#|b|-)?(?:\d+|maj|min|7|\s|$)/i.test(l);

const titleLike = (l: string) => {
  if (l.length > 65 || l.length < 2) return false;
  if (chordLine(l)) return false;
  if (/^(intro|rit\.|fin\.|parlato|index|footnote|gen rosso|work in progress|lavori in corso)/i.test(l)) return false;
  if (/^\d+\.?\s*$/.test(l)) return false;
  if (l.split(" ").length > 10) return false;
  return /^[A-ZÀÈÉÌÒÙ"'(]/.test(l) || l === l.toUpperCase();
};

const titles: string[] = [];
for (let i = 0; i < lines.length; i += 1) {
  const l = lines[i];
  if (!titleLike(l)) continue;
  const next = lines[i + 1] ?? "";
  const next2 = lines[i + 2] ?? "";
  if (chordLine(next) || chordLine(next2) || /^\(in\s/i.test(next)) {
    titles.push(l);
  }
}

const unique = [...new Map(titles.map((t) => [norm(t), t])).values()];
const rows = unique.map((title) => ({ title, ...findInCatalog(title) }));

const ok = rows.filter((r) => r.stato === "ok_gen");
const solo = rows.filter((r) => r.stato === "solo_altra");
const missing = rows.filter((r) => r.stato === "mancante");

console.log("=== Canti Genrosso.docx vs catalogo ===");
console.log(`Righe testo: ${lines.length}`);
console.log(`Titoli candidati (con accordi): ${unique.length}`);
console.log(`Presenti versione Gen Rosso: ${ok.length}`);
console.log(`Solo altra versione: ${solo.length}`);
console.log(`Mancanti: ${missing.length}`);

console.log("\n--- MANCANTI (primi 40) ---");
for (const r of missing.slice(0, 40)) console.log(`• ${r.title}`);
if (missing.length > 40) console.log(`… e altri ${missing.length - 40}`);

console.log("\n--- SOLO ALTRA VERSIONE (primi 20) ---");
for (const r of solo.slice(0, 20)) {
  console.log(`• ${r.title}`);
  console.log(`    → ${r.other.slice(0, 2).map((h) => `${h.code} «${h.title}»`).join(" | ")}`);
}

fs.writeFileSync(
  path.join(__dirname, "genrosso-docx-compare.json"),
  JSON.stringify(
    {
      lines: lines.length,
      titles: unique.length,
      ok: ok.length,
      solo: solo.length,
      missing: missing.length,
      okList: ok,
      soloList: solo,
      missingList: missing,
      note: "Estrazione da .docx via word/document.xml",
    },
    null,
    2,
  ),
  "utf8",
);
