"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useOptionalAuth } from "@/components/auth/AuthProvider";
import { formatUserSessionId } from "@/lib/auth/session-shared";
import type { CartSummary, OrderView } from "@/types/commerce";

const SESSION_STORAGE_KEY = "twiggy_genie_cart_session_v1";

function createClientSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `web_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  return `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `ord_${crypto.randomUUID()}`;
  }
  return `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

const EMPTY_CART: CartSummary = {
  id: null,
  sessionId: "default",
  items: [],
  itemCount: 0,
  uniqueItemCount: 0,
  subtotal: 0,
  deliveryFee: 0,
  total: 0,
  currency: "INR",
  hasUnavailableItems: false,
};

export interface PlaceOrderPayload {
  customerName?: string;
  deliveryAddress?: string;
  notes?: string;
}

export interface AddToCartOptions {
  replaceCart?: boolean;
  dishName?: string;
}

export interface CartConflictPrompt {
  dishId: string;
  quantity: number;
  dishName?: string;
  message: string;
}

interface CartContextValue {
  sessionId: string;
  cart: CartSummary;
  loadingCart: boolean;
  mutatingDishId: string | null;
  submittingOrder: boolean;
  cartError: string | null;
  cartNotice: string | null;
  pendingConflict: CartConflictPrompt | null;
  lastOrder: OrderView | null;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  rotateSession: () => string;
  addToCart: (
    dishId: string,
    quantity?: number,
    options?: AddToCartOptions
  ) => Promise<boolean>;
  resolveConflictAndAdd: () => Promise<boolean>;
  dismissConflict: () => void;
  updateQuantity: (
    dishId: string,
    quantity: number,
    dishName?: string
  ) => Promise<boolean>;
  removeItem: (dishId: string, dishName?: string) => Promise<boolean>;
  clearCart: () => Promise<boolean>;
  placeOrder: (payload: PlaceOrderPayload) => Promise<OrderView | null>;
  refreshOrderStatus: (orderId: string) => Promise<OrderView | null>;
  syncCart: (nextCart: CartSummary) => void;
  syncOrder: (order: OrderView) => void;
  dismissLastOrder: () => void;
  clearCartError: () => void;
  clearCartNotice: () => void;
  getDishQuantity: (dishId: string) => number;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, loadingAuth } = useOptionalAuth();
  const [sessionId, setSessionId] = useState<string>("");
  const [cart, setCart] = useState<CartSummary>(EMPTY_CART);
  const [loadingCart, setLoadingCart] = useState<boolean>(true);
  const [mutatingDishId, setMutatingDishId] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState<boolean>(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] =
    useState<CartConflictPrompt | null>(null);
  const [lastOrder, setLastOrder] = useState<OrderView | null>(null);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [checkoutIdempotencyKey, setCheckoutIdempotencyKey] = useState<string>("");

  const redirectToLogin = useCallback(() => {
    const nextPath =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/restaurants";
    const safeNext =
      nextPath.startsWith("/login") || nextPath.startsWith("/signup")
        ? "/restaurants"
        : nextPath;
    router.push(`/login?next=${encodeURIComponent(safeNext)}`);
  }, [router]);

  useEffect(() => {
    if (loadingAuth) {
      return;
    }

    let cancelled = false;

    async function loadSessionCart() {
      let resolved: string;
      if (user) {
        resolved = formatUserSessionId(user.id);
      } else {
        const stored = window.localStorage.getItem(SESSION_STORAGE_KEY);
        if (stored && !stored.startsWith("usr_")) {
          resolved = stored;
        } else {
          resolved = createClientSessionId();
          window.localStorage.setItem(SESSION_STORAGE_KEY, resolved);
        }
      }

      if (!user) {
        setSessionId(resolved);
        setCart({ ...EMPTY_CART, sessionId: resolved });
        setCartError(null);
        setPendingConflict(null);
        setCheckoutIdempotencyKey(createIdempotencyKey());
        setLoadingCart(false);
        return;
      }

      setLoadingCart(true);
      try {
        const response = await fetch(
          `/api/cart?sessionId=${encodeURIComponent(resolved)}`,
          { cache: "no-store" }
        );
        const data = (await response.json()) as {
          cart?: CartSummary;
          error?: string;
        };
        if (cancelled) return;
        setSessionId(resolved);
        setCheckoutIdempotencyKey(createIdempotencyKey());
        if (response.ok && data.cart) {
          setCart(data.cart);
          setCartError(null);
        } else if (response.status === 401) {
          setCart({ ...EMPTY_CART, sessionId: resolved });
          setCartError(null);
        } else if (data.error) {
          setCartError(data.error);
        }
      } catch {
        if (!cancelled) {
          setSessionId(resolved);
          setCartError("Unable to load cart right now.");
        }
      } finally {
        if (!cancelled) {
          setLoadingCart(false);
        }
      }
    }

    void loadSessionCart();
    return () => {
      cancelled = true;
    };
  }, [loadingAuth, user]);

  const activeSessionId = sessionId || (user ? formatUserSessionId(user.id) : "");

  const addToCart = useCallback(
    async (
      dishId: string,
      quantity = 1,
      options?: AddToCartOptions
    ): Promise<boolean> => {
      if (!user) {
        setCartError("Please log in to add dishes to your cart.");
        redirectToLogin();
        return false;
      }
      if (!activeSessionId) return false;

      setMutatingDishId(dishId);
      setCartError(null);
      setCartNotice(null);
      setPendingConflict(null);

      try {
        const response = await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dishId,
            quantity,
            replaceCart: Boolean(options?.replaceCart),
            sessionId: activeSessionId,
          }),
        });
        const data = (await response.json()) as {
          cart?: CartSummary;
          error?: string;
          code?: string;
        };

        if (response.status === 401) {
          setCartError(data.error ?? "Please log in to manage your cart.");
          redirectToLogin();
          return false;
        }

        if (
          response.status === 409 &&
          data.code === "MULTIPLE_RESTAURANTS_NOT_ALLOWED"
        ) {
          const conflictMsg =
            data.error ??
            "Your cart currently has items from another restaurant.";
          setPendingConflict({
            dishId,
            quantity,
            dishName: options?.dishName,
            message: conflictMsg,
          });
          setCartError(conflictMsg);
          return false;
        }

        if (!response.ok || !data.cart) {
          setCartError(data.error ?? "Could not add dish to cart.");
          return false;
        }

        setCart(data.cart);
        setCheckoutIdempotencyKey(createIdempotencyKey());
        setCartNotice(
          options?.dishName
            ? `Added ${quantity} × ${options.dishName} to cart.`
            : `Added ${quantity} item(s) to cart.`
        );
        return true;
      } catch {
        setCartError("Network error while adding dish to cart.");
        return false;
      } finally {
        setMutatingDishId(null);
      }
    },
    [activeSessionId, redirectToLogin, user]
  );

  const resolveConflictAndAdd = useCallback(async (): Promise<boolean> => {
    if (!pendingConflict) return false;
    const { dishId, quantity, dishName } = pendingConflict;
    return addToCart(dishId, quantity, { replaceCart: true, dishName });
  }, [addToCart, pendingConflict]);

  const updateQuantity = useCallback(
    async (
      dishId: string,
      quantity: number,
      dishName?: string
    ): Promise<boolean> => {
      if (!user) {
        setCartError("Please log in to update your cart.");
        redirectToLogin();
        return false;
      }
      if (!activeSessionId) return false;
      setMutatingDishId(dishId);
      setCartError(null);
      setCartNotice(null);
      try {
        const response = await fetch("/api/cart", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dishId, quantity, sessionId: activeSessionId }),
        });
        const data = (await response.json()) as {
          cart?: CartSummary;
          error?: string;
        };
        if (response.status === 401) {
          setCartError(data.error ?? "Please log in to update your cart.");
          redirectToLogin();
          return false;
        }
        if (!response.ok || !data.cart) {
          setCartError(data.error ?? "Could not update cart quantity.");
          return false;
        }
        setCart(data.cart);
        setCheckoutIdempotencyKey(createIdempotencyKey());
        setCartNotice(
          quantity === 0
            ? dishName
              ? `Removed ${dishName} from cart.`
              : "Removed item from cart."
            : dishName
              ? `Updated ${dishName} quantity to ${quantity}.`
              : `Updated quantity to ${quantity}.`
        );
        return true;
      } catch {
        setCartError("Network error while updating cart.");
        return false;
      } finally {
        setMutatingDishId(null);
      }
    },
    [activeSessionId, redirectToLogin, user]
  );

  const removeItem = useCallback(
    async (dishId: string, dishName?: string): Promise<boolean> => {
      if (!user) {
        setCartError("Please log in to modify your cart.");
        redirectToLogin();
        return false;
      }
      if (!activeSessionId) return false;
      setMutatingDishId(dishId);
      setCartError(null);
      setCartNotice(null);
      try {
        const response = await fetch(
          `/api/cart?dishId=${encodeURIComponent(dishId)}&sessionId=${encodeURIComponent(activeSessionId)}`,
          { method: "DELETE" }
        );
        const data = (await response.json()) as {
          cart?: CartSummary;
          error?: string;
        };
        if (response.status === 401) {
          redirectToLogin();
          return false;
        }
        if (!response.ok || !data.cart) {
          setCartError(data.error ?? "Could not remove dish from cart.");
          return false;
        }
        setCart(data.cart);
        setCheckoutIdempotencyKey(createIdempotencyKey());
        setCartNotice(
          dishName ? `Removed ${dishName} from cart.` : "Removed item from cart."
        );
        return true;
      } catch {
        setCartError("Network error while removing dish.");
        return false;
      } finally {
        setMutatingDishId(null);
      }
    },
    [activeSessionId, redirectToLogin, user]
  );

  const clearCart = useCallback(async (): Promise<boolean> => {
    if (!user) {
      redirectToLogin();
      return false;
    }
    if (!activeSessionId) return false;
    setMutatingDishId("__all__");
    setCartError(null);
    setCartNotice(null);
    setPendingConflict(null);
    try {
      const response = await fetch(
        `/api/cart?sessionId=${encodeURIComponent(activeSessionId)}`,
        { method: "DELETE" }
      );
      const data = (await response.json()) as {
        cart?: CartSummary;
        error?: string;
      };
      if (!response.ok || !data.cart) {
        setCartError(data.error ?? "Could not clear cart.");
        return false;
      }
      setCart(data.cart);
      setCheckoutIdempotencyKey(createIdempotencyKey());
      setCartNotice("Cleared your cart.");
      return true;
    } catch {
      setCartError("Network error while clearing cart.");
      return false;
    } finally {
      setMutatingDishId(null);
    }
  }, [activeSessionId, redirectToLogin, user]);

  const placeOrder = useCallback(
    async (payload: PlaceOrderPayload): Promise<OrderView | null> => {
      if (!user) {
        setCartError("Please log in to place an order.");
        redirectToLogin();
        return null;
      }
      if (!activeSessionId || submittingOrder) return null;
      setSubmittingOrder(true);
      setCartError(null);
      setCartNotice(null);
      try {
        const idempotencyKey =
          checkoutIdempotencyKey || createIdempotencyKey();
        const response = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: activeSessionId,
            idempotencyKey,
            customerName: payload.customerName?.trim() || undefined,
            deliveryAddress: payload.deliveryAddress?.trim() || undefined,
            notes: payload.notes?.trim() || undefined,
          }),
        });
        const data = (await response.json()) as {
          order?: OrderView;
          error?: string;
        };

        if (response.status === 401) {
          setCartError(data.error ?? "Please log in to place an order.");
          redirectToLogin();
          return null;
        }

        if (!response.ok) {
          if (response.status === 409 && data.order) {
            setLastOrder(data.order);
            return data.order;
          }
          setCartError(data.error ?? "Could not place order.");
          return null;
        }

        if (data.order) {
          setLastOrder(data.order);
          setCart({ ...EMPTY_CART, sessionId: activeSessionId });
          setCheckoutIdempotencyKey(createIdempotencyKey());
          setCartNotice(`Order ${data.order.id} confirmed for ₹${data.order.total}.`);
          return data.order;
        }
        return null;
      } catch {
        setCartError("Network error while placing order.");
        return null;
      } finally {
        setSubmittingOrder(false);
      }
    },
    [activeSessionId, checkoutIdempotencyKey, redirectToLogin, submittingOrder, user]
  );

  const refreshOrderStatus = useCallback(
    async (orderId: string): Promise<OrderView | null> => {
      try {
        const response = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}`,
          { cache: "no-store" }
        );
        const data = (await response.json()) as {
          order?: OrderView;
          error?: string;
        };
        if (!response.ok || !data.order) {
          setCartError(data.error ?? "Could not refresh order status.");
          return null;
        }
        setLastOrder(data.order);
        return data.order;
      } catch {
        setCartError("Network error while fetching order status.");
        return null;
      }
    },
    []
  );

  const quantityMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart.items) {
      map.set(item.dishId, item.quantity);
    }
    return map;
  }, [cart.items]);

  const getDishQuantity = useCallback(
    (dishId: string) => quantityMap.get(dishId) ?? 0,
    [quantityMap]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      sessionId: activeSessionId,
      cart,
      loadingCart,
      mutatingDishId,
      submittingOrder,
      cartError,
      cartNotice,
      pendingConflict,
      lastOrder,
      isCartOpen,
      openCart: () => setIsCartOpen(true),
      closeCart: () => setIsCartOpen(false),
      rotateSession: () => {
        const nextSession = user
          ? formatUserSessionId(user.id)
          : createClientSessionId();
        if (!user) {
          window.localStorage.setItem(SESSION_STORAGE_KEY, nextSession);
        }
        setSessionId(nextSession);
        setCart({ ...EMPTY_CART, sessionId: nextSession });
        setLastOrder(null);
        setCartError(null);
        setCartNotice(null);
        setPendingConflict(null);
        setCheckoutIdempotencyKey(createIdempotencyKey());
        return nextSession;
      },
      addToCart,
      resolveConflictAndAdd,
      dismissConflict: () => {
        setPendingConflict(null);
        setCartError(null);
      },
      updateQuantity,
      removeItem,
      clearCart,
      placeOrder,
      refreshOrderStatus,
      syncCart: (nextCart: CartSummary) => {
        setCart(nextCart);
        setCartError(null);
      },
      syncOrder: (order: OrderView) => {
        setLastOrder(order);
        setCart((prev) => ({
          ...EMPTY_CART,
          sessionId: prev.sessionId || activeSessionId || "default",
        }));
        setCartError(null);
      },
      dismissLastOrder: () => setLastOrder(null),
      clearCartError: () => setCartError(null),
      clearCartNotice: () => setCartNotice(null),
      getDishQuantity,
    }),
    [
      activeSessionId,
      cart,
      loadingCart,
      mutatingDishId,
      submittingOrder,
      cartError,
      cartNotice,
      pendingConflict,
      lastOrder,
      isCartOpen,
      user,
      addToCart,
      resolveConflictAndAdd,
      updateQuantity,
      removeItem,
      clearCart,
      placeOrder,
      refreshOrderStatus,
      getDishQuantity,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within a CartProvider.");
  }
  return ctx;
}
