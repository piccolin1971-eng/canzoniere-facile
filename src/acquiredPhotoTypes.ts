export type AcquiredSongPhoto = {
  id: string;
  title: string;
  createdAt: number;
  optimized: boolean;
};

export type AcquiredPhotosData = {
  photos: AcquiredSongPhoto[];
};

export function defaultAcquiredPhotosData(): AcquiredPhotosData {
  return { photos: [] };
}
