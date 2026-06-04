import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  HOME_UI_SCALE_MAX,
  HOME_UI_SCALE_MIN,
  HOME_UI_SCALE_STEP,
  useSettings,
} from "@/src/SettingsContext";
import type { AppColors } from "@/src/themeColors";
import { spacing } from "@/src/theme";

export function HomeUiZoomButtons() {
  const { colors, homeUiScale, setHomeUiScale } = useSettings();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const atMin = homeUiScale <= HOME_UI_SCALE_MIN + 0.001;
  const atMax = homeUiScale >= HOME_UI_SCALE_MAX - 0.001;
  const label = `${Math.round(homeUiScale * 100)}%`;

  return (
    <View style={styles.panel}>
      <Text style={styles.title}>Zoom Home</Text>
      <View style={styles.controls}>
        <Pressable
          onPress={() => setHomeUiScale(homeUiScale - HOME_UI_SCALE_STEP)}
          disabled={atMin}
          style={[styles.btn, atMin && styles.btnDisabled]}
          accessibilityLabel="Riduci interfaccia home"
        >
          <Text style={styles.btnText}>A−</Text>
        </Pressable>
        <Text style={styles.sizeValue} accessibilityLabel={`Zoom home ${label}`}>
          {label}
        </Text>
        <Pressable
          onPress={() => setHomeUiScale(homeUiScale + HOME_UI_SCALE_STEP)}
          disabled={atMax}
          style={[styles.btn, atMax && styles.btnDisabled]}
          accessibilityLabel="Ingrandisci interfaccia home"
        >
          <Text style={styles.btnText}>A+</Text>
        </Pressable>
      </View>
    </View>
  );
}

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    panel: {
      flexShrink: 0,
      minWidth: 132,
      backgroundColor: colors.bgCard,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
      borderRadius: 10,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm,
      justifyContent: "center",
      gap: 6,
    },
    title: {
      color: colors.textMuted,
      fontSize: 11,
      fontWeight: "800",
      textTransform: "uppercase",
      letterSpacing: 0.5,
      textAlign: "center",
    },
    controls: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    btn: {
      backgroundColor: colors.bgElevated,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
      borderRadius: 8,
      minWidth: 44,
      minHeight: 40,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 8,
    },
    btnDisabled: { opacity: 0.35 },
    btnText: { color: colors.text, fontWeight: "800", fontSize: 17 },
    sizeValue: {
      color: colors.primary,
      fontWeight: "800",
      fontSize: 14,
      minWidth: 40,
      textAlign: "center",
    },
  });
}
