import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const guard = vi.hoisted(() => vi.fn());
vi.mock("@/server/auth/roles", () => ({ requireRoles: guard }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`redirect:${url}`); },
  usePathname: () => "/en/admin/workshop/log",
}));
vi.mock("@/features/money/data", () => ({
  requireMoneyAccess: guard,
  unwrap: ({ data, error }: { data: unknown; error: unknown }) => { if (error) throw new Error("RPC refused"); return data; },
}));

import { AddEntry } from "../../apps/admin/src/features/workers/add-entry";
import { addEntryAction, assignWorkAction, editWorkAction, payWorkerAction, saveJobAction } from "../../apps/admin/src/features/workers/actions";
import { AssignFields, WorkerPicker } from "../../apps/admin/src/features/workers/picker";
import { WorkList } from "../../apps/admin/src/features/workers/ui";
import { workFrom } from "../../apps/admin/src/features/workers/rates";
import type { WorkOptions, WorkRow } from "../../apps/admin/src/features/workers/types";
import { GET } from "../../apps/admin/src/app/api/admin/money/export/route";
import type { NextRequest } from "next/server";

const options: WorkOptions = {
  canPrice: true, workers: [{ id: 21, name: "Fictional Worker" }],
  jobs: [{ id: 7, nameAr: "Cut", nameEn: "Cut", rate: 1234 }], rates: [], products: {},
};
const form = (data: Record<string, string>) => {
  const result = new FormData();
  for (const [key, value] of Object.entries({ locale: "en", ...data })) result.set(key, value);
  return result;
};
async function result(run: Promise<unknown>) {
  try { await run; throw new Error("Action did not redirect"); }
  catch (error) {
    expect((error as Error).message).toMatch(/^redirect:/);
    return new URL((error as Error).message.slice(9), "http://test.local");
  }
}
const set = (data: FormData, fields: Record<string, string>) => {
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
beforeEach(() => {
  vi.clearAllMocks(); guard.mockResolvedValue({ supabase: { rpc } });
  rpc.mockResolvedValue({ data: 1, error: null });
});
afterEach(cleanup);

describe("Codex real rendered form contracts", () => {
  it.each(["bonus", "deduction"])("serializes the rendered %s form into the RPC with piasters", async (kind) => {
    const view = render(<AddEntry locale="en" back="/en/admin/workshop/log" today="2027-01-01" workerId={21} jobs={options.jobs} />);
    const data = set(new FormData(view.container.querySelectorAll("form")[0]), { kind, rate: "12.34" });
    const outcome = await result(addEntryAction(data));
    expect(outcome.searchParams.has("done")).toBe(true);
    expect(rpc).toHaveBeenCalledWith("workshop_add_entry", expect.objectContaining({ p_worker: 21, p_kind: kind, p_rate: 1234, p_quantity: 1, p_done_on: "2027-01-01" }));
  });
  it("serializes the stock-work form with blank price and absent optional variant", async () => {
    const view = render(<AddEntry locale="en" back="/en/admin/workshop/log" today="2027-01-01" workerId={21} jobs={options.jobs} />);
    await result(addEntryAction(new FormData(view.container.querySelectorAll("form")[1])));
    expect(rpc).toHaveBeenCalledWith("workshop_add_entry", expect.objectContaining({ p_worker: 21, p_job: 7, p_quantity: 1, p_rate: undefined, p_variant_id: undefined, p_kind: "piece" }));
  });
  it("serializes the assignment fields using the names read by assignWorkAction", async () => {
    const view = render(<form><AssignFields locale="en" options={options} productId={null} quantity={2} /></form>);
    fireEvent.change(screen.getByLabelText("Worker"), { target: { value: "21" } });
    fireEvent.change(screen.getByLabelText("Price per piece"), { target: { value: "0.01" } });
    await result(assignWorkAction(set(new FormData(view.container.querySelector("form")!), { source: "sale", ref: "9", variant: "" })));
    expect(rpc).toHaveBeenCalledWith("workshop_assign", expect.objectContaining({ p_worker: 21, p_job: 7, p_quantity: 2, p_variant_id: null, p_rate: 1 }));
  });
  it("serializes correction fields without losing a piaster", async () => {
    const row: WorkRow = { id: 3, kind: "piece", workerId: 21, worker: "Fictional Worker", jobAr: null, jobEn: "Cut", labelAr: null, labelEn: null, quantity: 2, rate: 1234, amount: 2468, doneOn: "2027-01-01", note: null, number: null, source: null, ref: null };
    const view = render(<WorkList rows={[row]} locale="en" back="/en/admin/workshop/log" showWorker />);
    await result(editWorkAction(new FormData(view.container.querySelector("form")!)));
    expect(rpc).toHaveBeenCalledWith("workshop_edit_work", { p_id: 3, p_quantity: 2, p_rate: 1234 });
  });
  it("drops an override when the chosen worker changes", () => {
    const view = render(<form><WorkerPicker locale="en" options={{ ...options, workers: [...options.workers, { id: 22, name: "Fictional Second" }] }} productId={null} /></form>);
    fireEvent.change(screen.getByLabelText("Cut"), { target: { value: "21" } });
    fireEvent.change(screen.getByLabelText("Cut price per piece"), { target: { value: "99" } });
    fireEvent.change(screen.getByLabelText("Cut"), { target: { value: "22" } });
    expect(workFrom(new FormData(view.container.querySelector("form")!))).toEqual([{ workerId: 22, jobId: 7 }]);
  });
  it("renders empty jobs workers and work rows without crashing", () => {
    render(<><WorkerPicker locale="en" options={{ ...options, jobs: [], workers: [] }} productId={null} /><AssignFields locale="en" options={{ ...options, jobs: [], workers: [] }} productId={null} quantity={1} /><WorkList rows={[]} locale="en" back="/en/admin/workshop/log" showWorker /></>);
    expect(screen.getByText("No work is recorded here.")).toBeTruthy();
  });
  it("staff form serializes no price field", () => {
    const view=render(<form><AssignFields locale="en" options={{ ...options, canPrice: false }} productId={null} quantity={2} /></form>);
    expect(new FormData(view.container.querySelector("form")!).has("rate")).toBe(false);
  });
});

describe("Codex action boundaries", () => {
  it("preserves explicit zero rather than falling back to the saved rate", async () => {
    await result(assignWorkAction(form({ source: "sale", ref: "9", worker: "21", job: "7", quantity: "1", rate: "0" })));
    expect(rpc).toHaveBeenCalledWith("workshop_assign", expect.objectContaining({ p_rate: 0 }));
  });
  it("sends job checkbox deactivation with the expected field", async () => {
    await result(saveJobAction(form({ id: "7", nameEn: "Cut", rate: "12.34", hasActive: "1" })));
    expect(rpc).toHaveBeenCalledWith("workshop_save_job", expect.objectContaining({ p_id: 7, p_active: false, p_rate: 1234 }));
  });
  it("stops a denied payment before issuing any RPC", async () => {
    guard.mockRejectedValue(new Error("Access denied"));
    await expect(payWorkerAction(form({ worker: "21", amount: "12.34", date: "2027-01-01", account: "cash" }))).rejects.toThrow("Access denied");
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each(["100000000.01", "-0.01", "1.001", "Infinity"])("rejects invalid payment %s before an RPC", async (amount) => {
    const outcome=await result(payWorkerAction(form({ worker: "21", amount, date: "2027-01-01", account: "cash" })));
    expect(outcome.searchParams.has("error")).toBe(true); expect(rpc).not.toHaveBeenCalled();
  });
});

describe("Codex workers CSV", () => {
  const request = (query = "") => ({ nextUrl: new URL(`http://test.local/api/admin/money/export?type=workers&from=2026-01-01&to=2027-01-01&locale=en${query}`) }) as NextRequest;
  it("exports piasters as pounds, signs deductions correctly, escapes formulas and filters by worker", async () => {
    rpc.mockResolvedValue({ data: { total: 1, rows: [{ doneOn: "2027-01-01", worker: "=FICTIONAL()", kind: "deduction", jobEn: null, labelEn: null, number: null, quantity: 1, rate: 1234, amount: -1234, note: 'Made-up "note"' }] }, error: null });
    const response=await GET(request("&worker=21")); const csv=await response.text();
    expect(csv).toContain('"-12.34"'); expect(csv).toContain("'=FICTIONAL()"); expect(csv).toContain('"Made-up ""note"""');
    expect(rpc).toHaveBeenCalledWith("workshop_log", expect.objectContaining({ p_worker: 21, p_offset: 0 }));
  });
  it("exports an empty log as a header and stops fetching", async () => {
    rpc.mockResolvedValue({ data: { total: 0, rows: [] }, error: null });
    const response=await GET(request()); expect(await response.text()).toContain('"Worker"'); expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("stops on an empty page even if a stale total says more exist", async () => {
    rpc.mockResolvedValue({ data: { total: 9000, rows: [] }, error: null });
    await GET(request()); expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("requires money access before reading worker records", async () => {
    guard.mockRejectedValue(new Error("Access denied"));
    await expect(GET(request())).rejects.toThrow("Access denied"); expect(rpc).not.toHaveBeenCalled();
  });
  it("does not return a successful partial export on a worker RPC error", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "FORBIDDEN" } });
    await expect(GET(request())).rejects.toThrow("RPC refused");
  });
  it("does not export zero worker pay when the sales summaries RPC fails", async () => {
    rpc.mockImplementation(async (name: string) => name === "money_sales_list"
      ? { data: { total: 1, rows: [{ source: "sale", id: "9", sold_on: "2027-01-01", delivered_on: "2027-01-01", channel: "other", status: "delivered", pieces: 2, price_minor: 20000, shipping_charged_minor: 0, cost_minor: 4000, courier_fee_minor: 0, return_fee_minor: 0, refunded_minor: 0, profit: 13532, items: [] }] }, error: null }
      : { data: null, error: { message: "Summary unavailable" } });
    const req = { nextUrl: new URL("http://test.local/api/admin/money/export?type=sales&from=2026-01-01&to=2027-01-01&locale=en") } as NextRequest;
    // Either an error response or a thrown load error is acceptable; a 200 CSV is not.
    let response: Response;
    try { response = await GET(req); } catch { return; }
    expect(response.ok, await response.text()).toBe(false);
  });
});
