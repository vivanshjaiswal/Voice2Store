import { afterEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@/types";
import {
  addCartItem, canAddProductToCart, cartStorageKey, cartTotals, lineTotal, readStoredCart, reconcileItems,
  setCartItemQuantity, toLines, writeStoredCart,
} from "./cart";

const milk: Product = {
  id: "milk", website_id: "shop-a", name: "Milk", description: null,
  price: 38, unit: "litre", category: "dairy", image_url: null, available: true, display_order: 0,
};
const atta: Product = {
  id: "atta", website_id: "shop-a", name: "Atta", description: null,
  price: 256, unit: "kg", category: "grocery", image_url: null, available: true, display_order: 1,
};
const unavailable: Product = {
  ...atta, id: "out", name: "Out of stock", available: false,
};
const otherShopProduct: Product = {
  ...milk, id: "shop-b-milk", website_id: "shop-b",
};

describe("storefront cart state", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("increments an existing line and keeps different products separate", () => {
    const first = addCartItem([], milk.id);
    const second = addCartItem(first, milk.id);
    const third = addCartItem(second, atta.id);
    expect(third).toEqual([{ productId: "milk", quantity: 2 }, { productId: "atta", quantity: 1 }]);
  });

  it("supports increase, decrease, and removal without negative or zero cart lines", () => {
    const items = [{ productId: "milk", quantity: 2 }];
    expect(setCartItemQuantity(items, "milk", 3)).toEqual([{ productId: "milk", quantity: 3 }]);
    expect(setCartItemQuantity(items, "milk", 1)).toEqual([{ productId: "milk", quantity: 1 }]);
    expect(setCartItemQuantity(items, "milk", 0)).toEqual([]);
  });

  it("calculates totals and preserves grocery selling units", () => {
    const lines = toLines([{ productId: "milk", quantity: 2 }, { productId: "atta", quantity: 3 }], [milk, atta]);
    expect(lines.map(({ product }) => product.unit)).toEqual(["litre", "kg"]);
    expect(lineTotal(lines[0])).toBe(76);
    expect(cartTotals(lines)).toEqual({ count: 5, subtotal: 844, hasUnpriced: false });
  });

  it("preserves quantities and units for pieces, packets, grams, kilograms, and litres", () => {
    const units = ["piece", "packet", "g", "kg", "litre"];
    const products = units.map((unit, index) => ({
      ...milk, id: `item-${index}`, name: unit, price: 10 + index, unit,
    }));
    const lines = toLines(products.map((item) => ({ productId: item.id, quantity: 2 })), products);
    expect(lines.map(({ product, quantity }) => [product.unit, quantity])).toEqual(units.map((unit) => [unit, 2]));
  });

  it("isolates cart keys and rejects products outside the active store catalog", () => {
    expect(cartStorageKey("shop-a")).not.toBe(cartStorageKey("shop-b"));
    expect(canAddProductToCart(milk, "shop-a")).toBe(true);
    expect(canAddProductToCart(otherShopProduct, "shop-a")).toBe(false);
    expect(canAddProductToCart(unavailable, "shop-a")).toBe(false);
    const onlyShopA = [milk, atta];
    const attemptedMixedCart = [
      { productId: "milk", quantity: 1 },
      { productId: otherShopProduct.id, quantity: 2 },
      { productId: unavailable.id, quantity: 1 },
    ];
    expect(reconcileItems(attemptedMixedCart, onlyShopA)).toEqual([{ productId: "milk", quantity: 1 }]);
    expect(toLines(attemptedMixedCart, onlyShopA).map(({ product }) => product.website_id)).toEqual(["shop-a"]);
  });

  it("persists each store cart under a separate key", () => {
    const values = new Map<string, string>();
    const localStorage = {
      length: 0,
      key: () => null,
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
      clear: () => values.clear(),
    };
    vi.stubGlobal("window", { localStorage });

    writeStoredCart("shop-a", [{ productId: "milk", quantity: 2 }]);
    writeStoredCart("shop-b", [{ productId: "shop-b-milk", quantity: 1 }]);
    expect(readStoredCart("shop-a")).toEqual([{ productId: "milk", quantity: 2 }]);
    expect(readStoredCart("shop-b")).toEqual([{ productId: "shop-b-milk", quantity: 1 }]);
  });
});
