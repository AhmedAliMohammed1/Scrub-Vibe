"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { Product } from "@/features/catalog/types";
import { defaultSleeve, isSleeve, withSleeve } from "@/features/catalog/sleeves";
import type { CartLine } from "@/features/cart/types";
import {
  clearCartAction,
  removeCartItemAction,
  syncCartAndWishlistAction,
  toggleWishlistItemAction,
  updateCartItemQuantityAction,
} from "@/features/cart/actions";
import { trackStoreEvent } from "@/lib/analytics";
import { loadClient } from "@/lib/supabase/lazy";
import { hasSupabaseEnvironment } from "@/lib/supabase/config";

export type { CartLine };

type ProductSelection = { colourCode?: string; size?: string; sleeve?: string };
export type BuyPick = { product: Product; selection?: ProductSelection };
const BUY_NOW_KEY = "scrub-vibe-buy-now";
type CartMutationResult = { success: boolean; error?: string };
type StoredShop = {
  version?: number;
  cartItems?: CartLine[];
  wishlist?: string[];
};

export type ShopState = {
  cart: number;
  cartItems: CartLine[];
  wishlist: string[];
  addToCart: (product: Product, selection?: ProductSelection) => void;
  updateQuantity: (key: string, delta: number) => void;
  removeCartItem: (key: string) => void;
  clearCart: () => void;
  /** What "Buy now" picked. It is paid on its own and never changes the bag. */
  buyNowLines: CartLine[];
  /** False when a pick cannot be bought, so the link should not be followed. */
  startBuyNow: (picks: BuyPick[]) => boolean;
  clearBuyNow: () => void;
  addBuyNowToBag: () => void;
  toggleWishlist: (id: string) => void;
};

const ShopContext = createContext<ShopState | null>(null);

function storedShop(): { cartItems: CartLine[]; wishlist: string[] } {
  if (typeof window === "undefined") return { cartItems: [], wishlist: [] };
  try {
    const value = JSON.parse(
      window.localStorage.getItem("scrub-vibe-shop") ?? "{}",
    ) as StoredShop;
    return {
      cartItems: Array.isArray(value.cartItems) ? value.cartItems : [],
      wishlist: Array.isArray(value.wishlist) ? value.wishlist : [],
    };
  } catch {
    return { cartItems: [], wishlist: [] };
  }
}

/** One piece as a bag line, or null when that choice cannot be bought. */
function lineFor(item: Product, selection: ProductSelection = {}): CartLine | null {
  // A length that was asked for and is not sold stops the line; nothing asked takes the default.
  if (selection.sleeve && item.sleeves && !item.sleeves.includes(selection.sleeve as never)) return null;
  const sleeve = item.sleeves ? (isSleeve(selection.sleeve) ? selection.sleeve : defaultSleeve(item)) : undefined;
  const product = withSleeve(item, sleeve);
  const colour =
    product.colors.find(
      (item) => item.code === selection.colourCode && item.inStock,
    ) ?? product.colors.find((item) => item.inStock);
  const size = colour?.sizes.includes(selection.size ?? "")
    ? selection.size!
    : colour?.sizes[0];
  if (!colour || !size) return null;
  const variantId = colour.variants[size];
  if (!variantId) return null;
  return {
    key: [product.id, colour.code, size, sleeve].filter(Boolean).join(":"),
    productId: product.id,
    variantId,
    slug: product.slug,
    title: product.title,
    image: product.image,
    price: product.price,
    codDeposit: product.codDeposit,
    colourCode: colour.code,
    colourName: colour.name,
    swatch: colour.swatch,
    size,
    sleeve,
    quantity: 1,
  };
}

// This tab only, so a reload of the checkout keeps the piece.
function storedBuyNow(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.sessionStorage.getItem(BUY_NOW_KEY) ?? "[]");
    return Array.isArray(value)
      ? (value as CartLine[]).filter((line) => typeof line?.variantId === "string")
      : [];
  } catch {
    return [];
  }
}

function saveBuyNow(lines: CartLine[]) {
  try {
    if (lines.length) window.sessionStorage.setItem(BUY_NOW_KEY, JSON.stringify(lines));
    else window.sessionStorage.removeItem(BUY_NOW_KEY);
  } catch {
    // The choice still lives in memory for this visit.
  }
}

export function ShopProvider({ children }: { children: React.ReactNode }) {
  const [initial] = useState(storedShop);
  const [cartItems, setCartItems] = useState<CartLine[]>(initial.cartItems);
  const [wishlist, setWishlist] = useState<string[]>(initial.wishlist);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [buyNowLines, setBuyNowLines] = useState<CartLine[]>(storedBuyNow);

  const cartItemsRef = useRef(cartItems);
  const wishlistRef = useRef(wishlist);
  const lastSyncedUserIdRef = useRef<string | null>(null);
  const isSyncingRef = useRef<boolean>(false);
  // Goes up on sign-out so a slow sync cannot bring that account's bag back.
  const authGenerationRef = useRef(0);
  const signedInUserRef = useRef<string | null>(null);
  const cartMutationQueueRef = useRef<Promise<void>>(Promise.resolve());

  const queueCartMutation = useCallback(
    (label: string, mutation: () => Promise<CartMutationResult>) => {
      const queued = cartMutationQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          const result = await mutation();
          if (!result.success) {
            throw new Error(result.error ?? "unknown_cart_mutation_error");
          }
        });

      // Keep writes ordered so a slower, older request cannot overwrite the
      // customer's latest quantity. Catch here to keep the next write usable.
      cartMutationQueueRef.current = queued.catch((error) => {
        console.error(`[cart/${label}] Background save failed`, error);
      });
    },
    [],
  );

  useEffect(() => {
    cartItemsRef.current = cartItems;
  }, [cartItems]);

  useEffect(() => {
    wishlistRef.current = wishlist;
  }, [wishlist]);

  const hydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

  // Sync to local storage for guest / fallback support
  useEffect(() => {
    try {
      window.localStorage.setItem(
        "scrub-vibe-shop",
        JSON.stringify({ version: 2, cartItems, wishlist }),
      );
    } catch {
      // LocalStorage unavailable (e.g. private mode quota)
    }
  }, [cartItems, wishlist]);

  // Handle Supabase Auth & Synchronization
  useEffect(() => {
    if (!hasSupabaseEnvironment()) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    const doSync = async (userId: string, isInitialMerge: boolean) => {
      if (isSyncingRef.current) return;
      isSyncingRef.current = true;
      const generation = authGenerationRef.current;
      try {
        // Only ingest local cart lines on initial transition from guest -> authenticated
        const localCart = isInitialMerge
          ? cartItemsRef.current.map((item) => ({
              variantId: item.variantId,
              quantity: item.quantity,
            }))
          : [];
        const localWishlist = isInitialMerge ? wishlistRef.current : [];

        const res = await syncCartAndWishlistAction(localCart, localWishlist);
        if (res && active && generation === authGenerationRef.current) {
          lastSyncedUserIdRef.current = userId;
          cartItemsRef.current = res.cart;
          wishlistRef.current = res.wishlist;
          setCartItems(res.cart);
          setWishlist(res.wishlist);
        }
      } catch (err) {
        console.error("[cart/sync] Synchronization failed", err);
      } finally {
        isSyncingRef.current = false;
        // Someone signed back in while this was running: their sync was skipped, so run it now.
        const waiting = signedInUserRef.current;
        if (active && waiting && generation !== authGenerationRef.current) {
          void doSync(waiting, true);
        }
      }
    };

    const handleAuthUser = (userId: string) => {
      signedInUserRef.current = userId;
      setIsAuthenticated(true);
      const isNewUser = lastSyncedUserIdRef.current !== userId;
      if (isNewUser) {
        doSync(userId, true);
      }
    };

    void loadClient().then((supabase) => {
    if (!active) return;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (session?.user) {
        handleAuthUser(session.user.id);
      } else {
        setIsAuthenticated(false);
        lastSyncedUserIdRef.current = null;
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (
        (event === "SIGNED_IN" || event === "INITIAL_SESSION") &&
        session?.user
      ) {
        handleAuthUser(session.user.id);
      } else if (event === "SIGNED_OUT") {
        authGenerationRef.current += 1;
        signedInUserRef.current = null;
        setIsAuthenticated(false);
        lastSyncedUserIdRef.current = null;
        cartItemsRef.current = [];
        wishlistRef.current = [];
        setCartItems([]);
        setWishlist([]);
        setBuyNowLines([]);
        saveBuyNow([]);
        try {
          window.localStorage.removeItem("scrub-vibe-shop");
        } catch {
          // ignore
        }
      }
    });

    unsubscribe = () => subscription.unsubscribe();
    }).catch((err) => console.error("[cart/sync] Could not start", err));

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const addLine = useCallback(
    (line: CartLine) => {
      let nextQuantity = 1;
      const currentLines = cartItemsRef.current;
      const existing = currentLines.find((item) => item.variantId === line.variantId);
      let nextLines: CartLine[];

      if (existing) {
        nextQuantity = Math.min(10, existing.quantity + 1);
        nextLines = currentLines.map((item) =>
          item.key === existing.key
            ? {
                ...item,
                quantity: nextQuantity,
                price: line.price,
                codDeposit: line.codDeposit,
                title: line.title,
                image: line.image,
              }
            : item,
        );
      } else {
        nextLines = [...currentLines, line];
      }

      cartItemsRef.current = nextLines;
      setCartItems(nextLines);

      if (isAuthenticated) {
        queueCartMutation("add", () =>
          updateCartItemQuantityAction(line.variantId, nextQuantity),
        );
      }

      trackStoreEvent("add_to_cart", {
        productId: line.productId,
        metadata: { colour: line.colourCode, size: line.size, value: line.price, name: line.title.en },
      });
    },
    [isAuthenticated, queueCartMutation],
  );

  const addToCart = useCallback(
    (product: Product, selection: ProductSelection = {}) => {
      const line = lineFor(product, selection);
      if (line) addLine(line);
    },
    [addLine],
  );

  const startBuyNow = useCallback((picks: BuyPick[]) => {
    const lines: CartLine[] = [];
    for (const { product, selection } of picks) {
      const line = lineFor(product, selection);
      if (!line) return false;
      lines.push(line);
    }
    if (!lines.length) return false;
    setBuyNowLines(lines);
    saveBuyNow(lines);
    const only = lines.length === 1 ? lines[0] : null;
    trackStoreEvent("begin_checkout", {
      productId: only?.productId,
      metadata: {
        buy_now: true,
        value: lines.reduce((sum, line) => sum + line.price, 0),
        colour: only?.colourCode,
        size: only?.size,
        name: only?.title.en,
        productIds: lines.map((line) => line.productId),
        cart_lines: lines.length,
      },
    });
    return true;
  }, []);

  const clearBuyNow = useCallback(() => {
    setBuyNowLines([]);
    saveBuyNow([]);
  }, []);

  const addBuyNowToBag = useCallback(() => {
    buyNowLines.forEach(addLine);
  }, [addLine, buyNowLines]);

  const updateQuantity = useCallback(
    (key: string, delta: number) => {
      const target = cartItemsRef.current.find((line) => line.key === key);
      if (!target) return;

      const finalQty = Math.min(10, target.quantity + delta);
      const nextLines =
        finalQty <= 0
          ? cartItemsRef.current.filter((line) => line.key !== key)
          : cartItemsRef.current.map((line) =>
              line.key === key ? { ...line, quantity: finalQty } : line,
            );
      cartItemsRef.current = nextLines;
      setCartItems(nextLines);

      if (isAuthenticated) {
        if (finalQty <= 0) {
          queueCartMutation("remove", () =>
            removeCartItemAction(target.variantId),
          );
        } else {
          queueCartMutation("update", () =>
            updateCartItemQuantityAction(target.variantId, finalQty),
          );
        }
      }
    },
    [isAuthenticated, queueCartMutation],
  );

  const removeCartItem = useCallback(
    (key: string) => {
      const found = cartItemsRef.current.find((line) => line.key === key);
      if (!found) return;
      const nextLines = cartItemsRef.current.filter((line) => line.key !== key);
      cartItemsRef.current = nextLines;
      setCartItems(nextLines);

      if (isAuthenticated) {
        queueCartMutation("remove", () =>
          removeCartItemAction(found.variantId),
        );
      }
    },
    [isAuthenticated, queueCartMutation],
  );

  const clearCart = useCallback(() => {
    cartItemsRef.current = [];
    setCartItems([]);
    if (isAuthenticated) {
      queueCartMutation("clear", clearCartAction);
    }
  }, [isAuthenticated, queueCartMutation]);

  const toggleWishlist = useCallback(
    (id: string) => {
      setWishlist((ids) => {
        const removing = ids.includes(id);
        if (!removing) trackStoreEvent("wishlist_add", { productId: id });
        return removing ? ids.filter((item) => item !== id) : [...ids, id];
      });

      if (isAuthenticated) {
        toggleWishlistItemAction(id).catch((err) =>
          console.error("[wishlist/toggle] Background toggle failed", err),
        );
      }
    },
    [isAuthenticated],
  );

  const cart = cartItems.reduce((total, line) => total + line.quantity, 0);

  const value = useMemo<ShopState>(
    () => ({
      cart: hydrated ? cart : 0,
      cartItems: hydrated ? cartItems : [],
      wishlist: hydrated ? wishlist : [],
      addToCart,
      updateQuantity,
      removeCartItem,
      clearCart,
      buyNowLines: hydrated ? buyNowLines : [],
      startBuyNow,
      clearBuyNow,
      addBuyNowToBag,
      toggleWishlist,
    }),
    [
      addBuyNowToBag,
      addToCart,
      buyNowLines,
      clearBuyNow,
      startBuyNow,
      cart,
      cartItems,
      clearCart,
      hydrated,
      removeCartItem,
      toggleWishlist,
      updateQuantity,
      wishlist,
    ],
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  const value = useContext(ShopContext);
  if (!value) throw new Error("useShop must be used inside ShopProvider");
  return value;
}
