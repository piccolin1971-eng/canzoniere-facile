import type { Song } from "./types";

function safeFileStem(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)
    .toLowerCase() || "canto";
}

export function songExportFilename(song: Song, ext: "txt" | "json"): string {
  return `${safeFileStem(song.title)}.${ext}`;
}

export function songToPlainText(song: Song): string {
  const parts: string[] = [song.title.trim()];
  if (song.subtitle?.trim()) parts.push(`(${song.subtitle.trim()})`);
  parts.push("");
  for (const line of song.lines) {
    if (line.text.trim()) parts.push(line.text.trimEnd());
  }
  return parts.join("\n").trimEnd() + "\n";
}

export function songToJson(song: Song): string {
  return (
    JSON.stringify(
      {
        title: song.title,
        subtitle: song.subtitle,
        sectionId: song.sectionId,
        lines: song.lines,
      },
      null,
      2,
    ) + "\n"
  );
}

export function photoExportFilename(title: string): string {
  return `${safeFileStem(title)}.jpg`;
}
