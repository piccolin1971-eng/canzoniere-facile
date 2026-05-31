import { useEffect, useState, type ReactNode } from "react";
import * as SplashScreen from "expo-splash-screen";
import { useSongCatalog } from "@/src/SongCatalogContext";
import { useSettings } from "@/src/SettingsContext";
import { ensureFontFamilyLoaded } from "@/src/fontLoader";

type Props = {
  children: ReactNode;
  iconsReady: boolean;
};

/** Tieni lo splash finché icone, font scelto e indici catalogo sono pronti. */
export function AppReadyGate({ children, iconsReady }: Props) {
  const { fontFamilyId } = useSettings();
  const { catalogIndexesReady } = useSongCatalog();
  const [fontReady, setFontReady] = useState(fontFamilyId === "system");

  useEffect(() => {
    let cancelled = false;
    if (fontFamilyId === "system") {
      setFontReady(true);
      return;
    }
    setFontReady(false);
    void ensureFontFamilyLoaded(fontFamilyId).then(() => {
      if (!cancelled) setFontReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [fontFamilyId]);

  const ready = iconsReady && fontReady && catalogIndexesReady;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  return children;
}
