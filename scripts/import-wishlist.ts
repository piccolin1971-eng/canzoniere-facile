/**
 * Importa canti da elenco utente: cerca nel backup (e split Taizè), salta duplicati in catalogo-sl.
 * Run: npx tsx scripts/import-wishlist.ts [path.txt]
 */
import * as fs from "fs";
import * as path from "path";
import type { Song, SongLine } from "../src/types.ts";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl.ts";
import { IMPORTED_SONGS as BACKUP_IMPORTED } from "../src/songs/backup-2026-06-02/imported.ts";

const DEFAULT_LIST = path.join(
  process.env.USERPROFILE ?? "",
  "Desktop",
  "Canti da importare da altri libretti.txt",
);

type WishEntry = {
  title: string;
  subtitle?: string;
  firstLine?: string;
  notes?: string;
};

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[''`]/g, "'")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function slugify(s: string): string {
  return norm(s).replace(/\s+/g, "-").slice(0, 48) || "canto";
}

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
  if (song.themes?.length) {
    lines.push(`    themes: [${song.themes.map((t) => `"${escapeTs(t)}"`).join(", ")}],`);
  }
  lines.push("    lines: [");
  for (const ln of song.lines) lines.push(lineFn(ln));
  lines.push("    ],");
  lines.push("  },");
  return lines.join("\n");
}

function firstLyricsSnippet(song: Song, len = 35): string {
  const line = song.lines.find((l) => l.type === "lyrics");
  return line ? norm(line.text).slice(0, len) : "";
}

function parseTitleLine(line: string): { title: string; subtitle?: string } {
  const paren = line.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (paren) return { title: paren[1].trim(), subtitle: paren[2].trim() };
  return { title: line.trim() };
}

function isTitleLine(line: string): boolean {
  const t = line.trim();
  if (!t || t.length < 3) return false;
  if (/^(inizio|strofa|verificare|da qui)/i.test(t)) return false;
  if (/^\d+\)/.test(t)) return false;
  if (/^(Sol|Mi|Re|La|Do|Fa|Si|SI-|RE-|LA-)/i.test(t)) return false;
  if (/^[a-zà-ù]/.test(t) && !/^[A-Z]{2,}/.test(t)) return false;
  // lyric-like: starts lowercase phrase
  if (/^[A-Z][a-z].*[a-z],/.test(t)) return false;
  if (/^["“]/.test(t)) return false;
  if (/^(Mio |Dio |Dall|Jesus |Accogli|Come |Ed oggi|Alzati|Amo |Andate|È |E' |Frutto|Glo|Gloria|Grandi|Se guardo|Guarda|I cieli|Il Signore|In un |Dietro|Io ti |Ascolta|Le mani|Lieta |L'anima|Magnificat|Maria|Meraviglioso|L'eco|Padre |Pane |Dov|Re |Hai |Le ombre|Salve |Ogni |O Signore|Mentre |Rit:|Sa-|Scusa|Tra le|Una |Su questo|Ti saluto|Ma dove|Lascia|Vieni,vieni|Io vorrei|Che gioia|Popoli tutti acclamate \(titolo)/i.test(t)) {
    return false;
  }
  return true;
}

function parseWishlist(content: string): WishEntry[] {
  const lines = content.split(/\r?\n/);
  const entries: WishEntry[] = [];
  let i = 0;
  let mode: "header" | "pairs" | "taize" | "done" = "header";

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();
    i++;

    if (!line) continue;
    if (/^CANONI DI TAIZ/i.test(line)) {
      mode = "taize";
      continue;
    }
    if (/^RESURREZIONE$/i.test(line)) {
      const fl = lines[i]?.trim();
      if (fl) i++;
      entries.push({ title: "RISURREZIONE", firstLine: fl });
      mode = "done";
      continue;
    }
    if (mode === "done") continue;

    if (mode === "header") {
      if (/^da qui in avanti/i.test(line)) {
        mode = "pairs";
        continue;
      }
      if (/^popoli tutti acclamate/i.test(line)) {
        entries.push({ title: "Popoli tutti acclamate", firstLine: "Mio Dio, Signore, nulla è pari a Te" });
        continue;
      }
      if (/^Verificare se c'è "tu sei"/i.test(line)) {
        entries.push({ title: "Tu sei", firstLine: "tu sei la prima stella del mattino", notes: "verificare titolo" });
        continue;
      }
      if (/^dall'aurora al tramonto$/i.test(line)) {
        entries.push({ title: "Dall'aurora al tramonto", firstLine: "Dall'aurora io cerco te" });
        continue;
      }
      if (/^Verbum panis$/i.test(line)) {
        entries.push({ title: "Verbum panis", firstLine: "Prima del tempo" });
        continue;
      }
      if (/^il canto che nel vecchio catalogo/i.test(line)) {
        entries.push({ title: "Tezè", notes: "cercare in backup taizè" });
        continue;
      }
      if (/^inizio:/i.test(line) || /^strofa:/i.test(line)) {
        const fl = line.replace(/^(inizio|strofa):\s*/i, "").replace(/^["“]|["”]$/g, "");
        if (entries.length) entries[entries.length - 1].firstLine = fl;
        continue;
      }
      if (isTitleLine(line)) {
        const { title, subtitle } = parseTitleLine(line);
        entries.push({ title, subtitle });
        const next = lines[i]?.trim();
        if (next && !isTitleLine(next) && !/^inizio:/i.test(next)) {
          entries[entries.length - 1].firstLine = next.replace(/^strofa:\s*/i, "");
          i++;
        }
        continue;
      }
      continue;
    }

    if (mode === "pairs") {
      if (isTitleLine(line)) {
        const { title, subtitle } = parseTitleLine(line);
        const next = lines[i]?.trim();
        let firstLine: string | undefined;
        if (next && !isTitleLine(next) && !/^\d+\)/.test(next) && !/^(Sol|Mi|Re|La|Do|Fa|Si)/i.test(next)) {
          firstLine = next.replace(/^strofa:\s*/i, "");
          i++;
        }
        entries.push({ title, subtitle, firstLine });
      }
    }
  }

  return entries;
}

function isInSl(song: Song): boolean {
  return CATALOGO_SL_SONGS.some((s) => s.id === song.id);
}

function alreadyCovered(entry: WishEntry): Song | undefined {
  const nt = norm(entry.title);
  const ns = entry.subtitle ? norm(entry.subtitle) : "";
  const fl = entry.firstLine ? norm(entry.firstLine).slice(0, 28) : "";

  const candidates = CATALOGO_SL_SONGS.filter((s) => {
    const st = norm(s.title);
    return (
      st === nt ||
      st.includes(nt) ||
      nt.includes(st) ||
      (nt.length >= 10 && st.startsWith(nt.slice(0, 10)))
    );
  });

  if (!candidates.length && fl) {
    return CATALOGO_SL_SONGS.find((s) =>
      s.lines.some((l) => l.type === "lyrics" && norm(l.text).includes(fl.slice(0, 18))),
    );
  }

  for (const s of candidates) {
    if (ns) {
      const ss = norm(s.subtitle || "");
      if (!ss.includes(ns) && !ns.includes(ss)) continue;
    }
    if (fl) {
      const hasLine = s.lines.some((l) => l.type === "lyrics" && norm(l.text).includes(fl.slice(0, 18)));
      if (!hasLine) continue;
    }
    if (/\b80\b/.test(entry.title) && !/\b80\b/.test(s.title)) continue;
    if (/\b77\b/.test(entry.title) && !/\b77\b/.test(s.title)) continue;
    if (/lourdes/i.test(entry.title) && !/lourdes/i.test(s.title)) continue;
    return s;
  }
  return undefined;
}

function scoreMatch(song: Song, entry: WishEntry): number {
  let score = 0;
  const st = norm(song.title);
  const nt = norm(entry.title);
  if (st === nt) score += 50;
  else if (st.includes(nt) || nt.includes(st)) score += 30;
  else return 0;

  if (/\b80\b/.test(entry.title) && !/\b80\b/.test(song.title)) return 0;
  if (/\b77\b/.test(entry.title) && !/\b77\b/.test(song.title)) return 0;
  if (/lourdes/i.test(entry.title) && !/lourdes/i.test(song.title)) return 0;
  if (/piu bello|più bello/i.test(entry.title) && /insieme\s*:/i.test(song.title)) return 0;

  if (entry.subtitle && song.subtitle) {
    const ss = norm(song.subtitle);
    const ns = norm(entry.subtitle);
    if (ss.includes(ns) || ns.includes(ss)) score += 25;
    else score -= 20;
  } else if (entry.subtitle && !song.subtitle) {
    score -= 15;
  }

  if (entry.firstLine) {
    const fl = norm(entry.firstLine).slice(0, 25);
    const hit = song.lines.some((l) => l.type === "lyrics" && norm(l.text).includes(fl.slice(0, 18)));
    if (hit) score += 35;
    else score -= 25;
  }
  return score;
}

function findInBackup(entry: WishEntry, pool: Song[]): Song | null {
  if (/^tez[eè]$/i.test(entry.title)) {
    return pool.find((s) => s.id === "bonum-est") ?? null;
  }

  const scored = pool
    .map((s) => ({ s, score: scoreMatch(s, entry) }))
    .filter((x) => x.score >= 45)
    .sort((a, b) => b.score - a.score);

  if (scored.length) return scored[0].s;

  if (entry.firstLine) {
    const fl = norm(entry.firstLine).slice(0, 22);
    const byLine = pool.filter((s) =>
      s.lines.some((l) => l.type === "lyrics" && norm(l.text).includes(fl.slice(0, 16))),
    );
    if (byLine.length === 1) return byLine[0];
    if (byLine.length > 1 && entry.title) {
      const nt = norm(entry.title);
      const refined = byLine.filter((s) => norm(s.title).includes(nt) || nt.includes(norm(s.title)));
      if (refined.length === 1) return refined[0];
      if (refined.length) return refined.sort((a, b) => scoreMatch(b, entry) - scoreMatch(a, entry))[0];
    }
  }

  return null;
}

const TAIZE_NAMES = [
  "Ubi caritas",
  "Magnificat (Taizè)",
  "Laudate omnes gentes (Taizè)",
  "Adoramus te Domine",
  "Jubilate Deo",
  "Dona la pace (Taizè)",
  "Jésus le Christ",
  "Bless the Lord",
  "Misericordias Domini (Taizè)",
  "Il Signore è la mia forza (Taizè)",
  "Per crucem et passionem",
  "De noche iremos",
  "Nada te turbe (Taizè)",
  "Surrexit Christus",
];

function splitTaizeCanons(source: Song): Song[] {
  const blocks: { num: number; lines: SongLine[]; label: string }[] = [];
  let pendingChords: SongLine[] = [];
  let current: SongLine[] = [];
  let num = 0;
  let label = "";

  const flush = () => {
    if (!num || !current.length) return;
    blocks.push({ num, lines: [...pendingChords, ...current], label });
    pendingChords = [];
    current = [];
  };

  for (const line of source.lines) {
    if (line.type === "chords") {
      if (current.length && /^\d+\)/.test(current[0]?.text ?? "")) {
        pendingChords = [line];
      } else if (!current.length) {
        pendingChords = [line];
      } else {
        current.push(line);
      }
      continue;
    }
    if (line.type === "lyrics" && /^\d+\)/.test(line.text)) {
      flush();
      const m = line.text.match(/^(\d+)\)\s*(.*)/);
      num = parseInt(m![1], 10);
      label = m![2].trim();
      current = [line];
      continue;
    }
    if (num) current.push(line);
  }
  flush();

  return blocks.slice(0, 14).map((b) => ({
    id: `taize-canon-${b.num}`,
    code: `TZ${String(b.num).padStart(2, "0")}`,
    title: TAIZE_NAMES[b.num - 1] ?? `Canone Taizè ${b.num}`,
    subtitle: "Taizè",
    sectionId: "TZ",
    lines: b.lines,
  }));
}

function cloneForCatalog(source: Song, code: string, id: string): Song {
  return {
    ...source,
    id,
    code,
    lines: source.lines.map((l) => ({ ...l })),
  };
}

function main() {
  const listPath = process.argv[2] ?? DEFAULT_LIST;
  if (!fs.existsSync(listPath)) {
    console.error("File non trovato:", listPath);
    process.exit(1);
  }

  const content = fs.readFileSync(listPath, "utf8");
  const entries = parseWishlist(content);
  const pool = BACKUP_IMPORTED;

  const taizeSource = pool.find((s) => s.id === "canoni-di-taize");
  const taizeSongs = taizeSource ? splitTaizeCanons(taizeSource) : [];

  const report = {
    listPath,
    requested: entries.length,
    alreadyInSl: [] as { title: string; match: string }[],
    imported: [] as { title: string; id: string; code: string; source: string }[],
    notFound: [] as { title: string; firstLine?: string; notes?: string }[],
    skippedDuplicate: [] as { title: string; reason: string }[],
  };

  const toAdd: Song[] = [];
  const usedIds = new Set(CATALOGO_SL_SONGS.map((s) => s.id));
  const usedKeys = new Set(CATALOGO_SL_SONGS.map((s) => `${norm(s.title)}|${norm(s.subtitle || "")}|${firstLyricsSnippet(s, 20)}`));
  let wlSeq = 1;

  const addSong = (song: Song, label: string) => {
    const key = `${norm(song.title)}|${norm(song.subtitle || "")}|${firstLyricsSnippet(song, 20)}`;
    if (usedIds.has(song.id) || usedKeys.has(key)) {
      report.skippedDuplicate.push({ title: label, reason: "già in catalogo-sl" });
      return;
    }
    let id = song.id.startsWith("taize-") ? song.id : `wish-${slugify(song.title)}-${slugify(song.subtitle || "x")}`.replace(/-x$/, "");
    if (usedIds.has(id)) id = `${id}-${wlSeq}`;
    const code = song.code.startsWith("TZ") ? song.code : `WL${String(wlSeq++).padStart(3, "0")}`;
    const copy = cloneForCatalog(song, code, id);
    usedIds.add(id);
    usedKeys.add(key);
    toAdd.push(copy);
    report.imported.push({ title: label, id, code, source: song.id });
  };

  for (const entry of entries) {
    const covered = alreadyCovered(entry);
    if (covered) {
      report.alreadyInSl.push({ title: entry.title, match: `${covered.code} ${covered.title}` });
      continue;
    }

    const found = findInBackup(entry, pool);
    if (found) {
      addSong(found, entry.title);
      continue;
    }

    report.notFound.push({ title: entry.title, firstLine: entry.firstLine, notes: entry.notes });
  }

  for (const tz of taizeSongs) {
    const covered = CATALOGO_SL_SONGS.find((s) => s.id === tz.id || firstLyricsSnippet(s, 30) === firstLyricsSnippet(tz, 30));
    if (covered) {
      report.alreadyInSl.push({ title: tz.title, match: covered.title });
      continue;
    }
    addSong(tz, tz.title);
  }

  if (!toAdd.length) {
    console.log("Nessun canto da aggiungere.");
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const catalogPath = path.join(import.meta.dirname ?? __dirname, "../src/songs/catalogo-sl.ts");
  let fileContent = fs.readFileSync(catalogPath, "utf8").trimEnd();
  if (!fileContent.endsWith("];")) throw new Error("catalogo-sl.ts formato inatteso");
  fileContent = fileContent.slice(0, -2).trimEnd();
  if (fileContent.endsWith(",")) fileContent = fileContent.slice(0, -1);
  const newTotal = CATALOGO_SL_SONGS.length + toAdd.length;
  fileContent =
    fileContent.replace(
      /\/\*\* Catalogo sperimentale:.*?\*\//,
      `/** Catalogo sperimentale: Longarone + Seminario + Atteso + import wishlist (${newTotal} canti). */`,
    ) +
    ",\n" +
    toAdd.map(serializeSong).join("\n") +
    "\n];\n";
  fs.writeFileSync(catalogPath, fileContent, "utf8");

  const reportPath = path.join(import.meta.dirname ?? __dirname, "import-wishlist-report.json");
  fs.writeFileSync(reportPath, JSON.stringify({ ...report, addedCount: toAdd.length, finalCount: newTotal }, null, 2), "utf8");

  console.log("=== Import wishlist ===");
  console.log(`Richiesti: ${entries.length} (+ ${taizeSongs.length} canoni Taizè)`);
  console.log(`Già in SL: ${report.alreadyInSl.length}`);
  console.log(`Importati: ${report.imported.length}`);
  console.log(`Non trovati: ${report.notFound.length}`);
  console.log(`Catalogo: ${CATALOGO_SL_SONGS.length} → ${newTotal}`);
  console.log(`Report: ${reportPath}`);
  if (report.notFound.length) {
    console.log("\nNon trovati:");
    for (const n of report.notFound) console.log(`  - ${n.title}${n.firstLine ? ` · "${n.firstLine.slice(0, 40)}"` : ""}`);
  }
}

main();
