import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useMe } from "@/lib/auth";

/** Gate for owner-only pages. Shows a friendly wait state (covers backend cold starts) then redirects if logged out. */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { data: me, isLoading, isError, refetch } = useMe();
  const location = useLocation();
  if (isLoading) {
    return (
      <div className="grid min-h-screen place-items-center" data-testid="auth-loading">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="size-6 animate-spin" />
          <p className="text-sm">Connecting to Voice2Store… the server may take a few seconds to wake up.</p>
        </div>
      </div>
    );
  }
  if (isError) {
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center" data-testid="auth-error">
        <div>
          <p className="font-heading text-lg font-semibold">We can't reach the server right now</p>
          <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
          <button type="button" className="mt-4 text-sm font-semibold text-brand underline" onClick={() => refetch()} data-testid="auth-retry-button">Retry</button>
        </div>
      </div>
    );
  }
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  return <>{children}</>;
}
