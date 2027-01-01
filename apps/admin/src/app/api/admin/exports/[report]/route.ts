import { NextResponse } from "next/server";
import { requireRoles } from "@/server/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";

type ExportRow = Record<string, unknown>;

function csvCell(value: unknown) {
  let text =
    value === null || value === undefined
      ? ""
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function toCsv(rows: ExportRow[]) {
  if (!rows.length) return "No records\r\n";
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  return [
    headers.map(csvCell).join(","),
    ...rows.map((row) =>
      headers.map((header) => csvCell(row[header])).join(","),
    ),
  ].join("\r\n");
}

// The database returns at most 1,000 rows per request, so reports read in pages.
const PAGE_SIZE = 1000;

async function readAll(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: unknown[] | null;
    error: { message: string } | null;
  }>,
): Promise<{ data: ExportRow[]; error: { message: string } | null }> {
  const rows: ExportRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) return { data: rows, error };
    rows.push(...((data ?? []) as ExportRow[]));
    if (!data || data.length < PAGE_SIZE) return { data: rows, error: null };
  }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ report: string }> },
) {
  const { report } = await params;
  const allowed = [
    "orders",
    "customers",
    "products",
    "inventory",
    "returns",
    "campaigns",
  ];
  if (!allowed.includes(report))
    return NextResponse.json({ error: "unknown_report" }, { status: 404 });
  await requireRoles(["analyst", "admin", "super_admin"]);
  const supabase = createAdminClient();
  let rows: ExportRow[] = [];
  let errorMessage: string | null = null;
  if (report === "orders") {
    const { data, error } = await readAll((from, to) =>
      supabase
        .from("orders")
        .select(
          "order_number, created_at, status, payment_status, payment_method, customer_name, email, phone, governorate, city, subtotal_minor, discount_minor, pay_full_discount_minor, shipping_minor, total_minor, discount_code, courier, shipment_number",
        )
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
    rows = (data ?? []) as ExportRow[];
    errorMessage = error?.message ?? null;
  } else if (report === "customers") {
    const { data, error } = await readAll((from, to) =>
      supabase
        .from("profiles")
        .select(
          "id, email, full_name, phone, preferred_locale, created_at, updated_at",
        )
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
    rows = (data ?? []) as ExportRow[];
    errorMessage = error?.message ?? null;
  } else if (report === "products") {
    const { data, error } = await readAll((from, to) =>
      supabase
        .from("products")
        .select(
          "id, slug, brand, status, gender, base_price_minor, compare_at_price_minor, cod_deposit_minor, product_costs(cost_minor), published_at, created_at",
        )
        .order("id")
        .range(from, to),
    );
    rows = (data ?? []).map(({ product_costs, ...product }) => ({
      ...product,
      cost_minor: (product_costs as { cost_minor: number } | null)?.cost_minor ?? null,
    }));
    errorMessage = error?.message ?? null;
  } else if (report === "inventory") {
    const { data, error } = await readAll((from, to) =>
      supabase
        .from("inventory")
        .select(
          "variant_id, on_hand, reserved, low_stock_threshold, updated_at, product_variants(sku, product_id)",
        )
        .order("variant_id")
        .range(from, to),
    );
    rows = (data ?? []).map((row) => ({
      ...row,
      available: Number(row.on_hand) - Number(row.reserved),
    })) as ExportRow[];
    errorMessage = error?.message ?? null;
  } else if (report === "returns") {
    const { data, error } = await readAll((from, to) =>
      supabase
        .from("return_requests")
        .select(
          "return_number, requested_at, request_type, status, resolution, reason_code, customer_note, staff_note, order_id, user_id",
        )
        .order("requested_at", { ascending: false })
        .order("return_number")
        .range(from, to),
    );
    rows = (data ?? []) as ExportRow[];
    errorMessage = error?.message ?? null;
  } else {
    const { data, error } = await readAll((from, to) =>
      supabase
        .from("discount_campaigns")
        .select(
          "id, name_en, name_ar, is_active, starts_on, ends_on, channel, budget_minor, created_at",
        )
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
    rows = (data ?? []) as ExportRow[];
    errorMessage = error?.message ?? null;
  }
  if (errorMessage)
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(`\uFEFF${toCsv(rows)}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="scrub-vibe-${report}-${stamp}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
