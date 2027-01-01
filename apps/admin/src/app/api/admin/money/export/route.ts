import { NextResponse, type NextRequest } from "next/server";
import { requireMoneyAccess, unwrap } from "@/features/money/data";
import { accountName, accounts, channelName, kindName, type MoneyAccount } from "@/features/money/format";
import type { LedgerRow, Paged, SaleRow } from "@/features/money/types";
import type { Summary, WorkLog } from "@/features/workers/types";

type Cell = string | number;

/** Quotes every cell, and stops text from being read as a spreadsheet formula. */
function cell(value: Cell) {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

const pounds = (minor: number | null) => (minor === null ? "" : minor / 100);

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const from = query.get("from") ?? "";
  const to = query.get("to") ?? "";
  const requested = query.get("type");
  const type = requested === "sales" || requested === "workers" ? requested : "ledger";
  const worker = Number(query.get("worker"));
  const locale = query.get("locale") === "en" ? "en" : "ar";
  const account = query.get("account");
  if (![from, to].every((value) => /^\d{4}-\d{2}-\d{2}$/.test(value)) || to < from) {
    return NextResponse.json({ error: "Invalid period." }, { status: 400 });
  }
  const { supabase } = await requireMoneyAccess();
  const ar = locale === "ar";
  const rows: Cell[][] = [];

  if (type === "sales") {
    rows.push(
      ar
        ? ["التاريخ", "استلم يوم", "العميل", "رقم الأوردر", "جاي من", "الحالة", "عدد القطع", "سعر القطع", "الشحن على العميل", "التكلفة", "شركة الشحن", "رجوع الشحنة", "رجع للعميل", "أجرة العمال", "الربح", "العمال", "القطع"]
        : ["Date", "Received", "Customer", "Order number", "Channel", "Status", "Pieces", "Price", "Delivery paid", "Cost", "Courier", "Return charge", "Refunded", "Workers' pay", "Profit", "Workers", "Items"],
    );
    for (let offset = 0; ; offset += 1000) {
      const page = unwrap<Paged<SaleRow>>(
        await supabase.rpc("money_sales_list", { p_from: from, p_to: to, p_view: "period", p_limit: 1000, p_offset: offset }),
      );
      // Stops the download if this fails: a file showing no pay would look right and be wrong.
      const summaries = unwrap<Summary[]>(await supabase.rpc("workshop_summaries", {
        p_orders: page.rows.filter((row) => row.source === "order").map((row) => row.id),
        p_sales: page.rows.filter((row) => row.source === "sale").map((row) => Number(row.id)),
      }));
      const worked = new Map(summaries.map((item) => [`${item.source}-${item.ref}`, item]));
      for (const row of page.rows) {
        const work = worked.get(`${row.source}-${row.id}`);
        rows.push([row.sold_on, row.delivered_on ?? "", row.customer_name ?? "", row.order_number ?? "", channelName(row.channel, locale), row.status, row.pieces, pounds(row.price_minor), pounds(row.shipping_charged_minor), pounds(row.cost_minor), pounds(row.courier_fee_minor), pounds(row.return_fee_minor), pounds(row.refunded_minor), pounds(work?.pay ?? 0), pounds(row.profit), work?.workers ?? "", row.items.map((item) => `${ar ? item.labelAr : item.labelEn} x ${item.quantity}`).join("، ")]);
      }
      if (offset + page.rows.length >= page.total || page.rows.length === 0) break;
    }
  } else if (type === "workers") {
    rows.push(
      ar
        ? ["التاريخ", "العامل", "النوع", "الشغلانة", "القطعة", "رقم الأوردر", "عدد القطع", "سعر القطعة", "الأجرة", "ملاحظة"]
        : ["Date", "Worker", "Kind", "Work", "Piece", "Order number", "Pieces", "Per piece", "Pay", "Note"],
    );
    const kinds = { piece: ar ? "شغل" : "Work", bonus: ar ? "مكافأة" : "Bonus", deduction: ar ? "خصم" : "Deduction" };
    for (let offset = 0; ; offset += 5000) {
      const { data, error } = await supabase.rpc("workshop_log", {
        p_from: from,
        p_to: to,
        p_worker: Number.isInteger(worker) && worker > 0 ? worker : undefined,
        p_limit: 5000,
        p_offset: offset,
      });
      const page = unwrap<WorkLog>({ data, error });
      for (const row of page.rows) {
        rows.push([row.doneOn, row.worker, kinds[row.kind], (ar ? row.jobAr : row.jobEn) ?? "", (ar ? row.labelAr : row.labelEn) ?? "", row.number ?? "", row.kind === "piece" ? row.quantity : "", row.kind === "piece" ? pounds(row.rate) : "", pounds(row.amount), row.note ?? ""]);
      }
      if (offset + page.rows.length >= page.total || page.rows.length === 0) break;
    }
  } else {
    rows.push(ar ? ["التاريخ", "المكان", "نوع الحركة", "البند", "الشريك", "العامل", "ملاحظة", "داخل", "خارج"] : ["Date", "Place", "Type", "Category", "Partner", "Worker", "Note", "In", "Out"]);
    for (let offset = 0; ; offset += 5000) {
      const page = unwrap<Paged<LedgerRow>>(
        await supabase.rpc("money_ledger", {
          p_from: from,
          p_to: to,
          p_account: accounts.includes(account as MoneyAccount) ? (account as MoneyAccount) : undefined,
          p_limit: 5000,
          p_offset: offset,
        }),
      );
      for (const row of page.rows) {
        rows.push([row.date, accountName(row.account, locale), kindName(row.kind, locale), (ar ? row.categoryAr : row.categoryEn) ?? "", row.partner ?? "", row.worker ?? "", row.note ?? "", row.amount > 0 ? pounds(row.amount) : "", row.amount < 0 ? pounds(-row.amount) : ""]);
      }
      if (offset + page.rows.length >= page.total || page.rows.length === 0) break;
    }
  }

  // The leading mark makes Excel read Arabic correctly.
  return new NextResponse(`﻿${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="scrub-vibe-${type}-${from}-${to}.csv"`,
      "cache-control": "no-store",
    },
  });
}
