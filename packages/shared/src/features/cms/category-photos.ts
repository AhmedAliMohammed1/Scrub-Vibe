/** The sections under "Shop by category" on the home page, and the photos staff give them. */
export const CATEGORY_SECTIONS = ["women", "men", "unisex"] as const;
export type CategorySection = (typeof CATEGORY_SECTIONS)[number];

/** In the banners bucket. A photo is named after its section and the time it was uploaded. */
export const CATEGORY_FOLDER = "categories";

export function isCategorySection(value: unknown): value is CategorySection {
  return CATEGORY_SECTIONS.includes(value as CategorySection);
}

/** Reads the first bytes, so that a text file renamed as a photo is not published. */
export async function isPicture(file: Blob) {
  const head = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  return (
    head.startsWith("\xFF\xD8\xFF") ||
    head.startsWith("\x89PNG\r\n\x1A\n") ||
    (head.startsWith("RIFF") && head.slice(8) === "WEBP") ||
    /^ftypavi[fs]$/.test(head.slice(4))
  );
}

/** The photos of one section among the names in the folder, oldest first. */
export function sectionFiles(names: string[], section: CategorySection) {
  const name = new RegExp(`^${section}-\\d+\\.(jpg|png|webp|avif)$`);
  return names.filter((candidate) => name.test(candidate)).sort();
}

/** The newest photo of each section that has one, as a path in the banners bucket. */
export function categoryPhotos(names: string[]): Partial<Record<CategorySection, string>> {
  return Object.fromEntries(
    CATEGORY_SECTIONS.flatMap((section) => {
      const newest = sectionFiles(names, section).at(-1);
      return newest ? [[section, `${CATEGORY_FOLDER}/${newest}`]] : [];
    }),
  );
}
