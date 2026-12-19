import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { SessionOut, User } from "@/types";

export const ME_KEY = ["me"] as const;

/** Who am I? null when logged out, undefined while loading. */
export function useMe() {
  return useQuery<User | null>({
    queryKey: ME_KEY,
    queryFn: async () => (await apiGet<SessionOut>("/auth/session")).user,
    retry: 1,
    staleTime: 60_000,
  });
}
