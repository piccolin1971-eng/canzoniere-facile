import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSettings } from "@/src/SettingsContext";
import type { AppColors } from "@/src/themeColors";
import { spacing } from "@/src/theme";
import { scaledSize } from "@/src/uiScale";

type Props = {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  onPress: () => void;
  uiScale?: number;
};

export function HomeTile({ title, subtitle, icon, color, onPress, uiScale = 1 }: Props) {
  const { colors } = useSettings();
  const styles = useMemo(() => makeStyles(colors, uiScale), [colors, uiScale]);
  const iconSize = scaledSize(31, uiScale);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tile, { borderColor: color + "BB" }, pressed && styles.pressed]}
    >
      <View style={[styles.iconWrap, { backgroundColor: color + "22" }]}>
        <Ionicons name={icon} size={iconSize} color={color} />
      </View>
      <View style={styles.textCol}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

function makeStyles(colors: AppColors, uiScale: number) {
  const s = (n: number) => scaledSize(n, uiScale);
  return StyleSheet.create({
    tile: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
      minWidth: "46%",
      backgroundColor: colors.bgCard,
      borderRadius: s(18),
      paddingVertical: s(spacing.md),
      paddingHorizontal: s(spacing.md),
      borderWidth: 2,
      gap: s(spacing.md),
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
  });
}
