import { buildThemeIndex, type ThemeIndex } from "./themeIndex";
import type { Song } from "./types";

export type CatalogIndexes = {
  songsAlphabeticalList: Song[];
  alphabeticalIndexById: Map<string, number>;
  songsBySectionMap: Map<string, Song[]>;
  themeIndex: ThemeIndex;
};

export const EMPTY_THEME_INDEX: ThemeIndex = {
  byThemeId: new Map(),
  themeCounts: {},
  getSongsByTheme: () => [],
  getThemeCount: () => 0,
};

export const EMPTY_INDEX_MAP = new Map<string, number>();
export const EMPTY_SECTION_MAP = new Map<string, Song[]>();

/** Ordinamento A–Z, sezioni e tematiche — eseguire fuori dal primo frame. */
export function buildCatalogIndexes(allSongs: Song[]): CatalogIndexes {
  const songsAlphabeticalList = [...allSongs].sort((a, b) =>
    a.title.localeCompare(b.title, "it"),
  );

  const alphabeticalIndexById = new Map<string, number>();
  songsAlphabeticalList.forEach((s, i) => alphabeticalIndexById.set(s.id, i));

  const songsBySectionMap = new Map<string, Song[]>();
  for (const s of allSongs) {
    const list = songsBySectionMap.get(s.sectionId);
    if (list) list.push(s);
    else songsBySectionMap.set(s.sectionId, [s]);
  }
  for (const [key, list] of songsBySectionMap) {
    list.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
    songsBySectionMap.set(key, list);
  }

  const themeIndex = buildThemeIndex(allSongs);

  return {
    songsAlphabeticalList,
    alphabeticalIndexById,
    songsBySectionMap,
    themeIndex,
  };
}
