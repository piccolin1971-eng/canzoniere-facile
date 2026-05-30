/**
 * Confronto esplicito: repertorio Gen R/V (libretto + album) vs catalogo.
 */
import { SONGS } from "../src/songs/index";

function norm(t: string): string {
  return t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[''`´']/g, "'")
    .replace(/\(gen rosso\)|\(gen verde\)|gen rosso|gen verde|gen r\.?v\.?|g\.rosso|lit\.-gen verde/gi, "")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isGenTagged(s: { title: string; subtitle?: string }): boolean {
  return /gen\s*rosso|gen\s*verde|gen\s*r\.?v|g\.rosso|mistero pasquale|cerco il tuo volto|gratitudine|dove tu sei|come fuoco vivo|e\s*bello lodarti|lit\.-gen/i.test(
    `${s.title} ${s.subtitle ?? ""}`,
  );
}

function findMatches(refTitle: string) {
  const rn = norm(refTitle);
  return SONGS.filter((s) => {
    const sn = norm(`${s.title} ${s.subtitle ?? ""}`);
    if (sn.includes(rn) || rn.includes(sn)) return true;
    const rw = rn.split(" ").filter((w) => w.length > 2);
    const sw = new Set(sn.split(" "));
    const hit = rw.filter((w) => sw.has(w)).length;
    return rw.length >= 2 && hit / rw.length >= 0.8;
  }).map((s) => ({
    code: s.code,
    title: s.title,
    subtitle: s.subtitle,
    gen: isGenTagged(s),
  }));
}

/** Titoli unici da libretto.txt + album liturgici ufficiali Gen */
const REPERTOIRE: { title: string; tag: string; source: string }[] = [
  // libretto indice / schede
  { title: "Agnello di Dio", tag: "GR/GV", source: "libretto" },
  { title: "Alleluia", tag: "Gen Verde", source: "libretto / E bello lodarti" },
  { title: "Gloria", tag: "Gen Verde", source: "libretto / Dove tu sei" },
  { title: "Magnificat", tag: "Gen Verde", source: "libretto" },
  { title: "Padre nostro", tag: "Gen Verde", source: "libretto" },
  { title: "Salve Regina", tag: "Gen Verde", source: "libretto" },
  { title: "Santo", tag: "Gen Verde", source: "libretto (045/048)" },
  { title: "Santo", tag: "Gen Rosso", source: "libretto (050)" },
  { title: "Santo", tag: "Gen Rosso-Verde", source: "libretto (351)" },
  { title: "E' bello lodarti", tag: "Gen Verde", source: "libretto / album 1987" },
  { title: "Te al centro del mio cuore", tag: "Gen Verde", source: "libretto" },
  { title: "Resta qui con noi", tag: "Gen Rosso", source: "libretto" },
  { title: "Vieni e seguimi", tag: "Gen Rosso", source: "libretto" },
  { title: "Guardando lontano", tag: "Gen Rosso", source: "libretto" },
  { title: "Cerco la Tua voce", tag: "Gen Rosso", source: "libretto" },
  { title: "Nascerà", tag: "Gen Rosso", source: "libretto" },
  { title: "Hopes of peace", tag: "Gen Rosso", source: "libretto" },
  { title: "Lode a Te, o Cristo", tag: "Gen Verde", source: "libretto / mistero pasquale" },
  { title: "Voi siete di Dio", tag: "Gen R+V", source: "libretto / Come fuoco vivo" },
  { title: "Segni del tuo Amore", tag: "Gen R+V", source: "libretto / Come fuoco vivo" },
  { title: "Come fuoco vivo", tag: "Gen R+V", source: "libretto / album 1998" },
  { title: "Servire è regnare", tag: "Gen Verde", source: "libretto" },
  // Album Dove tu sei (Gen Rosso 1982)
  { title: "Cantate al Signore", tag: "Gen Rosso", source: "Dove tu sei" },
  { title: "Signore pietà", tag: "Gen Rosso", source: "Dove tu sei" },
  { title: "Come Maria", tag: "Gen Rosso", source: "Dove tu sei" },
  { title: "Pane del cielo", tag: "Gen Rosso", source: "Dove tu sei" },
  { title: "Dove tu sei", tag: "Gen Rosso", source: "Dove tu sei" },
  { title: "Padre mio", tag: "Gen Rosso", source: "Dove tu sei" },
  { title: "Sei Dio", tag: "Gen Rosso", source: "Dove tu sei" },
  { title: "Cosa avremo in cambio", tag: "Gen Rosso", source: "Dove tu sei" },
  { title: "Lodate Dio", tag: "Gen Rosso", source: "Dove tu sei" },
  // Altri album liturgici Gen Verde (Arcobaleno)
  { title: "Cerco il tuo volto", tag: "Gen Verde", source: "album 2000" },
  { title: "Sulla via della speranza", tag: "Gen Verde", source: "album 1991" },
  { title: "Chiamati per nome", tag: "Gen Verde", source: "Gen Verde liturgico" },
  { title: "Kyrie eleison", tag: "Gen R+V", source: "Come fuoco vivo / formulari" },
  { title: "Gloria a Dio", tag: "Gen Verde", source: "E bello lodarti" },
  { title: "Messa della concordia", tag: "Gen Verde", source: "album 2007" },
];

type Row = {
  title: string;
  tag: string;
  source: string;
  stato: "ok" | "solo_altra_versione" | "mancante";
  genMatches: string[];
  otherMatches: string[];
};

const rows: Row[] = REPERTOIRE.map((ref) => {
  const matches = findMatches(ref.title);
  const gen = matches.filter((m) => m.gen);
  const other = matches.filter((m) => !m.gen);
  let stato: Row["stato"] = "mancante";
  if (gen.length) stato = "ok";
  else if (other.length) stato = "solo_altra_versione";
  const fmt = (m: (typeof matches)[0]) => `${m.code} «${m.title}»${m.subtitle ? ` (${m.subtitle})` : ""}`;
  return {
    ...ref,
    stato,
    genMatches: gen.map(fmt),
    otherMatches: other.slice(0, 3).map(fmt),
  };
});

const ok = rows.filter((r) => r.stato === "ok");
const solo = rows.filter((r) => r.stato === "solo_altra_versione");
const missing = rows.filter((r) => r.stato === "mancante");

console.log("=== RIEPILOGO ===");
console.log(`Repertorio Gen controllato: ${rows.length}`);
console.log(`Versione Gen presente: ${ok.length}`);
console.log(`Solo altre versioni (no tag Gen): ${solo.length}`);
console.log(`Completamente assenti: ${missing.length}`);
console.log("\n=== MANCANTI TOTALI ===");
for (const r of missing) console.log(`- [${r.tag}] ${r.title} (${r.source})`);
console.log("\n=== PRESENTI SOLO COME ALTRA VERSIONE ===");
for (const r of solo) {
  console.log(`- [${r.tag}] ${r.title} (${r.source})`);
  console.log(`    altre: ${r.otherMatches.join(" | ") || "—"}`);
}
