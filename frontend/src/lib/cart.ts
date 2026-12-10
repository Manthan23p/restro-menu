"use client";

import { useCallback, useState } from "react";
import { storage } from "./utils";

/** menuItemId → quantity. Selections survive page turns and reloads (kept for a few hours). */
export type CartQuantities = Record<number, number>;

const CART_KEY = "rm_cart_v1";
const CART_TTL_MS = 6 * 60 * 60 * 1000;
export const MAX_QTY = 50;

interface StoredCart {
  savedAt: number;
  items: CartQuantities;
}

/*
 * The loaders below run in useState initializers. During the server prerender there is no localStorage, so they
 * return the empty default before reading the clock; nothing device- or time-specific ends up in the static HTML.
 */
const onServer = () => typeof window === "undefined";

function loadCart(): CartQuantities {
  if (onServer()) return {};
  const stored = storage.get<StoredCart | null>(CART_KEY, null);
  if (!stored || Date.now() - stored.savedAt > CART_TTL_MS) return {};
  return stored.items ?? {};
}

/**
 * The customer's selection. With `persist: false` (theme previews opened by staff) the selection lives in memory
 * only, so trying out a preview never touches the cart saved on that device.
 */
export function useCart({ persist = true }: { persist?: boolean } = {}) {
  const [items, setItems] = useState<CartQuantities>(() => (persist ? loadCart() : {}));

  const commit = useCallback(
    (next: CartQuantities) => {
      if (!persist) return next;
      if (Object.keys(next).length === 0) storage.remove(CART_KEY);
      else storage.set(CART_KEY, { savedAt: Date.now(), items: next } satisfies StoredCart);
      return next;
    },
    [persist],
  );

  const setQty = useCallback(
    (menuItemId: number, qty: number) => {
      setItems((prev) => {
        const next = { ...prev };
        const clamped = Math.max(0, Math.min(MAX_QTY, Math.round(qty)));
        if (clamped === 0) delete next[menuItemId];
        else next[menuItemId] = clamped;
        return commit(next);
      });
    },
    [commit],
  );

  const clear = useCallback(() => {
    setItems(commit({}));
  }, [commit]);

  return { items, setQty, clear };
}
