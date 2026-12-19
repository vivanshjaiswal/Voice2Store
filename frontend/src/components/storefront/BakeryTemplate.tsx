import { CakeSlice, Clock, MapPin, Phone, Sparkles } from "lucide-react";
import type { StoreData } from "@/types";
import { addressText, holidaysText, inr, mapsLink, priceWithUnit, shopWhatsApp, telLink, time12 } from "@/lib/format";
import { AddToCartButton, CategoryChips, CustomerCart, EmptyProducts, PoweredBy, ProductImage, WhatsAppFab, renderSections, themeVars, useCategoryFilter } from "./shared";

/** Artisan Oven — warm, soft, menu-board. Lora serif, rounded shapes, "today's special", dotted-leader menu. */
export default function BakeryTemplate({ data }: { data: StoreData }) {
  const { website: w, products } = data;
  const { categories, active, setActive, shown } = useCategoryFilter(products);
  const wa = shopWhatsApp(w);
  const special = products.find((p) => p.available);

  return (
    <div className="shop shop-bakery @container min-h-full bg-[#FFF9F3] font-sans text-[#451A03]" style={themeVars(w)}>
      <header data-testid="storefront-header" className="sticky top-0 z-20 bg-[#FFF9F3]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
          <span className="grid size-11 place-items-center rounded-full bg-[var(--p)] text-white"><CakeSlice className="size-5" /></span>
          <p className="font-artisan text-xl font-semibold italic">{w.business.name}</p>
          {w.business.phone && (
            <a data-testid="storefront-call-button" href={telLink(w.business.phone)} className="ml-auto inline-flex items-center gap-1.5 rounded-full border-2 border-[#F2DACA] bg-white px-4 py-2 text-xs font-semibold">
              <Phone className="size-3.5" /> Call
            </a>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4">
        {renderSections(w, {
          hero: () => (
            <section data-testid="storefront-hero" data-shop-hero="" className="relative mt-2 overflow-hidden rounded-[2rem] bg-[#FEF3C7] px-6 py-12 @3xl:px-12 @3xl:py-16">
              <div className="grid items-center gap-8 @3xl:grid-cols-[1.3fr_1fr]">
                <div>
                  <p className="font-artisan text-sm italic text-[#92400E]">Freshly baked · {w.business.address.city ?? "near you"}</p>
                  <h1 className="mt-3 font-artisan text-4xl font-semibold leading-tight @3xl:text-6xl">{w.content.hero_heading}</h1>
                  {w.content.tagline && <p className="mt-4 text-[#78350F]">{w.content.tagline}</p>}
                  {wa && <a href={wa} target="_blank" rel="noopener noreferrer" data-testid="storefront-hero-cta" className="mt-7 inline-flex rounded-full bg-[var(--p)] px-7 py-3.5 text-sm font-semibold text-white shadow-md shadow-amber-700/20 hover:opacity-90">{w.content.cta_label}</a>}
                </div>
                {special && (
                  <div className="rotate-1 rounded-3xl bg-white p-4 shadow-xl shadow-amber-900/10">
                    {special.image_url
                      ? <ProductImage product={special} className="aspect-[4/3] w-full rounded-2xl bg-[#F2DACA]/40" />
                      : <div className="grid h-20 place-items-center rounded-2xl bg-[#FEF3C7]" aria-hidden><CakeSlice className="size-8 text-[#B45309]" /></div>}
                    <p className="mt-3 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[var(--p)]"><Sparkles className="size-3.5" /> Today's pick</p>
                    <p className="font-artisan text-lg font-semibold">{special.name}</p>
                    {priceWithUnit(special.price, special.unit) && <p className="text-sm font-bold text-[#B45309]">{priceWithUnit(special.price, special.unit)}</p>}
                  </div>
                )}
              </div>
            </section>
          ),
          offers: () => w.content.offer_text ? (
            <section data-testid="storefront-offers" className="mx-auto mt-6 w-fit rounded-full bg-[var(--a)] px-6 py-2.5 text-center text-sm font-semibold text-white">{w.content.offer_text}</section>
          ) : null,
          about: () => w.content.about ? (
            <section data-testid="storefront-about" className="mx-auto max-w-2xl py-14 text-center">
              <h2 className="font-artisan text-3xl font-semibold italic">From our oven to you</h2>
              <p className="mt-4 text-lg leading-relaxed text-[#78350F]">{w.content.about}</p>
            </section>
          ) : null,
          products: () => (
            <section id="menu" data-testid="storefront-products" className="rounded-[2rem] border border-[#F2DACA] bg-white p-3 @xl:p-6 @3xl:p-10">
              <h2 className="text-center font-artisan text-3xl font-semibold">Our menu</h2>
              <CategoryChips className="mt-4 justify-center" categories={categories} active={active} setActive={setActive}
                chipClass="rounded-full bg-[#FEF3C7] px-4 py-1.5 text-sm font-medium text-[#78350F] hover:bg-[#F2DACA]"
                activeClass="!bg-[var(--p)] !text-white" />
              {shown.length === 0 ? <EmptyProducts className="mt-6 border-[#F2DACA]" /> : (
                <ul className="mt-8 grid gap-4 @3xl:grid-cols-2">
                  {shown.map((p) => (
                    <li key={p.id} data-testid={`product-card-${p.id}`} data-product="" className={`flex gap-3 rounded-2xl border border-[#F2DACA] bg-[#fffcf8] p-3 @xl:p-5 ${p.available ? "" : "opacity-55"}`}>
                      <ProductImage product={p} className="size-12 shrink-0 @xl:size-16 rounded-full bg-[#FEF3C7]" placeholderClass="font-artisan text-[#B45309]" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          <h3 className="font-artisan text-lg font-semibold">{p.name}</h3>
                          <span className="mb-1 flex-1 border-b-2 border-dotted border-[#FCD34D]" aria-hidden />
                          <span className="font-semibold text-[#B45309]">{p.available ? (priceWithUnit(p.price, p.unit) ?? "Ask") : "Sold out"}</span>
                        </div>
                        {p.description && <p className="text-sm text-[#78350F]">{p.description}</p>}
                        {wa && p.available && <a href={shopWhatsApp(w, p.name) ?? "#"} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs font-semibold text-[var(--p)] hover:underline">Order this on WhatsApp</a>}
                        <AddToCartButton product={p} className="mt-2" />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ),
          hours: () => (
            <section data-testid="storefront-hours" className="mt-10 flex flex-wrap items-center justify-center gap-3 text-center">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#451A03] px-5 py-3 text-sm font-semibold text-[#FEF3C7]">
                <Clock className="size-4" /> {w.hours.open && w.hours.close ? `Fresh from ${time12(w.hours.open)} to ${time12(w.hours.close)}` : "Call us for today's timings"}
              </span>
              <span className="rounded-full border-2 border-[#F2DACA] bg-white px-5 py-3 text-sm font-medium">{holidaysText(w.hours)}</span>
            </section>
          ),
          location: () => addressText(w) ? (
            <section data-testid="storefront-location" className="mt-4 flex flex-col items-center gap-2 text-center">
              <p className="flex items-center gap-2 font-artisan text-lg italic"><MapPin className="size-4 text-[var(--p)]" />{addressText(w)}</p>
              {mapsLink(w) && <a href={mapsLink(w)!} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-[var(--p)] underline underline-offset-4">Get directions</a>}
            </section>
          ) : null,
          contact: () => (
            <section data-testid="storefront-contact" className="my-12 rounded-[2rem] bg-[var(--p)] px-6 py-10 text-center text-white">
              <h2 className="font-artisan text-3xl font-semibold italic">Planning a celebration?</h2>
              <p className="mx-auto mt-2 max-w-md text-white/90">{w.content.contact_text || "Message us for custom orders and today's fresh bakes."}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#451A03]">{w.content.cta_label}</a>}
                {w.business.phone && <a href={telLink(w.business.phone)} className="rounded-full border-2 border-white/60 px-6 py-3 text-sm font-semibold">Call {w.business.phone}</a>}
              </div>
            </section>
          ),
        })}
      </main>
      <WhatsAppFab website={w} label="Order on WhatsApp" />
      <CustomerCart website={w} />
      <footer className="py-8 text-center text-[#92400E]">
        <p className="font-artisan italic">{w.business.name}</p>
        <PoweredBy className="mt-1" />
      </footer>
    </div>
  );
}
