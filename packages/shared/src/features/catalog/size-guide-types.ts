import type { Database } from "@/types/database";

export type Audience = "women" | "men";
export type SizeCategory = Audience | "unisex";
export type MeasurementUnit = "cm" | "in";

/** A body measurement the shopper can give. */
export type Measure = "chest" | "shoulder" | "waist" | "hips" | "thigh";

/** "regular" keeps the shop's minimum room; "loose" asks for more. */
export type FitPreference = "regular" | "loose";

export type SizeChartRow = Database["public"]["Tables"]["size_chart_entries"]["Row"];

/** One size of one chart. All lengths are measurements of the garment itself. */
export type SizeChartEntry = {
  id: string;
  productId: number | null;
  category: SizeCategory;
  size: string;
  sortOrder: number;
  shoulderCm: number | null;
  chestCm: number | null;
  waistCm: number | null;
  hipCm: number | null;
  thighCm: number | null;
  sleeveCm: number | null;
  lengthCm: number | null;
  pantsLengthCm: number | null;
  weightMinKg: number | null;
  weightMaxKg: number | null;
  /** The measurements were calculated from the neighbouring sizes. */
  estimated: boolean;
  /** The weight range is our estimate rather than the shop's own table. */
  weightEstimated: boolean;
  noteEn: string | null;
  noteAr: string | null;
};

export type ProductSizeChart = {
  women: SizeChartEntry[];
  men: SizeChartEntry[];
  /** This product's own measurements, when it does not follow the general chart. */
  product: SizeChartEntry[] | null;
};

/** What the shopper told us, in centimetres and kilograms. */
export type FitProfile = {
  preference: FitPreference;
  heightCm?: number | null;
  weightKg?: number | null;
  chest?: number | null;
  shoulder?: number | null;
  waist?: number | null;
  hips?: number | null;
  thigh?: number | null;
};

export type EaseVerdict = "tight" | "snug" | "comfortable" | "roomy";

export type MeasureCheck = {
  measure: Measure;
  bodyCm: number;
  garmentCm: number;
  easeCm: number;
  verdict: EaseVerdict;
};

export type PantLength = "short" | "regular" | "long";

export type SizeRecommendation = {
  size: string;
  basis: "measurements" | "weight";
  /** The shopper is at the edge of a size: the next one is also reasonable. */
  alternative: { size: string; direction: "roomier" | "closer" } | null;
  /** What the weight table says, when it differs from the measurements. */
  weightSize: string | null;
  checks: MeasureCheck[];
  pantLength: PantLength | null;
  /** Bigger than the largest size in the chart. */
  beyondChart: boolean;
  estimated: boolean;
};
