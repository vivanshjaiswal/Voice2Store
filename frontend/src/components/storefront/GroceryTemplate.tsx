import { ArrowRight, ArrowUpRight, Clock3, Leaf, MapPin, Phone, Search, ShoppingBasket, Truck } from "lucide-react";
import type { StoreData } from "@/types";
import { addressText, holidaysText, hoursText, openNow, priceWithUnit, shopWhatsApp, telLink } from "@/lib/format";
import { AddToCartButton, CategoryChips, CustomerAccountLink, CustomerCart, CustomerOrdersLink, EmptyProducts, PoweredBy, ProductDetailLink, ProductImage, StoreCatalogLink, WhatsAppFab, renderSections, themeVars, useCategoryFilter, useProductSearch, type StorefrontView } from "./shared";

/** Greenbasket: a fresh-produce market with a fast aisle-first shopping flow. */
export default function GroceryTemplate({ data, view = "home" }: { data: StoreData; view?: StorefrontView }) {
  const { website: w, products } = data;
  const { categories, active, setActive, shown } = useCategoryFilter(products);
  const { query, setQuery, searched } = useProductSearch(shown);
  const feature = products.find((product) => product.image_url);
  const wa = shopWhatsApp(w);
  const open = openNow(w.hours);
  const catalogHref = w.slug ? `/s/${encodeURIComponent(w.slug)}/products` : "#products";

  return <div className="shop store-ui shop-grocery @container min-h-screen bg-[var(--store-bg)] font-[var(--store-font)] text-[var(--store-text)] antialiased" style={themeVars(w)} data-store-theme="grocery" data-store-id={w.id}>
    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-[var(--button-bg)] px-4 py-2.5 text-center text-xs font-semibold tracking-wide text-[var(--button-fg)]">
      <Leaf className="size-3.5" aria-hidden />
      <span>{open === null ? "Call to check today’s freshness" : open ? `Open today · ${hoursText(w.hours) ?? "Visit us"}` : "Currently closed · Check back soon"}</span>
      {w.business.address.city && <span className="opacity-75">· {w.business.address.city}</span>}
    </div>
    <header data-testid="storefront-header" className="sticky top-0 z-20 border-b border-[var(--store-border)] bg-[var(--store-surface)]/95 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <a href={w.slug ? `/s/${encodeURIComponent(w.slug)}` : "#"} className="flex min-w-0 items-center gap-3" aria-label={`${w.business.name} home`}>
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--button-bg)] text-[var(--button-fg)]"><ShoppingBasket className="size-5" aria-hidden /></span>
          <span className="min-w-0"><span className="block truncate font-[var(--store-heading-font)] text-lg font-bold leading-tight tracking-tight">{w.business.name}</span><span className="mt-0.5 block truncate text-xs text-[var(--store-muted)]">{w.business.address.city || "Your neighborhood market"}</span></span>
        </a>
        <nav className="ml-auto flex flex-wrap items-center justify-end gap-1.5" aria-label="Store navigation">
          {w.business.phone && <a data-testid="storefront-call-button" href={telLink(w.business.phone)} className="store-secondary-action hidden sm:inline-flex"><Phone className="size-4" aria-hidden />Call</a>}
          <StoreCatalogLink website={w} catalogOnly={view === "catalog"} className="store-secondary-action" />
          <CustomerAccountLink website={w} className="store-secondary-action" />
          <CustomerOrdersLink website={w} className="store-secondary-action" />
        </nav>
      </div>
    </header>

    <main className="mx-auto max-w-7xl px-4 pb-28 sm:px-6">
      {view === "catalog" && <div className="border-b border-[var(--store-border)] py-8"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--store-muted)]">Everyday essentials</p><h1 className="mt-2 font-[var(--store-heading-font)] text-3xl font-bold sm:text-4xl">Shop the market</h1></div>}
      {renderSections(w, {
        hero: () => <section data-testid="storefront-hero" data-shop-hero="" className="mt-6 grid overflow-hidden rounded-[28px] border border-[var(--store-border)] bg-[var(--store-surface)] shadow-sm @3xl:mt-9 @3xl:grid-cols-[1.03fr_.97fr]">
          <div className="flex flex-col justify-center px-6 py-9 sm:px-10 sm:py-12 @3xl:px-14 @3xl:py-16">
            <p className="inline-flex w-fit items-center gap-2 rounded-full bg-[var(--store-raised)] px-3.5 py-2 text-xs font-semibold text-[var(--store-text)]"><span className={`size-2 rounded-full ${open === false ? "bg-[var(--store-status-warning-fg)]" : "bg-[var(--store-status-success-fg)]"}`} /> Fresh from your local shop</p>
            <h1 className="mt-6 max-w-2xl font-[var(--store-heading-font)] text-4xl font-bold leading-[1.02] tracking-[-0.04em] sm:text-5xl @3xl:text-6xl">{w.content.hero_heading}</h1>
            {w.content.tagline && <p className="mt-5 max-w-xl text-base leading-7 text-[var(--store-muted)] sm:text-lg">{w.content.tagline}</p>}
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={catalogHref} className="store-primary-action">Shop groceries <ArrowRight className="size-4" aria-hidden /></a>
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" data-testid="storefront-hero-cta" className="store-secondary-action"><Phone className="size-4" aria-hidden />{w.content.cta_label}</a>}
            </div>
            {categories.length > 0 && <div className="mt-5 flex flex-wrap gap-2" aria-label="Shop categories">{categories.slice(0, 6).map((category) => <a key={category} href={catalogHref} className="store-category-chip">{category}</a>)}</div>}
            <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 border-t border-[var(--store-border)] pt-5 text-sm text-[var(--store-muted)]">
              <span className="inline-flex items-center gap-2"><Truck className="size-4 text-[var(--p)]" aria-hidden />Local delivery available</span>
              <span className="inline-flex items-center gap-2"><Clock3 className="size-4 text-[var(--p)]" aria-hidden />{hoursText(w.hours) ?? "Call for today’s timings"}</span>
            </div>
          </div>
          <div className="relative min-h-64 overflow-hidden bg-[var(--store-raised)] @3xl:min-h-[28rem]">
            {feature ? <ProductImage product={feature} className="absolute inset-0 size-full object-cover" placeholderClass="text-[var(--p)]" /> : <div className="absolute inset-0 grid place-items-center"><ShoppingBasket className="size-28 text-[var(--p)] opacity-30" aria-hidden /></div>}
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--store-text)]/90 via-[var(--store-text)]/10 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 text-[var(--store-surface)] sm:p-8"><p className="text-xs font-semibold uppercase tracking-[0.18em] opacity-80">From {w.business.name}</p><p className="mt-1 font-[var(--store-heading-font)] text-2xl font-bold">Good food, close to home</p></div>
          </div>
        </section>,
        offers: () => w.content.offer_text ? <section data-testid="storefront-offers" className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--store-border)] bg-[var(--store-raised)] px-5 py-4 sm:px-7"><span className="grid size-10 place-items-center rounded-full bg-[var(--button-bg)] text-[var(--button-fg)]"><Leaf className="size-5" aria-hidden /></span><p className="flex-1 font-semibold">{w.content.offer_text}</p>{wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="store-primary-action">Ask about this offer <ArrowUpRight className="size-4" aria-hidden /></a>}</section> : null,
        products: () => <section id="products" data-testid="storefront-products" className="scroll-mt-24 py-10 sm:py-14">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--store-muted)]">Aisles & essentials</p><h2 className="mt-2 font-[var(--store-heading-font)] text-3xl font-bold sm:text-4xl">What we sell</h2></div><p className="text-sm text-[var(--store-muted)]">{searched.length} items</p></div>
          <label className="relative mt-6 block"><Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[var(--store-muted)]" aria-hidden /><input type="search" aria-label="Search products" placeholder="Search groceries and categories" value={query} onChange={(event) => setQuery(event.target.value)} className="store-search-input pl-12" /></label>
          <CategoryChips categories={categories} active={active} setActive={setActive} className="mt-4 flex-nowrap overflow-x-auto pb-1" chipClass="store-category-chip" activeClass="store-category-chip-active" />
          {searched.length === 0 ? <EmptyProducts className="mt-7 border-[var(--store-border)] text-[var(--store-muted)]" /> : <ul className="mt-6 grid grid-cols-1 gap-4 @xs:grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4">{searched.map((product) => <li key={product.id} data-testid={`product-card-${product.id}`} data-product="" className="store-product-card group"><div className="relative overflow-hidden bg-[var(--store-raised)]"><ProductImage product={product} className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]" placeholderClass="text-[var(--p)]" />{product.category && <span className="absolute left-3 top-3 rounded-full bg-[var(--store-surface)]/95 px-3 py-1 text-xs font-semibold text-[var(--store-text)]">{product.category}</span>}</div><div className="flex flex-1 flex-col p-4"><p className="text-xs font-medium text-[var(--store-muted)]">{product.available ? "Available today" : "Currently unavailable"}</p><ProductDetailLink website={w} productId={product.id} className="block hover:underline underline-offset-4"><h3 className="mt-1 line-clamp-2 font-[var(--store-heading-font)] text-lg font-semibold leading-snug">{product.name}</h3></ProductDetailLink>{product.description && <p className="mt-1 line-clamp-2 text-sm leading-6 text-[var(--store-muted)]">{product.description}</p>}<div className="mt-auto flex items-end justify-between gap-3 pt-4"><p className="font-[var(--store-heading-font)] text-lg font-bold">{priceWithUnit(product.price, product.unit) ?? "Ask for price"}</p><AddToCartButton product={product} className="store-add-action" /> </div></div></li>)}</ul>}
        </section>,
        about: () => w.content.about ? <section data-testid="storefront-about" className="grid gap-5 border-t border-[var(--store-border)] py-10 @3xl:grid-cols-[.7fr_1.3fr] @3xl:py-14"><p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--p)]">A neighborhood shop</p><div><h2 className="font-[var(--store-heading-font)] text-3xl font-bold">Good things, chosen with care</h2><p className="mt-4 max-w-3xl text-base leading-7 text-[var(--store-muted)]">{w.content.about}</p></div></section> : null,
        hours: () => <section id="hours" data-testid="storefront-hours" className="grid gap-4 py-5 @2xl:grid-cols-2"><div className="rounded-2xl bg-[var(--button-bg)] p-6 text-[var(--button-fg)]"><Clock3 className="size-5" aria-hidden /><p className="mt-4 text-sm opacity-75">Today’s opening hours</p><p className="mt-1 font-[var(--store-heading-font)] text-2xl font-bold">{hoursText(w.hours) ?? "Call the shop"}</p></div><div className="rounded-2xl border border-[var(--store-border)] bg-[var(--store-surface)] p-6"><p className="text-sm text-[var(--store-muted)]">Weekly closing day</p><p className="mt-2 font-[var(--store-heading-font)] text-2xl font-semibold">{holidaysText(w.hours)}</p></div></section>,
        location: () => addressText(w) ? <section data-testid="storefront-location" className="flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--store-border)] bg-[var(--store-surface)] p-5"><MapPin className="size-5 shrink-0 text-[var(--p)]" aria-hidden /><p className="min-w-0 flex-1 text-sm font-medium sm:text-base">{addressText(w)}</p>{w.business.phone && <a href={telLink(w.business.phone)} className="store-secondary-action"><Phone className="size-4" aria-hidden />Call shop</a>}{addressText(w) && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressText(w)!)}`} target="_blank" rel="noopener noreferrer" className="store-secondary-action">Directions <ArrowUpRight className="size-4" aria-hidden /></a>}</section> : null,
        contact: () => <section id="contact" data-testid="storefront-contact" className="my-10 flex flex-col gap-5 rounded-[24px] bg-[var(--store-raised)] p-6 sm:p-9 @3xl:flex-row @3xl:items-center @3xl:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--p)]">Here to help</p><h2 className="mt-2 font-[var(--store-heading-font)] text-3xl font-bold">Your local shop is just a message away</h2>{w.content.contact_text && <p className="mt-2 max-w-xl text-[var(--store-muted)]">{w.content.contact_text}</p>}</div><div className="flex flex-wrap gap-3">{wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="store-primary-action">{w.content.cta_label}<ArrowRight className="size-4" aria-hidden /></a>}{w.business.phone && <a href={telLink(w.business.phone)} className="store-secondary-action"><Phone className="size-4" aria-hidden />Call</a>}</div></section>,
      }, view)}
    </main>
    <WhatsAppFab website={w} label="Chat with the shop" /><CustomerCart website={w} />
    <footer className="border-t border-[var(--store-border)] bg-[var(--store-surface)]"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-7 text-sm text-[var(--store-muted)] sm:px-6"><span className="font-[var(--store-heading-font)] font-bold text-[var(--store-text)]">{w.business.name}</span><span>{w.business.address.city || "Your neighborhood market"}</span><PoweredBy /></div></footer>
  </div>;
}
