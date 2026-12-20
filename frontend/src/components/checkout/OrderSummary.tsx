import { inr, priceWithUnit } from "@/lib/format";
import { lineTotal } from "@/lib/checkout/cart";
import type { CartLine, CartTotals } from "@/lib/checkout/types";
import { ProductImage } from "@/components/storefront/ProductImage";
import { QuantityStepper } from "./QuantityStepper";

export function OrderSummary({ lines, totals, onQuantityChange }: {
  lines: CartLine[];
  totals: CartTotals;
  /** When provided, each line gets a quantity stepper. */
  onQuantityChange?: (productId: string, quantity: number) => void;
}) {
  return (
    <div data-testid="checkout-summary">
      <ul className="divide-y divide-[var(--store-border)]">
        {lines.map((line) => {
          const { product, quantity } = line;
          const total = lineTotal(line);
          return (
            <li key={product.id} className="flex gap-3.5 py-4 first:pt-0">
              <div className="relative shrink-0">
                <ProductImage product={product} className="size-16 rounded-[var(--store-control-radius)] border border-[var(--store-border)] bg-[var(--store-hover)] text-[var(--store-muted)]" />
                <span className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--button-bg)] px-1 text-[0.7rem] font-semibold tabular-nums text-[var(--button-fg)]" aria-hidden>{quantity}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium leading-snug text-[var(--store-text)]">{product.name}</p>
                  <p className="shrink-0 text-sm font-medium tabular-nums text-[var(--store-text)]">{total === null ? <span className="text-xs text-[var(--store-muted)]">Price on request</span> : inr(total)}</p>
                </div>
                <p className="mt-0.5 text-xs text-[var(--store-muted)]">
                  <span className="sr-only">Quantity {quantity}. </span>{priceWithUnit(product.price, product.unit) ?? "Price on request"}
                </p>
                {onQuantityChange && <QuantityStepper className="mt-2" name={product.name} quantity={quantity} unit={product.unit} onChange={(q) => onQuantityChange(product.id, q)} />}
              </div>
            </li>
          );
        })}
      </ul>

      <dl className="mt-2 space-y-2 border-t border-[var(--store-border)] pt-4 text-sm">
        <div className="flex justify-between text-[var(--store-muted)]">
          <dt>Subtotal <span className="opacity-75">· {totals.count} {totals.count === 1 ? "item" : "items"}</span></dt>
          <dd className="tabular-nums text-[var(--store-text)]">{totals.hasUnpriced ? "Partly priced" : inr(totals.subtotal)}</dd>
        </div>
        <div className="flex justify-between text-[var(--store-muted)]">
          <dt>Delivery</dt>
          <dd className="text-[var(--store-muted)]">Confirmed by the shop</dd>
        </div>
        <div className="flex items-baseline justify-between border-t border-[var(--store-border)] pt-3">
          <dt className="text-base font-semibold text-[var(--store-text)]">{totals.hasUnpriced ? "Estimated total" : "Total"}</dt>
          <dd className="text-xl font-semibold tabular-nums text-[var(--store-text)]" data-testid="checkout-total">{totals.hasUnpriced ? "Shop will confirm" : inr(totals.subtotal)}</dd>
        </div>
      </dl>
    </div>
  );
}
