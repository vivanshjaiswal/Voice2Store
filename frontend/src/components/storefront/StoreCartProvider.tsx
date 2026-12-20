import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Product } from "@/types";
import {
  addCartItem, canAddProductToCart, cartStorageKey, cartTotals, readStoredCart, reconcileItems, sameItems, setCartItemQuantity, toLines, writeStoredCart,
  type StoredCartItem,
} from "@/lib/checkout/cart";
import { StoreCartContext, type StoreCart } from "./cart-context";

interface Props {
  websiteId: string;
  /** Current catalogue. Cart lines are always joined against it, so prices and names are never stale. */
  products: Product[];
  /** Save the cart in localStorage under this storefront's own key. Off for previews and demos. */
  persist?: boolean;
  /** Where the cart's Checkout button goes. Omit to keep the quick WhatsApp-only checkout. */
  checkoutPath?: string;
  children: ReactNode;
}

export function StoreCartProvider({ websiteId, products, persist = false, checkoutPath, children }: Props) {
  const [initial] = useState(() => {
    const stored = persist ? readStoredCart(websiteId) : [];
    const items = reconcileItems(stored, products);
    return { items, removed: stored.length - items.length };
  });
  const [items, setItems] = useState<StoredCartItem[]>(initial.items);
  const [removedOnLoad, setRemovedOnLoad] = useState(initial.removed);

  // Persist (pruned of anything no longer sold). Writing an identical value fires no storage event,
  // so two open tabs settle instead of ping-ponging.
  useEffect(() => {
    if (persist) writeStoredCart(websiteId, reconcileItems(items, products));
  }, [persist, websiteId, items, products]);

  // Keep other tabs of the same storefront in sync.
  useEffect(() => {
    if (!persist) return;
    const key = cartStorageKey(websiteId);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== key) return;
      const next = readStoredCart(websiteId);
      setItems((prev) => (sameItems(prev, next) ? prev : next));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [persist, websiteId]);

  const add = useCallback((product: Product) => {
    // The button only passes products from this catalog, but keep the provider boundary
    // store-scoped too so an accidental cross-store call cannot contaminate this cart.
    if (!canAddProductToCart(product, websiteId)) return;
    setItems((current) => addCartItem(current, product.id));
  }, [websiteId]);

  const setQuantity = useCallback((productId: string, quantity: number) =>
    setItems((current) => setCartItemQuantity(current, productId, quantity)), []);

  const remove = useCallback((productId: string) => setItems((c) => c.filter((i) => i.productId !== productId)), []);
  const clear = useCallback(() => setItems([]), []);
  const dismissRemovedNotice = useCallback(() => setRemovedOnLoad(0), []);

  const lines = useMemo(() => toLines(items, products), [items, products]);
  const value = useMemo<StoreCart>(() => ({
    lines, ...cartTotals(lines), checkoutPath: checkoutPath ?? null, add, setQuantity, remove, clear, removedOnLoad, dismissRemovedNotice,
  }), [lines, checkoutPath, add, setQuantity, remove, clear, removedOnLoad, dismissRemovedNotice]);

  return <StoreCartContext.Provider value={value}>{children}</StoreCartContext.Provider>;
}
