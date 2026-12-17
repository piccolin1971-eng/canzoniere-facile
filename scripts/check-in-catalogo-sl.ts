/**
 * Verifica se titoli/ID del catalogo backup o di un elenco sono già in catalogo-sl.
 *
 * Run:
 *   npx tsx scripts/check-in-catalogo-sl.ts Titolo1 "Altro titolo"
 *   npx tsx scripts/check-in-catalogo-sl.ts --file elenco.txt
 *   npx tsx scripts/check-in-catalogo-sl.ts --backup   # tutti i canti del backup non in SL
 */
import * as fs from "fs";
import * as path from "path";
import { CATALOGO_SL_SONGS } from "../src/songs/catalogo-sl.ts";

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function findInSl(title: string, subtitle?: string) {
  const n = norm(title);
  const ns = subtitle ? norm(subtitle) : "";
  return CATALOGO_SL_SONGS.filter((s) => {
    if (norm(s.title) !== n) return false;
    if (!ns && !s.subtitle) return true;
    if (ns && s.subtitle) {
      const es = norm(s.subtitle);
      return es === ns || es.includes(ns) || ns.includes(es);
    }
    return !ns || !s.subtitle;
  });
}

function loadBackupTitles(): { id: string; title: string; subtitle?: string }[] {
  const backupPath = path.join(import.meta.dirname ?? __dirname, "../src/songs/backup-2026-06-02/imported.ts");
  const indexPath = path.join(import.meta.dirname ?? __dirname, "../src/songs/backup-2026-06-02/index.ts");
  const out: { id: string; title: string; subtitle?: string }[] = [];
  for (const file of [indexPath, backupPath]) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const block of text.split(/\n  \{/).slice(1)) {
      const idM = block.match(/^\s*id:\s*"([^"]+)"/m);
      const titleM = block.match(/^\s*title:\s*"((?:\\.|[^"\\])*)"/m);
      const subM = block.match(/^\s*subtitle:\s*"((?:\\.|[^"\\])*)"/m);
      if (!idM || !titleM) continue;
      out.push({
        id: idM[1],
        title: titleM[1].replace(/\\"/g, '"'),
        subtitle: subM?.[1]?.replace(/\\"/g, '"'),
      });
    }
  }
  return out;
}

function main() {
  const args = process.argv.slice(2);
  let queries: { label: string; title: string; subtitle?: string }[] = [];

  if (args[0] === "--backup") {
    const backup = loadBackupTitles();
    const slKeys = new Set(CATALOGO_SL_SONGS.map((s) => `${norm(s.title)}|${norm(s.subtitle || "")}`));
    for (const b of backup) {
      const key = `${norm(b.title)}|${norm(b.subtitle || "")}`;
      if (!slKeys.has(key)) {
        queries.push({ label: b.id, title: b.title, subtitle: b.subtitle });
      }
    }
    console.log(`Catalogo SL: ${CATALOGO_SL_SONGS.length} canti`);
    console.log(`Backup: ${backup.length} canti, non presenti in SL: ${queries.length}\n`);
  } else if (args[0] === "--file") {
    const file = args[1];
    if (!file || !fs.existsSync(file)) {
      console.error("File non trovato:", file);
      process.exit(1);
    }
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    queries = lines.map((l, i) => ({ label: String(i + 1), title: l }));
  } else if (args.length) {
    queries = args.map((t, i) => ({ label: String(i + 1), title: t }));
  } else {
    console.log(`Uso: check-in-catalogo-sl.ts [--backup | --file path.txt | "Titolo" ...]`);
    console.log(`Catalogo SL attuale: ${CATALOGO_SL_SONGS.length} canti`);
    process.exit(0);
  }

  let found = 0;
  let missing = 0;
  for (const q of queries) {
    const hits = findInSl(q.title, q.subtitle);
    if (hits.length) {
      found++;
      console.log(`✓ GIÀ PRESENTE  ${q.label}: "${q.title}"${q.subtitle ? ` (${q.subtitle})` : ""}`);
      for (const h of hits) console.log(`    → ${h.code} id=${h.id}${h.subtitle ? ` · ${h.subtitle}` : ""}`);
    } else {
      missing++;
      console.log(`○ ASSENTE       ${q.label}: "${q.title}"${q.subtitle ? ` (${q.subtitle})` : ""}`);
    }
  }
  console.log(`\nTotale: ${queries.length} · presenti ${found} · assenti ${missing}`);
}

main();
