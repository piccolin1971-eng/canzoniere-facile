import { normForMatch } from "./textNormalize";
import type { Song } from "./types";

function songSearchBlob(song: Song): string {
  return normForMatch(
    [
      song.title,
      song.subtitle ?? "",
      ...(song.themes ?? []),
      ...song.lines
        .filter((l) => l.type === "lyrics" || l.type === "note")
        .map((l) => l.text),
    ].join("\n"),
  );
}

export function songMatchesSearchQuery(song: Song, query: string): boolean {
  const q = normForMatch(query);
  if (!q) return true;
  return songSearchBlob(song).includes(q);
}

export function filterSongsBySearch(songs: Song[], query: string): Song[] {
  const q = query.trim();
  if (!q) return songs;
  return songs.filter((s) => songMatchesSearchQuery(s, q));
}
