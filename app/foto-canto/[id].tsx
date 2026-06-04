import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useLayoutEffect, useMemo, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { ShareActionButton } from "@/components/ShareActionButton";
import { useAcquiredPhotos } from "@/src/AcquiredPhotosContext";
import { photoExportFilename } from "@/src/exportSong";
import { sharePhotoFile } from "@/src/shareFile";
import { useSettings } from "@/src/SettingsContext";
import type { AppColors } from "@/src/themeColors";
import { spacing } from "@/src/theme";

export default function FotoCantoScreen() {
  const params = useLocalSearchParams<{ id: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id ?? "";
  const router = useRouter();
  const navigation = useNavigation();
  const { colors } = useSettings();
  const { photos, getPhotoUri, updateTitle, removePhoto } = useAcquiredPhotos();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width: screenWidth } = useWindowDimensions();

  const photo = photos.find((p) => p.id === id);
  const uri = photo ? getPhotoUri(photo.id) : null;
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(photo?.title ?? "");

  useLayoutEffect(() => {
    navigation.setOptions({
      title: photo?.title ?? "Foto canto",
      headerRight: () => (
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Pressable
            onPress={() => {
              if (!photo || !uri) return;
              void sharePhotoFile(uri, `Condividi: ${photo.title}`);
            }}
            style={{ padding: 8 }}
            accessibilityLabel="Condividi foto"
          >
            <Ionicons name="share-outline" size={22} color={colors.primary} />
          </Pressable>
          <Pressable
            onPress={() => {
              if (!photo) return;
              Alert.alert("Elimina foto", `Rimuovere "${photo.title}"?`, [
                { text: "Annulla", style: "cancel" },
                {
                  text: "Elimina",
                  style: "destructive",
                  onPress: async () => {
                    await removePhoto(photo.id);
                    router.back();
                  },
                },
              ]);
            }}
            style={{ padding: 8 }}
            accessibilityLabel="Elimina foto"
          >
            <Ionicons name="trash-outline" size={22} color={colors.accent} />
          </Pressable>
        </View>
      ),
    });
  }, [navigation, photo, uri, colors.primary, colors.accent, removePhoto, router]);

  if (!photo || !uri) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Foto non trovata</Text>
      </View>
    );
  }

  const onSaveTitle = async () => {
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      Alert.alert("Titolo mancante", "Inserisci un titolo per la foto.");
      return;
    }
    await updateTitle(photo.id, trimmed);
    setEditingTitle(false);
    navigation.setOptions({ title: trimmed });
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        maximumZoomScale={3}
        minimumZoomScale={1}
        centerContent
        showsVerticalScrollIndicator
      >
        <Image
          source={{ uri }}
          style={[styles.image, { width: screenWidth - spacing.md * 2 }]}
          resizeMode="contain"
          accessibilityLabel={photo.title}
        />
      </ScrollView>

      <View style={styles.footer}>
        {editingTitle ? (
          <View style={styles.titleEditRow}>
            <TextInput
              style={styles.titleInput}
              value={titleDraft}
              onChangeText={setTitleDraft}
              placeholder="Titolo"
              placeholderTextColor={colors.textMuted}
              autoFocus
            />
            <Pressable style={styles.titleSaveBtn} onPress={onSaveTitle}>
              <Text style={styles.titleSaveText}>OK</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable style={styles.titleRow} onPress={() => setEditingTitle(true)}>
            <Text style={styles.titleText} numberOfLines={2}>
              {photo.title}
            </Text>
            <Ionicons name="pencil-outline" size={18} color={colors.textMuted} />
          </Pressable>
        )}
        <Text style={styles.meta}>
          {photo.optimized ? "Ottimizzata per la lettura" : "Copia originale"} ·{" "}
          {new Date(photo.createdAt).toLocaleDateString("it-IT")}
        </Text>
        <ShareActionButton
          colors={colors}
          label="Invia file"
          onPress={() => {
            if (!uri) return;
            void sharePhotoFile(uri, `Condividi: ${photo.title}`, photoExportFilename(photo.title));
          }}
          accessibilityLabel="Condividi foto"
          style={styles.shareBtn}
        />
      </View>
    </View>
  );
}

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    scroll: {
      flexGrow: 1,
      padding: spacing.md,
      alignItems: "center",
      justifyContent: "center",
    },
    image: {
      minHeight: 240,
      borderRadius: 8,
      backgroundColor: colors.bgElevated,
    },
    footer: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.bgCard,
      padding: spacing.md,
      gap: 6,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    titleText: { flex: 1, color: colors.text, fontSize: 17, fontWeight: "800" },
    titleEditRow: { flexDirection: "row", gap: 8, alignItems: "center" },
    titleInput: {
      flex: 1,
      backgroundColor: colors.bgElevated,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 8,
      color: colors.text,
      fontSize: 16,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    titleSaveBtn: {
      backgroundColor: colors.primary,
      borderRadius: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    titleSaveText: { color: "#FFF", fontWeight: "800" },
    meta: { color: colors.textMuted, fontSize: 13 },
    shareBtn: { alignSelf: "stretch", marginTop: spacing.sm },
    center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
    muted: { color: colors.textMuted, fontSize: 16 },
  });
}
