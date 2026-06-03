/**
 * Import canti dal report ricerca-canti-vecchio-catalogo (backup 2026-06-02).
 * Run: npx tsx scripts/import-from-backup-report.ts
 */
import * as fs from "fs";
import * as path from "path";
import type { Song, SongLine } from "../src/types.ts";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl.ts";
import { IMPORTED_SONGS as BACKUP } from "../src/songs/backup-2026-06-02/imported.ts";
import { normalizeLyricsContent } from "./song-match-utils.ts";

const ROOT = path.join(import.meta.dirname ?? __dirname, "..");
const CATALOG_PATH = path.join(ROOT, "src/songs/catalogo-sl.ts");
const REPORT_PATH = path.join(ROOT, "scripts/import-from-backup-report.json");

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
  if (song.audioUrl) lines.push(`    audioUrl: "${escapeTs(song.audioUrl)}",`);
  if (song.themes?.length) {
    lines.push(`    themes: [${song.themes.map((t) => `"${escapeTs(t)}"`).join(", ")}],`);
  }
  lines.push("    lines: [");
  for (const ln of song.lines) lines.push(lineFn(ln));
  lines.push("    ],");
  lines.push("  },");
  return lines.join("\n");
}

function findBackup(id: string): Song | undefined {
  return BACKUP.find((s) => s.id === id);
}

function lyricsText(song: Song): string {
  return song.lines.filter((l) => l.type === "lyrics").map((l) => l.text).join("\n");
}

function hasFullText(catalogSong: Song, backupSong: Song, minRatio = 0.85): boolean {
  const a = normalizeLyricsContent(lyricsText(catalogSong));
  const b = normalizeLyricsContent(lyricsText(backupSong));
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const shorter = a.length < b.length ? a : b;
  const longer = a.length < b.length ? b : a;
  return longer.includes(shorter.slice(0, Math.floor(shorter.length * minRatio)));
}

function extractMadonnaNera(parent: Song): Song {
  const startIdx = parent.lines.findIndex(
    (l) => l.type === "lyrics" && /madonna di czestochowa/i.test(l.text),
  );
  if (startIdx < 0) {
    throw new Error("Madonna Nera section not found in SP242");
  }
  const block = parent.lines.slice(startIdx);
  return {
    id: "madonna-nera",
    code: "LA146",
    title: "MADONNA NERA",
    subtitle: "da in me cose grandi (SP242)",
    sectionId: "C",
    lines: block,
  };
}

function appendRestaQuiStradaSection(current: Song, backup: Song): SongLine[] {
  const marker = backup.lines.findIndex(
    (l) => l.type === "lyrics" && /^È la tua strada/i.test(l.text),
  );
  if (marker < 0) throw new Error("Strada section not found in SP168");
  const extra = backup.lines.slice(marker);
  const trimmed = current.lines.filter(
    (l, i, arr) =>
      !(l.type === "lyrics" && /^Resta qui con noi\.\.\./i.test(l.text) && i === arr.length - 1),
  );
  return [...trimmed, ...extra];
}

type ReportEntry = {
  query: string;
  action: "added" | "updated" | "skipped";
  id?: string;
  code?: string;
  title?: string;
  reason?: string;
};

const SKIPPED_QUERIES: { query: string; catalogId: string; backupId: string; title: string }[] = [
  { query: "che gioia ci hai dato", catalogId: "seminario-risurrezione", backupId: "resurrezione", title: "RESURREZIONE" },
  { query: "con il mio canto dolce signore", catalogId: "seminario-come-maria", backupId: "seminario-come-maria", title: "COME MARIA" },
  { query: "dove due o tre", catalogId: "loreto-la-preghiera-di-gesu-e-la-nostra-g-castiglia", backupId: "dove-due-o-tre", title: "LA PREGHIERA DI GESU' È LA NOSTRA" },
  { query: "ma il vostro posto è là", catalogId: "seminario-ma-il-vostro-posto", backupId: "seminario-ma-il-vostro-posto", title: "MA IL VOSTRO POSTO" },
  { query: "madre io vorrei", catalogId: "wish-madre-io-vorrei-pierangelo-sequeri-sequeri", backupId: "madre-io-vorrei-pierangelo-sequeri", title: "Madre io vorrei" },
  { query: "quanto amore chiede questa lunga attesa", catalogId: "longarone-symbolum-80", backupId: "longarone-symbolum-80", title: "SYMBOLUM '80" },
  { query: "segni nuovi oggi nascono già", catalogId: "longarone-segni-nuovi", backupId: "longarone-segni-nuovi", title: "SEGNI NUOVI" },
  { query: "stasera sono a mani vuote", catalogId: "loreto-offertorio-stasera-sono-a-mani-vuote", backupId: "a-mani-vuote", title: "OFFERTORIO - Stasera sono a mani vuote" },
];

function main() {
  const report: ReportEntry[] = [];
  const toAdd: Song[] = [];
  const updates = new Map<string, Song>();

  for (const skip of SKIPPED_QUERIES) {
    const inCatalog = CATALOGO_SL_SONGS.find((s) => s.id === skip.catalogId);
    const inBackup = BACKUP.find((s) => s.id === skip.backupId);
    if (inCatalog && inBackup && hasFullText(inCatalog, inBackup, 0.5)) {
      report.push({
        query: skip.query,
        action: "skipped",
        id: inCatalog.id,
        code: inCatalog.code,
        title: inCatalog.title,
        reason: "already in catalogo-sl with matching text",
      });
    } else if (inCatalog) {
      report.push({
        query: skip.query,
        action: "skipped",
        id: inCatalog.id,
        code: inCatalog.code,
        title: inCatalog.title,
        reason: "present in catalogo-sl",
      });
    }
  }

  const imports: { query: string; backupId: string; catalogId?: string; codeOverride?: string }[] = [
    { query: "camminiamo sulla strada", backupId: "camminiamo-sulla-strada" },
    { query: "evenu shalom", backupId: "evenu-shalom-alejem" },
    { query: "shalom beny conte", backupId: "shalom-beny-conte-g-ferrante", codeOverride: "LA074" },
    { query: "madonna nera", backupId: "in-me-cose-grandi-rns-in-re" },
    { query: "guardaci tu signore siamo tuoi", backupId: "le-mani-alzate" },
  ];

  for (const imp of imports) {
    if (imp.query === "madonna nera") {
      const parent = findBackup(imp.backupId);
      if (!parent) {
        report.push({ query: imp.query, action: "skipped", reason: "parent SP242 not in backup" });
        continue;
      }
      const song = extractMadonnaNera(parent);
      const exists = CATALOGO_SL_SONGS.find((s) => s.id === song.id);
      if (exists) {
        report.push({ query: imp.query, action: "skipped", id: exists.id, code: exists.code, title: exists.title, reason: "already exists" });
        continue;
      }
      toAdd.push(song);
      report.push({ query: imp.query, action: "added", id: song.id, code: song.code, title: song.title });
      continue;
    }

    const backup = findBackup(imp.backupId);
    if (!backup) {
      report.push({ query: imp.query, action: "skipped", reason: "not found in backup" });
      continue;
    }

    const exists = CATALOGO_SL_SONGS.find((s) => s.id === backup.id);
    if (exists) {
      report.push({
        query: imp.query,
        action: "skipped",
        id: exists.id,
        code: exists.code,
        title: exists.title,
        reason: "already in catalogo-sl",
      });
      continue;
    }

    const song: Song = imp.codeOverride
      ? { ...backup, code: imp.codeOverride }
      : { ...backup };

    toAdd.push(song);
    report.push({ query: imp.query, action: "added", id: song.id, code: song.code, title: song.title });
  }

  const restaCatalog = CATALOGO_SL_SONGS.find((s) => s.id === "longarone-resta-qui-con-noi");
  const restaBackup = findBackup("resta-qui-con-noi-gen-r-in-do");
  if (restaCatalog && restaBackup) {
    const hasStrada = restaCatalog.lines.some(
      (l) => l.type === "lyrics" && /è la tua strada.*che porta a te/i.test(l.text),
    );
    if (!hasStrada) {
      updates.set(restaCatalog.id, {
        ...restaCatalog,
        lines: appendRestaQuiStradaSection(restaCatalog, restaBackup),
      });
      report.push({
        query: "è la tua strada che porta a te (resta qui con noi)",
        action: "updated",
        id: restaCatalog.id,
        code: restaCatalog.code,
        title: restaCatalog.title,
        reason: "appended strada section from SP168",
      });
    } else {
      report.push({
        query: "è la tua strada che porta a te (resta qui con noi)",
        action: "skipped",
        id: restaCatalog.id,
        code: restaCatalog.code,
        title: restaCatalog.title,
        reason: "strada section already present",
      });
    }
  }

  let fileContent = fs.readFileSync(CATALOG_PATH, "utf8");

  for (const [id, updated] of updates) {
    const re = new RegExp(
      `  \\{\\s*\\n    id: "${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}",[\\s\\S]*?\\n  \\},`,
      "m",
    );
    const replacement = serializeSong(updated).trimEnd();
    if (!re.test(fileContent)) throw new Error(`Could not replace song ${id}`);
    fileContent = fileContent.replace(re, replacement);
  }

  if (toAdd.length) {
    fileContent = fileContent.trimEnd();
    if (!fileContent.endsWith("];")) throw new Error("catalogo-sl.ts formato inatteso");
    fileContent = fileContent.slice(0, -2).trimEnd();
    if (fileContent.endsWith(",")) fileContent = fileContent.slice(0, -1);
    fileContent = fileContent + ",\n" + toAdd.map(serializeSong).join("\n") + "\n];\n";
  }

  const addedCount = report.filter((r) => r.action === "added").length;
  const updatedCount = report.filter((r) => r.action === "updated").length;
  const skippedCount = report.filter((r) => r.action === "skipped").length;
  const finalCount = CATALOGO_SL_SONGS.length + addedCount;

  fileContent = fileContent.replace(
    /\/\*\* Catalogo sperimentale:.*?\*\//,
    `/** Catalogo sperimentale: Longarone + Seminario + Atteso + wishlist + Loreto + backup import (${finalCount} canti). */`,
  );

  fs.writeFileSync(CATALOG_PATH, fileContent, "utf8");

  const summary = {
    addedCount,
    updatedCount,
    skippedCount,
    finalCount,
    added: report.filter((r) => r.action === "added").map((r) => ({ id: r.id, code: r.code, title: r.title })),
    updated: report.filter((r) => r.action === "updated").map((r) => ({ id: r.id, code: r.code, title: r.title, reason: r.reason })),
    skipped: report.filter((r) => r.action === "skipped"),
    entries: report,
  };

  fs.writeFileSync(REPORT_PATH, JSON.stringify(summary, null, 2), "utf8");

  console.log("=== Import from backup report ===");
  console.log(`Added: ${addedCount}, Updated: ${updatedCount}, Skipped: ${skippedCount}`);
  console.log(`Catalog: ${CATALOGO_SL_SONGS.length} → ${finalCount}`);
  console.log(`Report: ${REPORT_PATH}`);
  for (const a of summary.added) console.log(`  + ${a.code} ${a.title}`);
  for (const u of summary.updated) console.log(`  ~ ${u.code} ${u.title}`);
}

main();
