import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { copyAsync } from "expo-file-system/legacy";

const MAX_LONG_EDGE = 2400;
const JPEG_QUALITY = 0.82;

/** Ridimensiona e comprime la foto per uso rapido a schermo (senza OCR). */
export async function optimizeSongPhoto(sourceUri: string, destUri: string): Promise<string> {
  const first = await manipulateAsync(sourceUri, [], {
    format: SaveFormat.JPEG,
    compress: 1,
  });

  const { width, height } = first;
  const longEdge = Math.max(width, height);
  const actions =
    longEdge > MAX_LONG_EDGE
      ? width >= height
        ? [{ resize: { width: MAX_LONG_EDGE } }]
        : [{ resize: { height: MAX_LONG_EDGE } }]
      : [];

  const result = await manipulateAsync(first.uri, actions, {
    format: SaveFormat.JPEG,
    compress: JPEG_QUALITY,
  });

  await copyAsync({ from: result.uri, to: destUri });
  return destUri;
}
