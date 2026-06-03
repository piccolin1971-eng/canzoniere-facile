import type { Song } from "./types";
import { normForMatch } from "./textNormalize";
import {
  LITURGICAL_MOMENT_THEME_IDS,
  isFixedLiturgicalPart,
  isMarianExcluded,
  songMatchesLiturgicalMoment,
  type LiturgicalMomentThemeId,
} from "./liturgicalMoments";

export type { LiturgicalMomentThemeId };
export { LITURGICAL_MOMENT_THEME_IDS, songMatchesLiturgicalMoment };

const LITURGICAL_MOMENT_SET = new Set<string>(LITURGICAL_MOMENT_THEME_IDS);

export type ThemeDef = {
  id: string;
  label: string;
  color: string;
  /** Breve descrizione sotto il titolo (lista tematiche). */
  hint?: string;
  matches: (ctx: ThemeContext) => boolean;
};

export function isLiturgicalMomentTheme(id: string): boolean {
  return LITURGICAL_MOMENT_SET.has(id);
}

export type ThemeContext = {
  song: Song;
  title: string;
  meta: string;
  lyrics: string;
  full: string;
};

export function buildThemeContext(song: Song): ThemeContext {
  const title = normForMatch(song.title);
  const meta = normForMatch([song.title, song.subtitle ?? "", ...(song.themes ?? [])].join(" "));
  const lyrics = normForMatch(
    song.lines
      .filter((l) => l.type === "lyrics")
      .map((l) => l.text)
      .join("\n"),
  );
  const full = normForMatch(
    [
      song.title,
      song.subtitle ?? "",
      ...(song.themes ?? []),
      ...song.lines.filter((l) => l.type !== "chords").map((l) => l.text),
    ].join("\n"),
  );
  return { song, title, meta, lyrics, full };
}

function hasWord(text: string, re: RegExp): boolean {
  return re.test(text);
}

function genVerde(meta: string): boolean {
  return /\bgen\s*verde\b|\bgen\s*v\.|\blit\.-gen\s*verde|\(gen\s*verde\b/.test(meta);
}

function genRosso(meta: string): boolean {
  return /\bgen\s*rosso\b|\bgen\s*r\.|\(gen\s*rosso\b|\bgen\s*r\b(?![a-z])/.test(meta);
}

function isTaizeSong(song: Song, meta: string, title: string): boolean {
  return (
    song.sectionId === "TZ" ||
    /^taize-/.test(song.id) ||
    /^tz\d/i.test(song.code) ||
    /\btaize\b/.test(meta) ||
    /\btaize\b/.test(title)
  );
}

function isGenericDevotional(ctx: ThemeContext): boolean {
  const { song, title, lyrics, full } = ctx;
  if (isFixedLiturgicalPart(song) || isMarianExcluded(song) || isTaizeSong(song, ctx.meta, title)) {
    return false;
  }
  if (hasWord(title, /\b(salmo|cantico|preghiera|lode|loda|inno)\b/)) return true;
  if (hasWord(lyrics, /\b(salmo|cantico di|beati i|beato chi|lode al|il signore e il mio pastore)\b/)) {
    return true;
  }
  return (
    hasWord(full, /\b(signore|dio|gesu|cristo)\b/) &&
    hasWord(full, /\b(cant|lod|pregh|grazie|gioia|amen|parola|unit)\b/)
  );
}

/** Tematiche in ordine di visualizzazione (esclusi i momenti liturgici in cima, gestiti a parte). */
export const THEME_DEFINITIONS: ThemeDef[] = [
  {
    id: "inizio",
    label: "Inizio",
    hint: "Ingresso, lode, cammino",
    color: "#5C6BC0",
    matches: () => false,
  },
  {
    id: "kyrie",
    label: "Kyrie",
    color: "#7C4DFF",
    matches: ({ title, meta, lyrics }) =>
      hasWord(title, /\bkyrie\b|piet[aà]|eleison/) ||
      hasWord(meta, /\bkyrie\b|signore piet[aà]/) ||
      hasWord(lyrics, /\bkyrie\b|signore piet[aà]|piet[aà] di noi|eleison/),
  },
  {
    id: "gloria",
    label: "Gloria",
    color: "#00BFA5",
    matches: ({ song, title, meta }) =>
      song.sectionId === "B" ||
      hasWord(title, /\bgloria\b/) ||
      (hasWord(meta, /\bgloria\b/) && !genVerde(meta) && !genRosso(meta)),
  },
  {
    id: "alleluia",
    label: "Alleluia",
    color: "#FF7043",
    matches: ({ song, title, lyrics }) =>
      song.sectionId === "D" ||
      hasWord(title, /\balleluia\b/) ||
      hasWord(lyrics, /\balleluia\b/),
  },
  {
    id: "agnello-di-dio",
    label: "Agnello di Dio",
    color: "#EF5350",
    matches: ({ song, title, meta, lyrics }) =>
      song.sectionId === "L" ||
      hasWord(title, /\bagnello\b|agnus dei/) ||
      hasWord(meta, /\bagnello di dio\b/) ||
      hasWord(lyrics, /\bagnello di dio\b|\bagnus dei\b/),
  },
  {
    id: "mariani",
    label: "Mariani",
    color: "#5C6BC0",
    matches: ({ song, title, meta, lyrics }) =>
      song.sectionId === "M" ||
      hasWord(title, /\bmaria\b|ave maria|\bmagnificat\b|\bregina\b|\brosario\b/) ||
      hasWord(meta, /\bmadre di dio\b|\bvergine\b/) ||
      hasWord(lyrics, /\bave maria\b|\bsalve regina\b|\bmagnificat\b/),
  },
  {
    id: "santo",
    label: "Santo",
    color: "#FFA726",
    matches: ({ song, title, meta }) =>
      song.sectionId === "G" ||
      (hasWord(title, /\bsanto\b/) && !title.includes("santuario")) ||
      hasWord(meta, /\bsanto, santo, santo\b/),
  },
  {
    id: "penitenza",
    label: "Penitenza",
    color: "#FF6B4A",
    matches: ({ song, title, meta, lyrics }) =>
      song.sectionId === "A" ||
      hasWord(title, /penitenz|confesso|mi accuso|misericord/) ||
      hasWord(lyrics, /atto penitenz|confesso a dio|mi accuso/),
  },
  {
    id: "natale-avvento",
    label: "Natale e Avvento",
    color: "#29B6F6",
    matches: ({ song, title, meta, lyrics }) =>
      song.sectionId === "N" ||
      hasWord(title, /\bavvento\b|\bnatale\b|\bbambino\b|\bbetlem|\bstella\b|\bpastore\b/) ||
      hasWord(meta, /\bavvento\b|\bnatale\b/) ||
      hasWord(lyrics, /\bvieni emmanuele\b|\bin terra pace\b|\bbuon pastore\b|\bnotte santa\b|\bnatale\b/),
  },
  {
    id: "pasqua",
    label: "Pasqua",
    color: "#8D6E63",
    matches: ({ song, title, meta, lyrics }) =>
      song.sectionId === "P" ||
      hasWord(title, /\bpasqua\b|\brisort|\bpasquale\b|\bcroce\b/) ||
      hasWord(meta, /\bpasqua\b|\bmistero pasquale\b/) ||
      hasWord(lyrics, /\bcristo risort|\bvittoria sulla morte\b|\bsepolcro\b|\btrionfo\b|\balleluia\b.*\b(mort|vita)\b/),
  },
  {
    id: "offertorio",
    label: "Offertorio",
    hint: "Pane, vino, offerta",
    color: "#AB47BC",
    matches: () => false,
  },
  {
    id: "comunione",
    label: "Comunione",
    hint: "Corpo di Cristo, ostia",
    color: "#26A69A",
    matches: () => false,
  },
  {
    id: "adorazione",
    label: "Adorazione",
    color: "#7E57C2",
    matches: ({ title, lyrics }) =>
      hasWord(title, /\badorazione\b|\beucarist/) ||
      hasWord(lyrics, /\bti adoriamo\b|\badoriamo\b|\beucaristia\b|\bsacramento\b|\bmonstr/),
  },
  {
    id: "spirito-santo",
    label: "Spirito Santo",
    color: "#42A5F5",
    matches: ({ song, title, meta, lyrics }) => {
      if (song.id === "l-atteso") return true;
      if (hasWord(title, /\batteso\b|\bspirito santo\b|\bvieni spirito\b/)) return true;
      if (hasWord(meta, /\bspirito santo\b|\bvieni spirito\b/)) return true;
      if (hasWord(lyrics, /\bil mio spirito esulta\b|\bnello spirito di\b/)) return false;
      return hasWord(
        lyrics,
        /\bspirito santo\b|\bspirito di dio\b|\bspirito del signore\b|\bvieni spirito\b|\bparaclito\b|\bconsolatore\b|\blo spirito che animi\b|\blo spirito del\b|\bspirito di sapienza\b|\bspirito di fortezza\b|\bspirito di vita\b/,
      );
    },
  },
  {
    id: "gen-verde",
    label: "Gen Verde",
    color: "#66BB6A",
    matches: ({ meta }) => genVerde(meta),
  },
  {
    id: "gen-rosso",
    label: "Gen Rosso",
    color: "#E53935",
    matches: ({ meta }) => genRosso(meta),
  },
  {
    id: "taize",
    label: "Taizé",
    color: "#8D6E63",
    matches: ({ song, meta, title, lyrics }) =>
      isTaizeSong(song, meta, title) ||
      hasWord(lyrics, /\bconfitemini domino\b|\bubi caritas\b|\bvieni e vedrai\b/),
  },
  {
    id: "lode-salmi",
    label: "Lode e salmi",
    hint: "Cantici, preghiere, lodi",
    color: "#42A5F5",
    matches: (ctx) => isGenericDevotional(ctx),
  },
  {
    id: "missione",
    label: "Missione",
    color: "#5C6BC0",
    matches: ({ title, lyrics }) =>
      hasWord(title, /\bmissione\b|\bevangel/) ||
      hasWord(lyrics, /\bmissione\b|\bandate\b|\btestimoni\b|\bannunciate\b|\bevangelizz|\binviati\b|\bportate il vangelo\b/),
  },
  {
    id: "battesimo",
    label: "Battesimo",
    color: "#29B6F6",
    matches: ({ title, lyrics }) =>
      hasWord(title, /\bbattesim/) ||
      hasWord(lyrics, /\bbattesim|\bacqua che scende\b|\brinnovati nell.acqua\b|\bbattizzat/),
  },
  {
    id: "fine",
    label: "Fine",
    hint: "Pace, mandato, uscita",
    color: "#78909C",
    matches: () => false,
  },
];

const themeById = new Map(THEME_DEFINITIONS.map((t) => [t.id, t]));
const themeByLabel = new Map(THEME_DEFINITIONS.map((t) => [t.label.toLowerCase(), t]));

export function getLiturgicalMomentThemes(): ThemeDef[] {
  return LITURGICAL_MOMENT_THEME_IDS.map((id) => themeById.get(id)).filter(Boolean) as ThemeDef[];
}

export function getOtherThemes(): ThemeDef[] {
  return THEME_DEFINITIONS.filter((t) => !LITURGICAL_MOMENT_SET.has(t.id));
}

export function resolveTheme(query: string): ThemeDef | undefined {
  const q = query.trim().toLowerCase();
  return themeById.get(q) ?? themeByLabel.get(q);
}

export function classifySongThemes(song: Song): ThemeDef[] {
  const ctx = buildThemeContext(song);
  return THEME_DEFINITIONS.filter((def) => def.matches(ctx));
}

export function songMatchesTheme(song: Song, query: string): boolean {
  const def = resolveTheme(query);
  if (!def) return false;
  if (isLiturgicalMomentTheme(def.id)) {
    return songMatchesLiturgicalMoment(song, def.id);
  }
  return def.matches(buildThemeContext(song));
}

export function getThemeLabels(): string[] {
  return THEME_DEFINITIONS.map((t) => t.label);
}

export function getThemeColor(labelOrId: string): string {
  const def = resolveTheme(labelOrId);
  return def?.color ?? "#42A5F5";
}
