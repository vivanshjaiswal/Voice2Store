// Frontend-only checkout contracts. These are NOT mirrors of backend schemas: the backend has no
// order or payment endpoints yet. When those ship, align these types with backend/models/schemas.py
// (and move the shared shapes into src/types.ts like every other API model).

import type { Product } from "@/types";

export type PaymentMethod = "online" | "cod" | "whatsapp";

/** Methods that need the backend (everything except WhatsApp, which is a client-side hand-off). */
export type ServerPaymentMethod = Exclude<PaymentMethod, "whatsapp">;

export interface CartLine {
  product: Product;
  quantity: number;
}

export interface CartTotals {
  /** Total number of units in the cart. */
  count: number;
  /** Sum of priced lines, rounded to paise. Excludes lines whose product has no price. */
  subtotal: number;
  /** True when at least one line has no price, so `subtotal` is not the real total. */
  hasUnpriced: boolean;
}

export interface CustomerDetails {
  fullName: string;
  /** 10-digit Indian mobile number once normalised. */
  mobile: string;
  address: string;
  landmark: string;
}

export type CustomerErrors = Partial<Record<keyof CustomerDetails, string>>;

/**
 * What the client will send to the (future) order API. Prices are deliberately absent: the server
 * must price the order from its own product records, never from the browser.
 */
export interface CreateOrderRequest {
  websiteId: string;
  storeSlug: string;
  paymentMethod: ServerPaymentMethod;
  customer: CustomerDetails;
  items: { productId: string; quantity: number }[];
  idempotencyKey: string;
  accessToken: string;
}

/** Lifecycle states the order-status UI can render. The backend is the only source of truth for these. */
export type OrderStatusKind = "pending" | "payment_successful" | "payment_failed" | "confirmed";

/** Provider-agnostic payment hand-off (Razorpay order id, Cashfree payment session, redirect URL, ...). */
export interface PaymentSession {
  provider: "razorpay";
  keyId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
}

export interface CreateOrderResult {
  orderId: string;
  status: OrderStatusKind;
  /** Present for online payments: what the client needs to open the provider's checkout. */
  paymentSession?: PaymentSession;
  accessToken?: string;
}

/** The single seam where real order/payment APIs plug in. See gateway.ts. */
export interface CheckoutGateway {
  createOrder(request: CreateOrderRequest): Promise<CreateOrderResult>;
  completeOnlinePayment(result: CreateOrderResult, customer: CustomerDetails, storeSlug: string): Promise<CreateOrderResult>;
}
