/**
 * Correzioni manuali post-import Gen Rosso.
 */
import { readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const IMPORTED = join(__dirname, "../src/songs/imported.ts");

const REMOVE_IDS = new Set([
  "genrosso-lavori-in-corso",
  "genrosso-gennaro",
  "genrosso-mother-earth",
  "genrosso-sognando",
  "genrosso-guardano-lontano",
  "genrosso-metropolitana",
  "genrosso-noi",
  "genrosso-mondo-senza-muri",
  "genrosso-e-sei-rimasto-qui",
  "genrosso-e-bello",
]);

const SUBTITLE_RESTORE = [
  { id: "chi", subtitle: null },
  { id: "seminario-come-maria", subtitle: null },
  { id: "ora-e-tempo-di-gioia", subtitle: null },
  { id: "e-pace-intima", subtitle: null },
  { id: "un-giorno-fra-le-mie-mani", subtitle: null },
  { id: "padre-mio", subtitle: null },
  { id: "vieni-e-seguimi-gen-r-se-siamo-uniti", subtitle: "gen r. se siamo uniti" },
  { id: "grandi-cose-gen-rosso-se-siamo-uniti", subtitle: "gen rosso se siamo uniti" },
];

function esc(s) {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

let content = readFileSync(IMPORTED, "utf8");
let parts = content.split(/\n  \{/);
const header = parts[0];
parts = [
  header,
  ...parts.slice(1).filter((block) => {
    const idM = block.match(/^\s*id:\s*"([^"]+)"/m);
    return !(idM && REMOVE_IDS.has(idM[1]));
  }),
];

content = parts.join("\n  {");

for (const fix of SUBTITLE_RESTORE) {
  const p2 = content.split(/\n  \{/);
  for (let i = 1; i < p2.length; i++) {
    if (!p2[i].match(new RegExp(`^\\s*id:\\s*"${fix.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`))) continue;
    if (fix.subtitle === null) {
      p2[i] = p2[i].replace(/^\s*subtitle:\s*"[^"]*",\n/m, "");
    } else {
      p2[i] = p2[i].replace(/^\s*subtitle:\s*"[^"]*",\n/m, `    subtitle: "${esc(fix.subtitle)}",\n`);
    }
    break;
  }
  content = p2.join("\n  {");
}

if (!content.trimEnd().endsWith("];")) {
  content = content.trimEnd().replace(/,\s*$/, "") + ",\n];\n";
}

writeFileSync(IMPORTED, content, "utf8");
console.log("Fix applicati:", REMOVE_IDS.size, "rimossi,", SUBTITLE_RESTORE.length, "subtitle");
