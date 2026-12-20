import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Product } from "@/types";
import { StoreCartContext, type StoreCart } from "./cart-context";
import { AddToCartButton } from "./shared";
import grocerySource from "./GroceryTemplate.tsx?raw";
import electronicsSource from "./ElectronicsTemplate.tsx?raw";
import clothingSource from "./ClothingTemplate.tsx?raw";
import bakerySource from "./BakeryTemplate.tsx?raw";

const product: Product = {
  id: "milk-1", website_id: "shop-a", name: "Milk", description: "Fresh milk",
  price: 38, unit: "litre", category: "dairy", image_url: null, available: true, display_order: 0,
};

const cart: StoreCart = {
  lines: [], count: 0, subtotal: 0, hasUnpriced: false, checkoutPath: "/s/shop-a/checkout",
  add: () => undefined, setQuantity: () => undefined, remove: () => undefined, clear: () => undefined,
  removedOnLoad: 0, dismissRemovedNotice: () => undefined,
};

describe("published storefront cart controls", () => {
  it.each([
    ["grocery", grocerySource], ["electronics", electronicsSource],
    ["clothing", clothingSource], ["bakery", bakerySource],
  ])("wires product cards and the cart into the shared cart for the %s template", (_template, source) => {
    expect(source).toContain("AddToCartButton");
    expect(source).toContain("CustomerCart");
  });

  it("renders a visible add button for an available grocery item with its unit", () => {
    const html = renderToStaticMarkup(createElement(StoreCartContext.Provider, { value: cart },
      createElement(AddToCartButton, { product })));
    expect(html).toContain('data-testid="add-to-cart-milk-1"');
    expect(html).toContain('aria-label="Add Milk to cart"');
    expect(html).toContain("Add to cart");
  });

  it("does not offer adding an explicitly unavailable product", () => {
    const html = renderToStaticMarkup(createElement(StoreCartContext.Provider, { value: cart },
      createElement(AddToCartButton, { product: { ...product, available: false } })));
    expect(html).toBe("");
  });
});
