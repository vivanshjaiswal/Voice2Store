import { Link, Navigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Store } from "lucide-react";
import { CheckoutFlow } from "@/components/checkout/CheckoutFlow";
import { StoreCartProvider } from "@/components/storefront/StoreCartProvider";
import { ApiError, apiGet } from "@/lib/api";
import type { StoreData } from "@/types";
import { useCustomerSession } from "@/lib/customer";

/** Customer checkout at /s/:slug/checkout. Shares the storefront's saved cart and its cached site data. */
export default function CheckoutPage() {
  const { slug = "" } = useParams();
  const session = useCustomerSession(slug);
  const storePath = `/s/${encodeURIComponent(slug)}`;
  // Same query key as PublicStore, so arriving from the shop uses the cached data instantly.
  const { data, isLoading, error } = useQuery({
    queryKey: ["public-site", slug],
    queryFn: () => apiGet<StoreData>(`/public/sites/${encodeURIComponent(slug)}`),
    retry: (count, e) => !(e instanceof ApiError && e.status === 404) && count < 2,
  });

  if (session.isLoading) return <div className="grid min-h-screen place-items-center" data-testid="checkout-auth-loading"><Loader2 className="size-6 animate-spin" /></div>;
  if (!session.data) return <Navigate to={`/s/${encodeURIComponent(slug)}/customer/login?next=${encodeURIComponent(`/s/${slug}/checkout`)}`} replace />;

  if (isLoading) {
    return (
      <div className="grid min-h-screen place-items-center" data-testid="checkout-loading">
        <div className="flex flex-col items-center gap-2 text-muted-foreground"><Loader2 className="size-6 animate-spin" /><p className="text-sm">Loading checkout…</p></div>
      </div>
    );
  }
  if (error || !data) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center" data-testid="checkout-not-found">
        <title>Checkout unavailable · Voice2Store</title>
        <div>
          <Store className="mx-auto size-10 text-muted-foreground" />
          <h1 className="mt-4 text-2xl font-bold">{notFound ? "This shop isn't available" : "We couldn't load checkout"}</h1>
          <p className="mt-2 text-muted-foreground">{notFound ? "The link may be wrong, or the owner hasn't published it yet." : "Please check your connection and try again."}</p>
          <Link to={notFound ? "/" : storePath} className="mt-6 inline-block text-sm font-semibold text-brand underline">{notFound ? "Create your own shop website" : "Back to the shop"}</Link>
        </div>
      </div>
    );
  }

  if (data.website.business.store_open === false) return <div className="grid min-h-screen place-items-center p-6 text-center" data-testid="checkout-store-closed"><div><Store className="mx-auto size-10 text-amber-600" /><h1 className="mt-4 text-2xl font-bold">{data.website.business.name} is closed</h1><p className="mt-2 text-muted-foreground">You can still browse the products, but the shop is not accepting orders right now.</p><Link to={storePath} className="mt-6 inline-block text-sm font-semibold text-brand underline">Back to the shop</Link></div></div>;

  return (
    <>
      <title>{`Checkout · ${data.website.business.name}`}</title>
      <meta name="robots" content="noindex" />
      <StoreCartProvider key={data.website.id} websiteId={data.website.id} products={data.products} persist checkoutPath={`${storePath}/checkout`}>
        <CheckoutFlow data={data} storePath={storePath} />
      </StoreCartProvider>
    </>
  );
}
