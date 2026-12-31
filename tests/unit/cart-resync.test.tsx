import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShopProvider, useShop } from "@/components/store/cart-provider";

type Listener = (event: string, session: { user: { id: string } } | null) => void;
const auth = vi.hoisted(() => ({ listener: null as Listener | null }));
const sync = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/config", () => ({ hasSupabaseEnvironment: () => true }));
vi.mock("@/lib/supabase/lazy", () => ({
  loadClient: async () => ({
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: (listener: Listener) => {
        auth.listener = listener;
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
    },
  }),
}));
vi.mock("@/lib/analytics", () => ({ trackStoreEvent: () => undefined }));
vi.mock("@/features/cart/actions", () => ({
  syncCartAndWishlistAction: sync,
  clearCartAction: vi.fn(),
  removeCartItemAction: vi.fn(),
  toggleWishlistItemAction: vi.fn(),
  updateCartItemQuantityAction: vi.fn(),
}));

function Saved() {
  return <p>saved {useShop().wishlist.length}</p>;
}

afterEach(cleanup);

describe("cart sync across a quick sign-out and sign-in", () => {
  it("syncs again when the first answer arrives after the account signed back in", async () => {
    let finishFirst: (value: unknown) => void = () => undefined;
    sync
      .mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValue({ cart: [], wishlist: ["1", "2"] });
    render(
      <ShopProvider>
        <Saved />
      </ShopProvider>,
    );
    await waitFor(() => expect(auth.listener).not.toBeNull());

    act(() => auth.listener!("SIGNED_IN", { user: { id: "a" } }));
    act(() => auth.listener!("SIGNED_OUT", null));
    act(() => auth.listener!("SIGNED_IN", { user: { id: "a" } }));
    await act(async () => finishFirst({ cart: [], wishlist: ["stale"] }));

    await waitFor(() => expect(screen.getByText("saved 2")).toBeTruthy());
    expect(sync).toHaveBeenCalledTimes(2);
  });
});
