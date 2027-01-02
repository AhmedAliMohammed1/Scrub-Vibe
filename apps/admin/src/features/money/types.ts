import type { MoneyAccount } from "./format";

export type Category = { id: number; nameAr: string; nameEn: string; active: boolean };
export type Partner = { id: number; name: string; shareBps: number; active: boolean };

export type Lookups = {
  startDate: string;
  today: string;
  categories: Category[];
  partners: Partner[];
  balances: Record<MoneyAccount, number>;
  /** Orders are taken without stock and made afterwards. */
  madeToOrder?: boolean;
};

export type ProductPreset = { id: number; title: string; priceMinor: number; costMinor: number | null };

export type Report = {
  startDate: string;
  net: number;
  lines: Partial<
    Record<"sales" | "delivery" | "goods_cost" | "courier" | "workers" | "returns" | "return_fees" | "damaged" | "expense" | "other_income" | "adjustment", number>
  >;
  expenses: { id: number; nameAr: string; nameEn: string; amount: number }[];
  cashIn: number;
  cashOut: number;
  cashByKind: Record<string, number>;
  accounts: { account: MoneyAccount; opening: number; in: number; out: number; closing: number }[];
  partners: (Partner & { periodShare: number; totalShare: number; taken: number; added: number })[];
  deliveredOrders: number;
  deliveredPieces: number;
  pendingCount: number;
  pendingValue: number;
  missingCost: number;
  estimatedCourier: number;
  /** Delivered orders paid ahead whose payment was never approved. */
  unpaid: number;
  refundMissing: number;
  productsWithoutCost: number;
};

/** A colour and size that can be picked for a sale made outside the website. */
export type StockOption = {
  variantId: number;
  productId: number;
  productAr: string;
  productEn: string;
  optionAr: string | null;
  optionEn: string | null;
  available: number;
  priceMinor: number;
  costMinor: number | null;
};

export type SaleItem = { variantId: number | null; quantity: number; labelAr: string; labelEn: string; toMake?: number };

export type SaleRow = {
  source: "sale" | "order";
  id: string;
  order_number: string | null;
  sold_on: string;
  delivered_on: string | null;
  closed_on: string | null;
  status: "pending" | "delivered" | "returned" | "cancelled";
  customer_name: string | null;
  channel: string;
  description: string | null;
  pieces: number;
  price_minor: number;
  shipping_charged_minor: number;
  cost_minor: number | null;
  courier_fee_minor: number;
  courier_estimated: boolean;
  /** False when the cost comes from the product, not from a figure typed for this order. */
  cost_typed: boolean;
  return_fee_minor: number;
  refunded_minor: number;
  deposit_minor: number;
  deposit_account: MoneyAccount;
  collect_account: MoneyAccount | null;
  courier_paid_from: MoneyAccount | null;
  refund_account: MoneyAccount;
  note: string | null;
  restocked: boolean;
  items: SaleItem[];
  profit: number;
};

export type LedgerRow = {
  date: string;
  account: MoneyAccount;
  amount: number;
  kind: string;
  categoryAr: string | null;
  categoryEn: string | null;
  partner: string | null;
  worker: string | null;
  note: string | null;
  source: "manual" | "sale" | "order";
  ref: string | null;
  entryId: number | null;
};

export type Paged<Row> = { total: number; rows: Row[] };

export type MoneyState = { status: "idle" | "success" | "error"; message: string; at?: number };
export const idle: MoneyState = { status: "idle", message: "" };

/** Something every returned order costs, chosen by staff. */
export type ReturnItem = {
  id: number;
  nameAr: string;
  nameEn: string;
  /** null: the same as what the courier took to deliver that order. */
  amount: number | null;
  /** Real money the courier takes, so it comes off the net profit. */
  paidToCourier: boolean;
};

export type ReturnLoss = { nameAr: string; nameEn: string; amount: number };

export type ReturnRow = {
  id: number;
  source: "sale" | "order";
  ref: string;
  orderNumber: string | null;
  customerName: string | null;
  description: string | null;
  returnedOn: string;
  /** Only some pieces came back. */
  partial: boolean;
  out: number;
  back: number;
  /** The courier items that made up the return charge, as named that day. */
  backNameAr: string | null;
  backNameEn: string | null;
  losses: ReturnLoss[];
  total: number;
};

export type ReturnReport = { count: number; out: number; back: number; total: number; losses: ReturnLoss[]; rows: ReturnRow[] };
