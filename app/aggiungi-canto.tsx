import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SongCard } from "@/components/SongCard";
import { ShareActionButton } from "@/components/ShareActionButton";
import { useAcquiredPhotos } from "@/src/AcquiredPhotosContext";
import { songExportFilename, songToJson, songToPlainText, photoExportFilename } from "@/src/exportSong";
import { parsePastedSong, parseSongJson } from "@/src/parsePastedSong";
import { promptShareSongFormat, sharePhotoFile, shareTextFile } from "@/src/shareFile";
import { cycleLineType, lineTypeLabel } from "@/src/songEdits";
import { SECTIONS } from "@/src/sections";
import { useSongCatalog } from "@/src/SongCatalogContext";
import { useSongEdits } from "@/src/SongEditsContext";
import { useSettings } from "@/src/SettingsContext";
import type { AppColors } from "@/src/themeColors";
import { spacing } from "@/src/theme";
import type { SongLine } from "@/src/types";

export default function AggiungiCantoScreen() {
  const router = useRouter();
  const { colors, photoAutoOptimize, setPhotoAutoOptimize } = useSettings();
  const { addUserSong, userSongs, deleteSong } = useSongCatalog();
  const { getResolvedSong } = useSongEdits();
  const { photos, addPhoto, removePhoto, getPhotoUri } = useAcquiredPhotos();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [sectionId, setSectionId] = useState("Z");
  const [pasteText, setPasteText] = useState("");
  const [lines, setLines] = useState<SongLine[]>([]);
  const [analyzed, setAnalyzed] = useState(false);
  const [photoTitle, setPhotoTitle] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);

  const onAnalyze = () => {
    const parsed = parsePastedSong(pasteText, title);
    if (!title.trim()) setTitle(parsed.title);
    setLines(parsed.lines.map((l) => ({ ...l })));
    setAnalyzed(true);
    if (!parsed.lines.length) {
      Alert.alert("Nessuna riga", "Incolla almeno una riga di testo o accordi.");
    }
  };

  const onImportFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["text/plain", "application/json", "*/*"],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const raw = await FileSystem.readAsStringAsync(asset.uri);
      const name = asset.name?.toLowerCase() ?? "";
      let parsed = null;
      if (name.endsWith(".json")) parsed = parseSongJson(raw);
      if (!parsed) parsed = parsePastedSong(raw, title);
      if (!title.trim()) setTitle(parsed.title);
      setPasteText(raw);
      setLines(parsed.lines.map((l) => ({ ...l })));
      setAnalyzed(true);
    } catch (e) {
      Alert.alert("Errore file", "Impossibile leggere il file selezionato.");
    }
  };

  const updateLine = (index: number, patch: Partial<SongLine>) => {
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  };

  const onSave = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      Alert.alert("Titolo mancante", "Inserisci un titolo.");
      return;
    }
    const cleaned = lines
      .map((l) => ({ ...l, text: l.text.trimEnd() }))
      .filter((l) => l.text.length > 0);
    if (!cleaned.length) {
      Alert.alert("Contenuto mancante", "Analizza il testo incollato o aggiungi righe.");
      return;
    }
    const song = await addUserSong({
      title: trimmedTitle,
      subtitle: subtitle.trim() || undefined,
      sectionId,
      lines: cleaned,
    });
    router.replace(`/canto/${song.id}`);
  };

  const savePickedPhoto = async (uri: string) => {
    setPhotoBusy(true);
    try {
      const label = photoTitle.trim() || title.trim() || "Foto canto";
      const entry = await addPhoto(uri, label, photoAutoOptimize);
      setPhotoTitle("");
      router.push({ pathname: "/foto-canto/[id]", params: { id: entry.id } });
    } catch {
      Alert.alert("Errore foto", "Impossibile salvare la foto. Riprova.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const onCameraPhoto = async () => {
    if (photoBusy) return;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Fotocamera", "Serve il permesso fotocamera per scattare il canto.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 1,
    });
    if (result.canceled || !result.assets?.[0]?.uri) return;
    await savePickedPhoto(result.assets[0].uri);
  };

  const onGalleryPhoto = async () => {
    if (photoBusy) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Galleria", "Serve l'accesso alle foto per importare il canto.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
    });
    if (result.canceled || !result.assets?.[0]?.uri) return;
    await savePickedPhoto(result.assets[0].uri);
  };

  const shareSavedSong = (songId: string) => {
    const song = getResolvedSong(songId);
    if (!song) return;
    promptShareSongFormat(
      () => {
        const text = songToPlainText(song);
        void shareTextFile(songExportFilename(song, "txt"), text, {
          mimeType: "text/plain",
          dialogTitle: `Condividi: ${song.title}`,
          textFallback: text,
        });
      },
      () => {
        const json = songToJson(song);
        void shareTextFile(songExportFilename(song, "json"), json, {
          mimeType: "application/json",
          dialogTitle: `Condividi: ${song.title}`,
          textFallback: json,
        });
      },
    );
  };

  const shareAcquiredPhoto = async (photoId: string, photoTitleLabel: string) => {
    const uri = getPhotoUri(photoId);
    if (!uri) {
      Alert.alert("Errore", "File foto non trovato.");
      return;
    }
    await sharePhotoFile(uri, `Condividi: ${photoTitleLabel}`, photoExportFilename(photoTitleLabel));
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {userSongs.length > 0 && (
          <>
            <Text style={styles.sectionHeading}>Canti salvati</Text>
            <Text style={styles.hint}>
              Canti creati o importati da te. Restano sul tablet; puoi inviarli ad altri con
              l&apos;icona condividi (mail, WhatsApp, Drive…).
            </Text>
            {userSongs.map((song) => (
              <View key={song.id} style={styles.savedBlock}>
                <SongCard
                  song={song}
                  onPress={() => router.push(`/canto/${song.id}`)}
                  showSetlistAction={false}
                />
                <View style={styles.savedActionsRow}>
                  <ShareActionButton
                    colors={colors}
                    label="Invia"
                    onPress={() => shareSavedSong(song.id)}
                    accessibilityLabel="Condividi canto"
                  />
                  <ShareActionButton
                    colors={colors}
                    label="Elimina"
                    variant="danger"
                    onPress={() =>
                      Alert.alert("Elimina canto", `Rimuovere "${song.title}"?`, [
                        { text: "Annulla", style: "cancel" },
                        {
                          text: "Elimina",
                          style: "destructive",
                          onPress: () => deleteSong(song.id),
                        },
                      ])
                    }
                    accessibilityLabel="Elimina canto"
                  />
                </View>
              </View>
            ))}
          </>
        )}

        <Text style={[styles.sectionHeading, userSongs.length > 0 && { marginTop: spacing.lg }]}>
          ① Copia e incolla
        </Text>
        <Text style={styles.hint}>
          Da Word, mail o PDF (testo selezionabile): copia sul tablet e incolla sotto, poi
          «Analizza testo».
        </Text>

        <Text style={styles.label}>Incolla qui</Text>
        <TextInput
          style={styles.pasteArea}
          value={pasteText}
          onChangeText={(t) => {
            setPasteText(t);
            setAnalyzed(false);
          }}
          multiline
          textAlignVertical="top"
          placeholder={"GLORIA\n\nLA  RE  MI\nGloria a Dio nell'alto dei cieli"}
          placeholderTextColor={colors.textMuted}
        />
        <Pressable style={styles.analyzeBtnFull} onPress={onAnalyze}>
          <Ionicons name="sparkles-outline" size={20} color="#FFF" />
          <Text style={styles.analyzeBtnText}>Analizza testo incollato</Text>
        </Pressable>

        <Text style={[styles.sectionHeading, { marginTop: spacing.lg }]}>② Oppure importa file</Text>
        <Text style={styles.hint}>
          File .txt o .json salvati in Download, WhatsApp, Drive… (es. inviati dal PC).
        </Text>
        <Pressable style={styles.importBtnFull} onPress={onImportFile}>
          <Ionicons name="document-outline" size={22} color={colors.text} />
          <Text style={styles.importBtnText}>Scegli file (.txt, .json)</Text>
        </Pressable>

        <Text style={[styles.sectionHeading, { marginTop: spacing.lg }]}>Dettagli canto</Text>
        <Text style={styles.label}>Titolo</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Titolo del canto"
          placeholderTextColor={colors.textMuted}
        />

        <Text style={styles.label}>Sottotitolo (opzionale)</Text>
        <TextInput
          style={styles.input}
          value={subtitle}
          onChangeText={setSubtitle}
          placeholder="Autore, tonalità…"
          placeholderTextColor={colors.textMuted}
        />

        <Text style={styles.label}>Sezione</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sectionRow}>
          {SECTIONS.map((sec) => (
            <Pressable
              key={sec.id}
              style={[styles.sectionChip, sectionId === sec.id && styles.sectionChipActive]}
              onPress={() => setSectionId(sec.id)}
            >
              <Text
                style={[
                  styles.sectionChipText,
                  sectionId === sec.id && styles.sectionChipTextActive,
                ]}
              >
                {sec.emoji} {sec.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {analyzed && lines.length > 0 && (
          <>
            <Text style={[styles.label, { marginTop: spacing.lg }]}>Anteprima righe</Text>
            {lines.map((line, index) => (
              <View key={`line-${index}`} style={styles.lineRow}>
                <Pressable
                  style={styles.typeChip}
                  onPress={() => updateLine(index, { type: cycleLineType(line.type) })}
                >
                  <Text style={styles.typeChipText}>{lineTypeLabel(line.type)}</Text>
                </Pressable>
                <TextInput
                  style={styles.lineInput}
                  value={line.text}
                  onChangeText={(text) => updateLine(index, { text })}
                  multiline
                />
              </View>
            ))}
          </>
        )}

        <Text style={[styles.sectionHeading, { marginTop: spacing.lg }]}>③ Foto canti acquisiti</Text>
        <Text style={styles.hint}>
          Scatta o importa la foto di un canto con accordi: resta sul tablet per usarla subito in
          celebrazione. In seguito potrai trascrivere testo e accordi con calma (senza OCR
          automatico).
        </Text>

        <Text style={styles.label}>Titolo foto (opzionale)</Text>
        <TextInput
          style={styles.input}
          value={photoTitle}
          onChangeText={setPhotoTitle}
          placeholder={title.trim() || "Es. Gloria — fotocopia"}
          placeholderTextColor={colors.textMuted}
        />

        <View style={styles.optimizeRow}>
          <View style={styles.optimizeTextCol}>
            <Text style={styles.optimizeLabel}>Ottimizza automaticamente</Text>
            <Text style={styles.optimizeHint}>
              Ridimensiona e comprime per una lettura più rapida a schermo.
            </Text>
          </View>
          <Switch
            value={photoAutoOptimize}
            onValueChange={setPhotoAutoOptimize}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={styles.photoBtnRow}>
          <Pressable
            style={[styles.photoBtn, photoBusy && styles.photoBtnDisabled]}
            onPress={onCameraPhoto}
            disabled={photoBusy}
          >
            {photoBusy ? (
              <ActivityIndicator color={colors.text} />
            ) : (
              <>
                <Ionicons name="camera-outline" size={22} color={colors.text} />
                <Text style={styles.photoBtnText}>Scatta foto</Text>
              </>
            )}
          </Pressable>
          <Pressable
            style={[styles.photoBtn, photoBusy && styles.photoBtnDisabled]}
            onPress={onGalleryPhoto}
            disabled={photoBusy}
          >
            <Ionicons name="images-outline" size={22} color={colors.text} />
            <Text style={styles.photoBtnText}>Da galleria</Text>
          </Pressable>
        </View>

        {photos.length > 0 && (
          <View style={styles.photoList}>
            <Text style={styles.photoListHeading}>Archivio foto ({photos.length})</Text>
            {photos.map((photo) => {
              const uri = getPhotoUri(photo.id);
              return (
                <View key={photo.id} style={styles.photoBlock}>
                  <Pressable
                    style={styles.photoThumbWrap}
                    onPress={() =>
                      router.push({ pathname: "/foto-canto/[id]", params: { id: photo.id } })
                    }
                  >
                    {uri ? (
                      <Image source={{ uri }} style={styles.photoThumb} resizeMode="cover" />
                    ) : (
                      <View style={[styles.photoThumb, styles.photoThumbEmpty]}>
                        <Ionicons name="image-outline" size={24} color={colors.textMuted} />
                      </View>
                    )}
                    <View style={styles.photoMeta}>
                      <Text style={styles.photoTitle} numberOfLines={2}>
                        {photo.title}
                      </Text>
                      <Text style={styles.photoDate}>
                        {new Date(photo.createdAt).toLocaleDateString("it-IT")}
                        {photo.optimized ? " · ottimizzata" : ""}
                      </Text>
                    </View>
                  </Pressable>
                  <View style={styles.savedActionsRow}>
                    <ShareActionButton
                      colors={colors}
                      label="Invia"
                      onPress={() => shareAcquiredPhoto(photo.id, photo.title)}
                      accessibilityLabel="Condividi foto"
                    />
                    <ShareActionButton
                      colors={colors}
                      label="Elimina"
                      variant="danger"
                      onPress={() =>
                        Alert.alert("Elimina foto", `Rimuovere "${photo.title}"?`, [
                          { text: "Annulla", style: "cancel" },
                          {
                            text: "Elimina",
                            style: "destructive",
                            onPress: () => removePhoto(photo.id),
                          },
                        ])
                      }
                      accessibilityLabel="Elimina foto"
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable style={styles.cancelBtn} onPress={() => router.back()}>
          <Text style={styles.cancelBtnText}>Annulla</Text>
        </Pressable>
        <Pressable style={styles.saveBtn} onPress={onSave}>
          <Text style={styles.saveBtnText}>Salva canto</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    scroll: { padding: spacing.md, paddingBottom: spacing.xl },
    sectionHeading: { color: colors.text, fontSize: 17, fontWeight: "800", marginBottom: 6 },
    hint: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginBottom: spacing.sm },
    label: { color: colors.text, fontWeight: "700", fontSize: 15, marginBottom: 6, marginTop: spacing.sm },
    input: {
      backgroundColor: colors.bgCard,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 10,
      color: colors.text,
      fontSize: 16,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    sectionRow: { marginBottom: spacing.sm },
    sectionChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      marginRight: 8,
      backgroundColor: colors.bgCard,
    },
    sectionChipActive: { borderColor: colors.primary, backgroundColor: colors.primary + "22" },
    sectionChipText: { color: colors.textMuted, fontSize: 13, fontWeight: "600" },
    sectionChipTextActive: { color: colors.text, fontWeight: "800" },
    analyzeBtnFull: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 14,
      marginTop: spacing.sm,
    },
    importBtnFull: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
      backgroundColor: colors.bgCard,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 14,
    },
    importBtnText: { color: colors.text, fontWeight: "700", fontSize: 16 },
    analyzeBtnText: { color: "#FFF", fontWeight: "800", fontSize: 16 },
    pasteArea: {
      minHeight: 160,
      backgroundColor: colors.bgCard,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 10,
      color: colors.text,
      fontSize: 15,
      padding: 12,
    },
    lineRow: { flexDirection: "row", gap: 8, marginBottom: 8, alignItems: "flex-start" },
    typeChip: {
      marginTop: 8,
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.bgElevated,
      minWidth: 72,
    },
    typeChipText: { color: colors.text, fontSize: 11, fontWeight: "800", textAlign: "center" },
    lineInput: {
      flex: 1,
      backgroundColor: colors.bgCard,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 10,
      color: colors.text,
      fontSize: 15,
      padding: 10,
      minHeight: 44,
    },
    footer: {
      flexDirection: "row",
      gap: spacing.sm,
      padding: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.bgCard,
    },
    cancelBtn: {
      flex: 1,
      alignItems: "center",
      paddingVertical: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
    },
    cancelBtnText: { color: colors.text, fontWeight: "700" },
    saveBtn: {
      flex: 2,
      alignItems: "center",
      paddingVertical: 14,
      borderRadius: 10,
      backgroundColor: colors.success,
    },
    saveBtnText: { color: "#FFF", fontWeight: "800" },
    savedBlock: { marginBottom: spacing.xs },
    savedActionsRow: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: spacing.sm,
      marginTop: -4,
      marginBottom: spacing.sm,
      flexWrap: "wrap",
    },
    optimizeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      backgroundColor: colors.bgCard,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.sm,
      marginTop: spacing.sm,
    },
    optimizeTextCol: { flex: 1 },
    optimizeLabel: { color: colors.text, fontWeight: "700", fontSize: 15 },
    optimizeHint: { color: colors.textMuted, fontSize: 13, marginTop: 2, lineHeight: 18 },
    photoBtnRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
    photoBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.bgCard,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      paddingVertical: 14,
      minHeight: 52,
    },
    photoBtnDisabled: { opacity: 0.55 },
    photoBtnText: { color: colors.text, fontWeight: "700", fontSize: 15 },
    photoList: { marginTop: spacing.md, gap: spacing.sm },
    photoListHeading: {
      color: colors.textMuted,
      fontSize: 13,
      fontWeight: "800",
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    photoBlock: { marginBottom: spacing.xs },
    photoThumbWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      backgroundColor: colors.bgCard,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.sm,
    },
    photoThumb: {
      width: 56,
      height: 56,
      borderRadius: 8,
      backgroundColor: colors.bgElevated,
    },
    photoThumbEmpty: { alignItems: "center", justifyContent: "center" },
    photoMeta: { flex: 1 },
    photoTitle: { color: colors.text, fontWeight: "700", fontSize: 15 },
    photoDate: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  });
}
