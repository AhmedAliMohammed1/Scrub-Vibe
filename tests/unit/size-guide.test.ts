import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  baseSize,
  chartFor,
  cmToInches,
  DEFAULT_SIZE_CHARTS,
  inchesToCm,
  mapRowToSizeChartEntry,
  parseMeasure,
  readInput,
  recommendSize,
  rowsForProduct,
  shownText,
  sizeLabelFor,
} from "@/features/catalog/size-guide";
import type { Audience, FitProfile, SizeChartEntry, SizeChartRow } from "@/features/catalog/size-guide-types";

const women = DEFAULT_SIZE_CHARTS.women;
const men = DEFAULT_SIZE_CHARTS.men;
const sizes = (rows: SizeChartEntry[]) => rows.map((row) => row.size);
const suggest = (profile: Partial<FitProfile>, audience: Audience = "women", rows = DEFAULT_SIZE_CHARTS[audience]) =>
  recommendSize(rows, { preference: "regular", ...profile }, audience);

describe("unit conversions and typing", () => {
  it("converts centimetres and inches both ways", () => {
    expect(cmToInches(100)).toBe(39.4);
    expect(inchesToCm(39.4)).toBe(100.1);
  });

  it("reads Arabic digits and a comma, and refuses other text", () => {
    expect(parseMeasure("٦٥")).toBe(65);
    expect(parseMeasure("۱۷۰")).toBe(170);
    expect(parseMeasure("92,5")).toBe(92.5);
    for (const text of ["", "abc", "12abc", "-5", "0", "1e3"]) expect(parseMeasure(text)).toBeNull();
  });
});

describe("switching units", () => {
  it("shows the entry in the other unit without changing what was typed", () => {
    const chest = { text: "109.1", unit: "cm" } as const;
    expect(shownText("chest", chest, "in")).toBe("43");
    expect(shownText("chest", chest, "cm")).toBe("109.1");
    expect(readInput("chest", chest).value).toBe(109.1);
    expect(shownText("weightKg", { text: "٦٤", unit: "cm" }, "in")).toBe("٦٤");
  });

  it("reads inches as centimetres and flags impossible numbers", () => {
    expect(readInput("chest", { text: "40", unit: "in" }).value).toBe(101.6);
    expect(readInput("thigh", { text: "30", unit: "cm" })).toEqual({ value: 30, invalid: false });
    expect(readInput("weightKg", { text: "1000", unit: "cm" })).toEqual({ value: null, invalid: true });
    expect(readInput("chest", undefined)).toEqual({ value: null, invalid: false });
  });
});

describe("the shop's charts", () => {
  it("holds the published numbers for S to 2XL", () => {
    const published = (rows: SizeChartEntry[]) =>
      rows.slice(1, 6).map((row) => [row.size, row.shoulderCm, row.chestCm, row.waistCm, row.thighCm]);
    expect(published(women)).toEqual([
      ["S", 40, 100, 78, 54],
      ["M", 42, 104, 82, 56],
      ["L", 44, 112, 86, 62],
      ["XL", 46, 118, 90, 70],
      ["2XL", 48, 122, 101, 74],
    ]);
    expect(published(men)).toEqual([
      ["S", 42, 106, 78, 53],
      ["M", 44, 110, 82, 56],
      ["L", 46, 114, 86, 60],
      ["XL", 48, 118, 90, 68],
      ["2XL", 50, 122, 101, 72],
    ]);
  });

  it("calculates XS and 3XL, marks them, and keeps every column growing", () => {
    for (const chart of [women, men]) {
      expect(sizes(chart)).toEqual(["XS", "S", "M", "L", "XL", "2XL", "3XL"]);
      expect(chart.filter((row) => row.estimated).map((row) => row.size)).toEqual(["XS", "3XL"]);
      for (const key of ["shoulderCm", "chestCm", "waistCm", "thighCm", "weightMaxKg"] as const) {
        chart.slice(1).forEach((row, index) => expect(row[key]!).toBeGreaterThan(chart[index][key]!));
      }
    }
  });

  it("uses the product descriptions' weights for women and flags men's as estimates", () => {
    expect(women.slice(1).map((row) => [row.weightMinKg, row.weightMaxKg])).toEqual([
      [45, 53], [54, 61], [62, 70], [71, 80], [81, 90], [91, 100],
    ]);
    expect(women.slice(1).every((row) => !row.weightEstimated)).toBe(true);
    expect(men.every((row) => row.weightEstimated)).toBe(true);
  });

  it("is the same chart the migration puts in the database", () => {
    const sql = readFileSync("supabase/migrations/20261231239500_size_guide_garment_chart.sql", "utf8");
    const seeded = [...sql.matchAll(/\('(women|men)', '(\w+)',\s*(\d), ([^)]+)\)/g)].map((match) => [
      match[1],
      match[2],
      ...[match[3], ...match[4].split(",")].map((value) => JSON.parse(value.trim())),
    ]);
    const built = [...women, ...men].map((row) => [
      row.category, row.size, row.sortOrder, row.shoulderCm, row.chestCm, row.waistCm, row.thighCm,
      row.lengthCm, row.pantsLengthCm, row.weightMinKg, row.weightMaxKg, row.estimated, row.weightEstimated,
    ]);
    expect(seeded).toEqual(built);
  });
});

describe("recommending from height and weight", () => {
  it("follows the weight table", () => {
    expect(suggest({ weightKg: 45 })?.size).toBe("S");
    expect(suggest({ weightKg: 58 })?.size).toBe("M");
    expect(suggest({ weightKg: 70 })?.size).toBe("L");
    expect(suggest({ weightKg: 95 })?.size).toBe("3XL");
    expect(suggest({ weightKg: 53.4 })?.size).toBe("S");
  });

  it("offers the next size at the edge of a range", () => {
    expect(suggest({ weightKg: 61 })?.alternative).toEqual({ size: "L", direction: "roomier" });
    expect(suggest({ weightKg: 62 })?.alternative).toEqual({ size: "M", direction: "closer" });
    expect(suggest({ weightKg: 66 })?.alternative).toBeNull();
  });

  it("moves up for a loose fit only near the top of a range", () => {
    expect(suggest({ weightKg: 55, preference: "loose" })?.size).toBe("M");
    expect(suggest({ weightKg: 60, preference: "loose" })?.size).toBe("L");
  });

  it("says so when the shopper is past the largest size", () => {
    expect(suggest({ weightKg: 130 })).toMatchObject({ size: "3XL", beyondChart: true });
  });

  it("picks the trouser length from the height, for women only", () => {
    expect(suggest({ weightKg: 60, heightCm: 154 })?.pantLength).toBe("short");
    expect(suggest({ weightKg: 60, heightCm: 165 })?.pantLength).toBe("regular");
    expect(suggest({ weightKg: 60, heightCm: 166 })?.pantLength).toBe("long");
    expect(suggest({ weightKg: 80, heightCm: 180 }, "men")?.pantLength).toBeNull();
  });

  it("gives nothing without a weight or a measurement", () => {
    expect(suggest({ heightCm: 165 })).toBeNull();
    expect(suggest({})).toBeNull();
  });
});

describe("recommending from body measurements", () => {
  it("leaves at least 3 cm at the chest, as the shop advises", () => {
    expect(suggest({ chest: 97 })?.size).toBe("S");
    expect(suggest({ chest: 98 })?.size).toBe("M");
    for (let chest = 80; chest <= 124; chest += 1) {
      const result = suggest({ chest })!;
      expect(result.checks[0].easeCm).toBeGreaterThanOrEqual(3);
    }
  });

  it("applies the same rule to hips, against the chest number", () => {
    expect(suggest({ chest: 90, hips: 109 })?.size).toBe("L");
    expect(suggest({ chest: 90, hips: 110 })?.size).toBe("XL");
  });

  it("takes the size the largest measurement needs", () => {
    expect(suggest({ chest: 90, shoulder: 46 })?.size).toBe("XL");
    expect(suggest({ chest: 90, thigh: 65 })?.size).toBe("XL");
  });

  it("gives more room for a loose fit", () => {
    expect(suggest({ chest: 97, preference: "loose" })?.size).toBe("L");
  });

  it("trusts measurements over weight, and mentions the difference", () => {
    expect(suggest({ weightKg: 85, chest: 96 })).toMatchObject({ size: "S", basis: "measurements", weightSize: "2XL" });
  });

  it("does not size down from a waist or shoulder alone", () => {
    expect(suggest({ weightKg: 85, shoulder: 40 })).toMatchObject({ size: "2XL", basis: "weight" });
  });

  it("keeps the largest size when it still has the minimum room", () => {
    expect(suggest({ chest: 123, preference: "loose" })).toMatchObject({ size: "3XL", beyondChart: false });
    expect(suggest({ chest: 140 })).toMatchObject({ size: "3XL", beyondChart: true });
  });
});

describe("matching the product's own sizes", () => {
  it("reads variations and custom sizes", () => {
    expect(baseSize("M - Long")).toBe("M");
    expect(baseSize("Custom Size - Long")).toBe("CUSTOM");
    expect(sizeLabelFor("L", ["M - Long", "L - Long", "L - Short with Zipper"], "M - Short with Zipper")).toBe("L - Short with Zipper");
    expect(sizeLabelFor("3XL", ["S", "M"], "M")).toBeNull();
  });

  it("suggests the smallest sold size instead of a smaller one, but keeps larger ones", () => {
    const rows = rowsForProduct(women, ["M", "L", "XL"]);
    expect(sizes(rows)).toEqual(["M", "L", "XL", "2XL", "3XL"]);
    expect(suggest({ weightKg: 47 }, "women", rows)?.size).toBe("M");
    expect(suggest({ weightKg: 85 }, "women", rows)?.size).toBe("2XL");
  });

  it("uses a product's own measurements with the general weights", () => {
    const coat = { ...women[2], productId: 50, chestCm: 104, weightMinKg: null, weightMaxKg: null };
    const [row] = chartFor({ women, men, product: [coat] }, "women");
    expect(row).toMatchObject({ chestCm: 104, weightMinKg: 54, weightMaxKg: 61 });
  });

  it("maps a database row", () => {
    const row = {
      id: "row-1", product_id: 7, category: "women", size: "M", sort_order: 3,
      shoulder_cm: 42, chest_cm: 104, waist_cm: 82, hip_cm: null, thigh_cm: 56, sleeve_cm: null,
      garment_length_cm: 73, pants_length_cm: 103, weight_min_kg: 54, weight_max_kg: 61,
      is_estimated: false, weight_estimated: false, note_en: null, note_ar: null,
    } as unknown as SizeChartRow;
    expect(mapRowToSizeChartEntry(row)).toMatchObject({ productId: 7, chestCm: 104, hipCm: null, lengthCm: 73, weightMaxKg: 61 });
  });
});
