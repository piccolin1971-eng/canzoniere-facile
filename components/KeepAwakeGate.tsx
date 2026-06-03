import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect } from "react";
import { useSettings } from "@/src/SettingsContext";

/** Mantiene lo schermo acceso mentre l'impostazione è attiva. */
export function KeepAwakeGate() {
  const { keepScreenAwake } = useSettings();

  useEffect(() => {
    if (!keepScreenAwake) return;
    void activateKeepAwakeAsync("canzoniere-facile");
    return () => {
      void deactivateKeepAwake("canzoniere-facile");
    };
  }, [keepScreenAwake]);

  return null;
}
