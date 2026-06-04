import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  getAppColors,
  PARCHMENT_TONE_DEFAULT,
  PARCHMENT_TONE_MAX,
  PARCHMENT_TONE_MIN,
  type AppColors,
  type ThemeMode,
} from "./themeColors";
import { ensureFontFamilyLoaded } from "./fontLoader";
import { FontFamilyId, getFontFamilyString } from "./fontFamily";

export type SongViewMode = "both" | "lyrics";

interface SettingsState {
  theme: ThemeMode;
  parchmentTone: number;
  customLyricColor: string | null;
  customChordColor: string | null;
  fontSize: number;
  homeUiScale: number;
  fontFamilyId: FontFamilyId;
  fontFamily: string | undefined;
  isBold: boolean;
  autoScrollEnabled: boolean;
  autoScrollDelaySec: number;
  autoScrollPxPerSec: number;
  keepScreenAwake: boolean;
  photoAutoOptimize: boolean;
  songViewMode: SongViewMode;
  setTheme: (t: ThemeMode) => void;
  setParchmentTone: (n: number) => void;
  setCustomLyricColor: (c: string | null) => void;
  setCustomChordColor: (c: string | null) => void;
  setFontSize: (n: number) => void;
  setHomeUiScale: (n: number) => void;
  setFontFamilyId: (id: FontFamilyId) => void;
  setIsBold: (v: boolean) => void;
  setAutoScrollEnabled: (v: boolean) => void;
  setAutoScrollDelaySec: (n: number) => void;
  setAutoScrollPxPerSec: (n: number) => void;
  setKeepScreenAwake: (v: boolean) => void;
  setPhotoAutoOptimize: (v: boolean) => void;
  setSongViewMode: (m: SongViewMode) => void;
  recentIds: string[];
  pushRecent: (id: string) => void;
  colors: AppColors;
}

const FONT_MIN = 16;
const FONT_MAX = 40;
const HOME_UI_SCALE_MIN = 0.78;
const HOME_UI_SCALE_MAX = 1;
const HOME_UI_SCALE_DEFAULT = 1;
const HOME_UI_SCALE_STEP = 0.04;
const AUTO_SCROLL_DELAY_MIN = 3;
const AUTO_SCROLL_DELAY_MAX = 10;
const AUTO_SCROLL_DELAY_DEFAULT = 7;
const AUTO_SCROLL_SPEED_MIN = 2;
const AUTO_SCROLL_SPEED_MAX = 15;
const AUTO_SCROLL_SPEED_DEFAULT = 6;
const STORAGE_KEY = "canzoniere_settings";

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

const FONT_FAMILY_IDS: FontFamilyId[] = ["system", "atkinson", "lora", "playpen", "sourgummy"];

const SettingsContext = createContext<SettingsState | null>(null);

type PersistedSettings = {
  theme: ThemeMode;
  parchmentTone: number;
  customLyricColor: string | null;
  customChordColor: string | null;
  fontSize: number;
  homeUiScale: number;
  fontFamilyId: FontFamilyId;
  isBold: boolean;
  autoScrollEnabled: boolean;
  autoScrollDelaySec: number;
  autoScrollPxPerSec: number;
  keepScreenAwake: boolean;
  photoAutoOptimize: boolean;
  songViewMode: SongViewMode;
  recentIds: string[];
};

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("dark");
  const [parchmentTone, setParchmentToneState] = useState(PARCHMENT_TONE_DEFAULT);
  const [customLyricColor, setCustomLyricColorState] = useState<string | null>(null);
  const [customChordColor, setCustomChordColorState] = useState<string | null>(null);
  const [fontSize, setFontSizeState] = useState(22);
  const [homeUiScale, setHomeUiScaleState] = useState(HOME_UI_SCALE_DEFAULT);
  const [fontFamilyId, setFontFamilyIdState] = useState<FontFamilyId>("system");
  const [isBold, setIsBoldState] = useState(false);
  const [autoScrollEnabled, setAutoScrollEnabledState] = useState(false);
  const [autoScrollDelaySec, setAutoScrollDelaySecState] = useState(AUTO_SCROLL_DELAY_DEFAULT);
  const [autoScrollPxPerSec, setAutoScrollPxPerSecState] = useState(AUTO_SCROLL_SPEED_DEFAULT);
  const [keepScreenAwake, setKeepScreenAwakeState] = useState(true);
  const [photoAutoOptimize, setPhotoAutoOptimizeState] = useState(true);
  const [songViewMode, setSongViewModeState] = useState<SongViewMode>("both");
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  const stateRef = useRef<PersistedSettings>({
    theme,
    parchmentTone,
    customLyricColor,
    customChordColor,
    fontSize,
    homeUiScale,
    fontFamilyId,
    isBold,
    autoScrollEnabled,
    autoScrollDelaySec,
    autoScrollPxPerSec,
    keepScreenAwake,
    photoAutoOptimize,
    songViewMode,
    recentIds,
  });
  stateRef.current = {
    theme,
    parchmentTone,
    customLyricColor,
    customChordColor,
    fontSize,
    homeUiScale,
    fontFamilyId,
    isBold,
    autoScrollEnabled,
    autoScrollDelaySec,
    autoScrollPxPerSec,
    keepScreenAwake,
    photoAutoOptimize,
    songViewMode,
    recentIds,
  };

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const s = JSON.parse(raw);
          if (s.theme === "light" || s.theme === "dark" || s.theme === "parchment") {
            setThemeState(s.theme);
          }
          if (typeof s.parchmentTone === "number") {
            setParchmentToneState(clamp(Math.round(s.parchmentTone), PARCHMENT_TONE_MIN, PARCHMENT_TONE_MAX));
          }
          if (s.customLyricColor === null || typeof s.customLyricColor === "string") {
            setCustomLyricColorState(s.customLyricColor ?? null);
          }
          if (s.customChordColor === null || typeof s.customChordColor === "string") {
            setCustomChordColorState(s.customChordColor ?? null);
          }
          if (typeof s.fontSize === "number") {
            setFontSizeState(clamp(s.fontSize, FONT_MIN, FONT_MAX));
          }
          if (typeof s.homeUiScale === "number") {
            setHomeUiScaleState(clamp(s.homeUiScale, HOME_UI_SCALE_MIN, HOME_UI_SCALE_MAX));
          }
          if (FONT_FAMILY_IDS.includes(s.fontFamilyId)) {
            setFontFamilyIdState(s.fontFamilyId);
          }
          if (typeof s.isBold === "boolean") {
            setIsBoldState(s.isBold);
          }
          if (typeof s.autoScrollEnabled === "boolean") {
            setAutoScrollEnabledState(s.autoScrollEnabled);
          }
          if (typeof s.autoScrollDelaySec === "number") {
            setAutoScrollDelaySecState(
              clamp(Math.round(s.autoScrollDelaySec), AUTO_SCROLL_DELAY_MIN, AUTO_SCROLL_DELAY_MAX),
            );
          }
          if (typeof s.autoScrollPxPerSec === "number") {
            setAutoScrollPxPerSecState(
              clamp(Math.round(s.autoScrollPxPerSec), AUTO_SCROLL_SPEED_MIN, AUTO_SCROLL_SPEED_MAX),
            );
          }
          if (typeof s.keepScreenAwake === "boolean") {
            setKeepScreenAwakeState(s.keepScreenAwake);
          }
          if (typeof s.photoAutoOptimize === "boolean") {
            setPhotoAutoOptimizeState(s.photoAutoOptimize);
          }
          if (s.songViewMode === "both" || s.songViewMode === "lyrics") {
            setSongViewModeState(s.songViewMode);
          } else if (s.songViewMode === "chords") {
            setSongViewModeState("both");
          }
          if (Array.isArray(s.recentIds)) setRecentIds(s.recentIds.slice(0, 12));
        }
      } catch {
        /* ignore */
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const persist = useCallback(async (patch: Partial<PersistedSettings>) => {
    const next = { ...stateRef.current, ...patch };
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const setTheme = useCallback(
    (t: ThemeMode) => {
      setThemeState(t);
      persist({ theme: t });
    },
    [persist],
  );

  const setParchmentTone = useCallback(
    (n: number) => {
      const v = clamp(Math.round(n), PARCHMENT_TONE_MIN, PARCHMENT_TONE_MAX);
      setParchmentToneState(v);
      persist({ parchmentTone: v });
    },
    [persist],
  );

  const setCustomLyricColor = useCallback(
    (c: string | null) => {
      setCustomLyricColorState(c);
      persist({ customLyricColor: c });
    },
    [persist],
  );

  const setCustomChordColor = useCallback(
    (c: string | null) => {
      setCustomChordColorState(c);
      persist({ customChordColor: c });
    },
    [persist],
  );

  const setFontSize = useCallback(
    (n: number) => {
      const v = clamp(n, FONT_MIN, FONT_MAX);
      setFontSizeState(v);
      persist({ fontSize: v });
    },
    [persist],
  );

  const setHomeUiScale = useCallback(
    (n: number) => {
      const v = clamp(Math.round(n * 100) / 100, HOME_UI_SCALE_MIN, HOME_UI_SCALE_MAX);
      setHomeUiScaleState(v);
      persist({ homeUiScale: v });
    },
    [persist],
  );

  const setFontFamilyId = useCallback(
    (id: FontFamilyId) => {
      void ensureFontFamilyLoaded(id).finally(() => {
        setFontFamilyIdState(id);
        persist({ fontFamilyId: id });
      });
    },
    [persist],
  );

  const setIsBold = useCallback(
    (v: boolean) => {
      setIsBoldState(v);
      persist({ isBold: v });
    },
    [persist],
  );

  const setAutoScrollEnabled = useCallback(
    (v: boolean) => {
      setAutoScrollEnabledState(v);
      persist({ autoScrollEnabled: v });
    },
    [persist],
  );

  const setAutoScrollDelaySec = useCallback(
    (n: number) => {
      const v = clamp(Math.round(n), AUTO_SCROLL_DELAY_MIN, AUTO_SCROLL_DELAY_MAX);
      setAutoScrollDelaySecState(v);
      persist({ autoScrollDelaySec: v });
    },
    [persist],
  );

  const setAutoScrollPxPerSec = useCallback(
    (n: number) => {
      const v = clamp(Math.round(n), AUTO_SCROLL_SPEED_MIN, AUTO_SCROLL_SPEED_MAX);
      setAutoScrollPxPerSecState(v);
      persist({ autoScrollPxPerSec: v });
    },
    [persist],
  );

  const setKeepScreenAwake = useCallback(
    (v: boolean) => {
      setKeepScreenAwakeState(v);
      persist({ keepScreenAwake: v });
    },
    [persist],
  );

  const setPhotoAutoOptimize = useCallback(
    (v: boolean) => {
      setPhotoAutoOptimizeState(v);
      persist({ photoAutoOptimize: v });
    },
    [persist],
  );

  const setSongViewMode = useCallback(
    (m: SongViewMode) => {
      setSongViewModeState(m);
      persist({ songViewMode: m });
    },
    [persist],
  );

  const pushRecent = useCallback(
    (id: string) => {
      setRecentIds((prev) => {
        const next = [id, ...prev.filter((x) => x !== id)].slice(0, 12);
        persist({ recentIds: next });
        return next;
      });
    },
    [persist],
  );

  const colors = useMemo(
    () => getAppColors(theme, parchmentTone, customLyricColor, customChordColor),
    [theme, parchmentTone, customLyricColor, customChordColor],
  );

  const fontFamily = getFontFamilyString(fontFamilyId);

  if (!loaded) return null;

  return (
    <SettingsContext.Provider
      value={{
        theme,
        parchmentTone,
        customLyricColor,
        customChordColor,
        fontSize,
        homeUiScale,
        fontFamilyId,
        fontFamily,
        isBold,
        autoScrollEnabled,
        autoScrollDelaySec,
        autoScrollPxPerSec,
        keepScreenAwake,
        photoAutoOptimize,
        songViewMode,
        setTheme,
        setParchmentTone,
        setCustomLyricColor,
        setCustomChordColor,
        setFontSize,
        setHomeUiScale,
        setFontFamilyId,
        setIsBold,
        setAutoScrollEnabled,
        setAutoScrollDelaySec,
        setAutoScrollPxPerSec,
        setKeepScreenAwake,
        setPhotoAutoOptimize,
        setSongViewMode,
        recentIds,
        pushRecent,
        colors,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used within SettingsProvider");
  return ctx;
}

export {
  FONT_MIN,
  FONT_MAX,
  HOME_UI_SCALE_MIN,
  HOME_UI_SCALE_MAX,
  HOME_UI_SCALE_STEP,
  PARCHMENT_TONE_MIN,
  PARCHMENT_TONE_MAX,
  PARCHMENT_TONE_DEFAULT,
  AUTO_SCROLL_DELAY_MIN,
  AUTO_SCROLL_DELAY_MAX,
  AUTO_SCROLL_SPEED_MIN,
  AUTO_SCROLL_SPEED_MAX,
};
