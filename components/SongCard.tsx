import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { getSection } from "@/src/sections";
import { useSettings } from "@/src/SettingsContext";
import type { AppColors } from "@/src/themeColors";
import { spacing } from "@/src/theme";
import type { Song } from "@/src/types";
import { getSongListDetail } from "@/src/songDisplay";
import { fixItalianApostropheAccents } from "@/src/textNormalize";
import { scaledSize } from "@/src/uiScale";
import { SongMarkers } from "./SongMarkers";

type Props = {
  song: Song;
  onPress: () => void;
  showMarkers?: boolean;
  showSetlistAction?: boolean;
  /** When set, shows checkmark (true) or add icon (false) instead of chevron. */
  inSetlist?: boolean;
  uiScale?: number;
};

export function SongCard({
  song,
  onPress,
  showMarkers = true,
  showSetlistAction = true,
  inSetlist,
  uiScale = 1,
}: Props) {
  const { colors } = useSettings();
  const styles = useMemo(() => makeStyles(colors, uiScale), [colors, uiScale]);
  const section = getSection(song.sectionId);
  const { variant, meta } = useMemo(() => getSongListDetail(song), [song]);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={[styles.badge, { backgroundColor: (section?.color ?? colors.primary) + "33" }]}>
        <Text style={[styles.badgeText, { color: section?.color ?? colors.chord }]}>
          {song.code}
        </Text>
      </View>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>
            {fixItalianApostropheAccents(song.title)}
          </Text>
          {showMarkers && (
            <SongMarkers songId={song.id} size={scaledSize(20, uiScale)} showSetlistAction={showSetlistAction} />
          )}
        </View>
        {variant ? (
          <Text style={styles.variant} numberOfLines={2}>
            {variant}
          </Text>
        ) : null}
        <Text style={styles.meta}>{meta}</Text>
      </View>
      {inSetlist !== undefined ? (
        <Ionicons
          name={inSetlist ? "checkmark-circle" : "add-circle-outline"}
          size={scaledSize(26, uiScale)}
          color={inSetlist ? colors.primary : colors.textMuted}
        />
      ) : (
        <Ionicons name="chevron-forward" size={scaledSize(22, uiScale)} color={colors.textMuted} />
      )}
    </Pressable>
  );
}

function makeStyles(colors: AppColors, uiScale: number) {
  const s = (n: number) => scaledSize(n, uiScale);
  return StyleSheet.create({
    card: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.bgCard,
      borderRadius: s(16),
      padding: s(spacing.md),
      marginBottom: s(spacing.sm),
      borderWidth: 1,
      borderColor: colors.border,
      gap: s(spacing.md),
    },
    pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
    badge: {
      width: s(52),
      height: s(52),
      borderRadius: s(14),
      alignItems: "center",
      justifyContent: "center",
    },
    badgeText: { fontSize: s(15), fontWeight: "800" },
    body: { flex: 1 },
    titleRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: s(8),
    },
    title: { color: colors.text, fontSize: s(18), fontWeight: "700", flex: 1 },
    variant: {
      color: colors.chord,
      fontSize: s(14),
      fontWeight: "700",
      marginTop: s(4),
      lineHeight: s(19),
    },
    meta: { color: colors.textMuted, fontSize: s(12), marginTop: s(4), fontWeight: "600" },
  });
}
