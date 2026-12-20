import type { Product } from "@/types";
import type { CartLine, CartTotals } from "./types";

/** Versioned so a future change of shape can ignore (rather than crash on) old data. */
const STORAGE_PREFIX = "voice2store:cart:v1:";

/** Sanity cap per product; the backend must still enforce real stock limits. */
export const MAX_QUANTITY = 99;

export interface StoredCartItem {
  productId: string;
  quantity: number;
}

/** Reject cross-store products and explicit out-of-stock items at the cart boundary. */
export function canAddProductToCart(product: Product, websiteId: string): boolean {
  return product.website_id === websiteId && product.available !== false;
}

/** One key per storefront, so carts never leak between shops. */
export const cartStorageKey = (websiteId: string) => `${STORAGE_PREFIX}${websiteId}`;

export function storedCartWebsiteIds(): string[] {
  try {
    const store = storage();
    if (!store) return [];
    return Array.from({ length: store.length }, (_, index) => store.key(index))
      .filter((key): key is string => !!key && key.startsWith(STORAGE_PREFIX))
      .map((key) => key.slice(STORAGE_PREFIX.length))
      .filter((id) => readStoredCart(id).length > 0);
  } catch {
    return [];
  }
}

const clampQuantity = (n: number) => Math.min(MAX_QUANTITY, Math.max(0, Math.floor(n)));

/** Add a single unit to a product line, preserving one line per product. */
export function addCartItem(items: StoredCartItem[], productId: string): StoredCartItem[] {
  const existing = items.find((item) => item.productId === productId);
  return existing
    ? items.map((item) => item.productId === productId
      ? { ...item, quantity: clampQuantity(existing.quantity + 1) }
      : item)
    : [...items, { productId, quantity: 1 }];
}

/** Quantities are whole units (piece, packet, kg, g, litre, etc. as set on the product). */
export function setCartItemQuantity(items: StoredCartItem[], productId: string, quantity: number): StoredCartItem[] {
  const nextQuantity = clampQuantity(quantity);
  return nextQuantity < 1
    ? items.filter((item) => item.productId !== productId)
    : items.map((item) => item.productId === productId ? { ...item, quantity: nextQuantity } : item);
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Access itself can throw (blocked cookies, some private modes).
    return null;
  }
}

/** Reads and validates a stored cart. Anything malformed is treated as an empty cart. */
export function readStoredCart(websiteId: string): StoredCartItem[] {
  try {
    const raw = storage()?.getItem(cartStorageKey(websiteId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const items: StoredCartItem[] = [];
    for (const entry of parsed) {
      if (typeof entry !== "object" || entry === null) continue;
      const { productId, quantity } = entry as Record<string, unknown>;
      if (typeof productId !== "string" || typeof quantity !== "number" || seen.has(productId)) continue;
      const q = clampQuantity(quantity);
      if (q < 1) continue;
      seen.add(productId);
      items.push({ productId, quantity: q });
    }
    return items;
  } catch {
    return [];
  }
}

export function writeStoredCart(websiteId: string, items: StoredCartItem[]): void {
  try {
    const store = storage();
    if (!store) return;
    if (items.length === 0) store.removeItem(cartStorageKey(websiteId));
    else store.setItem(cartStorageKey(websiteId), JSON.stringify(items));
  } catch {
    // Quota exceeded or storage disabled: the cart keeps working in memory for this visit.
  }
}

/** Keeps only items whose product still exists and is available, with valid quantities. */
export function reconcileItems(items: StoredCartItem[], products: Product[]): StoredCartItem[] {
  const live = new Map(products.map((p) => [p.id, p]));
  return items.flatMap((item) => {
    const product = live.get(item.productId);
    const quantity = clampQuantity(item.quantity);
    return product && product.available !== false && quantity > 0 ? [{ productId: item.productId, quantity }] : [];
  });
}

/** Joins stored ids with fresh product data, so name, image and price are never stale. */
export function toLines(items: StoredCartItem[], products: Product[]): CartLine[] {
  const live = new Map(products.map((p) => [p.id, p]));
  return items.flatMap((item) => {
    const product = live.get(item.productId);
    return product && product.available !== false && item.quantity > 0 ? [{ product, quantity: item.quantity }] : [];
  });
}

export const sameItems = (a: StoredCartItem[], b: StoredCartItem[]) =>
  a.length === b.length && a.every((item, i) => item.productId === b[i].productId && item.quantity === b[i].quantity);

const toPaise = (rupees: number) => Math.round(rupees * 100);

export function lineTotal(line: CartLine): number | null {
  return line.product.price === null ? null : toPaise(line.product.price) * line.quantity / 100;
}

export function cartTotals(lines: CartLine[]): CartTotals {
  let paise = 0;
  let count = 0;
  let hasUnpriced = false;
  for (const { product, quantity } of lines) {
    count += quantity;
    if (product.price === null) hasUnpriced = true;
    else paise += toPaise(product.price) * quantity;
  }
  return { count, subtotal: paise / 100, hasUnpriced };
}
