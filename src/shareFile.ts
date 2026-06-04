import { Alert, Platform, Share } from "react-native";
import * as Sharing from "expo-sharing";
import { cacheDirectory, writeAsStringAsync } from "expo-file-system/legacy";

type ShareFileOptions = {
  mimeType: string;
  dialogTitle: string;
  /** Nome file suggerito (web download / share). */
  filename?: string;
  /** Fallback testo se la condivisione file non è disponibile. */
  textFallback?: string;
};

async function shareOnWeb(
  blob: Blob,
  filename: string,
  dialogTitle: string,
  textFallback?: string,
): Promise<void> {
  const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
  const nav = typeof navigator !== "undefined" ? navigator : undefined;

  if (nav?.share) {
    try {
      if (!nav.canShare || nav.canShare({ files: [file] })) {
        await nav.share({ files: [file], title: dialogTitle });
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }

  if (textFallback && nav?.share) {
    try {
      await nav.share({ text: textFallback, title: dialogTitle });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function shareLocalFile(uri: string, options: ShareFileOptions): Promise<void> {
  try {
    if (Platform.OS === "web") {
      const response = await fetch(uri);
      const blob = await response.blob();
      await shareOnWeb(
        blob,
        options.filename ?? "file",
        options.dialogTitle,
        options.textFallback,
      );
      return;
    }

    const available = await Sharing.isAvailableAsync();
    if (available) {
      await Sharing.shareAsync(uri, {
        mimeType: options.mimeType,
        dialogTitle: options.dialogTitle,
      });
      return;
    }
    if (options.textFallback) {
      await Share.share({ message: options.textFallback, title: options.dialogTitle });
      return;
    }
    Alert.alert(
      "Condivisione non disponibile",
      "Su questo dispositivo non è possibile aprire il menu di condivisione file.",
    );
  } catch {
    Alert.alert("Errore", "Impossibile condividere il file. Riprova.");
  }
}

export async function shareTextFile(
  filename: string,
  content: string,
  options: ShareFileOptions,
): Promise<void> {
  if (Platform.OS === "web") {
    const blob = new Blob([content], { type: options.mimeType });
    await shareOnWeb(blob, filename, options.dialogTitle, options.textFallback ?? content);
    return;
  }

  if (!cacheDirectory) {
    if (options.textFallback) {
      await Share.share({ message: options.textFallback, title: options.dialogTitle });
      return;
    }
    Alert.alert("Errore", "Impossibile preparare il file da condividere.");
    return;
  }
  const uri = `${cacheDirectory}${filename}`;
  await writeAsStringAsync(uri, content, { encoding: "utf8" });
  await shareLocalFile(uri, { ...options, filename });
}

export async function sharePhotoFile(
  fileUri: string,
  dialogTitle: string,
  filename = "foto-canto.jpg",
): Promise<void> {
  await shareLocalFile(fileUri, {
    mimeType: "image/jpeg",
    dialogTitle,
    filename,
  });
}

export function promptShareSongFormat(onTxt: () => void, onJson: () => void): void {
  Alert.alert("Condividi canto", "Scegli il formato del file da inviare.", [
    { text: "Testo (.txt)", onPress: onTxt },
    { text: "JSON (reimportabile)", onPress: onJson },
    { text: "Annulla", style: "cancel" },
  ]);
}
