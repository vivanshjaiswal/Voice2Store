import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { PublicWebsite, StoreData } from "@/types";

export const customerStoreThemeKey = (slug: string, storeId: string) => ["customer-store-theme", storeId, slug] as const;

/** Only return theme data when the public slug resolves to the authenticated session's store. */
export function verifiedStoreTheme(data: StoreData | undefined, expectedStoreId: string | undefined): PublicWebsite | undefined {
  return data && expectedStoreId && data.website.id === expectedStoreId ? data.website : undefined;
}

export function useCustomerStoreTheme(slug: string, expectedStoreId: string | undefined) {
  const query = useQuery({
    queryKey: customerStoreThemeKey(slug, expectedStoreId ?? "unverified"),
    queryFn: () => apiGet<StoreData>(`/public/sites/${encodeURIComponent(slug)}`),
    enabled: !!slug && !!expectedStoreId,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    retry: false,
  });
  return { ...query, website: verifiedStoreTheme(query.data, expectedStoreId) };
}
