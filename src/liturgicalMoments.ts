import type { Song } from "./types";
import { normForMatch } from "./textNormalize";

export const LITURGICAL_MOMENT_THEME_IDS = ["inizio", "offertorio", "comunione", "fine"] as const;

export type LiturgicalMomentThemeId = (typeof LITURGICAL_MOMENT_THEME_IDS)[number];

const MOMENTS = LITURGICAL_MOMENT_THEME_IDS;

/** Formulari fissi del rito — esclusi dalle 4 sezioni navigabili. */
const FIXED_LITURGICAL_TITLES = new Set([
  "kyrie",
  "kyrie eleison",
  "gloria",
  "gloria a dio",
  "gloria in excelsis deo",
  "gloria gloria",
  "credo",
  "credo in dio padre",
  "santo",
  "santo santo santo",
  "santo il signore",
  "alleluia",
  "agnello di dio",
  "agnus dei",
  "mistero della fede",
  "memoriale",
  "epiclisi",
  "osanna",
  "signore pieta",
  "signore pietà",
  "cristo pieta",
  "cristo pietà",
]);

const FIXED_LITURGICAL_PREFIX = [
  "kyrie",
  "gloria",
  "credo",
  "alleluia",
  "agnello di dio",
  "santo",
  "signore pieta",
  "signore pietà",
];

type SongText = {
  title: string;
  meta: string;
  lyrics: string;
  full: string;
};

function norm(s: string): string {
  return normForMatch(s);
}

function buildSongText(song: Song): SongText {
  const title = norm(song.title);
  const meta = norm([song.title, song.subtitle ?? "", ...(song.themes ?? [])].join(" "));
  const lyrics = norm(
    song.lines
      .filter((l) => l.type === "lyrics")
      .map((l) => l.text)
      .join("\n"),
  );
  const full = `${title} ${meta} ${lyrics}`;
  return { title, meta, lyrics, full };
}

function hasAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((re) => re.test(text));
}

export function isFixedLiturgicalPart(song: Song): boolean {
  const { title, meta } = buildSongText(song);
  if (FIXED_LITURGICAL_TITLES.has(title)) return true;
  for (const p of FIXED_LITURGICAL_PREFIX) {
    if (title === p || title.startsWith(`${p} `)) return true;
  }
  if (song.sectionId === "L" && /\bagnello\b/.test(title)) return true;
  if (song.sectionId === "G" && /^santo\b/.test(title)) return true;
  if (song.sectionId === "B" && /^gloria\b/.test(title)) return true;
  if (song.sectionId === "D" && /^alleluia\b/.test(title)) return true;
  if (song.sectionId === "A" && /^(kyrie|signore piet)/.test(title)) return true;
  if (/\bgen\s*verde\b|\bgen\s*rosso\b|\bgen\s*r\b/.test(meta) && FIXED_LITURGICAL_TITLES.has(title)) {
    return true;
  }
  return false;
}

export function isMarianExcluded(song: Song): boolean {
  const { title, meta, lyrics } = buildSongText(song);
  if (title === "come maria") return false;
  if (song.sectionId === "M") return true;
  if (/\bmaria\b|ave maria|magnificat|salve regina|marian|regina del cielo|madre di dio/.test(title)) {
    return true;
  }
  if (/\bmaria\b|ave maria|magnificat|salve regina/.test(meta) && !/\bcome maria\b/.test(title)) {
    return true;
  }
  if (/\bave maria\b|\bsalve regina\b|\bmagnificat\b/.test(lyrics) && /\bmaria\b/.test(lyrics.slice(0, 80))) {
    return true;
  }
  return false;
}

export function isExcludedFromLiturgicalMoments(song: Song): boolean {
  return isFixedLiturgicalPart(song) || isMarianExcluded(song);
}

type MomentRules = {
  strong: RegExp[];
  weak: RegExp[];
  block: RegExp[];
};

const RULES: Record<LiturgicalMomentThemeId, MomentRules> = {
  inizio: {
    strong: [
      /\bingress|\bentrata\b|\bbenvenut|\biniziamo|\bradun|\bassemble|\bprocession|\bprocessional/,
      /\bpopol.*unit|\bvenite.*(festa|celebr)|\bapri.*(cuor|port)/,
    ],
    weak: [
      /\bcammin|\bsentier|\bstrada\b|\bpellegrin|\bgregge|\bpopolo|\bfratell|\binsieme|\bunit|\binsieme veniamo/,
      /\blod|\bcanter|\bgrazie|\balleluia|\bgiubil|\blaudat|\bpopoli tutti|\bacclam|\bsalmo\b|\bcantico\b/,
      /\bsperanz|\bgioia|\bvenite\b|\bapriam|\brallegr|\binno\b/,
    ],
    block: [
      /\boffertorio\b|\bti offriamo\b|\bportiamo all.altare\b|\bfrutto della terra\b|\blavoro umano\b/,
      /\bcorpo di cristo\b|\bsangue di cristo\b|\briceviamo il corpo\b|\bcomunione\b/,
      /\bandate in pace\b|\bmandato apostolico\b|\bmissione del signore\b/,
    ],
  },
  offertorio: {
    strong: [
      /\boffertorio\b|\bti offriamo\b|\bportiamo all.altare\b|\bpresentiamo.*(altare|doni|mani)/,
      /\boffrirti\b|\boffriamo\b|\bfrutto della terra\b|\blavoro umano\b|\baccett.*(doni|mani|offerta)/,
      /\bcome maria\b|\bvogliamo vivere signore.*(pane|vino|offrendo)/,
      /\baccolgi i nostri doni\b|\bmani alzate\b|\bper offrirti\b/,
    ],
    weak: [
      /\bpane\b.*\bvino\b|\bvino\b.*\bpane\b|\bcalice\b|\bostia\b|\baltar|\bofferta\b|\bdono\b|\bdoniamo\b/,
      /\bpane del cielo\b|\belevazione\b|\bmemoriale\b/,
    ],
    block: [
      /\bcorpo di cristo\b|\bsangue di cristo\b|\bricev.*corpo\b|\bcomunione\b|\bconvito dell.ag/,
      /\bandate in pace\b|\bmandato apostolico\b|\bportate il vangelo\b/,
    ],
  },
  comunione: {
    strong: [
      /\bcomunione\b|\bcorpo di cristo\b|\bsangue di cristo\b|\bpane di vita\b|\bpane del cielo\b/,
      /\bricev.*(signor|cristo|corpo|mensa)|\bconvito\b|\bfamiglia di dio\b|\bmensa del signore\b/,
      /\beucarist|\bostia\b.*(signor|cristo)|\bsazia.*fame/,
    ],
    weak: [
      /\bnutri|\bmensa\b|\baccogli.*(signor|cristo)|\bveni.*(mensa|tavola)|\bnutr|\bcomunich/,
      /\bpane\b|\bcalic|\bun.*(pane|tavola)|\bamor.*(fratell|tutti)/,
      /\bcammin|\bsentier|\bstrada\b|\bpellegrin|\bgregge/,
      /\blod|\bcanter|\bgrazie|\blaudat|\balleluia|\bgiubil/,
    ],
    block: [
      /\boffertorio\b|\bti offriamo\b|\bfrutto della terra\b|\blavoro umano delle mani\b/,
      /\bandate in pace\b|\bmandato apostolico\b/,
    ],
  },
  fine: {
    strong: [
      /\bandate in pace\b|\bmandato apostolico\b|\bmissione del signore\b|\bill signore sia con voi\b/,
      /\bussite\b|\bbenedizione finale\b|\brite of dismissal\b|\bportate il vangelo\b/,
    ],
    weak: [
      /\bpace\b|\bmandato\b|\bportate\b|\binviat|\btestimon|\bmissione\b|\bshalom\b|\bandate\b/,
      /\bpartir|\bcammin|\bsentier|\bstrada\b|\bpellegrin|\bgregge|\bfratell|\bmonde\b|\bmondo\b/,
      /\blod|\bcanter|\bgrazie|\blaudat|\balleluia|\bgiubil|\bper sempre\b/,
      /\bunit|\binsieme|\bpopolo\b/,
    ],
    block: [
      /\boffertorio\b|\bti offriamo\b|\bfrutto della terra\b|\blavoro umano\b/,
      /\bcorpo di cristo\b|\bsangue di cristo\b|\briceviamo il corpo\b/,
    ],
  },
};

/** Canti di lode generica: compaiono in più momenti, raramente in offertorio. */
const UNIVERSAL_PRAISE = [
  /\blaudato si\b|\blaudate il signore\b|\blodate dio\b|\bcantate al signore\b/,
  /\bcom.? bello.*(lod|cant|andare)|\be bello andar\b|\bgrande.*(signor|dio)\b/,
  /\bgrazie\b.*\b(signor|dio)\b|\bgrazie signore\b/,
];

const UNIVERSAL_JOURNEY = [
  /\bcammin.*\b|\bcamminer|\bsentier|\bstrada\b|\bpellegrin|\bgregge|\bviaggio\b/,
  /\banche se.*cammin|\bcamminer.*(anche|sempre|con te)/,
];

function scoreMoment(text: SongText, moment: LiturgicalMomentThemeId): number {
  const { full } = text;
  const rules = RULES[moment];
  let score = 0;
  if (hasAny(full, rules.block)) score -= 5;
  if (hasAny(full, rules.strong)) score += 4;
  if (hasAny(full, rules.weak)) score += 1;
  return score;
}

const THRESHOLD = 2;

export function classifyLiturgicalMoments(song: Song): LiturgicalMomentThemeId[] {
  if (isExcludedFromLiturgicalMoments(song)) return [];

  const text = buildSongText(song);
  const scores = Object.fromEntries(MOMENTS.map((m) => [m, scoreMoment(text, m)])) as Record<
    LiturgicalMomentThemeId,
    number
  >;

  const universalPraise = hasAny(text.full, UNIVERSAL_PRAISE);
  const universalJourney = hasAny(text.full, UNIVERSAL_JOURNEY);

  if (universalPraise) {
    scores.inizio += 1;
    scores.fine += 1;
    if (!hasAny(text.full, RULES.offertorio.strong)) scores.offertorio -= 2;
  }

  if (universalJourney) {
    scores.inizio += 1;
    scores.fine += 1;
    scores.offertorio -= 3;
  }

  if (song.sectionId === "E" && scores.offertorio >= 1) scores.offertorio += 2;
  if (song.sectionId === "H" && scores.fine >= 1) scores.fine += 2;

  const titleNorm = text.title;
  if (/\boffertorio\b/.test(titleNorm)) scores.offertorio += 5;

  let picked = MOMENTS.filter((m) => scores[m] >= THRESHOLD);

  if (picked.length === 0 && (universalPraise || universalJourney)) {
    const candidates: LiturgicalMomentThemeId[] = ["inizio", "comunione", "fine"];
    const best = candidates.reduce((a, b) => (scores[a] >= scores[b] ? a : b));
    if (scores[best] >= 1) picked = [best];
  }

  if (picked.length > 2) {
    picked = [...picked].sort((a, b) => scores[b] - scores[a]).slice(0, 2);
  }

  if (song.sectionId === "E" && !picked.includes("offertorio")) {
    return [...picked, "offertorio"];
  }

  return picked;
}

export function songMatchesLiturgicalMoment(song: Song, moment: string): boolean {
  if (!MOMENTS.includes(moment as LiturgicalMomentThemeId)) return false;
  return classifyLiturgicalMoments(song).includes(moment as LiturgicalMomentThemeId);
}
