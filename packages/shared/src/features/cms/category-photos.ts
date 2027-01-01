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

/** The part of a photo its box shows, as CSS `object-position` percentages: across, then down. */
export type PhotoPosition = { x: number; y: number };
export type CategoryPhoto = PhotoPosition & { path: string };

/** Where a newly uploaded photo starts: its top, in the middle. */
export const TOP_MIDDLE: PhotoPosition = { x: 50, y: 0 };

// <section>-<time>.<type>, with -<across>x<down> before the type once the photo has been moved.
// The position is kept in the name, so that no table is needed for it.
const FILE_NAME = /^(women|men|unisex)-\d+(?:-(\d{1,3})x(\d{1,3}))?\.(jpg|png|webp|avif)$/;

export function photoFileName(section: CategorySection, extension: string, position?: PhotoPosition) {
  const moved = position ? `-${position.x}x${position.y}` : "";
  return `${section}-${Date.now()}${moved}.${extension}`;
}

/** The photos of one section among the names in the folder, oldest first. */
export function sectionFiles(names: string[], section: CategorySection) {
  return names.filter((name) => FILE_NAME.exec(name)?.[1] === section).sort();
}

/** The newest photo of each section that has one: its path in the banners bucket, and its position. */
export function categoryPhotos(names: string[]): Partial<Record<CategorySection, CategoryPhoto>> {
  return Object.fromEntries(
    CATEGORY_SECTIONS.flatMap((section) => {
      const newest = sectionFiles(names, section).at(-1);
      if (!newest) return [];
      const [, , x, y] = FILE_NAME.exec(newest)!;
      const position = x === undefined ? TOP_MIDDLE : { x: Math.min(100, Number(x)), y: Math.min(100, Number(y)) };
      return [[section, { path: `${CATEGORY_FOLDER}/${newest}`, ...position }]];
    }),
  );
}
