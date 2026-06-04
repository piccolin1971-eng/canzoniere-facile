import { Ionicons } from "@expo/vector-icons";
import { Platform, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import type { AppColors } from "@/src/themeColors";

type Props = {
  colors: AppColors;
  label: string;
  onPress: () => void;
  accessibilityLabel: string;
  variant?: "share" | "danger";
  style?: StyleProp<ViewStyle>;
};

export function ShareActionButton({
  colors,
  label,
  onPress,
  accessibilityLabel,
  variant = "share",
  style,
}: Props) {
  const isShare = variant === "share";
  const iconColor = isShare ? colors.primary : colors.accent;
  const borderColor = isShare ? colors.primary + "66" : colors.accent + "66";
  const bg = isShare ? colors.primary + "14" : colors.accent + "12";

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: bg,
          borderColor,
          opacity: pressed ? 0.85 : 1,
        },
        Platform.OS === "web" && styles.btnWeb,
        style,
      ]}
    >
      <Ionicons
        name={isShare ? "share-outline" : "trash-outline"}
        size={18}
        color={iconColor}
      />
      <Text style={[styles.label, { color: iconColor }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1.5,
    minWidth: 72,
    flexShrink: 0,
  },
  btnWeb: {
    cursor: "pointer",
    userSelect: "none",
  } as object,
  label: {
    fontSize: 13,
    fontWeight: "800",
  },
});
