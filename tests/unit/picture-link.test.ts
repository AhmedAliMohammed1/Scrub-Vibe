import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const row = vi.hoisted(() => ({ value: null as { storage_path: string } | null }));

vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row.value, error: null }) }) }) }),
  }),
}));

import { GET } from "../../apps/storefront/src/app/p/[id]/route";

const open = (id = "7") => GET(new Request(`https://shop.example/p/${id}`), { params: Promise.resolve({ id }) });
const stored = "https://store.example/storage/v1/object/public/product-media/d1.jpg";

describe("short picture link", () => {
  const fetched = vi.fn();

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://store.example");
    vi.stubGlobal("fetch", fetched);
    fetched.mockReset().mockResolvedValue(new Response("picture", { headers: { "Content-Type": "image/jpeg" } }));
    row.value = { storage_path: stored };
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("shows the picture under the shop's own address", async () => {
    const response = await open();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(response.headers.get("location")).toBeNull();
    expect(await response.text()).toBe("picture");
    expect(fetched.mock.calls[0][0]).toBe(stored);
  });

  it("sends on to a picture that ships with the shop", async () => {
    row.value = { storage_path: "/images/a.webp" };
    const response = await open();
    expect(response.headers.get("location")).toBe("https://shop.example/images/a.webp");
    expect(fetched).not.toHaveBeenCalled();
  });

  it("serves nothing for a bad number, an unknown or hidden picture", async () => {
    expect((await open("abc")).status).toBe(404);
    row.value = null;
    expect((await open()).status).toBe(404);
    expect(fetched).not.toHaveBeenCalled();
  });

  it("does not fetch an address outside the shop's picture store", async () => {
    for (const path of ["https://elsewhere.example/x.jpg", "//elsewhere.example/x.jpg", "not a link"]) {
      row.value = { storage_path: path };
      expect((await open()).status).toBe(404);
    }
    expect(fetched).not.toHaveBeenCalled();
  });

  it("sends on to nothing but a picture file that ships with the shop", async () => {
    const paths = [
      "/\t/elsewhere.example/x.jpg", "/\n/elsewhere.example/x.jpg", "/\r/elsewhere.example/x.jpg", "/\\elsewhere.example/x.jpg",
      "/images\t/x.jpg", "/en", "/images/payments/vodafone-cash.svg", "/api/health/live", "/images/x.jpg?next=1",
    ];
    for (const path of paths) {
      row.value = { storage_path: path };
      const response = await open();
      expect(response.status, JSON.stringify(path)).toBe(404);
      expect(response.headers.get("location")).toBeNull();
    }
    expect(fetched).not.toHaveBeenCalled();
  });

  it("refuses what is not a plain picture", async () => {
    fetched.mockResolvedValue(new Response("<svg/>", { headers: { "Content-Type": "image/svg+xml" } }));
    expect((await open()).status).toBe(404);
    fetched.mockRejectedValue(new Error("down"));
    expect((await open()).status).toBe(404);
  });
});
