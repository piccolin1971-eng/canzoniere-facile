import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { HomeTile } from "@/components/HomeTile";
import { useSongCatalog } from "@/src/SongCatalogContext";
import { useSettings } from "@/src/SettingsContext";
import {
  getLiturgicalMomentThemes,
  getOtherThemes,
  type ThemeDef,
} from "@/src/themeRules";
import type { AppColors } from "@/src/themeColors";
import { spacing } from "@/src/theme";

const LITURGICAL_THEMES = getLiturgicalMomentThemes();
const OTHER_THEMES = getOtherThemes();

const THEME_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  inizio: "play-circle-outline",
  offertorio: "gift-outline",
  comunione: "heart-outline",
  fine: "flag-outline",
  kyrie: "hand-left-outline",
  gloria: "sparkles-outline",
  alleluia: "megaphone-outline",
  "agnello-di-dio": "leaf-outline",
  mariani: "flower-outline",
  santo: "sunny-outline",
  penitenza: "water-outline",
  "natale-avvento": "snow-outline",
  pasqua: "rose-outline",
  adorazione: "flame-outline",
  "spirito-santo": "airplane-outline",
  "gen-verde": "musical-notes-outline",
  "gen-rosso": "musical-note-outline",
  "taize": "moon-outline",
  "lode-salmi": "book-outline",
  missione: "earth-outline",
  battesimo: "water-outline",
};

function themeIcon(theme: ThemeDef): keyof typeof Ionicons.glyphMap {
  return THEME_ICONS[theme.id] ?? "pricetag-outline";
}

function themeSubtitle(theme: ThemeDef, count: number): string {
  const countLabel = count === 1 ? "1 canto" : `${count} canti`;
  if (theme.hint) return `${theme.hint} · ${countLabel}`;
  return countLabel;
}

export default function TemiScreen() {
  const router = useRouter();
  const { colors } = useSettings();
  const { themeCounts, loaded, catalogIndexesReady } = useSongCatalog();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const openTheme = (theme: ThemeDef) => {
    router.push(`/tema/${encodeURIComponent(theme.id)}`);
  };

  if (!loaded || !catalogIndexesReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.liturgicalBox}>
        <Text style={styles.liturgicalLabel}>Momenti della messa</Text>
        <View style={styles.grid}>
          {LITURGICAL_THEMES.filter((theme) => (themeCounts[theme.id] ?? 0) > 0).map((theme) => {
            const count = themeCounts[theme.id] ?? 0;
            return (
              <HomeTile
                key={theme.id}
                title={theme.label}
                subtitle={themeSubtitle(theme, count)}
                icon={themeIcon(theme)}
                color={theme.color}
                onPress={() => openTheme(theme)}
              />
            );
          })}
        </View>
      </View>

      <Text style={styles.sectionTitle}>Altre tematiche</Text>
      <View style={styles.grid}>
        {OTHER_THEMES.filter((theme) => (themeCounts[theme.id] ?? 0) > 0).map((theme) => {
          const count = themeCounts[theme.id] ?? 0;
          return (
            <HomeTile
              key={theme.id}
              title={theme.label}
              subtitle={themeSubtitle(theme, count)}
              icon={themeIcon(theme)}
              color={theme.color}
              onPress={() => openTheme(theme)}
            />
          );
        })}
      </View>
    </ScrollView>
  );
}

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    loading: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.xl,
    },
    scroll: {
      padding: spacing.md,
      paddingBottom: spacing.xl,
    },
    liturgicalBox: {
      borderWidth: 2,
      borderColor: colors.primary + "88",
      borderRadius: 20,
      padding: spacing.md,
      paddingBottom: spacing.sm,
      backgroundColor: colors.primary + "0A",
      marginBottom: spacing.lg,
    },
    liturgicalLabel: {
      color: colors.textMuted,
      fontSize: 13,
      fontWeight: "800",
      letterSpacing: 1.2,
      textTransform: "uppercase",
      textAlign: "center",
      marginBottom: spacing.md,
    },
    sectionTitle: {
      color: colors.text,
      fontSize: 18,
      fontWeight: "800",
      marginBottom: spacing.md,
    },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      rowGap: spacing.sm,
      columnGap: spacing.sm,
    },
  });
}
