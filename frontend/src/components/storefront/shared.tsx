import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check, MessageCircle, Package, Plus, ShoppingBag, Store, UserRound } from "lucide-react";
import type { Product, PublicWebsite, SectionType } from "@/types";
import { shopWhatsApp } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useStoreCart } from "./cart-context";

// The cart itself now lives in StoreCartProvider / CartDrawer; re-exported so templates keep importing from "./shared".
export { StoreCartProvider } from "./StoreCartProvider";
export { CustomerCart } from "./CartDrawer";
export { ProductImage } from "./ProductImage";
export { themeVars } from "./theme";

/** Visible customer order history link, enabled on live storefronts only. */
export function CustomerOrdersLink({ website, className }: { website: PublicWebsite; className?: string }) {
  const { checkoutPath } = useStoreCart();
  if (!checkoutPath || !website.slug) return null;
  return (
    <Link
      to={`/s/${encodeURIComponent(website.slug)}/customer/orders`}
      aria-label={`My orders for ${website.business.name}`}
      title={`My orders for ${website.business.name}`}
      data-testid="customer-orders-link"
      className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium", className)}
    >
      <Package className="size-4" aria-hidden />
      <span>My orders</span>
    </Link>
  );
}

export function CustomerAccountLink({ website, className }: { website: PublicWebsite; className?: string }) {
  const { checkoutPath } = useStoreCart();
  if (!checkoutPath || !website.slug) return null;
  return <Link to={`/s/${encodeURIComponent(website.slug)}/customer/account`}
    aria-label={`${website.business.name} customer account`} title="Customer account"
    data-testid="customer-account-link"
    className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium", className)}>
    <UserRound className="size-4" aria-hidden /><span>Account</span>
  </Link>;
}

export function StoreCatalogLink({ website, catalogOnly, className }: { website: PublicWebsite; catalogOnly: boolean; className?: string }) {
  if (!website.slug) return null;
  return <Link to={catalogOnly ? `/s/${encodeURIComponent(website.slug)}` : `/s/${encodeURIComponent(website.slug)}/products`}
    aria-label={catalogOnly ? `Return to ${website.business.name} home` : `Browse products from ${website.business.name}`}
    data-testid="store-catalog-link" className={cn("inline-flex shrink-0 items-center gap-1.5", className)}>
    {catalogOnly ? <Store className="size-4" aria-hidden /> : <ShoppingBag className="size-4" aria-hidden />}
    <span>{catalogOnly ? "Shop home" : "Browse items"}</span>
  </Link>;
}

/** Product detail links only appear for published storefronts; editor and demo previews stay local. */
export function ProductDetailLink({ website, productId, children, className }: {
  website: PublicWebsite;
  productId: string;
  children: ReactNode;
  className?: string;
}) {
  const { checkoutPath } = useStoreCart();
  if (!checkoutPath || !website.slug) return <>{children}</>;
  return <Link to={`/s/${encodeURIComponent(website.slug)}/products/${encodeURIComponent(productId)}`} className={className} data-testid={`product-detail-link-${productId}`}>
    {children}
  </Link>;
}


/** Visible section types in the owner's chosen order. */
export function orderedSections(w: PublicWebsite): SectionType[] {
  return w.sections.filter((s) => s.visible).map((s) => s.type);
}

export type StorefrontView = "home" | "catalog";

export function renderSections(w: PublicWebsite, render: Partial<Record<SectionType, () => ReactNode>>, view?: StorefrontView) {
  const sections = orderedSections(w).filter((type) => view === "home" ? type !== "products" : view === "catalog" ? type === "products" : true);
  return sections.map((t) => {
    const fn = render[t];
    return fn ? <div key={t}>{fn()}</div> : null;
  });
}

export function useCategoryFilter(products: Product[]) {
  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter((c): c is string => !!c))),
    [products],
  );
  const [active, setActive] = useState<string | null>(null);
  const shown = active ? products.filter((p) => p.category === active) : products;
  return { categories, active, setActive, shown };
}

export function useProductSearch(products: Product[]) {
  const [query, setQuery] = useState("");

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();

    if (!q) return products;

    return products.filter((p) =>
      [p.name, p.description, p.category]
        .some((value) => value?.toLowerCase().includes(q))
    );
  }, [products, query]);

  return { query, setQuery, searched };
}

export function AddToCartButton({ product, className }: { product: Product; className?: string }) {
  const { add, lines } = useStoreCart();
  const [added, setAdded] = useState(false);
  const reset = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(reset.current), []);
  // Be tolerant of legacy API records that predate the availability field. Explicitly
  // unavailable products remain blocked, while a missing field follows the schema default.
  if (product.available === false) return null;

  const quantity = lines.find(line => line.product.id === product.id)?.quantity ?? 0;
  const confirmed = added && quantity > 0;
  function handleAdd() {
    add(product);
    setAdded(true);
    window.clearTimeout(reset.current);
    reset.current = window.setTimeout(() => setAdded(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={handleAdd}
      aria-label={`Add ${product.name} to cart`}
      data-testid={`add-to-cart-${product.id}`}
      className={cn(
        "inline-grid place-items-center rounded-full bg-[var(--button-bg)] px-3 py-2 text-xs font-semibold text-[var(--button-fg)] transition-colors duration-150 hover:bg-[var(--button-hover-bg)] motion-safe:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
        className,
        confirmed && "ring-2 ring-[var(--button-bg)] ring-offset-2 ring-offset-[var(--store-bg)]",
      )}
    >
      <span className={cn("col-start-1 row-start-1 inline-flex items-center gap-1.5", confirmed && "invisible")}>
        <Plus className="size-3.5" aria-hidden /> Add to cart
      </span>
      <span role="status" className="col-start-1 row-start-1">
        {confirmed && (
          <span key={quantity} className="inline-flex items-center gap-1 motion-safe:animate-[cart-pop_320ms_ease-out]">
            <Check className="size-4" aria-hidden />
            <span className="sr-only">{product.name} added,</span>
            {quantity} in cart
          </span>
        )}
      </span>
    </button>
  );
}

export function CategoryChips({
  categories, active, setActive, className, chipClass, activeClass,
}: {
  categories: string[];
  active: string | null;
  setActive: (c: string | null) => void;
  className?: string;
  chipClass: string;
  activeClass: string;
}) {
  if (categories.length < 2) return null;
  return (
    <div className={cn("flex flex-wrap gap-2", className)} role="tablist" aria-label="Product categories">
      {[null, ...categories].map((c) => (
        <button
          key={c ?? "all"}
          type="button"
          role="tab"
          aria-selected={active === c}
          data-testid={`storefront-category-${c ?? "all"}`}
          onClick={() => setActive(c)}
          className={cn(chipClass, active === c && activeClass)}
        >
          {c ?? "All"}
        </button>
      ))}
    </div>
  );
}

/** Floats at the bottom of whatever scrolls (window on the public page, the frame in the editor preview). */
export function WhatsAppFab({ website, label, className }: { website: PublicWebsite; label: string; className?: string }) {
  const href = shopWhatsApp(website);
  if (!href) return null;
  return (
    <div className="pointer-events-none sticky bottom-4 z-30 flex h-0 justify-end px-4">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="storefront-whatsapp-button"
        className={cn(
          "pointer-events-auto -translate-y-full inline-flex min-h-11 items-center gap-2 rounded-[var(--store-control-radius)] border border-[var(--button-bg)] bg-[var(--button-bg)] px-5 py-3 text-sm font-semibold text-[var(--button-fg)] shadow-lg transition-colors duration-200 hover:-translate-y-[calc(100%+4px)] hover:bg-[var(--button-hover-bg)] focus-visible:outline-2 focus-visible:outline-offset-2",
          className,
        )}
      >
        <MessageCircle className="size-5" aria-hidden />
        {label}
      </a>
    </div>
  );
}

export function EmptyProducts({ className }: { className?: string }) {
  return (
    <p className={cn("rounded-xl border border-dashed p-8 text-center text-sm opacity-80", className)} data-testid="storefront-products-empty">
      Products will appear here soon. Contact the shop to ask what's available today.
    </p>
  );
}

export function PoweredBy({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs opacity-70", className)}>
      Website made with <a href="/stores" className="underline underline-offset-2">Voice2Store</a>
    </p>
  );
}
