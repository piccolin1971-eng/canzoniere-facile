/**
 * Importa i file modificati da Desktop/Canzoniere-allineamento/canti/
 * nel catalogo SL (src/songs/catalogo-sl.ts).
 *
 * Run: npx tsx scripts/import-alignment-desktop.ts
 * Opzionale: npx tsx scripts/import-alignment-desktop.ts --only id1,id2
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl";
import type { Song, SongLine } from "../src/types";

const IN_ROOT = join(homedir(), "Desktop", "Canzoniere-allineamento");
const IN_SONGS = join(IN_ROOT, "canti");

function escapeTs(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function lineFn(ln: SongLine): string {
  const t = escapeTs(ln.text);
  if (ln.type === "chords") return `      c("${t}"),`;
  if (ln.type === "note") return `      n("${t}"),`;
  return `      l("${t}"),`;
}

function serializeSong(song: Song): string {
  const lines: string[] = ["  {"];
  lines.push(`    id: "${escapeTs(song.id)}",`);
  lines.push(`    code: "${escapeTs(song.code)}",`);
  lines.push(`    title: "${escapeTs(song.title)}",`);
  if (song.subtitle) lines.push(`    subtitle: "${escapeTs(song.subtitle)}",`);
  lines.push(`    sectionId: "${escapeTs(song.sectionId)}",`);
  if (song.alignedChords) lines.push(`    alignedChords: true,`);
  if (song.audioUrl) lines.push(`    audioUrl: "${escapeTs(song.audioUrl)}",`);
  if (song.scoreUrl) lines.push(`    scoreUrl: "${escapeTs(song.scoreUrl)}",`);
  if (song.themes?.length) {
    lines.push(`    themes: [${song.themes.map((t) => `"${escapeTs(t)}"`).join(", ")}],`);
  }
  lines.push("    lines: [");
  for (const ln of song.lines) lines.push(lineFn(ln));
  lines.push("    ],");
  lines.push("  },");
  return lines.join("\n");
}

function parseEditable(raw: string, fallback: Song): Song {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  let id = fallback.id;
  let title = fallback.title;
  let code = fallback.code;
  let sectionId = fallback.sectionId;
  let subtitle = fallback.subtitle;
  let alignedChords = true;
  const body: SongLine[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("@@@BEGIN ")) {
      id = line.slice("@@@BEGIN ".length).trim() || id;
      i++;
      continue;
    }
    if (line.startsWith("@@@END")) break;
    if (line.startsWith("title: ")) {
      title = line.slice(7);
      i++;
      continue;
    }
    if (line.startsWith("code: ")) {
      code = line.slice(6);
      i++;
      continue;
    }
    if (line.startsWith("sectionId: ")) {
      sectionId = line.slice(11);
      i++;
      continue;
    }
    if (line.startsWith("subtitle: ")) {
      subtitle = line.slice(10);
      i++;
      continue;
    }
    if (line.startsWith("alignedChords: ")) {
      alignedChords = line.slice(15).trim() !== "false";
      i++;
      continue;
    }
    if (line.startsWith("#") || line.trim() === "") {
      i++;
      continue;
    }
    if (line.startsWith("N: ")) {
      body.push({ type: "note", text: line.slice(3) });
      i++;
      continue;
    }
    if (line.startsWith("N:")) {
      body.push({ type: "note", text: line.slice(2).trimStart() });
      i++;
      continue;
    }
    if (line.startsWith("A:")) {
      const chords = line.startsWith("A: ") ? line.slice(3) : line.slice(2).trimStart();
      const next = lines[i + 1];
      if (next != null && (next.startsWith("T:") || next.startsWith("T: "))) {
        const lyrics = next.startsWith("T: ") ? next.slice(3) : next.slice(2).trimStart();
        body.push({ type: "chords", text: chords });
        body.push({ type: "lyrics", text: lyrics });
        i += 2;
        continue;
      }
      body.push({ type: "chords", text: chords });
      i++;
      continue;
    }
    if (line.startsWith("T:")) {
      const lyrics = line.startsWith("T: ") ? line.slice(3) : line.slice(2).trimStart();
      body.push({ type: "lyrics", text: lyrics });
      i++;
      continue;
    }
    i++;
  }

  if (!body.length) {
    throw new Error(`Nessuna riga A/T/N trovata in ${id}`);
  }

  return {
    ...fallback,
    id,
    title,
    code,
    sectionId,
    subtitle,
    alignedChords: alignedChords || body.some((l) => l.type === "chords"),
    lines: body,
  };
}

const onlyArg = process.argv.find((a) => a.startsWith("--only="));
const onlyList = onlyArg
  ? new Set(
      onlyArg
        .slice("--only=".length)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    )
  : null;

if (!existsSync(IN_SONGS)) {
  console.error(`Cartella non trovata: ${IN_SONGS}`);
  console.error("Prima esegui: npx tsx scripts/export-alignment-desktop.ts");
  process.exit(1);
}

const byId = new Map(CATALOGO_SL_SONGS.map((s) => [s.id, s]));
const files = readdirSync(IN_SONGS).filter((f) => f.endsWith(".txt"));
const imported: string[] = [];
const errors: string[] = [];

/** Accetta sia `id.txt` sia `ok id.txt` (file già corretti dall'utente). */
function idFromFileName(file: string): string {
  let base = file.replace(/\.txt$/i, "");
  base = base.replace(/^ok[\s._-]+/i, "").trim();
  return base;
}

for (const file of files) {
  const idFromName = idFromFileName(file);
  if (onlyList && !onlyList.has(idFromName)) continue;
  const fallback = byId.get(idFromName);
  if (!fallback) {
    // evita rumore su file duplicati "ok …" già importati come id.txt
    if (/^ok[\s._-]+/i.test(file.replace(/\.txt$/i, ""))) continue;
    errors.push(`sconosciuto: ${file}`);
    continue;
  }
  try {
    const raw = readFileSync(join(IN_SONGS, file), "utf8");
    const song = parseEditable(raw, fallback);
    byId.set(fallback.id, song);
    imported.push(fallback.id + (file.toLowerCase().startsWith("ok") ? " (da ok)" : ""));
  } catch (e) {
    errors.push(`${file}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

const songs = CATALOGO_SL_SONGS.map((s) => byId.get(s.id)!);
const outPath = join(__dirname, "../src/songs/catalogo-sl.ts");
const header = `import { Song, SongLine } from "../types";

/** Catalogo sperimentale: Longarone + Seminario + Atteso + wishlist + Loreto + backup import (${songs.length} canti). */
const c = (text: string): SongLine => ({ type: "chords", text });
const l = (text: string): SongLine => ({ type: "lyrics", text });
const n = (text: string): SongLine => ({ type: "note", text });

export const CATALOGO_SL_SONGS: Song[] = [
`;

writeFileSync(outPath, header + songs.map(serializeSong).join("\n") + "\n];\n", "utf8");

const reportPath = join(IN_ROOT, "ultimo-import-report.txt");
writeFileSync(
  reportPath,
  [
    `Import: ${new Date().toISOString()}`,
    `File letti: ${imported.length}`,
    `Errori: ${errors.length}`,
    "",
    "Importati:",
    ...imported.map((id) => `  ${id}`),
    "",
    ...(errors.length ? ["Errori:", ...errors.map((e) => `  ${e}`)] : []),
  ].join("\n"),
  "utf8",
);

console.log(`Importati ${imported.length} canti → ${outPath}`);
console.log(`Report: ${reportPath}`);
if (errors.length) {
  console.log("Errori:");
  for (const e of errors) console.log(" ", e);
}
