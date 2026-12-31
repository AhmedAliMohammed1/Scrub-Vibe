export type ToMake = {
  variantId: number;
  labelAr: string;
  labelEn: string;
  quantity: number;
  free: number;
  lines: { source: "order" | "sale"; ref: string; number: string | null; customer: string; quantity: number; since: string }[];
};

export type Returned = {
  id: number;
  source: "order" | "sale" | "return";
  number: string | null;
  saleId: number | null;
  customer?: string | null;
  labelAr: string;
  labelEn: string;
  quantity: number;
  reason: string | null;
  problem?: string | null;
  note: string | null;
  wasDelivered?: boolean;
  since?: string;
  inspectedOn?: string | null;
};

export type WorkshopBoard = {
  settings: { madeToOrder: boolean; daysMin: number; daysMax: number };
  toMake: ToMake[];
  waiting: Returned[];
  problems: Returned[];
  done: {
    id: number;
    number: string | null;
    saleId: number | null;
    labelAr: string;
    labelEn: string;
    quantity: number;
    verdict: "good" | "problem";
    problem: string | null;
    inspectedOn: string;
    fixedOn: string | null;
  }[];
};
