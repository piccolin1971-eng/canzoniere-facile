/**
 * Report conteggi tematiche e canti senza etichetta.
 * Uso: npx tsx scripts/theme-report.ts
 */
import { SONGS } from "../src/songs/index";
import { buildThemeIndex } from "../src/themeIndex";
import { THEME_DEFINITIONS, classifySongThemes } from "../src/themeRules";
import { classifyLiturgicalMoments } from "../src/liturgicalMoments";

const idx = buildThemeIndex(SONGS);

console.log("=== Conteggi tematiche ===\n");
for (const t of THEME_DEFINITIONS) {
  const n = idx.themeCounts[t.id] ?? 0;
  if (n === 0) continue;
  console.log(String(n).padStart(3), t.label, `(${t.id})`);
}

const noTheme = SONGS.filter((s) => {
  const moments = classifyLiturgicalMoments(s);
  const others = classifySongThemes(s).filter(
    (d) => !["inizio", "offertorio", "comunione", "fine"].includes(d.id),
  );
  return moments.length === 0 && others.length === 0;
});

console.log(`\nSenza tematica: ${noTheme.length}`);
if (noTheme.length > 0 && noTheme.length <= 30) {
  for (const s of noTheme) console.log(" -", s.code, s.title);
}
