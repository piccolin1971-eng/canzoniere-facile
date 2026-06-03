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
import { SongMarkers } from "./SongMarkers";

type Props = {
  song: Song;
  onPress: () => void;
  showMarkers?: boolean;
  showSetlistAction?: boolean;
  /** When set, shows checkmark (true) or add icon (false) instead of chevron. */
  inSetlist?: boolean;
};

export function SongCard({
  song,
  onPress,
  showMarkers = true,
  showSetlistAction = true,
  inSetlist,
}: Props) {
  const { colors } = useSettings();
  const styles = useMemo(() => makeStyles(colors), [colors]);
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
            <SongMarkers songId={song.id} size={20} showSetlistAction={showSetlistAction} />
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
          size={26}
          color={inSetlist ? colors.primary : colors.textMuted}
        />
      ) : (
        <Ionicons name="chevron-forward" size={22} color={colors.textMuted} />
      )}
    </Pressable>
  );
}

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    card: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.bgCard,
      borderRadius: 16,
      padding: spacing.md,
      marginBottom: spacing.sm,
      borderWidth: 1,
      borderColor: colors.border,
      gap: spacing.md,
    },
    pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
    badge: {
      width: 52,
      height: 52,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
    },
    badgeText: { fontSize: 15, fontWeight: "800" },
    body: { flex: 1 },
    titleRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 8,
    },
    title: { color: colors.text, fontSize: 18, fontWeight: "700", flex: 1 },
    variant: {
      color: colors.chord,
      fontSize: 14,
      fontWeight: "700",
      marginTop: 4,
      lineHeight: 19,
    },
    meta: { color: colors.textMuted, fontSize: 12, marginTop: 4, fontWeight: "600" },
  });
}
