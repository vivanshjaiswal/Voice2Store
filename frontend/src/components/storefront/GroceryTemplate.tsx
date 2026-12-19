import { ArrowUpRight, Clock, Heart, Leaf, MapPin, MessageCircle, Phone, Search, ShoppingBasket, Tag } from "lucide-react";
import { useState, type CSSProperties } from "react";
import type { StoreData } from "@/types";
import { addressText, holidaysText, hoursText, inr, mapsLink, openNow, priceWithUnit, shopWhatsApp, telLink } from "@/lib/format";
import { AddToCartButton, CategoryChips, CustomerCart, EmptyProducts, PoweredBy, ProductImage, WhatsAppFab, renderSections, themeVars, useCategoryFilter, useProductSearch } from "./shared";

/**
 * Kirana Fresh — premium, calm Indian grocery storefront.
 *
 * Tokens (theme colours stay dynamic via --p / --a):
 *   ink    #123B2B  text + dark panels      muted  #55695B  secondary text
 *   line   #E4EAE4  hairlines               page   #F5F9F1  page background
 *   tint   color-mix(--p 8%, white)         soft brand wash for image wells + hero
 * Radius: cards 20px · panels 28px · inputs/buttons full.
 * Motion: one gentle rise on entry/scroll, slow image zoom on hover. Nothing loops.
 */

type ProductId = StoreData["products"][number]["id"];

const TINT = "bg-[color-mix(in_srgb,var(--p)_8%,white)]";
const CARD_SHADOW = "shadow-[0_1px_2px_rgba(16,36,26,0.04),0_10px_28px_-16px_rgba(16,36,26,0.16)]";
const LIFT_SHADOW = "hover:shadow-[0_2px_4px_rgba(16,36,26,0.05),0_22px_44px_-20px_rgba(16,36,26,0.28)]";
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--p)] focus-visible:ring-offset-2";

const ANIM_CSS = `
@keyframes gk-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes gk-heart{0%{transform:scale(.5)}45%{transform:scale(1.3)}100%{transform:scale(1)}}
@keyframes gk-progress{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.gk-rise{animation:gk-rise .9s cubic-bezier(.2,.7,.2,1) both;animation-delay:var(--d,0ms)}
.gk-heartpop{animation:gk-heart .45s cubic-bezier(.2,.9,.3,1.4) both}
.gk-swipe{scrollbar-width:none;-webkit-overflow-scrolling:touch}
.gk-swipe::-webkit-scrollbar{display:none}
.gk-progress{position:absolute;left:0;right:0;bottom:-1px;height:2px;transform-origin:0 50%;transform:scaleX(0);display:none;
  background:linear-gradient(90deg,var(--p),var(--a))}
@supports (animation-timeline:scroll()){
  .gk-progress{display:block;animation:gk-progress linear both;animation-timeline:scroll(nearest)}
}
@supports (animation-timeline:view()){
  .gk-reveal{animation:gk-rise linear both;animation-timeline:view();animation-range:entry 0% entry 35%}
}
@media (max-width:767px){
  .gk-chips{overflow-x:auto;scrollbar-width:none;scroll-snap-type:x proximity;margin-inline:-1rem;padding-inline:1rem;
    -webkit-mask-image:linear-gradient(90deg,transparent,#000 1rem,#000 calc(100% - 1.5rem),transparent);
    mask-image:linear-gradient(90deg,transparent,#000 1rem,#000 calc(100% - 1.5rem),transparent)}
  .gk-chips::-webkit-scrollbar{display:none}
  .gk-chips>*{flex-wrap:nowrap!important;width:max-content}
  .gk-chips button,.gk-chips a{flex-shrink:0;white-space:nowrap;scroll-snap-align:start}
}
@media (prefers-reduced-motion:reduce){
  .gk-rise,.gk-reveal,.gk-heartpop,.gk-progress{animation:none!important}
  .gk-progress{display:none}
}
`;

const delay = (v: string) => ({ "--d": v }) as CSSProperties;

export default function GroceryTemplate({ data }: { data: StoreData }) {
  const { website: w, products } = data;
  const { categories, active, setActive, shown } = useCategoryFilter(products);
  const { query, setQuery, searched } = useProductSearch(shown);
  const visibleProducts = searched;

  // Saved items (tap the heart, or double-tap a product photo). Local to this visit only.
  const [liked, setLiked] = useState<Set<ProductId>>(new Set());
  const toggleLike = (id: ProductId) =>
    setLiked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const open = openNow(w.hours);
  const wa = shopWhatsApp(w);
  const tiles = (categories.length ? categories : products.map((p) => p.name)).slice(0, 4);

  return (
    <div className="shop shop-grocery @container min-h-full bg-[#F5F9F1] font-sans text-[#123B2B] antialiased" style={themeVars(w)}>
      <style>{ANIM_CSS}</style>

      {/* Status bar */}
      <div className="flex items-center justify-center gap-2 bg-[#123B2B] px-4 py-2 text-center text-xs font-medium text-white/90">
        <span aria-hidden="true" className="relative flex size-2 shrink-0">
          {open && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />}
          <span className={`relative inline-flex size-2 rounded-full ${open === null ? "bg-white/50" : open ? "bg-emerald-400" : "bg-amber-400"}`} />
        </span>
        <span>
          {open === null ? "Call or WhatsApp to check today's stock" : open ? `Open now · ${hoursText(w.hours)}` : `Closed right now · ${hoursText(w.hours)}`}
        </span>
      </div>

      {/* Header */}
      <header data-testid="storefront-header" className="sticky top-0 z-20 border-b border-[#E4EAE4] bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 @3xl:px-6 @3xl:py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--p)] text-white">
            <ShoppingBasket className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-fresh text-lg font-bold leading-tight tracking-tight @3xl:text-xl">{w.business.name}</p>
            {w.business.address.city && (
              <p className="flex items-center gap-1 text-xs text-[#55695B]">
                <MapPin className="size-3" /> {w.business.address.city}
              </p>
            )}
          </div>
          {w.business.phone && (
            <a
              data-testid="storefront-call-button"
              href={telLink(w.business.phone)}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#123B2B] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-black ${FOCUS}`}
            >
              <Phone className="size-3.5" /> Call shop
            </a>
          )}
        </div>
        <span aria-hidden="true" className="gk-progress" />
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 @3xl:px-6">
        {renderSections(w, {
          hero: () => (
            <section
              data-testid="storefront-hero" data-shop-hero=""
              className={`relative mt-5 overflow-hidden rounded-[32px] border border-[#E4EAE4] ${TINT} @3xl:mt-8`}
            >
              {/* Fine dot texture, fades out toward the bottom-left */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-70 [background-image:radial-gradient(circle_at_1px_1px,color-mix(in_srgb,var(--p)_22%,transparent)_1px,transparent_0)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom_left,black,transparent_65%)]"
              />
              <div className="relative grid gap-10 p-6 @3xl:grid-cols-[1.2fr_1fr] @3xl:items-center @3xl:gap-12 @3xl:p-14">
                <div className="gk-rise">
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#E4EAE4] bg-white px-3.5 py-1.5 text-xs font-medium text-[#123B2B]">
                    <span aria-hidden="true" className={`size-1.5 rounded-full ${open === null ? "bg-[#55695B]" : open ? "bg-emerald-500" : "bg-amber-500"}`} />
                    {open === null ? "Call to check today's stock" : open ? "Open now" : "Closed right now"}
                    {w.business.address.city && <span className="text-[#55695B]">in {w.business.address.city}</span>}
                  </span>
                  <h1 className="mt-5 font-fresh text-[2.6rem] font-bold leading-[1.03] tracking-[-0.035em] @3xl:text-6xl">{w.content.hero_heading}</h1>
                  {w.content.tagline && <p className="mt-5 max-w-lg text-base leading-relaxed text-[#55695B] @3xl:text-lg">{w.content.tagline}</p>}
                  <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                    {wa && (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="storefront-hero-cta"
                        className={`inline-flex items-center gap-2 rounded-full bg-[var(--p)] px-7 py-4 text-sm font-semibold text-white shadow-[0_14px_28px_-12px_var(--p)] transition hover:brightness-110 ${FOCUS}`}
                      >
                        <MessageCircle className="size-4" /> {w.content.cta_label}
                      </a>
                    )}
                    <a href="#products" className={`group inline-flex items-center gap-1.5 text-sm font-semibold underline decoration-[#123B2B]/25 underline-offset-[6px] transition hover:decoration-[var(--p)] ${FOCUS} rounded-sm`}>
                      Browse products
                      <ArrowUpRight className="size-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </a>
                  </div>
                </div>

                {tiles.length > 0 && (
                  <div
                    style={delay("140ms")}
                    className="gk-rise gk-swipe -mx-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-1 @3xl:mx-0 @3xl:grid @3xl:grid-cols-2 @3xl:overflow-visible @3xl:px-0 @3xl:pb-0"
                  >
                    {tiles.map((t, i) => (
                      <a
                        key={t}
                        href="#products"
                        className={`group flex min-h-28 w-44 shrink-0 snap-start flex-col justify-between rounded-[20px] p-4 transition @3xl:min-h-32 @3xl:w-auto ${
                          i === 0
                            ? "bg-[var(--p)] text-white shadow-[0_16px_32px_-18px_var(--p)]"
                            : `border border-[#E4EAE4] bg-white text-[#123B2B] ${CARD_SHADOW} hover:border-[var(--p)]/40`
                        }`}
                      >
                        <span className={`grid size-8 place-items-center rounded-full ${i === 0 ? "bg-white/15" : "bg-[color-mix(in_srgb,var(--p)_10%,white)] text-[var(--p)]"}`}>
                          <Leaf className="size-4" />
                        </span>
                        <span className="flex items-end justify-between gap-2">
                          <span className="font-fresh text-base font-semibold leading-snug tracking-tight">{t}</span>
                          <ArrowUpRight className={`size-4 shrink-0 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 ${i === 0 ? "text-white/80" : "text-[#55695B]"}`} />
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </section>
          ),

          offers: () =>
            w.content.offer_text ? (
              <section
                data-testid="storefront-offers"
                className="gk-reveal relative mt-4 flex flex-wrap items-center gap-4 overflow-hidden rounded-[24px] bg-[#123B2B] px-6 py-5 text-white @3xl:px-9 @3xl:py-6"
              >
                {/* Ticket notches */}
                <span aria-hidden="true" className="absolute -left-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-[#F5F9F1]" />
                <span aria-hidden="true" className="absolute -right-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-[#F5F9F1]" />
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--a)] text-white">
                  <Tag className="size-5" />
                </span>
                <p className="min-w-0 flex-1 basis-56 font-fresh text-lg font-semibold leading-snug tracking-tight @3xl:text-2xl">{w.content.offer_text}</p>
                {wa && (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#123B2B] transition hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#123B2B]`}
                  >
                    {w.content.cta_label}
                  </a>
                )}
              </section>
            ) : null,

          products: () => (
            <section id="products" data-testid="storefront-products" className="mt-14 scroll-mt-24 @3xl:mt-20">
              <div className="flex items-end justify-between gap-3">
                <h2 className="font-fresh text-3xl font-bold tracking-[-0.03em] @3xl:text-4xl">What we sell</h2>
                <p className="pb-1.5 text-sm text-[#55695B]">
                  {visibleProducts.length} {visibleProducts.length === 1 ? "item" : "items"}
                </p>
              </div>

              <div className="relative mt-6">
                <Search className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-[#7A8E7F]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search products or categories..."
                  aria-label="Search products"
                  className={`w-full rounded-full border border-[#E4EAE4] bg-white py-4 pl-14 pr-6 text-base outline-none transition placeholder:text-[#7A8E7F] focus:border-[var(--p)] focus:ring-4 focus:ring-[var(--p)]/12 ${CARD_SHADOW}`}
                />
              </div>

              <div className="gk-chips mt-4">
                <CategoryChips
                  className=""
                  categories={categories}
                  active={active}
                  setActive={setActive}
                  chipClass="rounded-full border border-[#E4EAE4] bg-white px-4 py-2 text-sm font-medium text-[#123B2B] transition active:scale-95 hover:border-[#123B2B]/30"
                  activeClass="!border-[#123B2B] !bg-[#123B2B] !text-white hover:!border-[#123B2B]"
                />
              </div>

              {visibleProducts.length === 0 ? (
                <EmptyProducts className="mt-6 border-[#B9CBBB]" />
              ) : (
                <ul className="mt-6 grid grid-cols-1 @xs:grid-cols-2 gap-3 @2xl:grid-cols-3 @2xl:gap-5 @4xl:grid-cols-4">
                  {visibleProducts.map((p) => {
                    const price = priceWithUnit(p.price, p.unit);
                    const saved = liked.has(p.id);
                    return (
                      <li
                        key={p.id}
                        data-testid={`product-card-${p.id}`} data-product=""
                        className={`gk-reveal group flex flex-col overflow-hidden rounded-[20px] bg-white ring-1 ring-[#E4EAE4] transition-shadow duration-300 ${CARD_SHADOW} ${LIFT_SHADOW}`}
                      >
                        <div
                          className={`relative touch-manipulation select-none overflow-hidden ${TINT}`}
                          onDoubleClick={() => {
                            if (!saved) {
                              toggleLike(p.id);
                              navigator.vibrate?.(15);
                            }
                          }}
                        >
                          <ProductImage
                            product={p}
                            className={`aspect-square w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] ${TINT} ${p.available ? "" : "grayscale"}`}
                            placeholderClass="text-[var(--p)]"
                          />
                          {!p.available && (
                            <span className="absolute inset-0 grid place-items-center bg-white/60">
                              <span className="rounded-full bg-[#123B2B] px-3.5 py-1.5 text-xs font-semibold text-white">Out of stock</span>
                            </span>
                          )}
                          <button
                            type="button"
                            aria-pressed={saved}
                            aria-label={saved ? `Remove ${p.name} from saved items` : `Save ${p.name}`}
                            onClick={() => {
                              toggleLike(p.id);
                              navigator.vibrate?.(10);
                            }}
                            className={`absolute right-3 top-3 z-10 grid size-9 place-items-center rounded-full bg-white/90 shadow-sm backdrop-blur transition hover:bg-white active:scale-90 ${FOCUS}`}
                          >
                            <Heart className={`size-4 ${saved ? "gk-heartpop fill-rose-500 text-rose-500" : "text-[#55695B]"}`} />
                          </button>
                        </div>

                        <div className="flex flex-1 flex-col p-4">
                          {p.available && (
                            <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#1A7F45]">
                              <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" /> In stock
                            </p>
                          )}
                          <p className="mt-1 line-clamp-2 font-fresh text-base font-semibold leading-snug tracking-tight">{p.name}</p>
                          {p.description && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#55695B]">{p.description}</p>}

                          <div className="mt-auto flex flex-wrap gap-y-2 items-end justify-between gap-2 pt-4">
                            <p className={`font-bold tracking-tight ${price ? "text-xl" : "text-sm"} ${p.available ? "text-[#123B2B]" : "text-[#7A8E7F]"}`}>
                              {price ?? "Price on request"}
                            </p>
                            <AddToCartButton product={p} className={`shrink-0 ${FOCUS}`} />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ),

          about: () =>
            w.content.about ? (
              <section
                data-testid="storefront-about"
                className={`gk-reveal mt-14 grid gap-4 rounded-[32px] border border-[#E4EAE4] bg-white p-7 @3xl:mt-20 @3xl:grid-cols-[1fr_2fr] @3xl:gap-12 @3xl:p-12 ${CARD_SHADOW}`}
              >
                <h2 className="font-fresh text-3xl font-bold tracking-[-0.03em] @3xl:text-4xl">About our shop</h2>
                <p className="max-w-2xl text-base leading-[1.75] text-[#55695B] @3xl:text-lg">{w.content.about}</p>
              </section>
            ) : null,

          hours: () => (
            <section id="hours" data-testid="storefront-hours" className="gk-reveal mt-14 grid scroll-mt-24 gap-3 @2xl:grid-cols-2 @2xl:gap-4 @3xl:mt-20">
              <div className="relative overflow-hidden rounded-[24px] bg-[#123B2B] p-7 text-white @3xl:p-9">
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 [background-image:radial-gradient(70%_90%_at_100%_0%,color-mix(in_srgb,var(--p)_45%,transparent),transparent)]" />
                <div className="relative">
                  <span className="grid size-10 place-items-center rounded-full bg-white/10 text-white">
                    <Clock className="size-5" />
                  </span>
                  <p className="mt-6 text-sm text-white/65">Store timing</p>
                  <p className="mt-1 font-fresh text-3xl font-bold tracking-tight @3xl:text-4xl">{hoursText(w.hours) ?? "Ask the shop"}</p>
                </div>
              </div>
              <div className={`rounded-[24px] border border-[#E4EAE4] bg-white p-7 @3xl:p-9 ${CARD_SHADOW}`}>
                <span className="grid size-10 place-items-center rounded-full bg-[color-mix(in_srgb,var(--a)_14%,white)] text-[var(--a)]">
                  <Leaf className="size-5" />
                </span>
                <p className="mt-6 text-sm text-[#55695B]">Weekly holiday</p>
                <p className="mt-1 font-fresh text-3xl font-bold tracking-tight @3xl:text-4xl">{holidaysText(w.hours)}</p>
              </div>
            </section>
          ),

          location: () =>
            addressText(w) ? (
              <section
                data-testid="storefront-location"
                className={`gk-reveal mt-3 flex flex-wrap items-center gap-4 rounded-[24px] border border-[#E4EAE4] bg-white p-5 @3xl:mt-4 @3xl:p-6 ${CARD_SHADOW}`}
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--p)_10%,white)] text-[var(--p)]">
                  <MapPin className="size-5" />
                </span>
                <p className="min-w-0 flex-1 basis-56 font-medium leading-snug">{addressText(w)}</p>
                {mapsLink(w) && (
                  <a
                    href={mapsLink(w)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 rounded-full border border-[#123B2B]/20 px-5 py-2.5 text-sm font-semibold transition hover:border-[#123B2B] hover:bg-[#123B2B] hover:text-white ${FOCUS}`}
                  >
                    Directions <ArrowUpRight className="size-4" />
                  </a>
                )}
              </section>
            ) : null,

          contact: () => (
            <section
              id="contact"
              data-testid="storefront-contact"
              className="gk-reveal relative mt-14 scroll-mt-24 overflow-hidden rounded-[32px] bg-[#123B2B] p-7 text-white @3xl:mt-20 @3xl:p-14"
            >
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 [background-image:radial-gradient(60%_90%_at_100%_0%,color-mix(in_srgb,var(--p)_55%,transparent),transparent)]" />
              <div className="relative">
                <h2 className="max-w-xl font-fresh text-4xl font-bold leading-[1.05] tracking-[-0.035em] @3xl:text-5xl">Need something? Just ask.</h2>
                {w.content.contact_text && <p className="mt-4 max-w-xl text-base leading-relaxed text-white/75 @3xl:text-lg">{w.content.contact_text}</p>}
                <div className="mt-8 flex flex-wrap gap-3">
                  {wa && (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-full bg-[var(--p)] px-7 py-4 text-sm font-semibold text-white shadow-[0_14px_28px_-12px_var(--p)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#123B2B]"
                    >
                      <MessageCircle className="size-4" /> {w.content.cta_label}
                    </a>
                  )}
                  {w.business.phone && (
                    <a
                      href={telLink(w.business.phone)}
                      className="inline-flex items-center gap-2 rounded-full border border-white/25 px-7 py-4 text-sm font-semibold transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <Phone className="size-4" /> Call {w.business.phone}
                    </a>
                  )}
                </div>
              </div>
            </section>
          ),
        })}
      </main>

      <WhatsAppFab website={w} label="Order on WhatsApp" />
      <CustomerCart website={w} />

      <footer className="border-t border-[#E4EAE4] bg-white py-7">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 text-[#55695B] @3xl:px-6">
          <p className="text-xs">© {w.business.name}</p>
          <PoweredBy />
        </div>
      </footer>
    </div>
  );
}
