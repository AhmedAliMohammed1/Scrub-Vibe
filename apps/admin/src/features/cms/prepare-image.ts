const MAX_SIDE = 2400;
// Vercel refuses a request body over 4.5 MB, photos and form fields together.
export const MAX_UPLOAD_BYTES = 4_400_000;

/** Shrinks a camera photo in the browser so it uploads quickly and stays under the 5 MB limit. */
export async function prepareImage(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.86));
    if (!blob || blob.type !== "image/webp" || (scale === 1 && blob.size >= file.size)) return file;
    return new File([blob], "banner.webp", { type: "image/webp" });
  } catch {
    // Older browsers: send the original and let the size check decide.
    return file;
  }
}
