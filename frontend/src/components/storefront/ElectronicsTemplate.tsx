import { Clock, Cpu, MapPin, Phone, ShieldCheck } from "lucide-react";
import type { StoreData } from "@/types";
import { addressText, holidaysText, hoursText, inr, mapsLink, openNow, priceWithUnit, shopWhatsApp, telLink } from "@/lib/format";
import { AddToCartButton, CategoryChips, CustomerCart, EmptyProducts, PoweredBy, ProductImage, WhatsAppFab, renderSections, themeVars, useCategoryFilter } from "./shared";

/** Volt — dark, dense, technical. Space Grotesk + mono labels, spec-panel hero, tight 4-up grid. */
export default function ElectronicsTemplate({ data }: { data: StoreData }) {
  const { website: w, products } = data;
  const { categories, active, setActive, shown } = useCategoryFilter(products);
  const open = openNow(w.hours);
  const wa = shopWhatsApp(w);
  const initials = w.business.name.split(/\s+/).map((s) => s[0]).join("").slice(0, 2).toUpperCase();
  const label = (t: string) => <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--a)]">// {t}</p>;

  return (
    <div className="shop shop-electronics @container min-h-full bg-[#0B1020] font-sans text-slate-100" style={themeVars(w)}>
      <header data-testid="storefront-header" className="sticky top-0 z-20 border-b border-slate-800 bg-[#0B1020]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <span className="grid size-9 place-items-center rounded-md bg-[var(--p)] font-tech text-sm font-bold text-white">{initials}</span>
          <span className="font-tech text-lg font-bold tracking-tight">{w.business.name}</span>
          <nav className="ml-auto hidden gap-5 font-mono text-xs uppercase text-slate-300 @2xl:flex">
            <a href="#products" className="hover:text-white">Products</a>
            <a href="#hours" className="hover:text-white">Timings</a>
            <a href="#contact" className="hover:text-white">Contact</a>
          </nav>
          {w.business.phone && (
            <a data-testid="storefront-call-button" href={telLink(w.business.phone)} className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium hover:border-[var(--p)] @2xl:ml-0">
              <Phone className="size-3.5" /> Call
            </a>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4">
        {renderSections(w, {
          hero: () => (
            <section data-testid="storefront-hero" data-shop-hero="" className="grid gap-8 py-12 @3xl:grid-cols-[1.4fr_1fr] @3xl:py-20">
              <div>
                {label(w.business.category.replace("_", " "))}
                <h1 className="mt-4 font-tech text-4xl font-bold leading-[1.05] tracking-tight @3xl:text-6xl">{w.content.hero_heading}</h1>
                {w.content.tagline && <p className="mt-4 max-w-xl text-base text-slate-300 @3xl:text-lg">{w.content.tagline}</p>}
                <div className="mt-8 flex flex-wrap gap-3">
                  {wa && <a href={wa} target="_blank" rel="noopener noreferrer" data-testid="storefront-hero-cta" className="rounded-md bg-[var(--p)] px-5 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90">{w.content.cta_label}</a>}
                  <a href="#products" className="rounded-md border border-slate-700 px-5 py-3 text-sm font-semibold hover:border-slate-500">View products</a>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-px self-start overflow-hidden rounded-xl border border-slate-800 bg-slate-800">
                {[
                  { k: "Status", v: open === null ? "—" : open ? "Open now" : "Closed now", hi: open },
                  { k: "Timings", v: hoursText(w.hours) ?? "Ask shop" },
                  { k: "Products", v: String(products.length) },
                  { k: "Location", v: w.business.address.city ?? "—" },
                ].map((s) => (
                  <div key={s.k} className="bg-[#141D31] p-4">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">{s.k}</p>
                    <p className={`mt-1 font-tech text-sm font-semibold ${s.hi ? "text-emerald-400" : ""}`}>{s.v}</p>
                  </div>
                ))}
              </div>
            </section>
          ),
          about: () => w.content.about ? (
            <section data-testid="storefront-about" className="grid gap-4 border-t border-slate-800 py-12 @3xl:grid-cols-[200px_1fr]">
              {label("about")}
              <div>
                {w.business.description && <p className="font-tech text-xl font-semibold">{w.business.description}</p>}
                <p className="mt-3 leading-relaxed text-slate-300">{w.content.about}</p>
              </div>
            </section>
          ) : null,
          offers: () => w.content.offer_text ? (
            <section data-testid="storefront-offers" className="my-6 flex items-center gap-3 rounded-xl border border-[var(--p)]/50 bg-[var(--p)]/15 p-5">
              <ShieldCheck className="size-5 shrink-0 text-[var(--a)]" />
              <p className="font-tech font-semibold">{w.content.offer_text}</p>
            </section>
          ) : null,
          products: () => (
            <section id="products" data-testid="storefront-products" className="border-t border-slate-800 py-12">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>{label("catalogue")}<h2 className="mt-2 font-tech text-3xl font-bold">Products</h2></div>
                <CategoryChips categories={categories} active={active} setActive={setActive}
                  chipClass="rounded-md border border-slate-700 px-3 py-1 font-mono text-xs uppercase text-slate-300 transition-colors hover:text-white"
                  activeClass="!border-[var(--p)] !bg-[var(--p)] !text-white" />
              </div>
              {shown.length === 0 ? <EmptyProducts className="mt-6 border-slate-700" /> : (
                <div className="mt-6 grid grid-cols-1 @xs:grid-cols-2 gap-3 @3xl:grid-cols-3 @5xl:grid-cols-4">
                  {shown.map((p) => (
                    <article key={p.id} data-testid={`product-card-${p.id}`} data-product="" className="group flex flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#141D31] transition-colors hover:border-[var(--p)]">
                      <ProductImage product={p} className="aspect-square w-full bg-slate-900" placeholderClass="text-slate-600" />
                      <div className="flex flex-1 flex-col gap-1.5 p-3">
                        {p.category && <span className="w-fit rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-300">{p.category}</span>}
                        <h3 className="font-tech text-sm font-semibold leading-snug">{p.name}</h3>
                        {p.description && <p className="line-clamp-2 text-xs text-slate-300">{p.description}</p>}
                        <div className="mt-auto flex flex-wrap gap-y-2 items-center justify-between pt-2">
                          {p.available ? <span className="font-tech text-base font-bold text-sky-400">{priceWithUnit(p.price, p.unit) ?? "Ask price"}</span>
                            : <span className="rounded bg-red-500/15 px-2 py-0.5 text-xs font-medium text-red-300">Out of stock</span>}
                          {wa && p.available && <a href={shopWhatsApp(w, p.name) ?? "#"} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-[var(--a)] hover:underline">Enquire →</a>}
                        </div>
                        <AddToCartButton product={p} className="mt-2 w-full rounded-md" />
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ),
          hours: () => (
            <section id="hours" data-testid="storefront-hours" className="grid gap-4 border-t border-slate-800 py-12 @3xl:grid-cols-[200px_1fr]">
              {label("timings")}
              <div className="flex flex-wrap items-center gap-6 font-tech">
                <p className="flex items-center gap-2 text-2xl font-bold"><Clock className="size-5 text-[var(--a)]" />{hoursText(w.hours) ?? "Timings not added yet"}</p>
                <p className="font-mono text-sm text-slate-300">{holidaysText(w.hours)}</p>
              </div>
            </section>
          ),
          location: () => addressText(w) ? (
            <section data-testid="storefront-location" className="grid gap-4 border-t border-slate-800 py-12 @3xl:grid-cols-[200px_1fr]">
              {label("location")}
              <div className="flex flex-wrap items-center gap-4">
                <p className="flex items-start gap-2 text-lg"><MapPin className="mt-1 size-5 shrink-0 text-[var(--a)]" />{addressText(w)}</p>
                {mapsLink(w) && <a href={mapsLink(w)!} target="_blank" rel="noopener noreferrer" className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium hover:border-[var(--p)]">Get directions</a>}
              </div>
            </section>
          ) : null,
          contact: () => (
            <section id="contact" data-testid="storefront-contact" className="my-12 rounded-xl border border-slate-800 bg-[#141D31] p-6 @3xl:p-10">
              <Cpu className="size-6 text-[var(--a)]" />
              <h2 className="mt-3 font-tech text-2xl font-bold">Get in touch</h2>
              {w.content.contact_text && <p className="mt-2 text-slate-300">{w.content.contact_text}</p>}
              <div className="mt-6 flex flex-wrap gap-3">
                {w.business.phone && <a href={telLink(w.business.phone)} className="rounded-md bg-white px-5 py-3 text-sm font-semibold text-slate-900">Call {w.business.phone}</a>}
                {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-md bg-[var(--p)] px-5 py-3 text-sm font-semibold text-white">{w.content.cta_label}</a>}
                {w.business.email && <a href={`mailto:${w.business.email}`} className="rounded-md border border-slate-700 px-5 py-3 text-sm font-semibold">Email</a>}
              </div>
            </section>
          ),
        })}
      </main>
      <WhatsAppFab website={w} label="Chat for best price" />
      <CustomerCart website={w} />
      <footer className="border-t border-slate-800 py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 text-slate-500">
          <p className="font-mono text-xs">© {w.business.name}</p>
          <PoweredBy />
        </div>
      </footer>
    </div>
  );
}
