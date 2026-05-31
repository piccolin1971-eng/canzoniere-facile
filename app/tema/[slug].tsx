import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useLayoutEffect, useMemo } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";

import { SongCard } from "@/components/SongCard";
import { useLibrary } from "@/src/LibraryContext";
import { useSongCatalog } from "@/src/SongCatalogContext";
import { useSettings } from "@/src/SettingsContext";
import { resolveTheme } from "@/src/themeRules";
import type { AppColors } from "@/src/themeColors";
import { spacing } from "@/src/theme";

export default function TemaScreen() {
  const params = useLocalSearchParams<{
    slug: string | string[];
    setlistId?: string | string[];
  }>();
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  const setlistIdParam = Array.isArray(params.setlistId) ? params.setlistId[0] : params.setlistId;
  const router = useRouter();
  const navigation = useNavigation();
  const { colors } = useSettings();
  const { getSongsByTheme, catalogIndexesReady } = useSongCatalog();
  const { setlists, addToSetlist } = useLibrary();

  const def = resolveTheme(decodeURIComponent(slug ?? ""));
  const themeKey = def?.id ?? decodeURIComponent(slug ?? "");
  const title = def?.label ?? themeKey;
  const songs = useMemo(
    () => (catalogIndexesReady ? getSongsByTheme(themeKey) : []),
    [catalogIndexesReady, getSongsByTheme, themeKey],
  );
  const pickerMode = Boolean(setlistIdParam);
  const setlist = pickerMode ? setlists.find((sl) => sl.id === setlistIdParam) : undefined;
  const setlistSongIds = useMemo(() => new Set(setlist?.songIds ?? []), [setlist?.songIds]);
  const styles = useMemo(() => makeStyles(colors), [colors]);

  useLayoutEffect(() => {
    const countLabel = `${title} (${songs.length})`;
    navigation.setOptions({
      title: pickerMode ? `Scegli · ${countLabel}` : countLabel,
    });
  }, [navigation, title, songs.length, pickerMode]);

  const handleSongPress = useCallback(
    (songId: string) => {
      if (pickerMode && setlistIdParam) {
        void addToSetlist(setlistIdParam, songId);
        return;
      }
      router.push(`/canto/${songId}`);
    },
    [pickerMode, setlistIdParam, addToSetlist, router],
  );

  if (!catalogIndexesReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <FlatList
      data={songs}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      initialNumToRender={14}
      maxToRenderPerBatch={20}
      windowSize={8}
      removeClippedSubviews
      ListHeaderComponent={
        pickerMode ? (
          <View style={styles.pickerHint}>
            <Text style={styles.pickerHintText}>
              Tocca un canto per aggiungerlo alla scaletta
              {setlist ? `: ${setlist.name}` : ""}
            </Text>
          </View>
        ) : null
      }
      renderItem={({ item }) => (
        <SongCard
          song={item}
          onPress={() => handleSongPress(item.id)}
          showSetlistAction={!pickerMode}
          inSetlist={pickerMode ? setlistSongIds.has(item.id) : undefined}
        />
      )}
    />
  );
}

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    loading: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.bg,
    },
    list: { padding: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
    pickerHint: {
      backgroundColor: colors.primary + "18",
      borderRadius: 10,
      padding: spacing.md,
      marginBottom: spacing.sm,
      borderWidth: 1,
      borderColor: colors.primary + "44",
    },
    pickerHintText: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: "700",
      lineHeight: 20,
    },
  });
}
