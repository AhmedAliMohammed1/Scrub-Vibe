import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const guard = vi.hoisted(() => vi.fn());
vi.mock("@/server/auth/roles", () => ({ requireRoles: guard }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
  usePathname: () => "/en/admin/workshop/prices",
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/revalidate-storefront", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/money/data", () => ({
  requireMoneyAccess: async () => ({ supabase: { rpc } }),
  unwrap: ({ data }: { data: unknown }) => data,
}));

import PiecePricesPage from "../../apps/admin/src/app/[locale]/admin/workshop/prices/page";
import { deleteJobAction } from "../../apps/admin/src/features/workers/actions";

// Made-up kinds of work only.
const job = (id: number, name: string, used?: boolean) => ({ id, nameAr: name, nameEn: name, rate: 0, active: true, used });
const show = async (jobs: ReturnType<typeof job>[], rates: object[] = []) => {
  rpc.mockResolvedValue({ data: { jobs, workers: [], products: [], rates }, error: null });
  render(await PiecePricesPage({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({}) }));
};
async function outcome(id: string) {
  const data = new FormData();
  data.set("locale", "en");
  data.set("back", "/en/admin/workshop/prices");
  data.set("id", id);
  const message = await deleteJobAction(data).then(() => "", (error: Error) => error.message);
  return new URL(message.replace("redirect:", ""), "http://admin.test").searchParams;
}

beforeEach(() => {
  vi.clearAllMocks();
  guard.mockResolvedValue({ supabase: { rpc }, userId: "test", roles: ["admin"] });
  rpc.mockResolvedValue({ data: null, error: null });
});
afterEach(cleanup);

describe("deleting a kind of work", () => {
  it("offers delete only where nothing is recorded", async () => {
    await show([job(1, "Unused work", false), job(2, "Recorded work", true)]);
    expect(screen.getByText(/Delete .*Unused work/)).toBeTruthy();
    expect(screen.queryByText(/Delete .*Recorded work/)).toBeNull();
    expect(screen.getByText(/it cannot be deleted/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Yes, delete it" })).toBeTruthy();
  });

  it("says that special prices go too", async () => {
    await show([job(1, "Unused work", false)], [{ id: 9, jobId: 1, workerId: 3, worker: "Worker One", productId: null, rate: 500 }]);
    expect(screen.getByRole("button", { name: "Yes, delete it and its special prices" })).toBeTruthy();
  });

  it("offers nothing until the database change is applied", async () => {
    await show([job(1, "Old database work")]);
    expect(screen.queryByText(/Delete /)).toBeNull();
    expect(screen.queryByText(/it cannot be deleted/)).toBeNull();
  });

  it("asks the database to delete that one", async () => {
    const result = await outcome("4");
    expect(rpc).toHaveBeenCalledWith("workshop_delete_job", { p_id: 4 });
    expect(result.get("done")).toBe("Deleted.");
  });

  it("explains a refusal", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "JOB_IN_USE" } });
    expect((await outcome("4")).get("error")).toBe("Work is recorded on it, so it can only be switched off.");
  });

  it("refuses a bad id without calling the database", async () => {
    expect((await outcome("abc")).get("error")).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });
});
