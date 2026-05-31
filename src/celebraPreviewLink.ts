import { Linking, Platform } from "react-native";

/** Porta Expo web di Celebra Facile (Canzoniere usa di default 8081). */
export const CELEBRA_FACILE_WEB_PORT = 8083;

export function celebraFacilePreviewUrl(path = "/anteprima"): string {
  const env = typeof process !== "undefined" ? process.env.EXPO_PUBLIC_CELEBRA_PREVIEW_URL : undefined;
  const base = (env || `http://localhost:${CELEBRA_FACILE_WEB_PORT}`).replace(/\/$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${base}${p}`;
}

/** Apre Celebra Facile nel browser (nuova scheda su web). */
export function openCelebraFacilePreview(path = "/anteprima"): void {
  const url = celebraFacilePreviewUrl(path);
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  void Linking.openURL(url);
}
