import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  copyAsync,
  deleteAsync,
  documentDirectory,
  getInfoAsync,
  makeDirectoryAsync,
} from "expo-file-system/legacy";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  type AcquiredSongPhoto,
  defaultAcquiredPhotosData,
  type AcquiredPhotosData,
} from "./acquiredPhotoTypes";
import { optimizeSongPhoto } from "./optimizeSongPhoto";

const STORAGE_KEY = "canzoniere_acquired_photos";
const PHOTOS_DIR = documentDirectory ? `${documentDirectory}song-photos/` : null;

type AcquiredPhotosContextValue = {
  photos: AcquiredSongPhoto[];
  loaded: boolean;
  getPhotoUri: (id: string) => string | null;
  addPhoto: (sourceUri: string, title: string, optimize: boolean) => Promise<AcquiredSongPhoto>;
  updateTitle: (id: string, title: string) => Promise<void>;
  removePhoto: (id: string) => Promise<void>;
};

const AcquiredPhotosContext = createContext<AcquiredPhotosContextValue | null>(null);

function photoPath(id: string) {
  return PHOTOS_DIR ? `${PHOTOS_DIR}${id}.jpg` : null;
}

async function ensurePhotosDir() {
  if (!PHOTOS_DIR) throw new Error("Archivio foto non disponibile su questo dispositivo.");
  const info = await getInfoAsync(PHOTOS_DIR);
  if (!info.exists) await makeDirectoryAsync(PHOTOS_DIR, { intermediates: true });
}

function normalizeData(raw: Partial<AcquiredPhotosData> | null): AcquiredPhotosData {
  const base = defaultAcquiredPhotosData();
  if (!raw?.photos || !Array.isArray(raw.photos)) return base;
  const photos = raw.photos
    .filter(
      (p): p is AcquiredSongPhoto =>
        !!p &&
        typeof p.id === "string" &&
        typeof p.title === "string" &&
        typeof p.createdAt === "number",
    )
    .map((p) => ({
      id: p.id,
      title: p.title.trim() || "Foto canto",
      createdAt: p.createdAt,
      optimized: !!p.optimized,
    }));
  return { photos };
}

export function AcquiredPhotosProvider({ children }: { children: ReactNode }) {
  const [photos, setPhotos] = useState<AcquiredSongPhoto[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        const data = normalizeData(raw ? JSON.parse(raw) : null);
        setPhotos(data.photos.sort((a, b) => b.createdAt - a.createdAt));
      } catch {
        setPhotos([]);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const persist = useCallback(async (next: AcquiredSongPhoto[]) => {
    const sorted = [...next].sort((a, b) => b.createdAt - a.createdAt);
    setPhotos(sorted);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ photos: sorted }));
  }, []);

  const getPhotoUri = useCallback((id: string) => photoPath(id), []);

  const addPhoto = useCallback(
    async (sourceUri: string, title: string, optimize: boolean) => {
      await ensurePhotosDir();
      const id = `photo-${Date.now()}`;
      const dest = photoPath(id);
      if (!dest) throw new Error("Impossibile salvare la foto.");

      if (optimize) {
        await optimizeSongPhoto(sourceUri, dest);
      } else {
        await copyAsync({ from: sourceUri, to: dest });
      }

      const entry: AcquiredSongPhoto = {
        id,
        title: title.trim() || "Foto canto",
        createdAt: Date.now(),
        optimized: optimize,
      };
      setPhotos((prev) => {
        const sorted = [entry, ...prev].sort((a, b) => b.createdAt - a.createdAt);
        void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ photos: sorted }));
        return sorted;
      });
      return entry;
    },
    [],
  );

  const updateTitle = useCallback(async (id: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    setPhotos((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, title: trimmed } : p));
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ photos: next }));
      return next;
    });
  }, []);

  const removePhoto = useCallback(async (id: string) => {
    const path = photoPath(id);
    if (path) {
      try {
        const info = await getInfoAsync(path);
        if (info.exists) await deleteAsync(path, { idempotent: true });
      } catch {
        /* ignore */
      }
    }
    setPhotos((prev) => {
      const next = prev.filter((p) => p.id !== id);
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ photos: next }));
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      photos,
      loaded,
      getPhotoUri,
      addPhoto,
      updateTitle,
      removePhoto,
    }),
    [photos, loaded, getPhotoUri, addPhoto, updateTitle, removePhoto],
  );

  return (
    <AcquiredPhotosContext.Provider value={value}>{children}</AcquiredPhotosContext.Provider>
  );
}

export function useAcquiredPhotos() {
  const ctx = useContext(AcquiredPhotosContext);
  if (!ctx) throw new Error("useAcquiredPhotos must be used within AcquiredPhotosProvider");
  return ctx;
}
