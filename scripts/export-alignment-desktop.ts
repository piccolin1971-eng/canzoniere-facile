/**
 * Esporta tutti i canti SL in file di testo modificabili (allineamento accordi).
 *
 * Cartella: Desktop/Canzoniere-allineamento/
 *   LEGGIMI.txt
 *   INDICE.txt
 *   canti/<id>.txt
 *
 * Run: npx tsx scripts/export-alignment-desktop.ts
 */
import { mkdirSync, writeFileSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl";
import { buildAlignedChordLine } from "../src/chordAlign";
import type { Song, SongLine } from "../src/types";

const OUT_ROOT = join(homedir(), "Desktop", "Canzoniere-allineamento");
const OUT_SONGS = join(OUT_ROOT, "canti");

function mergeChordRun(lines: SongLine[], start: number): { text: string; end: number } {
  let text = lines[start].text;
  let end = start;
  while (lines[end + 1]?.type === "chords") {
    end++;
    text = `${text}  ${lines[end].text}`;
  }
  return { text, end };
}

/** Esporta come coppie A:/T: già allineate come in app (se possibile). */
function songToEditable(song: Song): string {
  const out: string[] = [];
  out.push(`@@@BEGIN ${song.id}`);
  out.push(`title: ${song.title}`);
  out.push(`code: ${song.code}`);
  out.push(`sectionId: ${song.sectionId}`);
  if (song.subtitle) out.push(`subtitle: ${song.subtitle}`);
  out.push(`alignedChords: ${song.alignedChords ? "true" : "false"}`);
  out.push("");
  out.push("# Modifica solo le righe A: (spazi = posizione sopra il testo).");
  out.push("# Non cambiare le righe @@@ / title / code / sectionId / id.");
  out.push("# Righe N: = note (RIT, ecc.). Righe T: vuote = spazio tra strofe.");
  out.push("# Usa un font MONOSPAZIATO (Consolas, Courier New, Cascadia Mono).");
  out.push("");

  const lines = song.lines;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (ln.type === "note") {
      out.push(`N: ${ln.text}`);
      continue;
    }
    if (ln.type === "lyrics") {
      // testo orfano (senza accordi sopra)
      out.push(`T: ${ln.text}`);
      continue;
    }
    if (ln.type === "chords") {
      const { text: rawChords, end } = mergeChordRun(lines, i);
      i = end;
      const next = lines[i + 1];
      if (next?.type === "lyrics") {
        i++;
        const lyrics = next.text;
        const aligned = song.alignedChords
          ? buildAlignedChordLine(rawChords, lyrics)
          : rawChords;
        out.push(`A: ${aligned}`);
        out.push(`T: ${lyrics}`);
      } else {
        // accordi senza testo sotto
        out.push(`A: ${rawChords}`);
      }
    }
  }

  out.push("");
  out.push(`@@@END ${song.id}`);
  out.push("");
  return out.join("\n");
}

const LEGGIMI = `CANZONIERE FACILE — Allineamento accordi (modifica manuale)
============================================================

Cartella: Desktop\\Canzoniere-allineamento\\

COME LAVORARE
-------------
1) Apri i file in "canti\\" con un editor a font MONOSPAZIATO
   (Notepad++ / VS Code / Blocco note con Consolas o Courier New).

2) Ogni canto è un file: <id-canto>.txt

3) Formato di ogni coppia:
     A: RE-      SOL     LA
     T: Tra le gioie e i dolori
   La riga A: sono gli ACCORDI. Gli SPAZI posizionano l'accordo sopra le lettere del testo.
   La riga T: è il TESTO — di solito NON la modificare (solo se c'è un errore di battitura).

4) Righe speciali:
     N: [RIT]     → note / indicazioni
     T:           → riga vuota (spazio tra strofe)
     A: senza T:  → solo accordi (raro)

5) NON modificare le righe:
     @@@BEGIN ...
     title / code / sectionId / subtitle / alignedChords
     @@@END ...

6) Quando hai finito (anche solo alcuni canti), dimmi in chat:
   "importa l'allineamento dal Desktop"
   oppure esegui tu:
     cd C:\\Users\\picco\\canzoniere-act
     npx tsx scripts\\import-alignment-desktop.ts

COSA VIENE ESPORTATO
--------------------
Lo stato ATTUALE dell'app: dove c'è alignedChords, la riga A: è già
il risultato dell'algoritmo automatico (punto di partenza da correggere).

FILE
----
- LEGGIMI.txt     → queste istruzioni
- INDICE.txt      → elenco di tutti i canti
- canti\\*.txt     → un file per canto
`;

mkdirSync(OUT_SONGS, { recursive: true });

const indexLines: string[] = [
  "INDICE CANZONIERE — allineamento",
  `Generato: ${new Date().toISOString()}`,
  `Canti: ${CATALOGO_SL_SONGS.length}`,
  "",
  "id | code | title | file",
  "------------------------",
];

let withPairs = 0;
for (const song of CATALOGO_SL_SONGS) {
  const body = songToEditable(song);
  const fileName = `${song.id}.txt`;
  writeFileSync(join(OUT_SONGS, fileName), body, "utf8");
  if (body.includes("\nA: ")) withPairs++;
  indexLines.push(`${song.id} | ${song.code} | ${song.title} | canti\\${fileName}`);
}

writeFileSync(join(OUT_ROOT, "LEGGIMI.txt"), LEGGIMI, "utf8");
writeFileSync(join(OUT_ROOT, "INDICE.txt"), indexLines.join("\n") + "\n", "utf8");

console.log(`Esportati ${CATALOGO_SL_SONGS.length} canti in:`);
console.log(OUT_ROOT);
console.log(`Con almeno una riga A:: ${withPairs}`);
