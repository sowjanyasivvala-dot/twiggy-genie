"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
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

interface CartContextValue {
  sessionId: string;
  cart: CartSummary;
  loadingCart: boolean;
  mutatingDishId: string | null;
  submittingOrder: boolean;
  cartError: string | null;
  lastOrder: OrderView | null;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  rotateSession: () => string;
  addToCart: (dishId: string, quantity?: number) => Promise<boolean>;
  updateQuantity: (dishId: string, quantity: number) => Promise<boolean>;
  removeItem: (dishId: string) => Promise<boolean>;
  clearCart: () => Promise<boolean>;
  placeOrder: (payload: PlaceOrderPayload) => Promise<OrderView | null>;
  refreshOrderStatus: (orderId: string) => Promise<OrderView | null>;
  syncCart: (nextCart: CartSummary) => void;
  syncOrder: (order: OrderView) => void;
  dismissLastOrder: () => void;
  clearCartError: () => void;
  getDishQuantity: (dishId: string) => number;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [sessionId, setSessionId] = useState<string>("");
  const [cart, setCart] = useState<CartSummary>(EMPTY_CART);
  const [loadingCart, setLoadingCart] = useState<boolean>(true);
  const [mutatingDishId, setMutatingDishId] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState<boolean>(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<OrderView | null>(null);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [checkoutIdempotencyKey, setCheckoutIdempotencyKey] = useState<string>("");

  const refreshCart = useCallback(async (activeSessionId: string) => {
    if (!activeSessionId) {
      return;
    }
    setLoadingCart(true);
    try {
      const response = await fetch(
        `/api/cart?sessionId=${encodeURIComponent(activeSessionId)}`,
        { cache: "no-store" }
      );
      const data = (await response.json()) as {
        cart?: CartSummary;
        error?: string;
      };
      if (response.ok && data.cart) {
        setCart(data.cart);
        setCartError(null);
      } else if (data.error) {
        setCartError(data.error);
      }
    } catch {
      setCartError("Unable to load cart right now.");
    } finally {
      setLoadingCart(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialCart() {
      let resolved = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (!resolved) {
        resolved = createClientSessionId();
        window.localStorage.setItem(SESSION_STORAGE_KEY, resolved);
      }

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

    void loadInitialCart();
    return () => {
      cancelled = true;
    };
  }, []);

  const addToCart = useCallback(
    async (dishId: string, quantity = 1): Promise<boolean> => {
      if (!sessionId) return false;
      setMutatingDishId(dishId);
      setCartError(null);
      try {
        const response = await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dishId, quantity, sessionId }),
        });
        const data = (await response.json()) as {
          cart?: CartSummary;
          error?: string;
        };
        if (!response.ok || !data.cart) {
          setCartError(data.error ?? "Could not add dish to cart.");
          return false;
        }
        setCart(data.cart);
        setCheckoutIdempotencyKey(createIdempotencyKey());
        return true;
      } catch {
        setCartError("Network error while adding dish to cart.");
        return false;
      } finally {
        setMutatingDishId(null);
      }
    },
    [sessionId]
  );

  const updateQuantity = useCallback(
    async (dishId: string, quantity: number): Promise<boolean> => {
      if (!sessionId) return false;
      setMutatingDishId(dishId);
      setCartError(null);
      try {
        const response = await fetch("/api/cart", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dishId, quantity, sessionId }),
        });
        const data = (await response.json()) as {
          cart?: CartSummary;
          error?: string;
        };
        if (!response.ok || !data.cart) {
          setCartError(data.error ?? "Could not update cart quantity.");
          return false;
        }
        setCart(data.cart);
        setCheckoutIdempotencyKey(createIdempotencyKey());
        return true;
      } catch {
        setCartError("Network error while updating cart.");
        return false;
      } finally {
        setMutatingDishId(null);
      }
    },
    [sessionId]
  );

  const removeItem = useCallback(
    async (dishId: string): Promise<boolean> => {
      if (!sessionId) return false;
      setMutatingDishId(dishId);
      setCartError(null);
      try {
        const response = await fetch(
          `/api/cart?dishId=${encodeURIComponent(dishId)}&sessionId=${encodeURIComponent(sessionId)}`,
          { method: "DELETE" }
        );
        const data = (await response.json()) as {
          cart?: CartSummary;
          error?: string;
        };
        if (!response.ok || !data.cart) {
          setCartError(data.error ?? "Could not remove dish from cart.");
          return false;
        }
        setCart(data.cart);
        setCheckoutIdempotencyKey(createIdempotencyKey());
        return true;
      } catch {
        setCartError("Network error while removing dish.");
        return false;
      } finally {
        setMutatingDishId(null);
      }
    },
    [sessionId]
  );

  const clearCart = useCallback(async (): Promise<boolean> => {
    if (!sessionId) return false;
    setMutatingDishId("__all__");
    setCartError(null);
    try {
      const response = await fetch(
        `/api/cart?sessionId=${encodeURIComponent(sessionId)}`,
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
      return true;
    } catch {
      setCartError("Network error while clearing cart.");
      return false;
    } finally {
      setMutatingDishId(null);
    }
  }, [sessionId]);

  const placeOrder = useCallback(
    async (payload: PlaceOrderPayload): Promise<OrderView | null> => {
      if (!sessionId || submittingOrder) return null;
      setSubmittingOrder(true);
      setCartError(null);
      try {
        const idempotencyKey =
          checkoutIdempotencyKey || createIdempotencyKey();
        const response = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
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

        if (!response.ok) {
          if (response.status === 409 && data.order) {
            setLastOrder(data.order);
            await refreshCart(sessionId);
            return data.order;
          }
          setCartError(data.error ?? "Could not place order.");
          return null;
        }

        if (data.order) {
          setLastOrder(data.order);
          setCart({ ...EMPTY_CART, sessionId });
          setCheckoutIdempotencyKey(createIdempotencyKey());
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
    [sessionId, submittingOrder, checkoutIdempotencyKey, refreshCart]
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
      sessionId,
      cart,
      loadingCart,
      mutatingDishId,
      submittingOrder,
      cartError,
      lastOrder,
      isCartOpen,
      openCart: () => setIsCartOpen(true),
      closeCart: () => setIsCartOpen(false),
      rotateSession: () => {
        const nextSession = createClientSessionId();
        window.localStorage.setItem(SESSION_STORAGE_KEY, nextSession);
        setSessionId(nextSession);
        setCart({ ...EMPTY_CART, sessionId: nextSession });
        setLastOrder(null);
        setCartError(null);
        setCheckoutIdempotencyKey(createIdempotencyKey());
        return nextSession;
      },
      addToCart,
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
          sessionId: prev.sessionId || sessionId || "default",
        }));
        setCartError(null);
      },
      dismissLastOrder: () => setLastOrder(null),
      clearCartError: () => setCartError(null),
      getDishQuantity,
    }),
    [
      sessionId,
      cart,
      loadingCart,
      mutatingDishId,
      submittingOrder,
      cartError,
      lastOrder,
      isCartOpen,
      addToCart,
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
