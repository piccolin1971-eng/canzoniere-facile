import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useLibrary } from "@/src/LibraryContext";
import { useSettings } from "@/src/SettingsContext";
import type { AppColors } from "@/src/themeColors";
import { spacing } from "@/src/theme";
import { scaledSize } from "@/src/uiScale";

type Props = {
  onChangePress?: () => void;
  /** Layout compatto allineato alle tile home. */
  compact?: boolean;
  uiScale?: number;
};

export function ActiveSetlistBanner({ onChangePress, compact = false, uiScale = 1 }: Props) {
  const { colors } = useSettings();
  const { getActiveSetlist, activeSetlistId } = useLibrary();
  const router = useRouter();
  const styles = useMemo(() => makeStyles(colors, compact, uiScale), [colors, compact, uiScale]);
  const active = getActiveSetlist();
  const accent = colors.primary;

  const open = () =>
    onChangePress ? onChangePress() : router.push(active ? `/scalette/${activeSetlistId}` : "/scalette");

  if (compact) {
    const subtitle = active
      ? `${active.name} · ${active.songIds.length === 1 ? "1 canto" : `${active.songIds.length} canti`}`
      : "Nessuna attiva — scegli";

    return (
      <Pressable
        style={({ pressed }) => [
          styles.tile,
          { borderColor: accent + "BB" },
          pressed && styles.pressed,
        ]}
        onPress={open}
      >
        <View style={[styles.iconWrap, { backgroundColor: accent + "22" }]}>
          <Ionicons name="list" size={scaledSize(31, uiScale)} color={accent} />
        </View>
        <View style={styles.textCol}>
          <Text style={styles.title} numberOfLines={1}>
            Scaletta attiva
          </Text>
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        </View>
      </Pressable>
    );
  }

  if (!active) {
    return (
      <Pressable style={styles.bannerMuted} onPress={open}>
        <Text style={styles.bannerTextMuted}>Nessuna scaletta attiva — scegli una scaletta</Text>
      </Pressable>
    );
  }

  return (
    <Pressable style={[styles.banner, { borderColor: accent + "BB" }]} onPress={open}>
      <View style={styles.bannerRow}>
        <View style={[styles.iconWrap, { backgroundColor: accent + "22" }]}>
          <Ionicons name="list" size={28} color={accent} />
        </View>
        <View style={styles.textCol}>
          <Text style={styles.title}>Scaletta attiva</Text>
          <Text style={styles.subtitle} numberOfLines={2}>
            {active.name} · {active.songIds.length === 1 ? "1 canto" : `${active.songIds.length} canti`}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function makeStyles(colors: AppColors, compact: boolean, uiScale: number) {
  const s = (n: number) => scaledSize(n, uiScale);
  const pad = compact ? spacing.md : spacing.md;
  return StyleSheet.create({
    tile: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      minWidth: 0,
      backgroundColor: colors.bgCard,
      borderRadius: s(18),
      paddingVertical: s(pad),
      paddingHorizontal: s(pad),
      borderWidth: 2,
      gap: s(spacing.md),
      marginBottom: 0,
    },
    pressed: { opacity: 0.9 },
    iconWrap: {
      width: s(52),
      height: s(52),
      borderRadius: s(16),
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    textCol: { flex: 1, minWidth: 0 },
    title: { color: colors.text, fontSize: s(20), fontWeight: "800" },
    subtitle: {
      color: colors.textMuted,
      fontSize: s(16),
      marginTop: s(3),
      lineHeight: s(21),
    },
    banner: {
      backgroundColor: colors.bgCard,
      borderWidth: 2,
      borderRadius: 12,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    bannerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
    },
    bannerMuted: {
      backgroundColor: colors.bgCard,
      borderColor: colors.borderStrong,
      borderWidth: 1.5,
      borderRadius: 12,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    bannerTextMuted: {
      color: colors.textMuted,
      fontSize: 14,
      lineHeight: 20,
    },
  });
}
