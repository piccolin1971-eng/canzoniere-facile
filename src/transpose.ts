/** Nomi solfege → semitono (DO = 0). */
const SOLFEGE_BASE: Record<string, number> = {
  DO: 0,
  RE: 2,
  MI: 4,
  FA: 5,
  SOL: 7,
  LA: 9,
  SI: 11,
};

const SEMI_TO_SOLFEGE: { note: string; acc: string }[] = [
  { note: "DO", acc: "" },
  { note: "DO", acc: "#" },
  { note: "RE", acc: "" },
  { note: "RE", acc: "#" },
  { note: "MI", acc: "" },
  { note: "FA", acc: "" },
  { note: "FA", acc: "#" },
  { note: "SOL", acc: "" },
  { note: "SOL", acc: "#" },
  { note: "LA", acc: "" },
  { note: "LA", acc: "#" },
  { note: "SI", acc: "" },
];

/** Radici minore in notazione italiana (MI- = mi minore, non mi bemolle). */
const MINOR_ROOT = [
  "DO-",
  "DO#-",
  "RE-",
  "RE#-",
  "MI-",
  "FA-",
  "FA#-",
  "SOL-",
  "SOL#-",
  "LA-",
  "LA#-",
  "SI-",
] as const;

/** Token accordo: DO, RE-, FA#, SOL, MI, MIB, ecc. + suffisso (7, /7, …). */
const CHORD_TOKEN =
  /^(DO|RE|MI|FA|SOL|LA|SI)(#|\+|b|-)?(\d*|m|M|maj|min|dim|aug|sus|add|°|º|\+)?(.*)?$/i;

type ParsedChord = {
  semi: number;
  suffix: string;
  isMinor: boolean;
};

function parseToken(token: string): ParsedChord | null {
  const t = token.trim();
  if (!t) return null;

  // Bemolle esplicito: MIB, LAB, SIB, REb, …
  const flatMatch = t.match(/^(DO|RE|MI|FA|SOL|LA|SI)(B|b)(.*)$/i);
  if (flatMatch) {
    const base = SOLFEGE_BASE[flatMatch[1].toUpperCase()];
    if (base === undefined) return null;
    return {
      semi: ((base - 1) % 12 + 12) % 12,
      suffix: flatMatch[3] ?? "",
      isMinor: false,
    };
  }

  // Minore italiano: MI-, LA-7, FA#-, MI-/7 (il trattino è qualità minore, non bemolle)
  const minorMatch = t.match(/^(DO|RE|MI|FA|SOL|LA|SI)(#|\+)?-(.*)$/i);
  if (minorMatch) {
    const base = SOLFEGE_BASE[minorMatch[1].toUpperCase()];
    if (base === undefined) return null;
    let semi = base;
    const acc = minorMatch[2];
    if (acc === "#" || acc === "+") semi += 1;
    return {
      semi: ((semi % 12) + 12) % 12,
      suffix: minorMatch[3] ?? "",
      isMinor: true,
    };
  }

  const m = t.match(CHORD_TOKEN);
  if (!m) return null;
  const baseName = m[1].toUpperCase();
  const base = SOLFEGE_BASE[baseName];
  if (base === undefined) return null;
  let acc = m[2] ?? "";
  if (acc === "b") acc = "-";
  let semi = base;
  if (acc === "#" || acc === "+") semi += 1;
  else if (acc === "-") semi -= 1;
  semi = ((semi % 12) + 12) % 12;
  const suffix = (m[3] ?? "") + (m[4] ?? "");
  return { semi, suffix, isMinor: false };
}

function formatSemi(semi: number, preferFlat: boolean): string {
  const s = ((semi % 12) + 12) % 12;
  const entry = SEMI_TO_SOLFEGE[s];
  if (preferFlat && entry.acc === "#") {
    const flatMap: Record<number, string> = {
      1: "REb",
      3: "MIb",
      6: "SOLb",
      8: "LAb",
      10: "SIb",
      11: "DOb",
    };
    if (flatMap[s]) return flatMap[s];
  }
  return entry.note + entry.acc;
}

function formatMinorRoot(semi: number): string {
  return MINOR_ROOT[((semi % 12) + 12) % 12];
}

function transposeToken(token: string, semitones: number): string {
  const parsed = parseToken(token);
  if (!parsed || semitones === 0) return token;
  const preferFlat = /[Bb]/.test(token) && !parsed.isMinor;
  const newSemi = ((parsed.semi + semitones) % 12 + 12) % 12;
  if (parsed.isMinor) {
    return formatMinorRoot(newSemi) + parsed.suffix;
  }
  return formatSemi(newSemi, preferFlat) + parsed.suffix;
}

/** Traspose una riga accordi (token separati da spazi). */
export function transposeChordLine(line: string, semitones: number): string {
  if (!semitones) return line;
  return line
    .split(/(\s+)/)
    .map((part) => (part.trim() ? transposeToken(part, semitones) : part))
    .join("");
}

export function formatTransposeLabel(semitones: number): string {
  if (semitones === 0) return "0";
  return semitones > 0 ? `+${semitones}` : `${semitones}`;
}
