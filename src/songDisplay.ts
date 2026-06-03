import { getSection } from "./sections";
import { fixItalianApostropheAccents } from "./textNormalize";
import type { Song } from "./types";

const SOURCE_FROM_ID: [RegExp, string][] = [
  [/^longarone-/, "Longarone"],
  [/^seminario-/, "Seminario"],
  [/^loreto-/, "Loreto"],
  [/^wish-/, "Wishlist"],
  [/^genrosso-/, "Gen Rosso"],
  [/^atteso-/, "L'Atteso"],
  [/^frate-jacopa-/, "Frate Jacopa"],
];

/** Prefisso codice → raccolta (fallback se manca subtitle). */
const SOURCE_FROM_CODE: Record<string, string> = {
  LG: "Longarone",
  SM: "Seminario",
  LR: "Loreto",
  WL: "Wishlist",
  GR: "Gen Rosso",
  LA: "Lit. ATT",
  FJ: "Frate Jacopa",
};

export function inferSongSourceLabel(song: Song): string | null {
  for (const [re, label] of SOURCE_FROM_ID) {
    if (re.test(song.id)) return label;
  }
  const prefix = song.code.replace(/[^A-Za-z].*$/, "").toUpperCase();
  return SOURCE_FROM_CODE[prefix] ?? null;
}

/** Etichetta versione/autore/tonalità — subtitle catalogo o raccolta inferita. */
export function getSongVariantLabel(song: Song): string {
  const sub = song.subtitle?.trim();
  if (sub) return fixItalianApostropheAccents(sub);
  return inferSongSourceLabel(song) ?? "";
}

export type SongListDetail = {
  variant: string;
  /** Codice + sezione liturgica (riga secondaria). */
  meta: string;
};

export function getSongListDetail(song: Song): SongListDetail {
  const section = getSection(song.sectionId);
  const variant = getSongVariantLabel(song);
  const metaParts: string[] = [song.code];
  if (section?.name) metaParts.push(section.name);
  return { variant, meta: metaParts.join(" · ") };
}

/** Titolo compatto per prev/next e scalette (disambigua omonimi). */
export function formatSongNavLabel(song: Song): string {
  const title = fixItalianApostropheAccents(song.title);
  const variant = getSongVariantLabel(song);
  if (variant) return `${title} · ${variant}`;
  return title;
}
