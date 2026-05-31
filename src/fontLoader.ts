import {
  AtkinsonHyperlegible_400Regular,
  AtkinsonHyperlegible_700Bold,
} from "@expo-google-fonts/atkinson-hyperlegible";
import { Lora_400Regular, Lora_700Bold } from "@expo-google-fonts/lora";
import {
  PlaypenSans_400Regular,
  PlaypenSans_700Bold,
} from "@expo-google-fonts/playpen-sans";
import {
  SourGummy_400Regular,
  SourGummy_700Bold,
} from "@expo-google-fonts/sour-gummy";
import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import * as Font from "expo-font";
import type { FontFamilyId } from "./fontFamily";

const CUSTOM_FONTS: Record<
  Exclude<FontFamilyId, "system">,
  Record<string, Font.FontSource>
> = {
  atkinson: {
    AtkinsonHyperlegible_400Regular,
    AtkinsonHyperlegible_700Bold,
  },
  lora: {
    Lora_400Regular,
    Lora_700Bold,
  },
  playpen: {
    PlaypenSans_400Regular,
    PlaypenSans_700Bold,
  },
  sourgummy: {
    SourGummy_400Regular,
    SourGummy_700Bold,
  },
};

const loadedCustomFamilies = new Set<FontFamilyId>();
let iconFontsLoaded = false;

export async function loadIconFonts(): Promise<void> {
  if (iconFontsLoaded) return;
  await Font.loadAsync({
    ...Ionicons.font,
    ...MaterialCommunityIcons.font,
  });
  iconFontsLoaded = true;
}

/** Carica solo la famiglia scelta (non tutte all'avvio). */
export async function ensureFontFamilyLoaded(id: FontFamilyId): Promise<void> {
  if (id === "system") return;
  if (loadedCustomFamilies.has(id)) return;
  await Font.loadAsync(CUSTOM_FONTS[id]);
  loadedCustomFamilies.add(id);
}
