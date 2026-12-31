/** Matches the limit the server enforces in `payment-proof.ts`. */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
export const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Past this the file is not a receipt photo, and decoding it could stall a phone.
const RECEIPT_MAX_PICKED_BYTES = 25 * 1024 * 1024;
const SHRINK_ABOVE_BYTES = 1.5 * 1024 * 1024;
// Area, not longest side, so that a tall scrolling screenshot stays readable.
const MAX_PIXELS = 3_500_000;

export function fitWithinPixels(width: number, height: number, maxPixels = MAX_PIXELS) {
  const scale = Math.min(1, Math.sqrt(maxPixels / (width * height)));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Returns a smaller JPEG for a heavy photo, so it sends quickly on mobile data. */
async function shrink(file: File) {
  if (file.size <= SHRINK_ABOVE_BYTES || typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const { width, height } = fitWithinPixels(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.86),
    );
    if (!blob || blob.type !== "image/jpeg" || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]*$/, "")}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export async function prepareReceipt(
  picked: File,
): Promise<{ file: File } | { problem: "type" | "size" }> {
  if (!RECEIPT_TYPES.includes(picked.type)) return { problem: "type" };
  if (picked.size === 0 || picked.size > RECEIPT_MAX_PICKED_BYTES) return { problem: "size" };
  const file = await shrink(picked);
  return file.size > RECEIPT_MAX_BYTES ? { problem: "size" } : { file };
}
