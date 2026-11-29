/**
 * Shrinks an image file in the browser before it is sent: the logo of a shop
 * (a small PNG) and the image of its map (a JPEG under a weight). Rejects what
 * the browser can't read as an image.
 */
export async function shrinkImage(
  file: File,
  {
    maxSide,
    type,
    qualities = [undefined],
    maxBytes = Infinity,
  }: { maxSide: number; type: "image/png" | "image/jpeg"; qualities?: (number | undefined)[]; maxBytes?: number },
): Promise<{ blob: Blob; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const width = image.naturalWidth || maxSide;
    const height = image.naturalHeight || maxSide;
    // Smaller and smaller until it weighs little enough at one of the qualities.
    for (let scale = Math.min(1, maxSide / Math.max(width, height)); ; scale *= 0.75) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no canvas");
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of qualities) {
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), type, quality),
        );
        if (blob.size <= maxBytes || canvas.width <= 1) return { blob, width: canvas.width, height: canvas.height };
      }
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
