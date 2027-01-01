// What a file really is, read from its first bytes, so that a text file renamed
// as a photo or a video is not published.
const head = async (file: Blob) => String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));

/** JPEG, PNG, WebP or AVIF. */
export async function isPicture(file: Blob) {
  const start = await head(file);
  return (
    start.startsWith("\xFF\xD8\xFF") ||
    start.startsWith("\x89PNG\r\n\x1A\n") ||
    (start.startsWith("RIFF") && start.slice(8) === "WEBP") ||
    /^ftypavi[fs]$/.test(start.slice(4))
  );
}

/** MP4, MOV or WebM. Older MOV files open with one of several box names. */
export async function isVideo(file: Blob) {
  const start = await head(file);
  return start.startsWith("\x1A\x45\xDF\xA3") || /^(ftyp|moov|mdat|wide|free|skip)/.test(start.slice(4));
}
