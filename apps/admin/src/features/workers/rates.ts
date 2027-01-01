import { toMinor } from "@/features/money/format";
import type { Job, Rate } from "./types";

/**
 * The price the database will use, shown before saving. The most exact one wins:
 * this worker on this product, this worker, this product, then the kind of work.
 */
export function savedRate(rates: Rate[], job: Job, workerId: number | null, productId: number | null): number | null {
  const find = (worker: number | null, product: number | null) =>
    rates.find((rate) => rate.jobId === job.id && rate.workerId === worker && rate.productId === product)?.rate;
  return (
    (workerId && productId ? find(workerId, productId) : undefined) ??
    (workerId ? find(workerId, null) : undefined) ??
    (productId ? find(null, productId) : undefined) ??
    job.rate
  );
}

export type WorkEntry = { workerId: number; jobId: number; rate?: number };

/**
 * Reads the `worker_<job>` and `rate_<job>` boxes of the "who made it?" form.
 * Returns null when a typed price is not a number.
 */
export function workFrom(data: FormData): WorkEntry[] | null {
  const work: WorkEntry[] = [];
  for (const [name, value] of data.entries()) {
    const jobId = Number(/^worker_(\d+)$/.exec(name)?.[1]);
    const workerId = Number(value);
    if (!jobId || !Number.isInteger(workerId) || workerId <= 0) continue;
    const typed = String(data.get(`rate_${jobId}`) ?? "").trim();
    if (!typed) work.push({ workerId, jobId });
    else {
      const rate = toMinor(typed);
      if (rate === null) return null;
      work.push({ workerId, jobId, rate });
    }
  }
  return work;
}
