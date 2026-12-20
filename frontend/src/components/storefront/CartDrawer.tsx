import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ArrowRight, MessageCircle, ShoppingBag, Trash2 } from "lucide-react";
import type { PublicWebsite } from "@/types";
import { inr, priceWithUnit } from "@/lib/format";
import { lineTotal } from "@/lib/checkout/cart";
import { buildOrderWhatsAppLink } from "@/lib/checkout/whatsapp";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { QuantityStepper } from "@/components/checkout/QuantityStepper";
import { cn } from "@/lib/utils";
import { themeVars } from "./theme";
import { useStoreCart } from "./cart-context";
import { ProductImage } from "./ProductImage";

/**
 * Floating cart button + slide-over cart. Rendered by every template.
 * With a checkout page available the primary action goes there; WhatsApp stays as a quick alternative.
 * Without one (editor preview, landing demo) it behaves as before: a direct WhatsApp order.
 */
export function CustomerCart({ website }: { website: PublicWebsite }) {
  const cart = useStoreCart();
  const { lines, count, subtotal, hasUnpriced, checkoutPath, setQuantity, remove } = cart;
  const [open, setOpen] = useState(false);

  const whatsappHref = website.business.whatsapp && lines.length
    ? buildOrderWhatsAppLink(website.business.whatsapp, { shopName: website.business.name, lines })
    : null;
  const totalLabel = hasUnpriced ? "Confirm with shop" : inr(subtotal);
  const storeOpen = website.business.store_open !== false;

  return <>
    <button
      type="button"
      onClick={() => setOpen(true)}
      data-empty={count === 0}
      data-testid="storefront-cart-button"
      aria-label={`Open cart, ${count} ${count === 1 ? "item" : "items"}`}
      className="fixed bottom-5 left-4 z-40 inline-flex min-h-12 items-center gap-2.5 rounded-[var(--store-control-radius)] border border-[var(--button-bg)] bg-[var(--button-bg)] py-2.5 pl-4 pr-2.5 text-sm font-semibold text-[var(--button-fg)] shadow-lg transition-colors duration-150 hover:bg-[var(--button-hover-bg)] motion-safe:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <ShoppingBag className="size-4" aria-hidden />
      Cart
        <span key={count} className="grid h-6 min-w-6 place-items-center rounded-full bg-[var(--store-surface)] px-1.5 text-xs font-bold tabular-nums text-[var(--store-text)] motion-safe:animate-[cart-pop_320ms_ease-out]">{count}</span>
    </button>

    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        showCloseButton={false}
        style={themeVars(website)}
        data-testid="storefront-cart"
        className="store-ui w-full gap-0 bg-[var(--store-surface)] p-0 font-sans text-[var(--store-text)] data-[side=right]:w-full data-[side=right]:sm:max-w-[26rem]"
      >
        <MotionConfig reducedMotion="user">
          <header className="flex items-start justify-between gap-4 border-b border-[var(--store-border)] px-5 py-4">
            <div>
              <SheetTitle className="text-lg font-semibold tracking-tight text-[var(--store-text)]">Your cart</SheetTitle>
              <SheetDescription className="mt-0.5 text-[var(--store-muted)]">
                {count === 0 ? "Nothing here yet" : `${count} ${count === 1 ? "item" : "items"} from ${website.business.name}`}
              </SheetDescription>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-[var(--store-control-radius)] px-3 py-1.5 text-sm font-medium text-[var(--store-text)] transition-colors hover:bg-[var(--store-hover)]">Close</button>
          </header>

          {lines.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
              <span className="grid size-14 place-items-center rounded-full bg-[var(--store-raised)] text-[var(--store-muted)]"><ShoppingBag className="size-6" aria-hidden /></span>
              <p className="mt-4 text-base font-semibold text-[var(--store-text)]">Your cart is empty</p>
              <p className="mt-1 max-w-[16rem] text-sm text-[var(--store-muted)]">Add something from the shop and it will show up here.</p>
              <button type="button" onClick={() => setOpen(false)} className="store-secondary-action mt-6">Keep shopping</button>
            </div>
          ) : <>
            <ul className="min-h-0 flex-1 overflow-y-auto px-5">
              <AnimatePresence initial={false}>
                {lines.map((line) => {
                  const { product, quantity } = line;
                  const total = lineTotal(line);
                  return (
                    <motion.li
                      key={product.id}
                      layout="position"
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      className="overflow-hidden border-b border-[var(--store-border)] last:border-b-0"
                    >
                      <div className="flex gap-3.5 py-4">
                        <ProductImage product={product} className="size-16 shrink-0 rounded-xl bg-[var(--store-raised)] text-[var(--store-muted)]" />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="flex items-start justify-between gap-3">
                            <p className="line-clamp-2 text-sm font-semibold leading-snug text-[var(--store-text)]">{product.name}</p>
                            <p className={cn("shrink-0 text-sm font-semibold tabular-nums", total === null && "text-xs font-medium text-[var(--store-muted)]")}>{total === null ? "Price on request" : inr(total)}</p>
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--store-muted)]">{priceWithUnit(product.price, product.unit) ?? "Price on request"}</p>
                          <div className="mt-auto flex items-center justify-between pt-2.5">
                            <QuantityStepper name={product.name} quantity={quantity} unit={product.unit} onChange={(q) => setQuantity(product.id, q)} />
                            <button type="button" onClick={() => remove(product.id)} aria-label={`Remove ${product.name}`} className="inline-flex min-h-10 items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-[var(--store-status-danger-fg)] hover:bg-[var(--store-status-danger-bg)]">
                              <Trash2 className="size-3.5" aria-hidden /> Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>

              <footer className="border-t border-[var(--store-border)] bg-[var(--store-surface)] px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 shadow-[0_-12px_24px_-18px_rgba(15,23,42,0.25)]">
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between text-[var(--store-muted)]"><dt>Subtotal</dt><dd className="tabular-nums">{hasUnpriced ? "Partly priced" : inr(subtotal)}</dd></div>
                <div className="flex items-baseline justify-between"><dt className="font-semibold text-[var(--store-text)]">{hasUnpriced ? "Estimated total" : "Total"}</dt><dd className="text-lg font-semibold tabular-nums text-[var(--store-text)]">{totalLabel}</dd></div>
              </dl>
              <p className="mt-1 text-xs text-[var(--store-muted)]">Delivery and availability are confirmed by the shop.</p>

              {!storeOpen ? <p className="mt-4 rounded-lg bg-[var(--store-status-warning-bg)] p-3 text-sm text-[var(--store-status-warning-fg)]">This shop is closed and is not accepting orders right now.</p> : checkoutPath ? <>
                <Link
                  to={checkoutPath}
                  data-testid="storefront-checkout-button"
                  className="store-primary-action group mt-4 flex w-full px-5 py-3.5 text-[0.95rem] shadow-sm motion-safe:active:scale-[0.99]"
                >
                  Checkout{!hasUnpriced && <span className="tabular-nums"> · {inr(subtotal)}</span>}
                  <ArrowRight className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden />
                </Link>
                {whatsappHref && <p className="mt-2 text-center text-xs text-[var(--store-muted)]">You can choose WhatsApp ordering after signing in at checkout.</p>}
              </> : whatsappHref ? (
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer" data-testid="storefront-whatsapp-checkout" className="store-primary-action mt-4 w-full px-5 py-3.5">
                  <MessageCircle className="size-5" aria-hidden /> Checkout on WhatsApp
                </a>
              ) : (
                <p className="mt-4 rounded-lg bg-[var(--store-status-warning-bg)] p-3 text-sm text-[var(--store-status-warning-fg)]">This shop hasn’t added a WhatsApp number yet. Please call or visit to place your order.</p>
              )}
            </footer>
          </>}
        </MotionConfig>
      </SheetContent>
    </Sheet>
  </>;
}
