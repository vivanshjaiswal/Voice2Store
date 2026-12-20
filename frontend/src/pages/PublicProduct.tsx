import { ArrowLeft, ArrowRight, Loader2, MapPin, PackageCheck, Phone } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AddToCartButton, CustomerAccountLink, CustomerCart, CustomerOrdersLink, ProductImage, StoreCartProvider, StoreCatalogLink, WhatsAppFab } from "@/components/storefront/shared";
import { primaryActionClasses, storefrontTemplate, themeVars } from "@/components/storefront/theme";
import { ApiError, apiGet } from "@/lib/api";
import { addressText, priceWithUnit, shopWhatsApp, telLink } from "@/lib/format";
import type { StoreData } from "@/types";

export default function PublicProduct() {
  const { slug = "", productId = "" } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["public-site", slug],
    queryFn: () => apiGet<StoreData>(`/public/sites/${encodeURIComponent(slug)}`),
    enabled: !!slug,
    retry: (count, cause) => !(cause instanceof ApiError && cause.status === 404) && count < 2,
  });

  if (isLoading) return <div className="grid min-h-screen place-items-center text-slate-600" role="status"><Loader2 className="size-6 animate-spin" /><span className="sr-only">Loading product…</span></div>;
  if (error || !data) return <div className="grid min-h-screen place-items-center p-6 text-center"><div><h1 className="text-2xl font-semibold">This shop is unavailable</h1><p className="mt-2 text-sm text-slate-600">Try again later or check the shop link.</p><Link to="/stores" className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">Browse shops</Link></div></div>;

  const { website, products } = data;
  const template = storefrontTemplate(website);
  const product = products.find((item) => item.id === productId);
  const storePath = `/s/${encodeURIComponent(slug)}`;
  const catalogPath = `${storePath}/products`;
  const checkoutPath = `${storePath}/checkout`;
  const whatsapp = product ? shopWhatsApp(website, product.name) : shopWhatsApp(website);
  if (!product) return <div className="grid min-h-screen place-items-center p-6 text-center"><div><h1 className="text-2xl font-semibold">Product not found</h1><p className="mt-2 text-sm text-slate-600">It may have been removed from this shop’s catalog.</p><Link to={catalogPath} className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">Back to products</Link></div></div>;

  return <StoreCartProvider key={website.id} websiteId={website.id} products={products} persist checkoutPath={checkoutPath}>
    <div className={`shop store-ui shop-${template} min-h-screen bg-[var(--store-bg)] font-[var(--store-font)] text-[var(--store-text)]`} style={themeVars(website)} data-store-theme={template} data-store-id={website.id} data-testid="product-detail-page">
      <header className="sticky top-0 z-20 border-b border-[var(--store-border)] bg-[var(--store-surface)]/95 backdrop-blur-xl"><div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <Link to={storePath} aria-label={`${website.business.name} home`} className="min-w-0 flex-1 truncate font-[var(--store-heading-font)] text-lg font-semibold">{website.business.name}</Link>
        <nav className="flex flex-wrap items-center justify-end gap-1.5" aria-label="Store navigation"><StoreCatalogLink website={website} catalogOnly={false} className="store-secondary-action" /><CustomerAccountLink website={website} className="store-secondary-action" /><CustomerOrdersLink website={website} className="store-secondary-action" /></nav>
      </div></header>
      <main className="mx-auto max-w-7xl px-4 py-6 pb-32 sm:px-6 sm:py-10">
        <Link to={catalogPath} className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-[var(--store-muted)] hover:text-[var(--store-text)]"><ArrowLeft className="size-4" aria-hidden />Back to products</Link>
        <div className="mt-5 grid items-start gap-7 lg:grid-cols-[minmax(0,1.05fr)_minmax(20rem,.95fr)] lg:gap-12">
          <div className="overflow-hidden rounded-[var(--store-card-radius)] border border-[var(--store-border)] bg-[var(--store-surface)]"><ProductImage product={product} className="aspect-square w-full bg-[var(--store-raised)] object-cover sm:aspect-[5/4]" placeholderClass="text-[var(--p)]" /></div>
          <section className="lg:sticky lg:top-28"><div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--store-muted)]"><span>{website.business.category.replaceAll("_", " ")}</span>{product.category && <><span aria-hidden>·</span><span>{product.category}</span></>}</div>
            <h1 className="mt-3 font-[var(--store-heading-font)] text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{product.name}</h1>
            <p className="mt-4 font-[var(--store-heading-font)] text-2xl font-bold">{priceWithUnit(product.price, product.unit) ?? "Price available from the shop"}</p>
            <span className={`mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${product.available ? "bg-[var(--store-status-success-bg)] text-[var(--store-status-success-fg)]" : "bg-[var(--store-status-danger-bg)] text-[var(--store-status-danger-fg)]"}`}><span className="size-1.5 rounded-full bg-current" />{product.available ? "Available" : "Currently unavailable"}</span>
            {product.description && <div className="mt-6 border-t border-[var(--store-border)] pt-5"><h2 className="font-semibold">About this item</h2><p className="mt-2 whitespace-pre-line text-sm leading-7 text-[var(--store-muted)]">{product.description}</p></div>}
            {product.unit && <p className="mt-4 text-sm text-[var(--store-muted)]">Sold by <span className="font-semibold text-[var(--store-text)]">{product.unit}</span></p>}
            <div className="mt-7 flex flex-wrap gap-3">{product.available && <AddToCartButton product={product} className="store-add-action min-h-12 px-5 text-sm" />}{whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={primaryActionClasses + " inline-flex min-h-12 items-center gap-2 rounded-[var(--store-control-radius)] border border-[var(--button-bg)] px-5 py-3 text-sm font-semibold"}><Phone className="size-4" aria-hidden />Ask the shop</a>}</div>
            <div className="mt-8 space-y-3 rounded-[var(--store-card-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] p-4 sm:p-5"><p className="flex items-start gap-3 text-sm"><PackageCheck className="mt-0.5 size-4 shrink-0 text-[var(--p)]" aria-hidden /><span>Availability and delivery timing are confirmed by {website.business.name}.</span></p>{addressText(website) && <p className="flex items-start gap-3 text-sm text-[var(--store-muted)]"><MapPin className="mt-0.5 size-4 shrink-0 text-[var(--p)]" aria-hidden />{addressText(website)}</p>}{website.business.phone && <a href={telLink(website.business.phone)} className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-[var(--store-link)]"><Phone className="size-4" aria-hidden />{website.business.phone}</a>}</div>
          </section>
        </div>
        <div className="mt-10 border-t border-[var(--store-border)] pt-6"><Link to={catalogPath} className="inline-flex min-h-11 items-center gap-2 rounded-[var(--store-control-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--store-text)] transition-colors hover:bg-[var(--store-hover)]">Continue browsing <ArrowRight className="size-4" aria-hidden /></Link></div>
      </main>
      <WhatsAppFab website={website} label="Ask the shop" /><CustomerCart website={website} />
    </div>
  </StoreCartProvider>;
}
