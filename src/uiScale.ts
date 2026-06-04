/** Ridimensiona valori UI (font, padding, icone) per la home. */
export function scaledSize(n: number, scale: number): number {
  return Math.max(1, Math.round(n * scale));
}
