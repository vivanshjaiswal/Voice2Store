import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Loader2, Search, Store } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { apiGet } from "@/lib/api";
import type { PublicStoreSummary } from "@/types";

const TEMPLATE_LABEL: Record<string, string> = { grocery: "Grocery", electronics: "Electronics", clothing: "Clothing", bakery: "Bakery" };

export default function StoreDirectory() {
  const [search, setSearch] = useState("");
  const stores = useInfiniteQuery({
    queryKey: ["public-store-directory"], initialPageParam: 0,
    queryFn: ({ pageParam }) => apiGet<{ stores: PublicStoreSummary[]; has_more: boolean; offset: number; limit: number }>(`/public/sites?offset=${pageParam}&limit=60`),
    getNextPageParam: (last) => last.has_more ? last.offset + last.limit : undefined,
  });
  const allStores = stores.data?.pages.flatMap((page) => page.stores) ?? [];
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return allStores.filter((store) => !term || `${store.name} ${store.category} ${store.description ?? ""}`.toLocaleLowerCase().includes(term));
  }, [search, allStores]);

  return <div className="min-h-screen bg-slate-50">
    <header className="border-b bg-white"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4"><Link to="/stores" aria-label="Browse shops"><Logo /></Link><p className="text-right text-xs text-slate-500 sm:text-sm">Orders and accounts are managed separately by each shop</p></div></header>
    <main className="mx-auto max-w-6xl px-4 py-9 sm:py-12">
      <p className="text-sm font-medium text-brand">Independent neighborhood shops</p><h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Browse stores</h1><p className="mt-2 max-w-2xl text-slate-600">Explore published storefronts. To see previous orders, open the same shop and choose Orders; each shop has its own customer account.</p>
      <div className="relative mt-6 max-w-xl"><Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-slate-400" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search stores and categories" className="h-11 pl-10" aria-label="Search stores" /></div>
      {stores.isLoading && <div className="mt-8 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" />Loading published stores…</div>}
      {stores.isError && <div role="alert" className="mt-8 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">We couldn’t load stores. <button className="font-semibold underline" onClick={() => void stores.refetch()}>Try again</button></div>}
      {!stores.isLoading && !stores.isError && filtered.length === 0 && <div className="mt-8 rounded-2xl border-2 border-dashed bg-white p-10 text-center"><Store className="mx-auto size-8 text-slate-400" /><h2 className="mt-3 font-semibold">{allStores.length ? "No matching stores" : "No published stores yet"}</h2><p className="mt-1 text-sm text-slate-500">Try a different search or come back later.</p></div>}
      <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((store) => <Link key={store.id} to={`/s/${encodeURIComponent(store.slug)}`} className="group rounded-2xl border bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"><div className="flex items-start justify-between gap-3"><span className="grid size-11 place-items-center rounded-xl bg-brand/10 text-brand"><Store className="size-5" /></span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{TEMPLATE_LABEL[store.template] ?? store.category}</span></div><h2 className="mt-4 text-lg font-semibold group-hover:text-brand">{store.name}</h2><p className="mt-1 text-sm text-slate-500">{store.category.replaceAll("_", " ")}</p>{store.description && <p className="mt-3 line-clamp-2 text-sm text-slate-600">{store.description}</p>}<span className="mt-5 inline-block text-sm font-semibold text-brand">Open store →</span></Link>)}</div>
      {stores.hasNextPage && <div className="mt-7 text-center"><Button variant="outline" onClick={() => void stores.fetchNextPage()} disabled={stores.isFetchingNextPage}>{stores.isFetchingNextPage && <Loader2 className="size-4 animate-spin" />}Load more stores</Button></div>}
    </main>
  </div>;
}
