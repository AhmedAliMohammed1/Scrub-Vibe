export type TrackedOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  phone: string;
  governorate: string;
  city: string;
  shipping_zone_name_en: string | null;
  shipping_zone_name_ar: string | null;
  shipping_governorate_name_en: string | null;
  shipping_governorate_name_ar: string | null;
  shipping_city_name_en: string | null;
  shipping_city_name_ar: string | null;
  shipping_base_minor: number;
  shipping_discount_minor: number;
  cod_surcharge_minor: number;
  delivery_min_days: number | null;
  delivery_max_days: number | null;
  /** Set when pieces had to be made for this order. */
  make_days_min?: number | null;
  make_days_max?: number | null;
  status:
    | "awaiting_payment"
    | "payment_review"
    | "confirmed"
    | "processing"
    | "ready_to_ship"
    | "shipped"
    | "out_for_delivery"
    | "delivered"
    | "partially_returned"
    | "cancelled"
    | "returned";
  payment_status:
    | "pending"
    | "proof_submitted"
    | "paid"
    | "partially_refunded"
    | "rejected"
    | "failed"
    | "cod_due"
    | "cod_collected"
    | "refunded";
  payment_method: "cod" | "vodafone_cash" | "instapay" | "paymob";
  cod_deposit_minor: number;
  cod_balance_due_minor: number;
  cod_deposit_method: string | null;
  subtotal_minor: number;
  shipping_minor: number;
  discount_minor: number;
  discount_code: string | null;
  /** The part of discount_minor given for paying the whole order up front. */
  pay_full_discount_minor?: number;
  discount_campaign_name_en: string | null;
  discount_campaign_name_ar: string | null;
  total_minor: number;
  currency: "EGP";
  shipment_number: string | null;
  courier: string | null;
  tracking_url: string | null;
  created_at: string;
  paid_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  email?: string | null;
  street_address?: string;
  building?: string | null;
  floor?: string | null;
  apartment?: string | null;
  landmark?: string | null;
  has_account?: boolean;
  is_owner?: boolean;
  payment_proof?: {
    id: string;
    status: string;
    review_note: string | null;
    created_at: string;
  } | null;
  order_items: {
    id: number;
    sku: string;
    title_en: string;
    title_ar: string;
    colour_en: string | null;
    colour_ar: string | null;
    size: string | null;
    sleeve?: string | null;
    image_url: string | null;
    unit_price_minor: number;
    quantity: number;
    /** Pieces already set aside from the shelf or made; the rest wait to be made. Staff screens only. */
    allocated?: number;
    line_total_minor: number;
    cod_deposit_unit_minor: number;
    cod_deposit_line_minor: number;
  }[];
  order_status_history: {
    id: number;
    status: TrackedOrder["status"];
    payment_status: TrackedOrder["payment_status"];
    note: string | null;
    created_at: string;
  }[];
};
