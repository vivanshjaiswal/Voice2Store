import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Store } from "lucide-react";
import Storefront from "@/components/storefront/Storefront";
import { ApiError, apiGet } from "@/lib/api";
import { addressText } from "@/lib/format";
import type { StoreData } from "@/types";
import type { StorefrontView } from "@/components/storefront/shared";

function jsonLd(d: StoreData, url: string) {
  const w = d.website;
  const data = {
    "@context": "https://schema.org", "@type": "Store", name: w.business.name, url,
    description: w.seo.description || w.business.description || undefined,
    telephone: w.business.phone ? `+91${w.business.phone}` : undefined,
    address: addressText(w) ? { "@type": "PostalAddress", streetAddress: w.business.address.line ?? undefined, addressLocality: w.business.address.city ?? undefined, postalCode: w.business.address.pincode ?? undefined, addressCountry: "IN" } : undefined,
    openingHours: w.hours.open && w.hours.close ? `Mo-Su ${w.hours.open}-${w.hours.close}` : undefined,
  };
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Public storefront at /s/:slug — no login. Only published sites are returned by the API. */
export default function PublicStore({ view = "home" }: { view?: StorefrontView }) {
  const { slug = "" } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["public-site", slug],
    queryFn: () => apiGet<StoreData>(`/public/sites/${encodeURIComponent(slug)}`),
    retry: (count, e) => !(e instanceof ApiError && e.status === 404) && count < 2,
  });

  if (isLoading) {
    return (
      <div className="grid min-h-screen place-items-center" data-testid="public-store-loading">
        <div className="flex flex-col items-center gap-2 text-muted-foreground"><Loader2 className="size-6 animate-spin" /><p className="text-sm">Opening shop…</p></div>
      </div>
    );
  }
  if (error || !data) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center" data-testid="public-store-not-found">
        <title>Shop not found · Voice2Store</title>
        <div>
          <Store className="mx-auto size-10 text-muted-foreground" />
          <h1 className="mt-4 text-2xl font-bold">{notFound ? "This shop website isn't available" : "We couldn't load this shop"}</h1>
          <p className="mt-2 text-muted-foreground">{notFound ? "The link may be wrong, or the owner hasn't published it yet." : "Please check your connection and try again."}</p>
          <Link to="/" className="mt-6 inline-block text-sm font-semibold text-brand underline">Create your own shop website</Link>
        </div>
      </div>
    );
  }
  const w = data.website;
  const url = window.location.href;
  const title = w.seo.title || w.business.name;
  const desc = w.seo.description || w.business.description || "";
  const img = data.products.find((p) => p.image_url)?.image_url;
  return (
    <div className="min-h-screen" data-testid="public-store">
      <title>{view === "catalog" ? `${w.business.name} · Products` : title}</title>
      <meta name="description" content={desc} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={desc} />
      <meta property="og:type" content="business.business" />
      <meta property="og:url" content={url} />
      {img && <meta property="og:image" content={new URL(img, window.location.origin).href} />}
      <meta name="twitter:card" content="summary" />
      <link rel="canonical" href={url} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data, url) }} />
      <Storefront data={data} checkoutPath={`/s/${encodeURIComponent(slug)}/checkout`} view={view} />
    </div>
  );
}
