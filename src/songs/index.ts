import { Song } from "../types";
import { getThemeLabels } from "../themeRules";
import { buildThemeIndex } from "../themeIndex";
import { CATALOGO_SL_SONGS } from "./catalogo-sl";

/** Catalogo attivo: sperimentale SL (Longarone + Seminario + Atteso). Backup completo in src/songs/backup-2026-06-02/ */
export const SONGS: Song[] = CATALOGO_SL_SONGS;

export function getSong(id: string): Song | undefined {
  return SONGS.find((s) => s.id === id);
}

export function searchSongs(query: string): Song[] {
  const q = query.trim().toLowerCase();
  if (!q) return SONGS;
  return SONGS.filter(
    (s) =>
      s.title.toLowerCase().includes(q) ||
      s.code.toLowerCase().includes(q) ||
      (s.subtitle?.toLowerCase().includes(q) ?? false) ||
      (s.themes?.some((t) => t.toLowerCase().includes(q)) ?? false),
  );
}

export function getThemes(): string[] {
  return getThemeLabels();
}

let builtinThemeIndex: ReturnType<typeof buildThemeIndex> | null = null;

function getBuiltinThemeIndex() {
  if (!builtinThemeIndex) {
    builtinThemeIndex = buildThemeIndex(SONGS);
  }
  return builtinThemeIndex;
}

export function getSongsByTheme(theme: string): Song[] {
  return getBuiltinThemeIndex().getSongsByTheme(theme);
}

export function songsBySection(sectionId: string): Song[] {
  return SONGS.filter((s) => s.sectionId === sectionId);
}

export function songsAlphabetical(): Song[] {
  return [...SONGS].sort((a, b) => a.title.localeCompare(b.title, "it"));
}
