/**
 * Confronta titoli estratti da Canti Genrosso.doc col catalogo.
 */
import fs from "fs";
import { SONGS } from "../src/songs/index";

/** Titoli canto individuati nel .doc (estrazione manuale + scan stringhe OLE). */
const GENROSSO_DOC_TITLES = [
  // The Reason / recenti
  "Making space",
  "Cerco la tua voce",
  "Al centro del presente",
  "Cosa resta di me",
  "Boomerang",
  "Immagini",
  "Tu cosa fai",
  "Vorrei",
  "Oltre l'invisibile",
  "Secure",
  "Costellazioni",
  // Classici liturgici / noti
  "Resta qui con noi",
  "Vieni e seguimi",
  "Maria tu sei",
  "Servo per amore",
  "Dove tu sei",
  "Cantate al Signore",
  "Signore pietà",
  "Gloria",
  "Alleluia",
  "Come Maria",
  "Agnello di Dio",
  "Pane del cielo",
  "Padre mio",
  "Sei Dio",
  "Cosa avremo in cambio",
  "Lodate Dio",
  "A te vorrei dire",
  "Benedici, o Signore",
  "Hopes of peace",
  "Guardando lontano",
  "Cerco la Tua voce",
  "Nascerà",
  "Infinito",
  "Desolata",
  "Cronaca bianca",
  "Dall'aurora",
  "Per me",
  "Resurrezione",
  "Noi veniamo a Te",
  "Madre dolcissima",
  "Davide e Golia",
  "Chi?",
  "Chi è costui",
  "Come mai",
  "Come un grande fiume",
  "Controcorrente",
  "Dio sei l'Amore",
  "E' bello",
  "Grandi cose",
  "La casa",
  "La Madre",
  "La vita di ogni cosa",
  "Ci sarà un domani",
  "Una storia che cambia",
  "Ricominciare",
  "Se siamo uniti",
  "Lodate il Signore",
  "Rimani con me",
  "Give love",
  "HomewardBound",
  "World tour",
  "In concerto per la pace",
];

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

const unique = [...new Map(GENROSSO_DOC_TITLES.map((t) => [norm(t), t])).values()];
const rows = unique.map((title) => ({ title, ...findInCatalog(title) }));

const ok = rows.filter((r) => r.stato === "ok_gen");
const solo = rows.filter((r) => r.stato === "solo_altra");
const missing = rows.filter((r) => r.stato === "mancante");

console.log("=== Canti Genrosso.doc vs catalogo ===");
console.log(`Titoli nel doc (curati): ${unique.length}`);
console.log(`Presenti versione Gen Rosso: ${ok.length}`);
console.log(`Solo altra versione: ${solo.length}`);
console.log(`Mancanti: ${missing.length}`);

console.log("\n--- MANCANTI ---");
for (const r of missing) console.log(`• ${r.title}`);

console.log("\n--- SOLO ALTRA VERSIONE (non Gen Rosso) ---");
for (const r of solo) {
  console.log(`• ${r.title}`);
  console.log(`    → ${r.other.slice(0, 2).map((h) => `${h.code} «${h.title}»`).join(" | ")}`);
}

console.log("\n--- GIÀ PRESENTI (Gen Rosso) ---");
for (const r of ok) {
  console.log(`• ${r.title} → ${r.gen.map((h) => `${h.code} «${h.title}»`).join(" | ")}`);
}

fs.writeFileSync(
  "scripts/genrosso-doc-compare.json",
  JSON.stringify({ ok, solo, missing, note: "Doc OLE: estrazione parziale; titoli curati da scan stringhe" }, null, 2),
  "utf8",
);
