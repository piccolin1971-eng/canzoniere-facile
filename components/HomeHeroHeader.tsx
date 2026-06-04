import { useEffect, useMemo } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  View,
  type ReactNode,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { ensureFontFamilyLoaded } from "@/src/fontLoader";
import type { AppColors } from "@/src/themeColors";
import { scaledSize } from "@/src/uiScale";

type RingVariant = "primary" | "chord";

type Props = {
  colors: AppColors;
  uiScale?: number;
  title: string;
  songCount: number;
};

/** Cerchio C4: 52px base, non scalato oltre uiScale proporzionale. */
const BASE_BADGE = 52;

const RAINBOW_COLOR_KEYS = [
  "primary",
  "chordAlt",
  "accent",
  "chord",
  "success",
] as const satisfies readonly (keyof AppColors)[];

function RingBadge({
  colors,
  size,
  variant,
  children,
  style,
}: {
  colors: AppColors;
  size: number;
  variant: RingVariant;
  children: ReactNode;
  style?: ViewStyle;
}) {
  const inner = size - 4;
  const borderColor = variant === "primary" ? colors.primary : colors.chord;

  if (Platform.OS === "web") {
    const gradient =
      variant === "primary"
        ? `conic-gradient(from 200deg, ${colors.primary}, ${colors.chordAlt}, ${colors.accent}, ${colors.primary})`
        : `conic-gradient(from 160deg, ${colors.chord}, ${colors.accent}, ${colors.chord})`;
    return (
      <View
        style={[
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            padding: 2,
            backgroundImage: gradient,
          } as ViewStyle,
          style,
        ]}
      >
        <View
          style={{
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            backgroundColor: colors.bgCard,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {children}
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2,
          borderColor,
          backgroundColor: colors.bgCard,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

function HeroNotesIcon({ colors, size }: { colors: AppColors; size: number }) {
  return (
    <View
      style={{
        width: "100%",
        height: "100%",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          fontSize: size,
          lineHeight: size,
          letterSpacing: -size * 0.1,
          textAlign: "center",
          includeFontPadding: false,
          transform: [{ translateX: 2 }, { translateY: 1 }],
        }}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        <Text style={{ color: colors.primary }}>♪</Text>
        <Text style={{ color: colors.chordAlt }}>♪</Text>
      </Text>
    </View>
  );
}

function HeroRainbowTitle({
  title,
  colors,
  uiScale,
}: {
  title: string;
  colors: AppColors;
  uiScale: number;
}) {
  const fontSize = scaledSize(38, uiScale);
  const lineHeight = scaledSize(43, uiScale);
  const letterSpacing = scaledSize(2, uiScale);

  useEffect(() => {
    void ensureFontFamilyLoaded("playpen");
  }, []);

  const fontFamily = Platform.select({
    web: '"Playpen Sans", PlaypenSans_700Bold, cursive',
    default: "PlaypenSans_700Bold",
  });

  const baseCharStyle: TextStyle = {
    fontFamily,
    fontSize,
    lineHeight,
    fontWeight: "800",
  };

  let colorIndex = 0;
  const coloredLetters = [...title].map((char, index) => {
    if (char === " ") {
      return (
        <Text key={`${index}-sp`} style={baseCharStyle}>
          {" "}
        </Text>
      );
    }
    const color = colors[RAINBOW_COLOR_KEYS[colorIndex % RAINBOW_COLOR_KEYS.length]];
    colorIndex += 1;
    return (
      <Text key={`${index}-${char}`} style={[baseCharStyle, { color }]}>
        {char}
      </Text>
    );
  });

  const titleNode = (
    <Text
      style={[
        baseCharStyle,
        {
          textAlign: "center",
          letterSpacing,
          textShadowColor: colors.primary,
          textShadowOffset: { width: 0, height: 0 },
          textShadowRadius: Platform.OS === "web" ? 0 : 10,
        },
      ]}
      numberOfLines={2}
    >
      {coloredLetters}
    </Text>
  );

  if (Platform.OS === "web") {
    return (
      <View
        style={
          {
            alignItems: "center",
            justifyContent: "center",
            maxWidth: "100%",
            filter:
              "drop-shadow(0 0 8px rgba(124, 77, 255, 0.35)) drop-shadow(0 0 14px rgba(255, 183, 77, 0.22))",
          } as ViewStyle
        }
      >
        {titleNode}
      </View>
    );
  }

  return titleNode;
}

export function HomeHeroHeader({ colors, uiScale = 1, title, songCount }: Props) {
  const badgeSize = scaledSize(BASE_BADGE, uiScale);
  const noteSize = scaledSize(32, uiScale);
  const styles = useMemo(() => makeStyles(colors, uiScale), [colors, uiScale]);

  return (
    <View style={styles.heroRow}>
      <RingBadge colors={colors} size={badgeSize} variant="primary" style={styles.badge}>
        <HeroNotesIcon colors={colors} size={noteSize} />
      </RingBadge>

      <View style={styles.textCol}>
        <HeroRainbowTitle title={title} colors={colors} uiScale={uiScale} />
      </View>

      <RingBadge colors={colors} size={badgeSize} variant="chord" style={styles.badge}>
        <View style={styles.countCol}>
          <Text style={styles.countNum}>{songCount}</Text>
          <Text style={styles.countLbl}>canti</Text>
        </View>
      </RingBadge>
    </View>
  );
}

function makeStyles(colors: AppColors, uiScale: number) {
  const s = (n: number) => scaledSize(n, uiScale);
  return StyleSheet.create({
    heroRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: s(12),
      width: "100%",
    },
    badge: { flexShrink: 0 },
    textCol: {
      flex: 1,
      minWidth: 0,
      alignItems: "center",
      justifyContent: "center",
    },
    countCol: {
      alignItems: "center",
      justifyContent: "center",
    },
    countNum: {
      color: colors.chord,
      fontSize: s(16),
      fontWeight: "900",
      fontVariant: ["tabular-nums"],
      lineHeight: s(18),
    },
    countLbl: {
      color: colors.textMuted,
      fontSize: s(8),
      fontWeight: "700",
      marginTop: 1,
      textTransform: "lowercase",
    },
  });
}
