import { describe, expect, it, vi } from "vitest";

const redirect = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ redirect }));

import StorePage from "../../apps/storefront/src/app/page";
import AdminPage from "../../apps/admin/src/app/page";

describe("default language", () => {
  it("opens the store in Arabic", () => {
    StorePage();
    expect(redirect).toHaveBeenLastCalledWith("/ar");
  });
  it("opens the staff app in Arabic", () => {
    AdminPage();
    expect(redirect).toHaveBeenLastCalledWith("/ar/admin");
  });
});
