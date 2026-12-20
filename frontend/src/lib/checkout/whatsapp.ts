import { inr, priceWithUnit, waLink } from "@/lib/format";
import { cartTotals, lineTotal } from "./cart";
import type { CartLine, CustomerDetails } from "./types";

interface OrderMessageInput {
  shopName: string;
  lines: CartLine[];
  /** Omit for the quick "order without details" message used by the cart drawer. */
  customer?: CustomerDetails;
}

/**
 * Plain-text order message. The item format is the one the cart drawer has always sent, so existing
 * shopkeepers see the same layout; delivery details are only added when the customer provided them.
 */
export function buildOrderMessage({ shopName, lines, customer }: OrderMessageInput): string {
  const { hasUnpriced, subtotal } = cartTotals(lines);
  const items = lines.map((line) => {
    const { product, quantity } = line;
    const total = lineTotal(line);
    const qty = `${quantity}${product.unit ? ` ${product.unit}` : ""}`;
    return `• ${product.name} × ${qty} — ${priceWithUnit(product.price, product.unit) ?? "price on request"} (line total: ${total === null ? "to be confirmed" : inr(total)})`;
  });

  const parts = [
    `Hi ${shopName}, I'd like to place this order:`,
    items.join("\n"),
    `Total: ${hasUnpriced ? "to be confirmed" : inr(subtotal)}`,
  ];

  if (customer) {
    parts.push([
      "Delivery details:",
      `Name: ${customer.fullName}`,
      `Mobile: ${customer.mobile}`,
      `Address: ${customer.address}`,
      ...(customer.landmark ? [`Landmark: ${customer.landmark}`] : []),
    ].join("\n"));
    parts.push("Payment: to be confirmed with the shop");
  }

  parts.push("Please confirm availability and delivery details.");
  return parts.join("\n\n");
}

/** wa.me link for the shop's number. The customer still has to press send in WhatsApp themselves. */
export function buildOrderWhatsAppLink(whatsappNumber: string, input: OrderMessageInput): string {
  return waLink(whatsappNumber, buildOrderMessage(input));
}
