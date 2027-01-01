import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDialogFocus } from "@/components/ui/use-dialog-focus";
import { formatAddressDisplay } from "@/features/addresses/types";
import { returnReasonLabel } from "@/features/commercial/return-workflow";
import { orderStatusWords, paymentWords } from "@/features/orders/status-words";
import { trackStoreEvent } from "@/lib/analytics";
import { requireRoles } from "@/server/auth/roles";
import { DiscountCodeForm } from "../../apps/admin/src/features/promotions/admin-forms";

const rpc = vi.fn<(name: string, args: unknown) => Promise<{ error: null }>>(async () => ({ error: null }));
const viewer = { locale: "ar", userId: "u1" as string | null, roles: ["customer"] };

vi.mock("@/lib/supabase/config", () => ({ hasSupabaseEnvironment: () => true }));
vi.mock("@/lib/supabase/lazy", () => ({ loadClient: () => Promise.resolve({ rpc }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: viewer.userId } }, error: null }) },
    from: () => ({ select: () => ({ eq: async () => ({ data: viewer.roles.map((role) => ({ role })), error: null }) }) }),
  }),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-scrub-vibe-locale": viewer.locale }) }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));
vi.mock("../../apps/admin/src/features/promotions/admin-actions", () => ({
  saveCampaignAction: async () => ({ status: "error", message: "Check the code" }),
  saveDiscountCodeAction: async () => ({ status: "error", message: "Check the code" }),
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  rpc.mockClear();
});

describe("store analytics", () => {
  it("does not send purchases to the database, which refuses that event", async () => {
    trackStoreEvent("purchase", { metadata: { orderNumber: "SV-TEST-9", value: 100 } });
    trackStoreEvent("page_view");
    await vi.waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_event_name: "page_view" });
  });
});

describe("turned-away visitors", () => {
  it("keeps the visitor's language", async () => {
    await expect(requireRoles(["admin"])).rejects.toThrow("redirect /ar/account?error=access");
    viewer.userId = null;
    await expect(requireRoles(["admin"])).rejects.toThrow("redirect /ar/account");
    viewer.locale = "en";
    await expect(requireRoles(["admin"])).rejects.toThrow("redirect /en/account");
  });
});

describe("words for database codes", () => {
  it("shows Arabic words instead of codes", () => {
    expect(orderStatusWords("ready_to_ship", true)).toBe("جاهز للشحن");
    expect(paymentWords("proof_submitted", true)).toBe("الإيصال قيد المراجعة");
    expect(returnReasonLabel("changed_mind", "ar")).toBe("تغيير الرأي");
    expect(returnReasonLabel("size", "en")).toBe("Size");
  });
});

function sources(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return sources(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

describe("input patterns", () => {
  it("are all valid in the mode browsers use, so they are actually checked", () => {
    const patterns = ["apps/admin/src", "apps/storefront/src", "packages/shared/src"]
      .flatMap((folder) => sources(resolve(__dirname, "../..", folder)))
      .flatMap((file) => [...readFileSync(file, "utf8").matchAll(/\spattern="([^"]+)"/g)].map((m) => m[1]));
    expect(patterns.length).toBeGreaterThan(3);
    for (const pattern of patterns) expect(() => new RegExp(pattern, "v"), pattern).not.toThrow();
  });
});

describe("discount code form", () => {
  it("keeps what was typed when the code is refused", async () => {
    render(<DiscountCodeForm locale="en" campaigns={[]} />);
    const code = document.querySelector<HTMLInputElement>('input[name="code"]')!;
    fireEvent.change(code, { target: { value: "WELCOME10" } });
    fireEvent.submit(code.closest("form")!);
    await screen.findByText("Check the code");
    expect(code).toHaveValue("WELCOME10");
  });
});

function Dialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, true, onClose);
  return (
    <div ref={ref} role="dialog">
      <button type="button">First</button>
      <button type="button">Last</button>
    </div>
  );
}

describe("dialog keyboard use", () => {
  it("closes on Escape and keeps Tab inside", () => {
    const onClose = vi.fn();
    render(<Dialog onClose={onClose} />);
    expect(screen.getByText("First")).toHaveFocus();
    screen.getByText("Last").focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(screen.getByText("First")).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("a saved address in Arabic", () => {
  it("shows the city in Arabic and leaves a typed city as written", () => {
    const address = { streetAddress: "شارع 5", building: null, floor: null, apartment: null, city: "Nasr City", landmark: null };
    const cities = [{ nameEn: "Nasr City", nameAr: "مدينة نصر" }];
    expect(formatAddressDisplay(address, "القاهرة", "ar", cities)).toBe("شارع 5، مدينة نصر، القاهرة");
    expect(formatAddressDisplay(address, "Cairo", "en", cities)).toBe("شارع 5, Nasr City, Cairo");
    expect(formatAddressDisplay({ ...address, city: "عزبة النخل" }, "القاهرة", "ar", cities)).toContain("عزبة النخل");
  });
});
