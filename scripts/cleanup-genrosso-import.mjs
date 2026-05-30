/**
 * Pulizia post-import Gen Rosso: rimuove blocchi errati e corregge subtitle.
 */
import { readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const IMPORTED = join(__dirname, "../src/songs/imported.ts");

const REMOVE_IDS = new Set([
  "genrosso-mother-earth",
  "genrosso-free",
  "genrosso-rimani-con-me",
  "genrosso-e-bello",
  "genrosso-tu-cosa-fai",
]);

const SUBTITLE_FIX = [
  { id: "334", remove: true },
  { id: "seminario-come-maria", remove: true }, // SM019
  { id: "costellazioni", subtitle: "Gen Rosso" },
  { id: "resurrezione", subtitle: "Gen Rosso" },
  { id: "seminario-e-bello-andar", subtitle: "Gen Rosso" },
];

function esc(s) {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

let content = readFileSync(IMPORTED, "utf8");
const parts = content.split(/\n  \{/);
const header = parts[0];
const kept = [];

for (let i = 1; i < parts.length; i++) {
  const block = parts[i];
  const idM = block.match(/^\s*id:\s*"([^"]+)"/m);
  if (idM && REMOVE_IDS.has(idM[1])) continue;
  kept.push(block);
}

content = header + kept.map((b) => "\n  {" + b).join("");

for (const fix of SUBTITLE_FIX) {
  const parts2 = content.split(/\n  \{/);
  for (let i = 1; i < parts2.length; i++) {
    if (!parts2[i].match(new RegExp(`^\\s*id:\\s*"${fix.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`))) continue;
    if (fix.remove) {
      parts2[i] = parts2[i].replace(/^\s*subtitle:\s*"[^"]*",\n/m, "");
    } else if (fix.subtitle) {
      if (/^\s*subtitle:/m.test(parts2[i])) {
        parts2[i] = parts2[i].replace(/^\s*subtitle:\s*"[^"]*",\n/m, `    subtitle: "${esc(fix.subtitle)}",\n`);
      } else {
        parts2[i] = parts2[i].replace(/^(\s*title:[^\n]+\n)/m, `$1    subtitle: "${esc(fix.subtitle)}",\n`);
      }
    }
    break;
  }
  content = parts2.join("\n  {");
}

writeFileSync(IMPORTED, content, "utf8");
console.log("Cleanup completato:", REMOVE_IDS.size, "rimossi,", SUBTITLE_FIX.length, "subtitle corretti");
