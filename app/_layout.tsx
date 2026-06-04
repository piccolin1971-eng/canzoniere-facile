import "react-native-gesture-handler";
import { useEffect, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as SplashScreen from "expo-splash-screen";
import { AppReadyGate } from "@/components/AppReadyGate";
import { ThemeStack } from "@/components/ThemeStack";
import { LibraryProvider } from "@/src/LibraryContext";
import { AcquiredPhotosProvider } from "@/src/AcquiredPhotosContext";
import { loadIconFonts } from "@/src/fontLoader";
import { KeepAwakeGate } from "@/components/KeepAwakeGate";
import { SettingsProvider } from "@/src/SettingsContext";
import { SongCatalogProvider } from "@/src/SongCatalogContext";
import { SongEditsProvider } from "@/src/SongEditsContext";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [iconsReady, setIconsReady] = useState(false);

  useEffect(() => {
    void loadIconFonts()
      .then(() => setIconsReady(true))
      .catch((e) => {
        console.warn("Font icone non caricati:", e);
        setIconsReady(true);
      });
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SettingsProvider>
        <KeepAwakeGate />
        <SongCatalogProvider>
          <SongEditsProvider>
            <LibraryProvider>
              <AcquiredPhotosProvider>
                <AppReadyGate iconsReady={iconsReady}>
                  <ThemeStack />
                </AppReadyGate>
              </AcquiredPhotosProvider>
            </LibraryProvider>
          </SongEditsProvider>
        </SongCatalogProvider>
      </SettingsProvider>
    </GestureHandlerRootView>
  );
}
