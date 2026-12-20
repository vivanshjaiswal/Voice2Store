import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { Customer, CustomerSessionOut } from "@/types";

export const CUSTOMER_KEY = ["customer-session"] as const;
export const customerSessionKey = (storeSlug: string) => [...CUSTOMER_KEY, storeSlug] as const;
export const customerStorefrontPath = (storeSlug: string) => `/s/${encodeURIComponent(storeSlug)}`;

export function useCustomerSession(storeSlug: string) {
  return useQuery<Customer | null>({
    queryKey: customerSessionKey(storeSlug),
    queryFn: async () => (await apiGet<CustomerSessionOut>(`/customers/session?store_slug=${encodeURIComponent(storeSlug)}`)).customer,
    enabled: !!storeSlug,
    retry: false,
    staleTime: 30_000,
  });
}
