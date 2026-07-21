/** True se la riga ha già spazi di colonna (allineamento da DOC/manuale). */
export function looksPreAligned(chordsText: string): boolean {
  return /^\s+\S/.test(chordsText) || /\S {2,}\S/.test(chordsText);
}

/** Spazi non collassabili (RN/Android) per mantenere colonne accordi. */
export function preserveChordSpaces(line: string): string {
  return line.replace(/ /g, "\u00A0");
}

function wordStartIndices(lyricLine: string): number[] {
  const starts: number[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(lyricLine)) !== null) {
    starts.push(m.index);
  }
  return starts;
}

/**
 * Posiziona gli accordi sopra le parole (monospaziato).
 * La riga accordi non supera mai la lunghezza del testo sottostante.
 */
export function buildAlignedChordLine(chordsText: string, lyricLine: string): string {
  const chords = chordsText.trim().split(/\s+/).filter(Boolean);
  if (!chords.length) return "";

  const lyricLen = lyricLine.length;
  if (!lyricLen) return chords.join(" ");

  const wordStarts = wordStartIndices(lyricLine);
  if (!wordStarts.length) {
    return chords.join(" ").slice(0, lyricLen);
  }

  const slots: { pos: number; chord: string }[] = [];
  for (let i = 0; i < chords.length; i++) {
    const wordIdx =
      chords.length === 1
        ? 0
        : Math.min(
            wordStarts.length - 1,
            Math.round((i * (wordStarts.length - 1)) / Math.max(1, chords.length - 1)),
          );
    let pos = wordStarts[wordIdx];
    if (pos + chords[i].length > lyricLen) {
      pos = Math.max(0, lyricLen - chords[i].length);
    }
    slots.push({ pos, chord: chords[i] });
  }

  slots.sort((a, b) => a.pos - b.pos || a.chord.localeCompare(b.chord));

  for (let i = 1; i < slots.length; i++) {
    const prev = slots[i - 1];
    const cur = slots[i];
    const minPos = prev.pos + prev.chord.length + 1;
    if (cur.pos < minPos) {
      cur.pos = Math.min(minPos, lyricLen - cur.chord.length);
    }
    if (cur.pos < prev.pos + prev.chord.length) {
      cur.pos = prev.pos + prev.chord.length;
      if (cur.pos + cur.chord.length > lyricLen) {
        slots.splice(i, 1);
        i -= 1;
      }
    }
  }

  const buf = Array<string>(lyricLen).fill(" ");
  for (const { pos, chord } of slots) {
    if (pos >= lyricLen) continue;
    for (let j = 0; j < chord.length; j++) {
      const idx = pos + j;
      if (idx < lyricLen) buf[idx] = chord[j];
    }
  }

  let out = buf.join("");
  while (out.endsWith(" ")) out = out.slice(0, -1);
  return out;
}
