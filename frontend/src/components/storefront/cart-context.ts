import { createContext, useContext } from "react";
import type { Product } from "@/types";
import type { CartLine, CartTotals } from "@/lib/checkout/types";

export interface StoreCart extends CartTotals {
  lines: CartLine[];
  /** Route of this storefront's checkout page. Null where checkout isn't available (previews, demos). */
  checkoutPath: string | null;
  add: (product: Product) => void;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  /** How many saved items were dropped on load because they were removed or sold out. */
  removedOnLoad: number;
  dismissRemovedNotice: () => void;
}

export const StoreCartContext = createContext<StoreCart | null>(null);

export function useStoreCart(): StoreCart {
  const cart = useContext(StoreCartContext);
  if (!cart) throw new Error("Store cart must be used inside StoreCartProvider");
  return cart;
}
