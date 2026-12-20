import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@/types";
import { MAX_QUANTITY, cartStorageKey, cartTotals, readStoredCart, reconcileItems, toLines, writeStoredCart } from "./cart";
import { CHECKOUT_CAPABILITIES, CheckoutUnavailableError, checkoutGateway, getMethodAvailability } from "./gateway";
import { normalizeCustomer, normalizeMobile, validateCustomer, validateField } from "./validation";
import { buildOrderMessage, buildOrderWhatsAppLink } from "./whatsapp";

const product = (over: Partial<Product> & { id: string }): Product => ({
  website_id: "site-a", name: `Product ${over.id}`, description: null, price: 100, unit: null,
  category: null, image_url: null, available: true, display_order: 0, ...over,
});

function fakeLocalStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

describe("validation", () => {
  it("accepts real names, including non-Latin scripts", () => {
    for (const name of ["Anita Sharma", "अनिता शर्मा", "Conan O'Brien-Smith", "  Ravi   Kumar  "]) {
      expect(validateField("fullName", name)).toBeNull();
    }
  });
  it("rejects empty, too-short and symbol/number names", () => {
    for (const name of ["", "   ", "A", "R2D2", "<script>", "12345"]) {
      expect(validateField("fullName", name)).not.toBeNull();
    }
  });
  it("normalises Indian mobile formats to 10 digits", () => {
    for (const raw of ["9876543210", "98765 43210", "+91 98765-43210", "09876543210", "919876543210", "(98765) 43210"]) {
      expect(normalizeMobile(raw)).toBe("9876543210");
    }
  });
  it("rejects invalid mobiles", () => {
    for (const raw of ["", "12345", "5876543210", "98765abcde", "98765432101", "+1 202 555 0143"]) {
      expect(validateField("mobile", raw)).not.toBeNull();
    }
  });
  it("requires a meaningful address and caps the landmark", () => {
    expect(validateField("address", "")).not.toBeNull();
    expect(validateField("address", "Delhi")).not.toBeNull();
    expect(validateField("address", "12 Gandhi Road, Nangloi")).toBeNull();
    expect(validateField("landmark", "")).toBeNull();
    expect(validateField("landmark", "x".repeat(101))).not.toBeNull();
  });
  it("validates a whole form and normalises it", () => {
    const bad = validateCustomer({ fullName: "", mobile: "1", address: "", landmark: "" });
    expect(Object.keys(bad).sort()).toEqual(["address", "fullName", "mobile"]);
    const ok = { fullName: "  Anita   Sharma ", mobile: "+91 98765 43210", address: " 12  Gandhi Road ", landmark: "" };
    expect(validateCustomer(ok)).toEqual({});
    expect(normalizeCustomer(ok)).toEqual({ fullName: "Anita Sharma", mobile: "9876543210", address: "12 Gandhi Road", landmark: "" });
  });
});

describe("cart totals", () => {
  it("sums in paise so floating point never leaks into prices", () => {
    const lines = [{ product: product({ id: "1", price: 0.1 }), quantity: 3 }, { product: product({ id: "2", price: 19.99 }), quantity: 2 }];
    expect(cartTotals(lines)).toEqual({ count: 5, subtotal: 40.28, hasUnpriced: false });
  });
  it("flags unpriced lines instead of treating them as free", () => {
    const totals = cartTotals([{ product: product({ id: "1", price: 50 }), quantity: 2 }, { product: product({ id: "2", price: null }), quantity: 1 }]);
    expect(totals).toMatchObject({ count: 3, subtotal: 100, hasUnpriced: true });
  });
});

describe("cart persistence", () => {
  let store: ReturnType<typeof fakeLocalStorage>;
  beforeEach(() => { store = fakeLocalStorage(); vi.stubGlobal("window", { localStorage: store }); });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps carts isolated per storefront", () => {
    writeStoredCart("shop-a", [{ productId: "p1", quantity: 2 }]);
    writeStoredCart("shop-b", [{ productId: "p9", quantity: 1 }]);
    expect(readStoredCart("shop-a")).toEqual([{ productId: "p1", quantity: 2 }]);
    expect(readStoredCart("shop-b")).toEqual([{ productId: "p9", quantity: 1 }]);
    expect(readStoredCart("shop-c")).toEqual([]);
    expect(cartStorageKey("shop-a")).not.toBe(cartStorageKey("shop-b"));
  });
  it("removes the key when the cart is emptied", () => {
    writeStoredCart("shop-a", [{ productId: "p1", quantity: 1 }]);
    writeStoredCart("shop-a", []);
    expect(store.data.size).toBe(0);
  });
  it("treats corrupt or hostile storage as an empty cart", () => {
    for (const raw of ["not json", "{}", "null", '[{"productId":1,"quantity":"x"}]', '[{"productId":"p","quantity":0}]']) {
      store.setItem(cartStorageKey("shop-a"), raw);
      expect(readStoredCart("shop-a")).toEqual([]);
    }
  });
  it("dedupes and clamps stored quantities", () => {
    store.setItem(cartStorageKey("shop-a"), JSON.stringify([{ productId: "p1", quantity: 500 }, { productId: "p1", quantity: 2 }]));
    expect(readStoredCart("shop-a")).toEqual([{ productId: "p1", quantity: MAX_QUANTITY }]);
  });
  it("drops items whose product is gone or unavailable, and refreshes prices from live data", () => {
    const items = [{ productId: "p1", quantity: 1 }, { productId: "gone", quantity: 1 }, { productId: "soldout", quantity: 1 }];
    const products = [product({ id: "p1", price: 75 }), product({ id: "soldout", available: false })];
    expect(reconcileItems(items, products)).toEqual([{ productId: "p1", quantity: 1 }]);
    expect(toLines(items, products).map((l) => l.product.price)).toEqual([75]);
  });
  it("survives storage that throws", () => {
    vi.stubGlobal("window", { get localStorage(): never { throw new Error("blocked"); } });
    expect(readStoredCart("shop-a")).toEqual([]);
    expect(() => writeStoredCart("shop-a", [{ productId: "p1", quantity: 1 }])).not.toThrow();
  });
});

describe("whatsapp message", () => {
  const lines = [
    { product: product({ id: "1", name: "Basmati Rice", price: 120, unit: "kg" }), quantity: 2 },
    { product: product({ id: "2", name: "Ghee", price: 650 }), quantity: 1 },
  ];
  const customer = { fullName: "Anita Sharma", mobile: "9876543210", address: "12 Gandhi Road, Nangloi", landmark: "Near the metro" };

  it("without customer details matches the message the cart has always sent", () => {
    expect(buildOrderMessage({ shopName: "Sharma Kirana", lines })).toBe(
      "Hi Sharma Kirana, I'd like to place this order:\n\n" +
      "• Basmati Rice × 2 kg — ₹120 / kg (line total: ₹240)\n• Ghee × 1 — ₹650 (line total: ₹650)\n\n" +
      "Total: ₹890\n\nPlease confirm availability and delivery details.",
    );
  });
  it("includes products, quantities, prices, total and delivery details", () => {
    const msg = buildOrderMessage({ shopName: "Sharma Kirana", lines, customer });
    for (const part of ["Basmati Rice × 2 kg", "₹120 / kg", "Ghee × 1", "Total: ₹890", "Name: Anita Sharma", "Mobile: 9876543210", "Address: 12 Gandhi Road, Nangloi", "Landmark: Near the metro"]) {
      expect(msg).toContain(part);
    }
  });
  it("omits the landmark line when empty and says so when a price is missing", () => {
    const msg = buildOrderMessage({ shopName: "S", lines: [{ product: product({ id: "3", price: null }), quantity: 1 }], customer: { ...customer, landmark: "" } });
    expect(msg).not.toContain("Landmark");
    expect(msg).toContain("Total: to be confirmed");
  });
  it("builds an encoded wa.me link for the shop's number that round-trips", () => {
    const href = buildOrderWhatsAppLink("9811122233", { shopName: "Sharma Kirana", lines, customer });
    expect(href.startsWith("https://wa.me/919811122233?text=")).toBe(true);
    expect(decodeURIComponent(href.split("?text=")[1])).toBe(buildOrderMessage({ shopName: "Sharma Kirana", lines, customer }));
  });
});

describe("payment gateway seam", () => {
  it("enables online payment only when the explicit Razorpay frontend flag is true", () => {
    expect(import.meta.env.VITE_RAZORPAY_ENABLED?.trim().toLowerCase() === "true").toBe(CHECKOUT_CAPABILITIES.online);
    expect(CHECKOUT_CAPABILITIES).toEqual({ online: CHECKOUT_CAPABILITIES.online, cod: true, whatsapp: true });
    const ctx = { hasUnpriced: false, shopWhatsApp: "9811122233" };
    expect(getMethodAvailability("whatsapp", ctx).enabled).toBe(true);
    expect(getMethodAvailability("online", ctx).enabled).toBe(CHECKOUT_CAPABILITIES.online);
    if (!CHECKOUT_CAPABILITIES.online) expect(getMethodAvailability("online", ctx).reason).toBe("Coming soon");
    expect(getMethodAvailability("cod", ctx).enabled).toBe(true);
  });
  it("disables WhatsApp when the shop has no number", () => {
    expect(getMethodAvailability("whatsapp", { hasUnpriced: false, shopWhatsApp: null }).enabled).toBe(false);
  });
  it("creates COD orders through the existing backend order API", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({
      order_id: "v2s_test", status: "pending", payment_status: "pending", access_token: "server-token",
    }), { status: 201, headers: { "Content-Type": "application/json" } }));
    const result = await checkoutGateway.createOrder({
      websiteId: "w", storeSlug: "sharma-kirana", paymentMethod: "cod",
      customer: { fullName: "A Buyer", mobile: "9876543210", address: "12 Main Street, Pune", landmark: "Near park" },
      items: [{ productId: "milk", quantity: 2 }], idempotencyKey: "x".repeat(32), accessToken: "y".repeat(64),
    });
    expect(result).toEqual({ orderId: "v2s_test", status: "pending", accessToken: "server-token" });
    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toContain("/orders");
    expect(JSON.parse(String(init?.body))).toMatchObject({ website_id: "w", payment_method: "cod", items: [{ product_id: "milk", quantity: 2 }] });
    fetch.mockRestore();
  });

  it("does not start payment without a server-issued payment session", async () => {
    await expect(checkoutGateway.completeOnlinePayment({ orderId: "v2s_test", status: "pending" }, {
      fullName: "A Buyer", mobile: "9876543210", address: "12 Main Street, Pune", landmark: "",
    }, "sharma-kirana")).rejects.toBeInstanceOf(CheckoutUnavailableError);
  });
});
