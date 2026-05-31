import { classifyLiturgicalMoments } from "./liturgicalMoments";
import type { Song } from "./types";
import {
  THEME_DEFINITIONS,
  buildThemeContext,
  isLiturgicalMomentTheme,
  resolveTheme,
} from "./themeRules";

export type ThemeIndex = {
  /** Lista canti per id tematica (ordinata A–Z). */
  byThemeId: ReadonlyMap<string, readonly Song[]>;
  themeCounts: Readonly<Record<string, number>>;
  getSongsByTheme: (theme: string) => Song[];
  getThemeCount: (theme: string) => number;
};

const EMPTY_LIST: Song[] = [];

/**
 * Indicizza tutte le tematiche in un solo passaggio sul catalogo.
 * Evita O(temi × canti) a ogni render (es. schermata Tematiche).
 */
export function buildThemeIndex(allSongs: Song[]): ThemeIndex {
  const buckets = new Map<string, Song[]>();
  for (const def of THEME_DEFINITIONS) {
    buckets.set(def.id, []);
  }

  for (const song of allSongs) {
    for (const momentId of classifyLiturgicalMoments(song)) {
      buckets.get(momentId)?.push(song);
    }

    const ctx = buildThemeContext(song);
    for (const def of THEME_DEFINITIONS) {
      if (isLiturgicalMomentTheme(def.id)) continue;
      if (def.matches(ctx)) {
        buckets.get(def.id)?.push(song);
      }
    }
  }

  const byThemeId = new Map<string, readonly Song[]>();
  const themeCounts: Record<string, number> = {};

  for (const [id, list] of buckets) {
    list.sort((a, b) => a.title.localeCompare(b.title, "it"));
    byThemeId.set(id, list);
    themeCounts[id] = list.length;
  }

  const getSongsByTheme = (theme: string): Song[] => {
    const def = resolveTheme(theme);
    const id = def?.id ?? theme.trim().toLowerCase();
    return (byThemeId.get(id) as Song[] | undefined) ?? EMPTY_LIST;
  };

  const getThemeCount = (theme: string): number => {
    const def = resolveTheme(theme);
    const id = def?.id ?? theme.trim().toLowerCase();
    return byThemeId.get(id)?.length ?? 0;
  };

  return { byThemeId, themeCounts, getSongsByTheme, getThemeCount };
}
