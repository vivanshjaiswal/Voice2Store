import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Check, Minus, MessageCircle, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import type { Product, PublicWebsite, SectionType } from "@/types";
import { inr, priceWithUnit, shopWhatsApp, waLink } from "@/lib/format";
import { cn } from "@/lib/utils";

export function themeVars(w: PublicWebsite): CSSProperties {
  return { "--p": w.theme.primary_color, "--a": w.theme.accent_color } as CSSProperties;
}

/** Visible section types in the owner's chosen order. */
export function orderedSections(w: PublicWebsite): SectionType[] {
  return w.sections.filter((s) => s.visible).map((s) => s.type);
}

export function renderSections(w: PublicWebsite, render: Partial<Record<SectionType, () => ReactNode>>) {
  return orderedSections(w).map((t) => {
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

type CartLine = { product: Product; quantity: number };
type StoreCart = {
  lines: CartLine[];
  add: (product: Product) => void;
  setQuantity: (productId: string, quantity: number) => void;
};
const StoreCartContext = createContext<StoreCart | null>(null);

export function StoreCartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const add = (product: Product) => setLines((current) => {
    const existing = current.find((line) => line.product.id === product.id);
    return existing
      ? current.map((line) => line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line)
      : [...current, { product, quantity: 1 }];
  });
  const setQuantity = (productId: string, quantity: number) => setLines((current) =>
    quantity < 1 ? current.filter((line) => line.product.id !== productId)
      : current.map((line) => line.product.id === productId ? { ...line, quantity } : line));
  return <StoreCartContext.Provider value={{ lines, add, setQuantity }}>{children}</StoreCartContext.Provider>;
}

function useStoreCart() {
  const cart = useContext(StoreCartContext);
  if (!cart) throw new Error("Store cart must be used inside StoreCartProvider");
  return cart;
}

export function AddToCartButton({ product, className }: { product: Product; className?: string }) {
  const { add, lines } = useStoreCart();
  const [added, setAdded] = useState(false);
  const reset = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(reset.current), []);
  if (!product.available) return null;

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
        "inline-grid place-items-center rounded-full bg-[var(--p)] px-3 py-2 text-xs font-semibold text-white transition hover:brightness-110 motion-safe:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2",
        className,
        confirmed && "bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-700",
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

export function CustomerCart({ website }: { website: PublicWebsite }) {
  const { lines, setQuantity } = useStoreCart();
  const [open, setOpen] = useState(false);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const hasUnpriced = lines.some(({ product }) => product.price === null);
  const total = lines.reduce((sum, { product, quantity }) => sum + (product.price ?? 0) * quantity, 0);
  const checkoutHref = website.business.whatsapp && lines.length
    ? waLink(website.business.whatsapp, `Hi ${website.business.name}, I'd like to place this order:\n\n${lines.map(({ product, quantity }) => `• ${product.name} × ${quantity}${product.unit ? ` ${product.unit}` : ""} — ${priceWithUnit(product.price, product.unit) ?? "price on request"} (line total: ${product.price == null ? "to be confirmed" : inr(product.price * quantity)})`).join("\n")}\n\nTotal: ${hasUnpriced ? "to be confirmed" : inr(total)}\n\nPlease confirm availability and delivery details.`)
    : null;
  return <>
    <button type="button" onClick={() => setOpen(true)} data-empty={count === 0} data-testid="storefront-cart-button" aria-label={`Open cart, ${count} items`} className="fixed bottom-5 left-4 z-40 inline-flex items-center gap-2 rounded-full bg-[#17231B] px-4 py-3 text-sm font-semibold text-white shadow-xl transition hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2">
      <ShoppingBag className="size-4" aria-hidden /> Cart <span className="grid min-w-5 place-items-center rounded-full bg-white px-1 text-xs text-[#17231B]">{count}</span>
    </button>
    {open && <div className="fixed inset-0 z-50 flex justify-end bg-black/45" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="customer-cart-title" data-testid="storefront-cart" className="flex h-full w-full max-w-md flex-col bg-white p-5 text-slate-900 shadow-2xl">
        <header className="flex items-center justify-between border-b pb-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Your order</p><h2 id="customer-cart-title" className="mt-1 text-xl font-bold">Cart ({count})</h2></div><button type="button" onClick={() => setOpen(false)} aria-label="Close cart" className="rounded-full p-2 hover:bg-slate-100"><X className="size-5" /></button></header>
        {lines.length === 0 ? <p className="grid flex-1 place-items-center text-sm text-slate-500">Your cart is empty. Add something from the menu.</p> : <>
          <ul className="flex-1 divide-y overflow-y-auto">{lines.map(({ product, quantity }) => <li key={product.id} className="flex items-center gap-3 py-4">
            <ProductImage product={product} className="size-14 shrink-0 rounded-lg bg-slate-100" />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{product.name}</p><p className="mt-0.5 text-xs text-slate-500">{quantity}{product.unit ? ` ${product.unit}` : ""} · {priceWithUnit(product.price, product.unit) ?? "Price on request"}</p></div>
            <div className="flex items-center gap-1"><button type="button" onClick={() => setQuantity(product.id, quantity - 1)} aria-label={`Remove one ${product.name}`} className="rounded-md border p-1.5"><Minus className="size-3.5" /></button><span className="w-7 text-center text-sm">{quantity}</span><button type="button" onClick={() => setQuantity(product.id, quantity + 1)} aria-label={`Add one ${product.name}`} className="rounded-md border p-1.5"><Plus className="size-3.5" /></button><button type="button" onClick={() => setQuantity(product.id, 0)} aria-label={`Remove ${product.name}`} className="ml-1 rounded-md p-1.5 text-red-600"><Trash2 className="size-4" /></button></div>
          </li>)}</ul>
          <footer className="border-t pt-4"><div className="mb-4 flex justify-between text-sm"><span className="text-slate-600">{hasUnpriced ? "Estimated total" : "Total"}</span><strong>{hasUnpriced ? "Confirm with shop" : inr(total)}</strong></div>
            {checkoutHref ? <a href={checkoutHref} target="_blank" rel="noopener noreferrer" data-testid="storefront-whatsapp-checkout" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 py-3.5 font-semibold text-[#063B1C] hover:brightness-95"><MessageCircle className="size-5" /> Checkout on WhatsApp</a> : <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">This shop hasn’t added a WhatsApp number yet. Please call or visit to place your order.</p>}
            <p className="mt-2 text-center text-xs text-slate-500">The shop will confirm your order and delivery details.</p>
          </footer>
        </>}
      </section>
    </div>}
  </>;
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

export function ProductImage({ product, className, placeholderClass }: {
  product: Product; className?: string; placeholderClass?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!product.image_url || failed) {
    return (
      <div className={cn("flex items-center justify-center select-none", className, placeholderClass)} aria-hidden>
        <span className="text-3xl font-semibold opacity-60">{product.name.charAt(0).toUpperCase()}</span>
      </div>
    );
  }
  return (
    <img
      src={product.image_url}
      alt={product.name}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn("object-cover", className)}
    />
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
          "pointer-events-auto -translate-y-full inline-flex items-center gap-2 rounded-full bg-[#25D366] px-5 py-3 text-sm font-semibold text-[#063B1C] shadow-lg shadow-emerald-600/20 transition-transform duration-200 hover:-translate-y-[calc(100%+4px)] focus-visible:outline-2 focus-visible:outline-offset-2",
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
      Website made with <a href="/" className="underline underline-offset-2">Voice2Store</a>
    </p>
  );
}
