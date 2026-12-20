import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronDown, Info, Loader2, MessageCircle, ShoppingBag, X } from "lucide-react";
import type { StoreData } from "@/types";
import { inr } from "@/lib/format";
import { cartTotals } from "@/lib/checkout/cart";
import { CheckoutUnavailableError, checkoutGateway, getMethodAvailability } from "@/lib/checkout/gateway";
import type { CreateOrderResult, CustomerDetails, CustomerErrors, PaymentMethod } from "@/lib/checkout/types";
import { FIELD_ORDER, LIMITS, normalizeCustomer, validateCustomer, validateField } from "@/lib/checkout/validation";
import { buildOrderWhatsAppLink } from "@/lib/checkout/whatsapp";
import { useStoreCart } from "@/components/storefront/cart-context";
import { primaryActionClasses, storefrontTemplate, themeVars } from "@/components/storefront/theme";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { FormField } from "./FormField";
import { OrderStatusCard } from "./OrderStatus";
import { OrderSummary } from "./OrderSummary";
import { PaymentMethodSelector } from "./PaymentMethodSelector";
import { useCustomerSession } from "@/lib/customer";

const HEADING_FONT: Record<string, string> = {
  electronics: "font-tech", grocery: "font-fresh", clothing: "font-editorial", bakery: "font-artisan",
};
const FIELD_CLASS = "h-12 rounded-[var(--store-control-radius)] border-[var(--store-border)] bg-[var(--store-surface)] px-3.5 text-base text-[var(--store-text)] shadow-none placeholder:text-[var(--store-muted)] md:text-base";
const CARD = "rounded-[var(--store-card-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] p-5 text-[var(--store-text)] shadow-sm sm:p-7";
const EMPTY: CustomerDetails = { fullName: "", mobile: "", address: "", landmark: "" };
const newCheckoutToken = () => crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");

const CTA_LABEL: Record<PaymentMethod, string> = {
  online: "Continue to payment", cod: "Place order", whatsapp: "Continue to WhatsApp",
};

type Outcome =
  | { kind: "whatsapp"; href: string }
  | { kind: "server"; result: CreateOrderResult };

/** Opens a link in a new tab from inside a click/submit handler without being treated as a pop-up. */
function openInNewTab(href: string) {
  const a = document.createElement("a");
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function CheckoutFlow({ data, storePath }: { data: StoreData; storePath: string }) {
  const { website: w } = data;
  const cart = useStoreCart();
  const { data: account } = useCustomerSession(w.slug ?? "");
  const { lines, subtotal, hasUnpriced, count } = cart;
  const totals = cartTotals(lines);

  const [values, setValues] = useState<CustomerDetails>(EMPTY);
  const [errors, setErrors] = useState<CustomerErrors>({});
  const [method, setMethod] = useState<PaymentMethod>(() => {
    const ctx = { hasUnpriced, shopWhatsApp: w.business.whatsapp };
    return (["online", "cod", "whatsapp"] as const).find((m) => getMethodAvailability(m, ctx).enabled) ?? "whatsapp";
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const checkoutAttempt = useRef({ idempotencyKey: newCheckoutToken(), accessToken: newCheckoutToken() });

  useEffect(() => {
    if (!account) return;
    setValues((previous) => ({ ...previous, fullName: previous.fullName || account.name, mobile: previous.mobile || account.mobile || "" }));
  }, [account]);

  const availability = getMethodAvailability(method, { hasUnpriced, shopWhatsApp: w.business.whatsapp });
  const anyMethod = (["online", "cod", "whatsapp"] as const).some((m) => getMethodAvailability(m, { hasUnpriced, shopWhatsApp: w.business.whatsapp }).enabled);
  const template = storefrontTemplate(w);
  const headingFont = HEADING_FONT[template] ?? "font-heading";

  const shell = (children: React.ReactNode) => (
    <div style={{ ...themeVars(w), fontFamily: "var(--store-font)" }} className="store-ui min-h-screen bg-[var(--store-bg)] text-[var(--store-text)]" data-store-theme={template} data-store-id={w.id} data-testid="checkout-page">
      <header className="border-b border-[var(--store-border)] bg-[var(--store-surface)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to={storePath} className="inline-flex items-center gap-1.5 rounded-[var(--store-control-radius)] py-1.5 pr-3 text-sm font-medium text-[var(--store-muted)] transition-colors hover:text-[var(--store-text)]" data-testid="checkout-back">
            <ArrowLeft className="size-4" aria-hidden /> Back to shop
          </Link>
          <p className={cn("truncate font-[var(--store-heading-font)] text-lg font-semibold tracking-tight text-[var(--store-text)]", headingFont)}>{w.business.name}</p>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">{children}</main>
    </div>
  );

  // --- Result screens -------------------------------------------------------------------------
  if (outcome?.kind === "whatsapp") {
    return shell(
      <div className="mx-auto max-w-xl">
        <OrderStatusCard
          status="pending"
          title="Your order is ready in WhatsApp"
          description={`It hasn't been sent yet. Press send in WhatsApp to share it with ${w.business.name}. Your order is only placed once the shop replies to confirm it.`}
        >
          <a href={outcome.href} target="_blank" rel="noopener noreferrer" data-testid="checkout-open-whatsapp" className="store-primary-action px-5 py-3">
            <MessageCircle className="size-4" aria-hidden /> Open WhatsApp again
          </a>
          <button type="button" onClick={() => setOutcome(null)} className="rounded-[var(--store-control-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] px-5 py-3 text-sm font-semibold text-[var(--store-text)] transition-colors hover:bg-[var(--store-hover)]">Edit order</button>
        </OrderStatusCard>
        <p className="mt-5 text-center text-sm text-[var(--store-muted)]">
          Sent it? <button type="button" className="font-medium text-[var(--store-link)] underline underline-offset-2" onClick={() => { cart.clear(); setOutcome(null); }} data-testid="checkout-clear-cart">Clear my cart</button>
        </p>
      </div>,
    );
  }

  if (outcome?.kind === "server") {
    const { result } = outcome;
    const failed = result.status === "payment_failed";
    return shell(
      <div className="mx-auto max-w-xl">
        {/* `status` comes straight from the backend response; the card never infers success itself. */}
        <OrderStatusCard status={result.status} orderId={result.orderId} />
        <div className="mt-5 flex justify-center gap-3">
          {failed && <button type="button" onClick={() => setOutcome(null)} className={`rounded-[var(--store-control-radius)] px-5 py-3 text-sm font-semibold ${primaryActionClasses}`}>Try again</button>}
          <Link to={storePath} className="rounded-[var(--store-control-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] px-5 py-3 text-sm font-semibold text-[var(--store-text)] transition-colors hover:bg-[var(--store-hover)]">Back to shop</Link>
        </div>
      </div>,
    );
  }

  if (lines.length === 0) {
    return shell(
      <div className="mx-auto max-w-md rounded-[var(--store-card-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] p-10 text-center text-[var(--store-text)] shadow-sm" data-testid="checkout-empty">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-[var(--store-hover)] text-[var(--store-muted)]"><ShoppingBag className="size-6" aria-hidden /></span>
        <h1 className="mt-5 font-[var(--store-heading-font)] text-xl font-semibold">Your cart is empty</h1>
        <p className="mt-1.5 text-sm text-[var(--store-muted)]">Add something from the shop and come back to check out.</p>
        <Link to={storePath} className={`mt-6 inline-flex rounded-[var(--store-control-radius)] px-6 py-3 text-sm font-semibold ${primaryActionClasses}`}>Browse the shop</Link>
      </div>,
    );
  }

  // --- Form -----------------------------------------------------------------------------------
  function update(field: keyof CustomerDetails, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    // Clear a shown error as soon as the fix is valid; don't introduce new ones while typing.
    if (errors[field] && !validateField(field, value)) setErrors((e) => ({ ...e, [field]: undefined }));
  }
  function blur(field: keyof CustomerDetails) {
    const message = validateField(field, values[field]);
    setErrors((e) => ({ ...e, [field]: message ?? undefined }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting || !availability.enabled) return;
    setSubmitError(null);

    const found = validateCustomer(values);
    setErrors(found);
    const firstInvalid = FIELD_ORDER.find((f) => found[f]);
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`#checkout-${firstInvalid}`)?.focus();
      return;
    }

    const customer = normalizeCustomer(values);
    setValues(customer);

    if (method === "whatsapp") {
      const number = w.business.whatsapp;
      if (!number) return;
      const href = buildOrderWhatsAppLink(number, { shopName: w.business.name, lines, customer });
      openInNewTab(href);
      setOutcome({ kind: "whatsapp", href });
      return;
    }

    setSubmitting(true);
    try {
      const result = await checkoutGateway.createOrder({
        websiteId: w.id,
        storeSlug: w.slug ?? "",
        paymentMethod: method,
        customer,
        items: lines.map(({ product, quantity }) => ({ productId: product.id, quantity })),
        ...checkoutAttempt.current,
      });
      const completed = method === "online" ? await checkoutGateway.completeOnlinePayment(result, customer, w.slug ?? "") : result;
      // Only empty the cart once an order exists and isn't waiting on an unfinished payment.
      if (method === "cod" || completed.status === "payment_successful" || completed.status === "confirmed") cart.clear();
      setOutcome({ kind: "server", result: completed });
    } catch (err) {
      setSubmitError(err instanceof CheckoutUnavailableError ? err.message : "We couldn't place your order. Please try again, or order on WhatsApp.");
    } finally {
      setSubmitting(false);
    }
  }

  const ctaLabel = CTA_LABEL[method];
  const cta = (className: string, testId: string) => (
    <button
      type="submit"
      form="checkout-form"
      disabled={submitting || !availability.enabled}
      data-testid={testId}
      className={cn("items-center justify-center gap-2 rounded-[var(--store-control-radius)] px-6 py-3.5 text-[0.95rem] font-semibold shadow-sm motion-safe:active:scale-[0.99]", primaryActionClasses, className)}
    >
      {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : method === "whatsapp" && <MessageCircle className="size-4" aria-hidden />}
      {ctaLabel}{!hasUnpriced && <span className="tabular-nums"> · {inr(subtotal)}</span>}
    </button>
  );

  return shell(<>
    <h1 className={cn("font-[var(--store-heading-font)] text-3xl font-semibold tracking-tight text-[var(--store-text)] sm:text-4xl", headingFont)}>Checkout</h1>

    {cart.removedOnLoad > 0 && (
      <div role="status" className="mt-5 flex items-start gap-3 rounded-2xl border border-[var(--store-status-warning-fg)] bg-[var(--store-status-warning-bg)] px-4 py-3 text-sm text-[var(--store-status-warning-fg)]">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p className="flex-1">{cart.removedOnLoad === 1 ? "1 item in your cart is" : `${cart.removedOnLoad} items in your cart are`} no longer available and {cart.removedOnLoad === 1 ? "was" : "were"} removed.</p>
        <button type="button" onClick={cart.dismissRemovedNotice} aria-label="Dismiss" className="rounded-full p-1 hover:bg-[var(--store-hover)]"><X className="size-4" /></button>
      </div>
    )}

    <div className="mt-6 grid items-start gap-6 pb-28 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-10 lg:pb-0">
      <form id="checkout-form" ref={formRef} onSubmit={onSubmit} noValidate className="order-2 space-y-6 lg:order-1" data-testid="checkout-form">
        <section className={CARD} aria-labelledby="delivery-heading">
          <h2 id="delivery-heading" className="text-lg font-semibold text-[var(--store-text)]">Delivery details</h2>
          <p className="mt-0.5 text-sm text-[var(--store-muted)]">Where should {w.business.name} send your order?</p>
          <div className="mt-5 space-y-4">
            <FormField id="checkout-fullName" label="Full name" error={errors.fullName}>
              {(a) => <Input {...a} name="name" value={values.fullName} onChange={(e) => update("fullName", e.target.value)} onBlur={() => blur("fullName")} autoComplete="name" maxLength={LIMITS.nameMax + 20} placeholder="e.g. Anita Sharma" className={FIELD_CLASS} />}
            </FormField>
            <FormField id="checkout-mobile" label="Mobile number" hint="The shop will use this to confirm your order." error={errors.mobile}>
              {(a) => (
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-base text-[var(--store-muted)]" aria-hidden>+91</span>
                  <Input {...a} name="tel" type="tel" inputMode="tel" value={values.mobile} onChange={(e) => update("mobile", e.target.value)} onBlur={() => blur("mobile")} autoComplete="tel-national" maxLength={18} placeholder="98765 43210" className={cn(FIELD_CLASS, "pl-12")} />
                </div>
              )}
            </FormField>
            <FormField id="checkout-address" label="Delivery address" hint="House or flat number, building, street and area." error={errors.address}>
              {(a) => <Textarea {...a} name="address" rows={3} value={values.address} onChange={(e) => update("address", e.target.value)} onBlur={() => blur("address")} autoComplete="street-address" maxLength={LIMITS.addressMax + 50} className={cn(FIELD_CLASS, "h-auto min-h-24 py-3 leading-relaxed")} />}
            </FormField>
            <FormField id="checkout-landmark" label="Landmark" optional error={errors.landmark}>
              {(a) => <Input {...a} name="landmark" value={values.landmark} onChange={(e) => update("landmark", e.target.value)} onBlur={() => blur("landmark")} autoComplete="off" maxLength={LIMITS.landmarkMax + 20} placeholder="e.g. Opposite the metro station" className={FIELD_CLASS} />}
            </FormField>
          </div>
        </section>

        <section className={CARD} aria-labelledby="payment-heading">
          <h2 id="payment-heading" className="text-lg font-semibold text-[var(--store-text)]">Payment method</h2>
          {hasUnpriced && (
            <p className="mt-1.5 flex items-start gap-2 text-sm text-[var(--store-muted)]"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />Some items don't have a listed price, so the shop will confirm your total on WhatsApp.</p>
          )}
          <div className="mt-5">
            <PaymentMethodSelector value={method} onChange={setMethod} hasUnpriced={hasUnpriced} shopWhatsApp={w.business.whatsapp} />
          </div>
          {!anyMethod && (
            <p role="alert" className="mt-4 rounded-xl bg-[var(--store-status-warning-bg)] px-4 py-3 text-sm text-[var(--store-status-warning-fg)]">This shop can't take orders online yet. Please call{w.business.phone ? ` ${w.business.phone}` : ""} or visit the shop to order.</p>
          )}
        </section>

        {submitError && <p role="alert" data-testid="checkout-error" className="rounded-xl border border-[var(--store-status-danger-fg)] bg-[var(--store-status-danger-bg)] px-4 py-3 text-sm text-[var(--store-status-danger-fg)]">{submitError}</p>}
        {Object.keys(errors).some((k) => errors[k as keyof CustomerErrors]) && (
          <p role="alert" className="sr-only">Some details need fixing before you can continue.</p>
        )}
        {cta("hidden w-full lg:flex", "checkout-submit")}
      </form>

      <aside className="order-1 lg:sticky lg:top-6 lg:order-2" aria-label="Order summary">
        <div className={cn(CARD, "p-0 sm:p-0")}>
          <button
            type="button"
            onClick={() => setSummaryOpen((o) => !o)}
            aria-expanded={summaryOpen}
            aria-controls="order-summary-panel"
            className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left lg:pointer-events-none lg:cursor-default sm:px-7"
          >
            <span className="flex items-center gap-2 text-base font-semibold text-[var(--store-text)]">
              <ShoppingBag className="size-4 text-[var(--store-muted)] lg:hidden" aria-hidden /> Order summary
              <ChevronDown className={cn("size-4 text-[var(--store-muted)] transition-transform lg:hidden", summaryOpen && "rotate-180")} aria-hidden />
            </span>
            <span className="font-semibold tabular-nums text-[var(--store-text)] lg:hidden">{hasUnpriced ? `${count} items` : inr(subtotal)}</span>
          </button>
          <div id="order-summary-panel" className={cn("border-t border-[var(--store-border)] px-5 pb-5 pt-4 sm:px-7 lg:block", summaryOpen ? "block" : "hidden")}>
            <OrderSummary lines={lines} totals={totals} onQuantityChange={cart.setQuantity} />
          </div>
        </div>
      </aside>
    </div>

    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--store-border)] bg-[var(--store-surface)]/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
      {cta("flex w-full", "checkout-submit-mobile")}
    </div>
  </>);
}
