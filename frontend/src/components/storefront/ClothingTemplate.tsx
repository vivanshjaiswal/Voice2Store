import type { StoreData } from "@/types";
import { addressText, holidaysText, hoursText, inr, mapsLink, priceWithUnit, shopWhatsApp, telLink } from "@/lib/format";
import { AddToCartButton, CategoryChips, CustomerCart, EmptyProducts, PoweredBy, ProductImage, WhatsAppFab, renderSections, themeVars, useCategoryFilter } from "./shared";

/** Boutique — editorial lookbook. Playfair serif, ivory canvas, asymmetric portrait cards, thin rules. */
export default function ClothingTemplate({ data }: { data: StoreData }) {
  const { website: w, products } = data;
  const { categories, active, setActive, shown } = useCategoryFilter(products);
  const wa = shopWhatsApp(w);
  const heroImg = products.find((p) => p.image_url);

  return (
    <div className="shop shop-clothing @container min-h-full bg-[#FAF7F2] font-instrument text-[#1C1917]" style={themeVars(w)}>
      <header data-testid="storefront-header" className="sticky top-0 z-20 border-b border-[#E7E5E4] bg-[#fbf6f1]/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-6 text-center">
          <p className="text-[10px] uppercase tracking-[0.35em] text-[#57534E]">{w.business.category.replace("_", " ")}{w.business.address.city ? ` · ${w.business.address.city}` : ""}</p>
          <p className="mt-2 font-editorial text-3xl font-semibold @3xl:text-4xl">{w.business.name}</p>
          <nav className="mt-4 flex justify-center gap-6 text-[11px] uppercase tracking-[0.25em] text-[#57534E]">
            <a href="#collection" className="hover:text-[#1C1917]">Collection</a>
            <a href="#visit" className="hover:text-[#1C1917]">Visit</a>
            {w.business.phone && <a data-testid="storefront-call-button" href={telLink(w.business.phone)} className="hover:text-[#1C1917]">Call</a>}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4">
        {renderSections(w, {
          hero: () => (
            <section data-testid="storefront-hero" data-shop-hero="" className="grid items-center gap-8 py-12 @3xl:grid-cols-12 @3xl:py-20">
              <div className="@3xl:col-span-7">
                <a href="#collection" className="mb-5 inline-block border-b pb-1 text-xs font-semibold uppercase tracking-[0.16em]">Explore collection &darr;</a>
                <h1 className="font-editorial text-4xl font-medium leading-[1.05] @3xl:text-6xl">{w.content.hero_heading}</h1>
                {w.content.tagline && <p className="mt-5 max-w-lg font-editorial text-lg italic text-[#57534E]">{w.content.tagline}</p>}
                {wa && <a href={wa} target="_blank" rel="noopener noreferrer" data-testid="storefront-hero-cta" className="mt-8 inline-block border-b-2 border-[var(--p)] pb-1 text-sm font-semibold uppercase tracking-[0.2em] text-[var(--p)] hover:opacity-80">{w.content.cta_label}</a>}
              </div>
              <div className="portrait overflow-hidden @3xl:col-span-5">
                {heroImg ? <ProductImage product={heroImg} className="aspect-[3/4] w-full" />
                  : <div className="grid aspect-[3/4] w-full place-items-center bg-[var(--p)] font-editorial text-8xl text-white/90">{w.business.name.charAt(0)}</div>}
              </div>
            </section>
          ),
          about: () => w.content.about ? (
            <section data-testid="storefront-about" className="grid gap-6 border-t border-[#E7E5E4] py-14 @3xl:grid-cols-12">
              <h2 className="font-editorial text-3xl @3xl:col-span-4">Our story</h2>
              <p className="text-lg leading-relaxed text-[#57534E] first-letter:float-left first-letter:mr-2 first-letter:font-editorial first-letter:text-6xl first-letter:leading-none first-letter:text-[var(--p)] @3xl:col-span-8">{w.content.about}</p>
            </section>
          ) : null,
          offers: () => w.content.offer_text ? (
            <section data-testid="storefront-offers" className="border-y border-[var(--p)] py-4 text-center font-editorial text-xl italic">{w.content.offer_text}</section>
          ) : null,
          products: () => (
            <section id="collection" data-testid="storefront-products" className="border-t border-[#E7E5E4] py-14">
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <h2 className="font-editorial text-4xl">The collection</h2>
                <CategoryChips categories={categories} active={active} setActive={setActive}
                  chipClass="border-b border-transparent pb-0.5 text-xs uppercase tracking-[0.2em] text-[#57534E] hover:text-[#1C1917]"
                  activeClass="!border-[#1C1917] !text-[#1C1917]" />
              </div>
              {shown.length === 0 ? <EmptyProducts className="mt-8 border-[#D6D3D1]" /> : (
                <div className="mt-8 grid grid-cols-1 @xs:grid-cols-2 gap-x-4 gap-y-10 @3xl:grid-cols-3 @3xl:gap-x-8">
                  {shown.map((p, i) => (
                    <article key={p.id} data-testid={`product-card-${p.id}`} data-product="" className={i % 2 === 1 ? "@3xl:mt-12" : ""}>
                      <div className="relative overflow-hidden">
                        <ProductImage product={p} className="aspect-[3/4] w-full bg-[#EFEAE2] transition-transform duration-500 hover:scale-[1.03]" placeholderClass="font-editorial text-[#A8A29E]" />
                        {!p.available && <span className="absolute left-3 top-3 bg-[#1C1917] px-2 py-1 text-[10px] uppercase tracking-widest text-white">Sold out</span>}
                      </div>
                      <div className="mt-3 flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="font-editorial text-lg leading-tight">{p.name}</h3>
                          {p.category && <p className="text-[11px] uppercase tracking-[0.2em] text-[#78716C]">{p.category}</p>}
                        </div>
                        <p className="shrink-0 text-sm font-semibold">{priceWithUnit(p.price, p.unit) ?? ""}</p>
                      </div>
                      {p.description && <p className="mt-1 line-clamp-2 text-sm text-[#57534E]">{p.description}</p>}
                      {wa && p.available && <a href={shopWhatsApp(w, p.name) ?? "#"} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs uppercase tracking-[0.2em] text-[var(--p)] underline underline-offset-4">Enquire</a>}
                      <AddToCartButton product={p} className="mt-2 rounded-none border border-[var(--p)] bg-transparent text-[var(--p)] hover:bg-[var(--p)] hover:text-white" />
                    </article>
                  ))}
                </div>
              )}
            </section>
          ),
          hours: () => (
            <section id="visit" data-testid="storefront-hours" className="grid gap-px border-y border-[#E7E5E4] bg-[#E7E5E4] @2xl:grid-cols-2">
              <div className="bg-[#FAF7F2] py-8 @2xl:pr-8">
                <p className="text-[11px] uppercase tracking-[0.3em] text-[#78716C]">Boutique hours</p>
                <p className="mt-2 font-editorial text-2xl">{hoursText(w.hours) ?? "By appointment"}</p>
                <p className="mt-1 text-sm text-[#57534E]">{holidaysText(w.hours)}</p>
              </div>
              <div className="bg-[#FAF7F2] py-8 @2xl:pl-8">
                <p className="text-[11px] uppercase tracking-[0.3em] text-[#78716C]">Call us</p>
                <p className="mt-2 font-editorial text-2xl">{w.business.phone ?? "—"}</p>
              </div>
            </section>
          ),
          location: () => addressText(w) ? (
            <section data-testid="storefront-location" className="py-10 text-center">
              <p className="text-[11px] uppercase tracking-[0.3em] text-[#78716C]">Find us</p>
              <p className="mx-auto mt-2 max-w-md font-editorial text-xl">{addressText(w)}</p>
              {mapsLink(w) && <a href={mapsLink(w)!} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-xs uppercase tracking-[0.2em] underline underline-offset-4">Open in maps</a>}
            </section>
          ) : null,
          contact: () => (
            <section data-testid="storefront-contact" className="my-10 bg-[#1C1917] px-6 py-12 text-center text-[#FAF7F2] @3xl:py-16">
              <h2 className="font-editorial text-3xl italic @3xl:text-4xl">Let's find your perfect piece</h2>
              {w.content.contact_text && <p className="mx-auto mt-3 max-w-lg text-[#D6D3D1]">{w.content.contact_text}</p>}
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="bg-[#FAF7F2] px-6 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#1C1917]">{w.content.cta_label}</a>}
                {w.business.phone && <a href={telLink(w.business.phone)} className="border border-[#FAF7F2]/40 px-6 py-3 text-xs font-semibold uppercase tracking-[0.2em]">Call</a>}
              </div>
            </section>
          ),
        })}
      </main>
      <WhatsAppFab website={w} label="Enquire on WhatsApp" className="rounded-none" />
      <CustomerCart website={w} />
      <footer className="border-t border-[#E7E5E4] py-8 text-center text-[#78716C]">
        <p className="font-editorial text-lg text-[#1C1917]">{w.business.name}</p>
        <PoweredBy className="mt-1" />
      </footer>
    </div>
  );
}
