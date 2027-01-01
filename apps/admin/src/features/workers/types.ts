import type { MoneyAccount } from "@/features/money/format";

export type Job = { id: number; nameAr: string; nameEn: string; rate: number | null; active?: boolean };
export type Rate = { jobId: number; workerId: number | null; productId: number | null; rate: number };

/** What the "who made it?" boxes need. Prices are only filled in for admins. */
export type WorkOptions = {
  canPrice: boolean;
  workers: { id: number; name: string }[];
  jobs: Job[];
  rates: Rate[];
  products: Record<string, number>;
};

export type Team = {
  workers: { id: number; name: string; phone: string | null; active: boolean; pieces: number; earned: number; paid: number; balance: number }[];
  pieces: number;
  earned: number;
  paid: number;
  owed: number;
  advanced: number;
  unpriced: number;
  jobsWithoutPrice: number;
};

export type WorkerAccount = {
  worker: { id: number; name: string; phone: string | null; note: string | null; active: boolean };
  earnedAll: number;
  paidAll: number;
  payments: { id: number; date: string; amount: number; account: MoneyAccount; note: string | null }[];
};

export type WorkRow = {
  id: number;
  kind: "piece" | "bonus" | "deduction";
  workerId: number;
  worker: string;
  jobAr: string | null;
  jobEn: string | null;
  labelAr: string | null;
  labelEn: string | null;
  quantity: number;
  rate: number;
  amount: number;
  doneOn: string;
  note: string | null;
  number: string | null;
  source: "order" | "sale" | null;
  ref: string | null;
};

export type WorkLog = { total: number; sum: number; pieces: number; rows: WorkRow[] };

export type Prices = {
  /** used is missing until the delete-work database change is applied; no delete button shows then. */
  jobs: (Job & { rate: number; active: boolean; used?: boolean })[];
  workers: { id: number; name: string }[];
  products: { id: number; ar: string; en: string }[];
  rates: (Rate & { id: number; worker: string | null; productAr: string | null; productEn: string | null })[];
};

export type JobDetail = {
  source: "order" | "sale";
  ref: string;
  canPrice: boolean;
  number: string | null;
  customer: string | null;
  status: string;
  date: string;
  lines: { variantId: number | null; labelAr: string; labelEn: string; quantity: number; unitPrice: number | null; unitCost: number | null }[];
  work: {
    id: number;
    variantId: number | null;
    labelAr: string | null;
    labelEn: string | null;
    workerId: number;
    worker: string;
    jobId: number;
    jobAr: string | null;
    jobEn: string | null;
    quantity: number;
    rate: number | null;
    amount: number | null;
    doneOn: string;
    note: string | null;
    canRemove: boolean;
  }[];
  money: {
    counted: boolean;
    lines: Record<string, number>;
    profit: number;
    workers: number;
    missingCost: boolean;
    courierEstimated: boolean;
  } | null;
};

export type Summary = { source: "order" | "sale"; ref: string; workers: string; pay: number | null };
