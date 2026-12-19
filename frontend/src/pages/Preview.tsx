import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2 } from "lucide-react";
import Storefront from "@/components/storefront/Storefront";
import { apiGet } from "@/lib/api";
import type { Product, Website } from "@/types";

/** Owner-only full-page preview of a draft (or saved) website. */
export default function PreviewPage() {
  const { id = "" } = useParams();
  const site = useQuery({ queryKey: ["website", id], queryFn: () => apiGet<Website>(`/websites/${id}`) });
  const products = useQuery({ queryKey: ["products", id], queryFn: () => apiGet<Product[]>(`/websites/${id}/products`) });
  return (
    <div className="min-h-screen">
      <div className="flex flex-wrap items-center gap-3 bg-studio px-4 py-3 text-sm text-white" data-testid="preview-banner">
        <Link to={`/editor/${id}`} className="inline-flex items-center gap-1 font-semibold hover:underline" data-testid="preview-back-link"><ArrowLeft className="size-4" /> Back to editor</Link>
        <span>Saved version preview · {site.data?.status === "published" ? "this site is public" : "draft — only you can see this"}</span>
      </div>
      {site.isLoading || products.isLoading ? (
        <div className="grid h-[60vh] place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
      ) : site.data ? (
        <Storefront data={{ website: site.data, products: products.data ?? [] }} />
      ) : (
        <p className="p-10 text-center text-muted-foreground" data-testid="preview-not-found">Website not found.</p>
      )}
    </div>
  );
}
