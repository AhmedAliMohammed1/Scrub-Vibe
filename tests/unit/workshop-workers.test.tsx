import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const guard = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() => vi.fn((url: string) => {
  throw new Error(`redirect:${url}`);
}));
vi.mock("@/server/auth/roles", () => ({ requireRoles: guard }));
vi.mock("next/navigation", () => ({ redirect, usePathname: () => "/en/admin/workshop/team" }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/revalidate-storefront", () => ({ revalidatePath: vi.fn() }));

import { madeAction } from "../../apps/admin/src/features/workshop/actions";
import { workshopError } from "../../apps/admin/src/features/workshop/labels";
import {
  addEntryAction,
  assignWorkAction,
  cancelPaymentAction,
  editWorkAction,
  payWorkerAction,
  priceUnpricedAction,
  removeWorkAction,
  saveJobAction,
  saveRateAction,
  saveWorkerAction,
} from "../../apps/admin/src/features/workers/actions";
import { WorkshopTabs } from "../../apps/admin/src/features/workers/nav";
import { AssignFields, WorkerPicker } from "../../apps/admin/src/features/workers/picker";
import { savedRate, workFrom } from "../../apps/admin/src/features/workers/rates";
import type { Job, WorkOptions } from "../../apps/admin/src/features/workers/types";
import { Balance } from "../../apps/admin/src/features/workers/ui";

// Made-up workers and prices only.
const form = (entries: Record<string, string>) => {
  const data = new FormData();
  Object.entries({ locale: "en", ...entries }).forEach(([name, value]) => data.set(name, value));
  return data;
};
async function outcome(run: Promise<unknown>) {
  const message = await run.then(() => "", (error: Error) => error.message);
  const url = new URL(message.replace("redirect:", ""), "http://admin.test");
  return { path: url.pathname, query: url.searchParams, error: url.searchParams.get("error"), done: url.searchParams.get("done") };
}

const sewing: Job = { id: 2, nameAr: "خياطة", nameEn: "Sewing", rate: 2000 };
const options: WorkOptions = {
  canPrice: true,
  workers: [
    { id: 11, name: "Worker A" },
    { id: 12, name: "Worker B" },
  ],
  jobs: [{ id: 1, nameAr: "قص", nameEn: "Cutting", rate: 500 }, sewing],
  rates: [
    { jobId: 2, workerId: 11, productId: 90, rate: 3000 },
    { jobId: 2, workerId: 11, productId: null, rate: 2500 },
    { jobId: 2, workerId: null, productId: 90, rate: 2200 },
  ],
  products: { "5": 90 },
};

beforeEach(() => {
  vi.clearAllMocks();
  guard.mockResolvedValue({ supabase: { rpc } });
  rpc.mockResolvedValue({ data: { toOrders: 2, toStock: 0 }, error: null });
});
afterEach(cleanup);

describe("which price is paid", () => {
  it("takes the most exact one", () => {
    expect(savedRate(options.rates, sewing, 11, 90)).toBe(3000);
    expect(savedRate(options.rates, sewing, 11, 91)).toBe(2500);
    expect(savedRate(options.rates, sewing, 12, 90)).toBe(2200);
    expect(savedRate(options.rates, sewing, 12, 91)).toBe(2000);
    expect(savedRate(options.rates, sewing, null, null)).toBe(2000);
  });

  it("keeps a price of zero instead of falling back", () => {
    expect(savedRate([{ jobId: 2, workerId: 11, productId: null, rate: 0 }], sewing, 11, null)).toBe(0);
  });
});

describe("reading who made it", () => {
  it("takes the chosen workers, with a typed price only when given", () => {
    expect(workFrom(form({ worker_1: "11", rate_1: "", worker_2: "12", rate_2: "٢٥٫٥", worker_3: "" }))).toEqual([
      { workerId: 11, jobId: 1 },
      { workerId: 12, jobId: 2, rate: 2550 },
    ]);
  });

  it("refuses a price that is not a number", () => {
    expect(workFrom(form({ worker_1: "11", rate_1: "free" }))).toBeNull();
  });

  it("ignores a price with nobody chosen", () => {
    expect(workFrom(form({ worker_1: "", rate_1: "40" }))).toEqual([]);
  });

  it("is sent with the pieces that were made", async () => {
    await outcome(madeAction(form({ variantId: "5", quantity: "2", worker_1: "11", worker_2: "12", rate_2: "30" })));
    expect(rpc).toHaveBeenCalledWith("workshop_made", expect.objectContaining({
      p_variant_id: 5,
      p_quantity: 2,
      p_work: [
        { workerId: 11, jobId: 1 },
        { workerId: 12, jobId: 2, rate: 3000 },
      ],
    }));
  });

  it("records nothing when a price is wrong", async () => {
    const result = await outcome(madeAction(form({ variantId: "5", quantity: "2", worker_1: "11", rate_1: "-4" })));
    expect(result.error).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("paying and correcting", () => {
  const admins = ["admin", "super_admin"];
  const everyone = ["support", "warehouse", "admin", "super_admin"];

  it.each<[string, () => Promise<unknown>, string[]]>([
    ["saving a worker", () => saveWorkerAction(form({ name: "Worker A" })), admins],
    ["saving a kind of work", () => saveJobAction(form({ nameEn: "Printing", rate: "5" })), admins],
    ["saving a price", () => saveRateAction(form({ job: "1", worker: "11", rate: "5" })), admins],
    ["paying", () => payWorkerAction(form({ worker: "11", amount: "5", account: "cash", date: "2027-02-01" })), admins],
    ["cancelling a payment", () => cancelPaymentAction(form({ id: "3" })), admins],
    ["adding a bonus", () => addEntryAction(form({ worker: "11", kind: "bonus", date: "2027-02-01", rate: "5" })), admins],
    ["changing a line", () => editWorkAction(form({ id: "3", quantity: "1", rate: "5" })), admins],
    ["filling missing prices", () => priceUnpricedAction(form({})), admins],
    ["removing a line", () => removeWorkAction(form({ id: "3" })), everyone],
    ["adding a worker to an order", () => assignWorkAction(form({ source: "sale", ref: "4", worker: "11", job: "1", quantity: "1" })), everyone],
  ])("checks the role before %s", async (_name, run, roles) => {
    await outcome(run());
    expect(guard).toHaveBeenCalledWith(roles);
  });

  it("does nothing when the person is not allowed", async () => {
    guard.mockRejectedValue(new Error("redirect:/en/account?error=access"));
    const result = await outcome(payWorkerAction(form({ worker: "11", amount: "5", account: "cash", date: "2027-02-01" })));
    expect(result.path).toBe("/en/account");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("pays in piasters and returns to the worker's page", async () => {
    const result = await outcome(
      payWorkerAction(form({ worker: "11", amount: "١٬٢٠٠", account: "vodafone_cash", date: "2027-02-01", back: "/en/admin/workshop/team/11?period=last" })),
    );
    expect(rpc).toHaveBeenCalledWith("workshop_pay", { p_worker: 11, p_amount: 120000, p_account: "vodafone_cash", p_date: "2027-02-01", p_note: "" });
    expect(result.path).toBe("/en/admin/workshop/team/11");
    expect(result.query.get("period")).toBe("last");
    expect(result.done).toBe("Payment recorded.");
  });

  it.each(["https://elsewhere.example", "//elsewhere.example/x", "/en/admin/workshop/../money", "/en/admin/workshopping"])(
    "never sends the person to %s",
    async (back) => {
      const result = await outcome(saveWorkerAction(form({ name: "Worker A", back })));
      expect(result.path).toBe("/en/admin/workshop");
    },
  );

  it("drops an old message before adding the new one", async () => {
    const result = await outcome(removeWorkAction(form({ id: "3", back: "/en/admin/workshop/log?done=Old&error=Old" })));
    expect(result.done).toBe("Removed.");
    expect(result.error).toBeNull();
  });

  it("explains a refusal from the database in plain words", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "WORK_TOO_MANY" } });
    const result = await outcome(assignWorkAction(form({ source: "order", ref: "abc", variant: "5", worker: "11", job: "1", quantity: "9" })));
    expect(result.error).toBe(workshopError("WORK_TOO_MANY", "en"));
    expect(result.error).not.toContain("WORK_TOO_MANY");
  });

  it("assigns an outside sale that names no piece", async () => {
    await outcome(assignWorkAction(form({ source: "sale", ref: "4", variant: "", worker: "11", job: "1", quantity: "2", rate: "" })));
    expect(rpc).toHaveBeenCalledWith("workshop_assign", expect.objectContaining({ p_source: "sale", p_ref: "4", p_variant_id: null, p_quantity: 2, p_rate: undefined }));
  });

  it("removes a special price when its box is emptied", async () => {
    await outcome(saveRateAction(form({ job: "1", worker: "11", product: "", rate: "" })));
    expect(rpc).toHaveBeenCalledWith("workshop_save_rate", { p_job: 1, p_rate: undefined, p_worker: 11, p_product: undefined });
  });

  it("keeps a worker active unless the edit form says otherwise", async () => {
    await outcome(saveWorkerAction(form({ name: "Worker A" })));
    expect(rpc).toHaveBeenLastCalledWith("workshop_save_worker", expect.objectContaining({ p_id: null, p_active: true }));
    await outcome(saveWorkerAction(form({ id: "11", name: "Worker A", hasActive: "1" })));
    expect(rpc).toHaveBeenLastCalledWith("workshop_save_worker", expect.objectContaining({ p_id: 11, p_active: false }));
  });

  it.each<[string, () => Promise<unknown>]>([
    ["an empty name", () => saveWorkerAction(form({ name: "  " }))],
    ["a payment that is not a number", () => payWorkerAction(form({ worker: "11", amount: "abc", account: "cash", date: "2027-02-01" }))],
    ["a payment from nowhere", () => payWorkerAction(form({ worker: "11", amount: "5", account: "wallet", date: "2027-02-01" }))],
    ["no pieces", () => editWorkAction(form({ id: "3", quantity: "0", rate: "5" }))],
  ])("refuses %s without calling the database", async (_name, run) => {
    const result = await outcome(run());
    expect(result.error).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("the who-made-it boxes", () => {
  it("shows the saved price once a worker is chosen", () => {
    render(<WorkerPicker locale="en" options={options} productId={90} />);
    const price = screen.getByLabelText("Sewing price per piece") as HTMLInputElement;
    expect(price.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Sewing"), { target: { value: "11" } });
    const chosen = screen.getByLabelText("Sewing price per piece") as HTMLInputElement;
    expect(chosen.disabled).toBe(false);
    expect(chosen.placeholder).toBe("30");
    fireEvent.change(screen.getByLabelText("Sewing"), { target: { value: "12" } });
    expect((screen.getByLabelText("Sewing price per piece") as HTMLInputElement).placeholder).toBe("22");
  });

  it("shows no prices to staff", () => {
    render(<WorkerPicker locale="ar" options={{ ...options, canPrice: false, rates: [] }} productId={90} />);
    expect(screen.getByLabelText("خياطة")).toBeTruthy();
    expect(screen.queryByText("سعر القطعة")).toBeNull();
  });

  it("limits an order to the pieces it has", () => {
    render(<AssignFields locale="en" options={options} productId={90} quantity={3} />);
    const pieces = screen.getByLabelText("How many pieces?") as HTMLInputElement;
    expect(pieces.max).toBe("3");
    expect(pieces.value).toBe("3");
  });
});

describe("what is owed", () => {
  it("says which way the money goes", () => {
    const view = render(<Balance amount={5000} locale="en" />);
    expect(view.container.textContent).toContain("Owed");
    view.rerender(<Balance amount={-5000} locale="en" />);
    expect(view.container.textContent).toContain("Paid ahead");
    view.rerender(<Balance amount={0} locale="en" />);
    expect(view.container.textContent).toBe("Settled");
  });

  it("marks the open workshop screen", () => {
    render(<WorkshopTabs locale="en" />);
    expect(screen.getByRole("link", { name: "Workers" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Queue" }).getAttribute("aria-current")).toBeNull();
  });
});

describe("the database change", () => {
  const sql = readFileSync(resolve(__dirname, "../../supabase/migrations/20270101190000_workshop_workers.sql"), "utf8");

  it("locks every new table", () => {
    for (const table of ["workshop_workers", "workshop_jobs", "workshop_rates", "workshop_work"]) {
      expect(sql).toMatch(new RegExp(`alter table public\\.${table} enable row level security`));
    }
  });

  it("guards every screen function and closes it to visitors", () => {
    const created = [...sql.matchAll(/create (?:or replace )?function public\.(\w+)\(/g)].map((match) => match[1]);
    expect(created).toContain("workshop_pay");
    for (const name of created) {
      const start = sql.search(new RegExp(`create (?:or replace )?function public\\.${name}\\(`));
      const body = sql.slice(start, sql.indexOf("$$;", start));
      expect(body, name).toMatch(/private\.(money|workshop)_guard\(\)/);
      expect(body, name).toContain("security definer set search_path = ''");
    }
  });
});
