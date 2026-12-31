export const periods = ["month", "last", "year", "all", "custom"] as const;
export type PeriodName = (typeof periods)[number];
export type Period = { name: PeriodName; from: string; to: string };

const isDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

const iso = (year: number, monthIndex: number, date: number) =>
  new Date(Date.UTC(year, monthIndex, date)).toISOString().slice(0, 10);

/** Turns the address-bar choice into two dates. `today` is the date in Cairo. */
export function resolvePeriod(
  query: { period?: unknown; from?: unknown; to?: unknown },
  today: string,
  startDate: string,
): Period {
  const [year, month] = today.split("-").map(Number) as [number, number];
  const name = periods.includes(query.period as PeriodName) ? (query.period as PeriodName) : "month";
  if (name === "custom" && isDate(query.from) && isDate(query.to)) {
    // Dates typed the wrong way round still mean the same stretch of days.
    const [from, to] = [query.from, query.to].sort() as [string, string];
    return { name, from, to };
  }
  if (name === "last") return { name, from: iso(year, month - 2, 1), to: iso(year, month - 1, 0) };
  if (name === "year") return { name, from: iso(year, 0, 1), to: iso(year, 11, 31) };
  if (name === "all") return { name, from: startDate, to: today < startDate ? startDate : today };
  return { name: "month", from: iso(year, month - 1, 1), to: iso(year, month, 0) };
}
