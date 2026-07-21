export type LineType = "chords" | "lyrics" | "note";

export interface SongLine {
  type: LineType;
  text: string;
}

export interface Song {
  id: string;
  code: string;
  title: string;
  sectionId: string;
  themes?: string[];
  subtitle?: string;
  lines: SongLine[];
  /** Link audio (es. YouTube da QR Loreto). */
  audioUrl?: string;
  /** Link spartito (es. Drive da QR Loreto). */
  scoreUrl?: string;
  /** Canto aggiunto dall'utente sul tablet. */
  isCustom?: boolean;
  /** Accordi sopra il testo con spaziatura tipo spartito (prova). */
  alignedChords?: boolean;
}

export interface Section {
  id: string;
  name: string;
  emoji: string;
  color: string;
}
