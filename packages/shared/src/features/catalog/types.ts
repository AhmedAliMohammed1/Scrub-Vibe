export type ProductColour = {
  id: string;
  code: string;
  swatch: string;
  name: { en: string; ar: string };
  sizes: string[];
  variants: Record<string, string>;
  allVariants: Record<string, string>;
  stockBySize: Record<string, number>;
  inStock: boolean;
};

export type ProductImage = {
  id?: number;
  src: string;
  alt: { en: string; ar: string };
  colourCode?: string | null;
  position: number;
};

export type Product = {
  id: string;
  slug: string;
  title: { en: string; ar: string };
  description: { en: string; ar: string };
  category: string;
  price: number;
  codDeposit: number;
  compareAt?: number;
  color: string;
  colorCode: string;
  colorName: { en: string; ar: string };
  colors: ProductColour[];
  sizes: string[];
  /** Can be ordered: in stock, or the shop makes it to order. */
  inStock: boolean;
  /** Set while the shop takes orders without stock; how long making one takes. */
  madeToOrder?: { minDays: number; maxDays: number };
  badge?: "new" | "sale" | "low";
  /** True while a product has no published size/colour variants. */
  availabilityPending?: boolean;
  /** Staff-managed category. `category` stays the audience (women, men…). */
  collection?: { slug: string; name: { en: string; ar: string } };
  art: "clay" | "olive" | "ink" | "sand";
  image: { src: string; alt: { en: string; ar: string } };
  images?: ProductImage[];
  rating?: { average: number; count: number };
};
