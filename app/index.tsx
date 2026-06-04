import { useRouter } from "expo-router";
import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ActiveSetlistBanner } from "@/components/ActiveSetlistBanner";
import { HomeHeroHeader } from "@/components/HomeHeroHeader";
import { HomeUiZoomButtons } from "@/components/HomeUiZoomButtons";
import { HomeTile } from "@/components/HomeTile";
import { SongCard } from "@/components/SongCard";
import { useSongCatalog } from "@/src/SongCatalogContext";
import { useSongEdits } from "@/src/SongEditsContext";
import { useSettings } from "@/src/SettingsContext";
import type { AppColors } from "@/src/themeColors";
import { spacing } from "@/src/theme";
import { scaledSize } from "@/src/uiScale";

export default function HomeScreen() {
  const router = useRouter();
  const { recentIds, colors, homeUiScale } = useSettings();
  const { getResolvedSong } = useSongEdits();
  const { totalCount } = useSongCatalog();
  const recentSongs = recentIds.map((id) => getResolvedSong(id)).filter(Boolean);
  const styles = useMemo(() => makeStyles(colors, homeUiScale), [colors, homeUiScale]);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <HomeHeroHeader
            colors={colors}
            uiScale={homeUiScale}
            title="Canzoniere Facile"
            songCount={totalCount}
          />
        </View>

        <View style={styles.setlistRow}>
          <ActiveSetlistBanner compact uiScale={homeUiScale} />
          <HomeUiZoomButtons />
        </View>

        <View style={styles.grid}>
          <HomeTile
            title="Cerca"
            subtitle="Titolo o testo"
            icon="search"
            color={colors.accent}
            uiScale={homeUiScale}
            onPress={() => router.push("/cerca")}
          />
          <HomeTile
            title="A – Z"
            subtitle="Ordine alfabetico"
            icon="text"
            color={colors.chordAlt}
            uiScale={homeUiScale}
            onPress={() => router.push("/alfabeto")}
          />
          <HomeTile
            title="Tematiche"
            subtitle="Kyrie, Gloria, Penitenza"
            icon="pricetags"
            color="#FF8A65"
            uiScale={homeUiScale}
            onPress={() => router.push("/temi")}
          />
          <HomeTile
            title="Preferiti"
            subtitle="Canti a portata di mano"
            icon="star"
            color="#FFC107"
            uiScale={homeUiScale}
            onPress={() => router.push("/preferiti")}
          />
          <HomeTile
            title="Scalette"
            subtitle="Domenica, feriale…"
            icon="list"
            color={colors.primary}
            uiScale={homeUiScale}
            onPress={() => router.push("/scalette")}
          />
          <HomeTile
            title="Aggiungi canto"
            subtitle="Incolla o importa file"
            icon="add-circle-outline"
            color={colors.success}
            uiScale={homeUiScale}
            onPress={() => router.push("/aggiungi-canto")}
          />
          <HomeTile
            title="Impostazioni"
            subtitle="Tema, colori, testo"
            icon="settings-outline"
            color={colors.success}
            uiScale={homeUiScale}
            onPress={() => router.push("/impostazioni")}
          />
        </View>

        {recentSongs.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recenti</Text>
            {recentSongs.map((song) =>
              song ? (
                <SongCard
                  key={song.id}
                  song={song}
                  uiScale={homeUiScale}
                  onPress={() => router.push(`/canto/${song.id}`)}
                />
              ) : null,
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(colors: AppColors, uiScale: number) {
  const s = (n: number) => scaledSize(n, uiScale);
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    scroll: { padding: s(spacing.md), paddingBottom: s(spacing.xl) },
    hero: {
      alignItems: "center",
      paddingVertical: s(spacing.lg),
      marginBottom: s(spacing.md),
    },
    setlistRow: {
      flexDirection: "row",
      alignItems: "stretch",
      gap: s(spacing.sm),
      marginBottom: s(spacing.md),
    },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      rowGap: s(spacing.sm),
      columnGap: s(spacing.sm),
      marginBottom: s(spacing.lg),
    },
    section: { marginTop: s(spacing.sm) },
    sectionTitle: {
      color: colors.text,
      fontSize: s(20),
      fontWeight: "800",
      marginBottom: s(spacing.md),
    },
  });
}
