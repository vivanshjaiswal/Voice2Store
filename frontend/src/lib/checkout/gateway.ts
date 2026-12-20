import type { CheckoutGateway, CreateOrderRequest, CreateOrderResult, PaymentMethod } from "./types";
import { apiPost } from "@/lib/api";

/**
 * Which payment methods the checkout may actually complete.
 *
 * COD and WhatsApp are enabled. Online checkout has a server-side Razorpay flow, but remains disabled
 * at the UI capability gate until the product is cleared for rollout.
 */
export const CHECKOUT_CAPABILITIES: Record<PaymentMethod, boolean> = {
  // Keep online checkout off by default; enable it explicitly in local/staging builds only.
  online: import.meta.env.VITE_RAZORPAY_ENABLED?.trim().toLowerCase() === "true",
  cod: true,
  whatsapp: true,
};

export class CheckoutUnavailableError extends Error {
  constructor(message = "Order placement isn't available for this store yet.") {
    super(message);
    this.name = "CheckoutUnavailableError";
  }
}

/**
 * Uses the backend order API for COD and online orders, and the Razorpay create/verify API for online
 * payments. The server remains the source of truth for payment confirmation.
 *
 * The client must never mark an order as paid or confirmed by itself.
 */
export const checkoutGateway: CheckoutGateway = {
  async createOrder(request: CreateOrderRequest): Promise<CreateOrderResult> {
    const storeQuery = `store_slug=${encodeURIComponent(request.storeSlug)}`;
    const order = await apiPost<{ order_id: string; status: CreateOrderResult["status"]; payment_status: string; access_token: string }>(`/orders?${storeQuery}`, {
      website_id: request.websiteId, payment_method: request.paymentMethod, customer: {
        full_name: request.customer.fullName, mobile: request.customer.mobile, address: request.customer.address, landmark: request.customer.landmark,
      }, items: request.items.map((item) => ({ product_id: item.productId, quantity: item.quantity })),
      idempotency_key: request.idempotencyKey, access_token: request.accessToken,
    });
    if (request.paymentMethod === "cod") return { orderId: order.order_id, status: order.status, accessToken: order.access_token };
    const payment = await apiPost<{ provider: "razorpay"; key_id: string; order_id: string; amount: number; currency: string }>(
      `/payments/razorpay/create-order?order_id=${encodeURIComponent(order.order_id)}&${storeQuery}`, { access_token: order.access_token },
    );
    return { orderId: order.order_id, status: "pending", accessToken: order.access_token,
      paymentSession: { provider: payment.provider, keyId: payment.key_id, razorpayOrderId: payment.order_id, amount: payment.amount, currency: payment.currency } };
  },
  async completeOnlinePayment(result: CreateOrderResult, customer, storeSlug: string): Promise<CreateOrderResult> {
    const session = result.paymentSession;
    if (!session || !result.accessToken) throw new CheckoutUnavailableError("The payment session is missing. Please try again.");
    await loadRazorpayScript();
    const response = await new Promise<{ razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string } | null>((resolve, reject) => {
      const RazorpayCtor = window.Razorpay;
      if (!RazorpayCtor) return reject(new Error("Razorpay Checkout could not be loaded. Please try again."));
      const checkout = new RazorpayCtor({
        key: session.keyId, order_id: session.razorpayOrderId, amount: session.amount, currency: session.currency,
        name: "Voice2Store shop", description: `Order ${result.orderId}`,
        prefill: { name: customer.fullName, contact: customer.mobile },
        handler: (payload: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => resolve(payload),
        modal: { ondismiss: () => resolve(null) },
        theme: { color: "#2563EB" },
      });
      checkout.on("payment.failed", () => resolve(null));
      checkout.open();
    });
    if (!response) return { orderId: result.orderId, status: "pending", accessToken: result.accessToken };
    const verified = await apiPost<{ order_id: string; status: CreateOrderResult["status"] }>(`/payments/razorpay/verify?store_slug=${encodeURIComponent(storeSlug)}`, {
      order_id: result.orderId, access_token: result.accessToken, razorpay_order_id: response.razorpay_order_id,
      razorpay_payment_id: response.razorpay_payment_id, razorpay_signature: response.razorpay_signature,
    });
    return { orderId: verified.order_id, status: verified.status, accessToken: result.accessToken };
  },
};

declare global {
  interface Window { Razorpay?: new (options: Record<string, unknown>) => { open(): void; on(event: string, handler: (payload: unknown) => void): void } }
}

let razorpayScript: Promise<void> | null = null;
function loadRazorpayScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (!razorpayScript) razorpayScript = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => window.Razorpay ? resolve() : reject(new Error("Razorpay Checkout did not start."));
    script.onerror = () => { razorpayScript = null; reject(new Error("Could not load Razorpay Checkout. Check your connection and try again.")); };
    document.head.appendChild(script);
  });
  return razorpayScript;
}

export interface MethodAvailability {
  enabled: boolean;
  /** Short customer-facing reason when disabled. */
  reason?: string;
}

export function getMethodAvailability(
  method: PaymentMethod,
  ctx: { hasUnpriced: boolean; shopWhatsApp: string | null },
): MethodAvailability {
  if (method === "whatsapp") {
    return ctx.shopWhatsApp ? { enabled: true } : { enabled: false, reason: "This shop hasn't added WhatsApp yet" };
  }
  if (!CHECKOUT_CAPABILITIES[method]) return { enabled: false, reason: "Coming soon" };
  if (ctx.hasUnpriced) return { enabled: false, reason: "Needs a price on every item" };
  return { enabled: true };
}
