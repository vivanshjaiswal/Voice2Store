import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useMutation, useQueries, useQuery } from "@tanstack/react-query";
import { ArrowRight, Loader2, LogOut, Package, ShoppingBag, Store, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProductImage } from "@/components/storefront/ProductImage";
import { QuantityStepper } from "@/components/checkout/QuantityStepper";
import { apiGet, apiPatch } from "@/lib/api";
import { errorMessage, inr, priceWithUnit } from "@/lib/format";
import { customerSessionKey, customerStorefrontPath, useCustomerSession } from "@/lib/customer";
import { queryClient } from "@/lib/queryClient";
import { endCustomerSession } from "@/lib/session";
import { readStoredCart, storedCartWebsiteIds, writeStoredCart } from "@/lib/checkout/cart";
import { useCustomerStoreTheme } from "@/lib/customerStoreTheme";
import { primaryActionClasses, storefrontTemplate, themeVars } from "@/components/storefront/theme";
import type { Customer, CustomerOrder, StoreData } from "@/types";

const statusLabels: Record<string, string> = {
  new: "Waiting for seller confirmation", accepted: "Accepted", processing: "Processing", ready: "Ready for pickup",
  shipped: "Shipped", delivered: "Delivered", rejected: "Rejected", cancelled: "Cancelled", expired: "Expired",
  refund_pending: "Payment review needed",
};

const statusTone: Record<string, "success" | "warning" | "danger" | "info"> = {
  new: "warning", pending: "warning", accepted: "success", confirmed: "success", processing: "info",
  ready: "info", shipped: "info", delivered: "success", rejected: "danger", cancelled: "danger",
  expired: "danger", refund_pending: "warning",
};

function statusStyle(status: string) {
  const tone = statusTone[status] ?? "info";
  return { backgroundColor: `var(--store-status-${tone}-bg)`, color: `var(--store-status-${tone}-fg)` };
}

function CustomerShell({ children, storeSlug }: { children: React.ReactNode; storeSlug: string }) {
  const { data: customer } = useCustomerSession(storeSlug);
  const { website, isLoading: themeLoading, refetch } = useCustomerStoreTheme(storeSlug, customer?.store_id);
  const storePath = customerStorefrontPath(storeSlug);
  const storeName = website?.business.name ?? customer?.store_name ?? "Shop";
  if (!website) return <div data-store-theme="loading" className="grid min-h-screen place-items-center bg-[#F5F5F3] p-5 text-center text-[#292824]">
    {themeLoading ? <div role="status"><Loader2 className="mx-auto size-6 animate-spin" /><p className="mt-3 text-sm">Opening {storeName}…</p></div> : <div role="alert"><p>We couldn’t load this shop’s design.</p><button className="mt-3 font-semibold underline" onClick={() => void refetch()}>Try again</button><Link to={storePath} className="ml-4 font-semibold underline">Return to shop</Link></div>}
  </div>;
  return <div key={`${storeSlug}:${customer?.store_id ?? "loading"}`} data-store-theme={storefrontTemplate(website)} data-store-id={website?.id}
    style={{ ...themeVars(website), fontFamily: "var(--store-font)" }}
    className="store-ui min-h-screen bg-[var(--store-bg)] font-[var(--store-font)] text-[var(--store-text)]">
    <header className="sticky top-0 z-20 border-b border-[var(--store-border)] bg-[var(--store-surface)]/95 text-[var(--store-text)] backdrop-blur"><div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center gap-3 px-4 py-2">
      <Link to={storePath} aria-label={`Return to ${storeName}`} className="font-semibold text-[var(--store-text)] hover:text-[var(--store-link)]">{storeName}</Link>
      <nav className="ml-auto flex flex-wrap items-center justify-end gap-1 text-sm sm:gap-3">
        <Link className="rounded-[var(--store-control-radius)] px-3 py-2 text-[var(--store-text)] transition-colors hover:bg-[var(--store-hover)]" to={`${storePath}/customer/account`}><UserRound className="mr-1 inline size-4" />Account</Link>
        <Link className="rounded-[var(--store-control-radius)] px-3 py-2 text-[var(--store-text)] transition-colors hover:bg-[var(--store-hover)]" to={`${storePath}/customer/cart`}><ShoppingBag className="mr-1 inline size-4" />Cart</Link>
        <Link className="rounded-[var(--store-control-radius)] px-3 py-2 text-[var(--store-text)] transition-colors hover:bg-[var(--store-hover)]" to={`${storePath}/customer/orders`}><Package className="mr-1 inline size-4" />Orders</Link>
        <Link className={`rounded-[var(--store-control-radius)] px-3 py-2 font-semibold ${primaryActionClasses}`} to={storePath}><Store className="mr-1 inline size-4" />Shop home</Link>
        {customer && <button className="rounded-[var(--store-control-radius)] px-3 py-2 text-[var(--store-text)] transition-colors hover:bg-[var(--store-hover)] disabled:opacity-60" onClick={() => void endCustomerSession(storeSlug)} aria-label="Log out"><LogOut className="size-4" /></button>}
      </nav>
    </div></header>
    <main className="mx-auto max-w-6xl px-4 py-7 sm:py-10">{children}</main>
  </div>;
}

export function CustomerAccountPage() {
  const { slug = "" } = useParams();
  const { data: customer, isLoading } = useCustomerSession(slug);
  const storePath = customerStorefrontPath(slug);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const save = useMutation({
    mutationFn: () => apiPatch<Customer>(`/customers/me?store_slug=${encodeURIComponent(slug)}`, { name: name || customer?.name || "", mobile: mobile || null }),
    onSuccess: (value) => { queryClient.setQueryData(customerSessionKey(slug), value); toast.success("Profile saved"); },
    onError: (error) => toast.error(errorMessage(error)),
  });
  if (!slug) return <Navigate to="/stores" replace />;
  if (isLoading) return <div className="grid min-h-screen place-items-center"><Loader2 className="size-6 animate-spin" /></div>;
  if (!customer) return <Navigate to={`${storePath}/customer/login?next=${encodeURIComponent(`${storePath}/customer/account`)}`} replace />;
  return <CustomerShell storeSlug={slug}><div className="grid gap-5 lg:grid-cols-[1fr_340px]">
    <section className="rounded-[var(--store-card-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] p-5 text-[var(--store-text)] sm:p-7"><p className="text-sm text-[var(--store-muted)]">{customer.store_name} customer account</p><h1 className="mt-1 font-[var(--store-heading-font)] text-2xl font-bold">Hello, {customer.name}</h1><p className="mt-1 text-sm text-[var(--store-muted)]">{customer.email}</p>
      <form className="mt-6 max-w-lg space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}><h2 className="font-semibold">Profile</h2>
        <div className="space-y-1.5"><Label htmlFor="customer-profile-name">Name</Label><Input className="border-[var(--store-border)] bg-[var(--store-surface)] text-[var(--store-text)] placeholder:text-[var(--store-muted)]" id="customer-profile-name" value={name || customer.name} onChange={(e) => setName(e.target.value)} minLength={2} /></div>
        <div className="space-y-1.5"><Label htmlFor="customer-profile-mobile">Mobile number (optional)</Label><Input className="border-[var(--store-border)] bg-[var(--store-surface)] text-[var(--store-text)] placeholder:text-[var(--store-muted)]" id="customer-profile-mobile" inputMode="numeric" maxLength={10} placeholder="10 digit mobile number" value={mobile || customer.mobile || ""} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))} /></div>
        <Button className={`rounded-[var(--store-control-radius)] px-5 font-semibold ${primaryActionClasses}`} disabled={save.isPending}>{save.isPending && <Loader2 className="size-4 animate-spin" />}Save profile</Button>
      </form>
    </section>
    <aside className="rounded-[var(--store-card-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] p-5 text-[var(--store-text)]"><h2 className="font-semibold">{customer.store_name} account links</h2><div className="mt-4 grid gap-2"><Link to={`${storePath}/customer/orders`} className="flex items-center justify-between rounded-[var(--store-control-radius)] border border-[var(--store-border)] p-3 text-sm transition-colors hover:bg-[var(--store-hover)]">My orders <ArrowRight className="size-4" /></Link><Link to={`${storePath}/customer/cart`} className="flex items-center justify-between rounded-[var(--store-control-radius)] border border-[var(--store-border)] p-3 text-sm transition-colors hover:bg-[var(--store-hover)]">Saved cart <ArrowRight className="size-4" /></Link><Link to="/stores" className="flex items-center justify-between rounded-[var(--store-control-radius)] border border-[var(--store-border)] p-3 text-sm transition-colors hover:bg-[var(--store-hover)]">Browse shops <ArrowRight className="size-4" /></Link></div></aside>
  </div></CustomerShell>;
}

export function CustomerOrdersPage() {
  const { slug = "" } = useParams();
  const { data: customer, isLoading: authLoading } = useCustomerSession(slug);
  const storePath = customerStorefrontPath(slug);
  const orders = useQuery({
    queryKey: ["customer-orders", slug, customer?.id],
    queryFn: () => apiGet<{ orders: CustomerOrder[] }>(`/customers/me/orders?store_slug=${encodeURIComponent(slug)}`),
    enabled: !!customer && !!slug, refetchInterval: 30_000, refetchIntervalInBackground: false,
  });
  if (!slug) return <Navigate to="/stores" replace />;
  if (authLoading) return <div className="grid min-h-screen place-items-center"><Loader2 className="size-6 animate-spin" /></div>;
  if (!customer) return <Navigate to={`${storePath}/customer/login?next=${encodeURIComponent(`${storePath}/customer/orders`)}`} replace />;
  return <CustomerShell storeSlug={slug}><div>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-[var(--store-muted)]">Order updates refresh automatically</p><h1 className="mt-1 font-[var(--store-heading-font)] text-3xl font-bold">{customer.store_name} · My orders</h1></div><Link to={storePath} className={`inline-flex items-center gap-2 rounded-[var(--store-control-radius)] px-4 py-2.5 text-sm font-semibold ${primaryActionClasses}`}><Store className="size-4" />Back to {customer.store_name}</Link></div>
    {orders.isLoading && <div className="mt-6 flex items-center gap-2 text-sm text-[var(--store-muted)]"><Loader2 className="size-4 animate-spin" />Loading your orders…</div>}
    {orders.isError && <div role="alert" className="mt-5 rounded-[var(--store-card-radius)] border border-[var(--store-status-danger-fg)] bg-[var(--store-status-danger-bg)] p-4 text-sm text-[var(--store-status-danger-fg)]">We couldn't load your orders. <button className="font-semibold underline" onClick={() => void orders.refetch()}>Try again</button></div>}
    {orders.data?.orders.length === 0 && <div className="mt-6 rounded-[var(--store-card-radius)] border-2 border-dashed border-[var(--store-border)] bg-[var(--store-surface)] p-10 text-center text-[var(--store-text)]"><Package className="mx-auto size-8 text-[var(--store-muted)]" /><h2 className="mt-3 font-semibold">No orders from {customer.store_name} yet</h2><Link className="mt-3 inline-block text-sm font-semibold text-[var(--store-link)] underline" to={storePath}>Visit {customer.store_name}</Link></div>}
    <div className="mt-5 space-y-4">{orders.data?.orders.map((order) => <article key={order.order_id} className="rounded-[var(--store-card-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] p-4 text-[var(--store-text)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold"><Link to={storePath} className="inline-flex items-center gap-2 text-[var(--store-link)] hover:underline"><Store className="size-4" aria-hidden />{customer.store_name}</Link></h2><p className="mt-1 text-xs text-[var(--store-muted)]">Order {order.order_id} · {new Date(order.created_at).toLocaleString("en-IN")}</p></div><span style={statusStyle(order.seller_status)} className="rounded-full px-3 py-1 text-xs font-semibold">{statusLabels[order.seller_status] ?? order.seller_status}</span></div>
      <div className="mt-4 divide-y divide-[var(--store-border)]">{order.items.map((item, index) => <div key={`${item.product_id}-${index}`} className="flex items-center gap-3 py-3 text-sm"><div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-[var(--store-control-radius)] bg-[var(--store-raised)]">{item.image_url ? <img src={item.image_url} alt={item.name} className="size-full object-cover" /> : <Package className="size-5 text-[var(--store-muted)]" aria-hidden />}</div><div className="min-w-0 flex-1"><p className="font-medium">{item.name}</p><p className="mt-0.5 text-xs text-[var(--store-muted)]">{item.quantity}{item.unit ? ` ${item.unit}` : ""} × {priceWithUnit(item.unit_price_paise / 100, item.unit)}</p></div><p className="shrink-0 font-semibold tabular-nums">{inr(item.line_total_paise / 100)}</p></div>)}</div>
      <div className="mt-3 grid gap-4 border-t border-[var(--store-border)] pt-4 sm:grid-cols-2"><div className="text-sm"><p><span className="text-[var(--store-muted)]">Payment:</span> {order.payment_method === "cod" ? "Cash on delivery" : "Online"} · {order.payment_status}</p><p className="mt-1"><span className="text-[var(--store-muted)]">Delivery:</span> {order.customer.address}{order.customer.landmark ? ` · ${order.customer.landmark}` : ""}</p><p className="mt-1">{order.customer.full_name} · {order.customer.mobile}</p></div><p className="text-right text-lg font-bold tabular-nums">Total {inr(order.total / 100)}</p></div>
      {order.seller_status === "refund_pending" && <p className="mt-3 rounded-lg bg-[var(--store-status-warning-bg)] p-3 text-sm text-[var(--store-status-warning-fg)]">The payment needs review by the shop. No refund has been issued yet.</p>}
    </article>)}</div>
  </div></CustomerShell>;
}

export function CustomerCartPage() {
  const { slug = "" } = useParams();
  const { data: customer, isLoading: authLoading } = useCustomerSession(slug);
  const [revision, setRevision] = useState(0);
  const ids = useMemo(() => customer ? storedCartWebsiteIds().filter((id) => id === customer.store_id) : [], [customer?.id, customer?.store_id, revision]);
  const results = useQueries({ queries: ids.map((id) => ({ queryKey: ["saved-cart-store", id], queryFn: () => apiGet<StoreData>(`/public/site-carts/${encodeURIComponent(id)}`), retry: false })) });
  const hasCarts = results.some((result) => !!result.data);
  function setQuantity(websiteId: string, productId: string, quantity: number) {
    const next = readStoredCart(websiteId).map((item) => item.productId === productId ? { ...item, quantity } : item).filter((item) => item.quantity > 0);
    writeStoredCart(websiteId, next);
    setRevision((value) => value + 1);
  }
  if (!slug) return <Navigate to="/stores" replace />;
  const storePath = customerStorefrontPath(slug);
  if (authLoading) return <div className="grid min-h-screen place-items-center"><Loader2 className="size-6 animate-spin" /></div>;
  if (!customer) return <Navigate to={`${storePath}/customer/login?next=${encodeURIComponent(`${storePath}/customer/cart`)}`} replace />;
  return <CustomerShell storeSlug={slug}><div><p className="text-sm text-[var(--store-muted)]">Carts are private to {customer.store_name}</p><h1 className="mt-1 font-[var(--store-heading-font)] text-3xl font-bold">{customer.store_name} · My cart</h1>
    {results.some((result) => result.isLoading) && <div className="mt-5 flex items-center gap-2 text-sm text-[var(--store-muted)]"><Loader2 className="size-4 animate-spin" />Loading saved cart…</div>}
    {ids.length === 0 && <div className="mt-6 rounded-[var(--store-card-radius)] border-2 border-dashed border-[var(--store-border)] bg-[var(--store-surface)] p-10 text-center text-[var(--store-text)]"><ShoppingBag className="mx-auto size-8 text-[var(--store-muted)]" /><h2 className="mt-3 font-semibold">Your {customer.store_name} cart is empty</h2><Link className="mt-3 inline-block text-sm font-semibold text-[var(--store-link)] underline" to={storePath}>Visit {customer.store_name}</Link></div>}
    <div className="mt-5 space-y-5">{results.map(({ data, error }, index) => {
      const websiteId = ids[index];
      if (!data) return error ? <p key={websiteId} className="rounded-[var(--store-card-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] p-4 text-sm text-[var(--store-text)]">This shop is no longer available. Your other shops’ carts are not shown here.</p> : null;
      const stored = readStoredCart(websiteId);
      const byId = new Map(data.products.map((product) => [product.id, product]));
      const rows = stored.flatMap((line) => { const product = byId.get(line.productId); return product?.available ? [{ product, quantity: line.quantity }] : []; });
      const total = rows.reduce((sum, line) => sum + (line.product.price ?? 0) * line.quantity, 0);
      const hasUnpriced = rows.some((line) => line.product.price === null);
      const unavailable = !data.website.business.store_open;
      return <section key={websiteId} className="rounded-[var(--store-card-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] p-4 text-[var(--store-text)] sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{data.website.business.name}</h2><p className="text-sm text-[var(--store-muted)]">{rows.length} product{rows.length === 1 ? "" : "s"}</p></div>{!unavailable && <Link to={`${storePath}/checkout`} className={`inline-flex items-center gap-2 rounded-[var(--store-control-radius)] px-4 py-2.5 text-sm font-semibold ${primaryActionClasses}`}>Checkout <ArrowRight className="size-4" /></Link>}</div>
        {unavailable && <p className="mt-3 rounded-lg bg-[var(--store-status-warning-bg)] p-3 text-sm text-[var(--store-status-warning-fg)]">This shop is closed. Checkout is unavailable.</p>}
        <div className="mt-3 divide-y divide-[var(--store-border)]">{rows.map(({ product, quantity }) => <div key={product.id} className="flex items-center gap-3 py-3"><ProductImage product={product} className="size-14 shrink-0 rounded-xl bg-[var(--store-hover)]" /><div className="min-w-0 flex-1"><p className="font-medium">{product.name}</p><p className="text-xs text-[var(--store-muted)]">{priceWithUnit(product.price, product.unit) ?? "Price on request"}</p><p className="mt-0.5 text-xs font-medium tabular-nums">Line total: {product.price === null ? "To be confirmed" : inr(product.price * quantity)}</p></div><QuantityStepper name={product.name} quantity={quantity} unit={product.unit} onChange={(value) => setQuantity(websiteId, product.id, value)} /></div>)}</div>
        <p className="mt-3 border-t pt-3 text-right font-semibold tabular-nums">{hasUnpriced ? `Partly priced · ${inr(total)} plus prices to confirm` : `Subtotal ${inr(total)}`}</p>
      </section>;
    })}</div>
    {!hasCarts && ids.length > 0 && !results.some((result) => result.isLoading) && <p className="mt-4 text-sm text-[var(--store-muted)]">Your {customer.store_name} cart has no available products.</p>}
  </div></CustomerShell>;
}
