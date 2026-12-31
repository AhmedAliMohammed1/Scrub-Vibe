import type {
  Audience,
  FitPreference,
  FitProfile,
  Measure,
  MeasureCheck,
  MeasurementUnit,
  PantLength,
  ProductSizeChart,
  SizeChartEntry,
  SizeChartRow,
  SizeRecommendation,
} from "./size-guide-types";

export const INCH_IN_CM = 2.54;

export function cmToInches(cm: number): number {
  return Math.round((cm / INCH_IN_CM) * 10) / 10;
}

export function inchesToCm(inches: number): number {
  return Math.round(inches * INCH_IN_CM * 10) / 10;
}

const garmentFields = [
  "shoulderCm",
  "chestCm",
  "waistCm",
  "thighCm",
  "lengthCm",
  "pantsLengthCm",
] as const;
type Garment = Record<(typeof garmentFields)[number], number>;

/**
 * The shop publishes S to 2XL. XS and 3XL continue the average step between
 * those sizes, and are marked as estimated.
 */
export function extendChart(known: Garment[]): { before: Garment; after: Garment } {
  const first = known[0];
  const last = known[known.length - 1];
  const before = {} as Garment;
  const after = {} as Garment;
  for (const field of garmentFields) {
    const step = (last[field] - first[field]) / (known.length - 1);
    before[field] = Math.round(first[field] - step);
    after[field] = Math.round(last[field] + step);
  }
  return { before, after };
}

function garment(shoulderCm: number, chestCm: number, waistCm: number, thighCm: number, lengthCm: number): Garment {
  return { shoulderCm, chestCm, waistCm, thighCm, lengthCm, pantsLengthCm: 103 };
}

// Shoulder, chest, waist and thigh: the shop's size charts. Lengths: the chart on the old store.
const published: Record<Audience, Garment[]> = {
  women: [
    garment(40, 100, 78, 54, 73),
    garment(42, 104, 82, 56, 73),
    garment(44, 112, 86, 62, 73),
    garment(46, 118, 90, 70, 74),
    garment(48, 122, 101, 74, 74),
  ],
  men: [
    garment(42, 106, 78, 53, 73),
    garment(44, 110, 82, 56, 73),
    garment(46, 114, 86, 60, 73),
    garment(48, 118, 90, 68, 74),
    garment(50, 122, 101, 72, 74),
  ],
};

const sizeNames = ["XS", "S", "M", "L", "XL", "2XL", "3XL"] as const;

// Women: the weight table written on the products. Men: our estimate until the shop gives one.
const weights: Record<Audience, [number | null, number][]> = {
  women: [[null, 44], [45, 53], [54, 61], [62, 70], [71, 80], [81, 90], [91, 100]],
  men: [[null, 54], [55, 65], [66, 75], [76, 85], [86, 95], [96, 107], [108, 120]],
};

function builtInChart(audience: Audience): SizeChartEntry[] {
  const { before, after } = extendChart(published[audience]);
  return [before, ...published[audience], after].map((values, index) => ({
    id: `default-${audience}-${sizeNames[index]}`,
    productId: null,
    category: audience,
    size: sizeNames[index],
    sortOrder: index + 1,
    ...values,
    hipCm: null,
    sleeveCm: null,
    weightMinKg: weights[audience][index][0],
    weightMaxKg: weights[audience][index][1],
    estimated: index === 0 || index === sizeNames.length - 1,
    weightEstimated: audience === "men" || index === 0,
    noteEn: null,
    noteAr: null,
  }));
}

export const DEFAULT_SIZE_CHARTS: Record<Audience, SizeChartEntry[]> = {
  women: builtInChart("women"),
  men: builtInChart("men"),
};

const optional = (value: unknown) => (value === null || value === undefined ? null : Number(value));

export function mapRowToSizeChartEntry(row: SizeChartRow): SizeChartEntry {
  return {
    id: row.id,
    productId: row.product_id ? Number(row.product_id) : null,
    category: row.category as SizeChartEntry["category"],
    size: row.size,
    sortOrder: row.sort_order,
    shoulderCm: optional(row.shoulder_cm),
    chestCm: optional(row.chest_cm),
    waistCm: optional(row.waist_cm),
    hipCm: optional(row.hip_cm),
    thighCm: optional(row.thigh_cm),
    sleeveCm: optional(row.sleeve_cm),
    lengthCm: optional(row.garment_length_cm),
    pantsLengthCm: optional(row.pants_length_cm),
    weightMinKg: optional(row.weight_min_kg),
    weightMaxKg: optional(row.weight_max_kg),
    estimated: Boolean(row.is_estimated),
    weightEstimated: Boolean(row.weight_estimated),
    noteEn: row.note_en,
    noteAr: row.note_ar,
  };
}

/** The rows to show for one audience: the product's own when it has them. */
export function chartFor(chart: ProductSizeChart, audience: Audience): SizeChartEntry[] {
  const general = chart[audience];
  if (!chart.product) return general;
  return chart.product.map((row) => {
    const match = general.find((item) => item.size === row.size);
    if (row.weightMaxKg !== null || !match) return row;
    return {
      ...row,
      weightMinKg: match.weightMinKg,
      weightMaxKg: match.weightMaxKg,
      weightEstimated: match.weightEstimated,
    };
  });
}

/** "M - Long" is size M; "Custom Size - Long" is made to measure. */
export function baseSize(label: string): string {
  const base = label.split(" - ")[0].trim();
  return /custom/i.test(base) ? "CUSTOM" : base.toUpperCase();
}

/** The product's own size label for a chart size, keeping the current variation. */
export function sizeLabelFor(size: string, labels: string[], current: string): string | null {
  const matches = labels.filter((label) => baseSize(label) === size);
  const suffix = current.split(" - ")[1];
  return matches.find((label) => label.split(" - ")[1] === suffix) ?? matches[0] ?? null;
}

/**
 * The sizes worth suggesting for a product: nothing smaller than the smallest it
 * sells (a small shopper gets that one), but larger ones stay, to be ordered apart.
 */
export function rowsForProduct(rows: SizeChartEntry[], labels: string[]): SizeChartEntry[] {
  const sold = new Set(labels.map(baseSize));
  const sorted = [...rows].sort((a, b) => a.sortOrder - b.sortOrder);
  const smallest = sorted.findIndex((row) => sold.has(row.size));
  return smallest === -1 ? sorted : sorted.slice(smallest);
}

export const measures: Measure[] = ["chest", "shoulder", "waist", "hips", "thigh"];

// The least room (cm) a garment needs over the body. The shop's rule for chest and hips is 3 to 5.
const room: Record<FitPreference, Record<Measure, number>> = {
  regular: { chest: 3, hips: 3, waist: 2, thigh: 2, shoulder: 0 },
  loose: { chest: 8, hips: 8, waist: 5, thigh: 5, shoulder: 1 },
};

/** The chart has no hip column for scrubs: the shop compares hips with the chest number. */
export function garmentFor(entry: SizeChartEntry, measure: Measure): number | null {
  if (measure === "chest") return entry.chestCm;
  if (measure === "shoulder") return entry.shoulderCm;
  if (measure === "waist") return entry.waistCm;
  if (measure === "thigh") return entry.thighCm;
  return entry.hipCm ?? entry.chestCm;
}

export function pantLengthFor(heightCm: number | null | undefined, audience: Audience): PantLength | null {
  // Only the women's products publish a height table.
  if (!heightCm || audience !== "women") return null;
  if (heightCm < 155) return "short";
  return heightCm <= 165 ? "regular" : "long";
}

function byWeight(rows: SizeChartEntry[], weightKg: number, preference: FitPreference) {
  const usable = rows.filter((row) => row.weightMaxKg !== null);
  if (!usable.length) return null;
  const weight = Math.round(weightKg);
  let index = usable.findIndex((row) => weight <= row.weightMaxKg!);
  const beyond = index === -1;
  if (beyond) index = usable.length - 1;
  const row = usable[index];
  const low = row.weightMinKg ?? row.weightMaxKg! - 9;
  const upperPart = weight > low + ((row.weightMaxKg! - low) * 2) / 3;
  if (preference === "loose" && !beyond && upperPart && usable[index + 1]) index += 1;
  const chosen = usable[index];
  let alternative: SizeRecommendation["alternative"] = null;
  if (!beyond && chosen === row) {
    if (weight >= row.weightMaxKg! - 1 && usable[index + 1]) {
      alternative = { size: usable[index + 1].size, direction: "roomier" };
    } else if (row.weightMinKg !== null && weight <= row.weightMinKg + 1 && usable[index - 1]) {
      alternative = { size: usable[index - 1].size, direction: "closer" };
    }
  }
  return { row: chosen, alternative, beyond };
}

function byMeasurements(rows: SizeChartEntry[], profile: FitProfile) {
  let index = -1;
  let beyond = false;
  const used: Measure[] = [];
  for (const measure of measures) {
    const body = profile[measure];
    if (!body || !rows.some((row) => garmentFor(row, measure) !== null)) continue;
    used.push(measure);
    const needed = body + room[profile.preference][measure];
    let fit = rows.findIndex((row) => (garmentFor(row, measure) ?? 0) >= needed);
    if (fit === -1) {
      fit = rows.length - 1;
      // Past the loose allowance the largest size can still be worn with less room.
      if ((garmentFor(rows[fit], measure) ?? 0) < body + room.regular[measure]) beyond = true;
    }
    index = Math.max(index, fit);
  }
  return used.length ? { index, used, beyond } : null;
}

function check(row: SizeChartEntry, measure: Measure, bodyCm: number): MeasureCheck | null {
  const garmentCm = garmentFor(row, measure);
  if (garmentCm === null) return null;
  const easeCm = Math.round((garmentCm - bodyCm) * 10) / 10;
  const verdict =
    easeCm < 0 ? "tight"
    : easeCm < room.regular[measure] ? "snug"
    : easeCm <= room.loose[measure] + 4 ? "comfortable"
    : "roomy";
  return { measure, bodyCm, garmentCm, easeCm, verdict };
}

export function recommendSize(
  entries: SizeChartEntry[],
  profile: FitProfile,
  audience: Audience,
): SizeRecommendation | null {
  const rows = [...entries].sort((a, b) => a.sortOrder - b.sortOrder);
  if (!rows.length) return null;
  const weighed = profile.weightKg ? byWeight(rows, profile.weightKg, profile.preference) : null;
  const measured = byMeasurements(rows, profile);
  if (!weighed && !measured) return null;

  let row: SizeChartEntry;
  let basis: SizeRecommendation["basis"] = "weight";
  let alternative: SizeRecommendation["alternative"] = null;
  let beyondChart = false;
  if (measured) {
    basis = "measurements";
    row = rows[measured.index];
    beyondChart = measured.beyond;
    // Without the chest or hips, the measurements alone say too little to size down.
    const precise = measured.used.some((measure) => measure === "chest" || measure === "hips");
    if (!precise && weighed && weighed.row.sortOrder > row.sortOrder) {
      row = weighed.row;
      basis = "weight";
      beyondChart = beyondChart || weighed.beyond;
    }
    const next = rows[rows.indexOf(row) + 1];
    const atLimit = measured.used.some((measure) => {
      const result = check(row, measure, profile[measure]!);
      return result && measure !== "shoulder" && result.easeCm <= room.regular[measure] + 1;
    });
    if (next && atLimit && !beyondChart) alternative = { size: next.size, direction: "roomier" };
  } else {
    row = weighed!.row;
    alternative = weighed!.alternative;
    beyondChart = weighed!.beyond;
  }

  return {
    size: row.size,
    basis,
    alternative,
    weightSize: basis === "measurements" && weighed && weighed.row.size !== row.size ? weighed.row.size : null,
    checks: (measured?.used ?? []).flatMap((measure) => check(row, measure, profile[measure]!) ?? []),
    pantLength: pantLengthFor(profile.heightCm, audience),
    beyondChart,
    estimated: basis === "weight" ? row.weightEstimated : row.estimated,
  };
}

/** Typed numbers, including Arabic digits and a comma for the decimal point. */
export function parseMeasure(text: string): number | null {
  const latin = text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[,٫]/g, ".")
    .trim();
  if (!/^\d+(\.\d+)?$/.test(latin)) return null;
  const value = Number(latin);
  return value > 0 ? value : null;
}

export type FitField = "heightCm" | "weightKg" | Measure;
/** What was typed, and the unit it was typed in. Switching units never rewrites it. */
export type FitInput = { text: string; unit: MeasurementUnit };

/** Sensible limits in cm / kg; anything outside is a typing mistake. */
export const measureLimits = {
  heightCm: [130, 210],
  weightKg: [30, 200],
  chest: [60, 170],
  shoulder: [28, 65],
  waist: [45, 170],
  hips: [60, 180],
  thigh: [30, 100],
} as const satisfies Record<string, readonly [number, number]>;

/** The typed text as centimetres or kilograms, when it can be trusted. */
export function readInput(field: FitField, input: FitInput | undefined) {
  const text = input?.text ?? "";
  const typed = parseMeasure(text);
  const value = typed === null ? null : field !== "weightKg" && input!.unit === "in" ? typed * INCH_IN_CM : typed;
  const [min, max] = measureLimits[field];
  const valid = value !== null && value >= min && value <= max;
  return { value: valid ? Math.round(value * 10) / 10 : null, invalid: text.trim() !== "" && !valid };
}

/** The same entry as it reads in the unit on screen. */
export function shownText(field: FitField, input: FitInput | undefined, unit: MeasurementUnit): string {
  if (!input) return "";
  const typed = parseMeasure(input.text);
  if (field === "weightKg" || input.unit === unit || typed === null) return input.text;
  return String(unit === "in" ? cmToInches(typed) : inchesToCm(typed));
}
