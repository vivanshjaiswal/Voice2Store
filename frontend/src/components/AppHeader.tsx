import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, LayoutDashboard, LogOut, Plus, UserRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Logo } from "@/components/Logo";
import { useMe } from "@/lib/auth";
import { apiGet } from "@/lib/api";
import { endSession } from "@/lib/session";
import type { SellerOrderSummary } from "@/types";

export function AppHeader() {
  const { data: me } = useMe();
  const { data: orderSummary } = useQuery({ queryKey: ["seller-order-summary", me?.id], queryFn: () => apiGet<SellerOrderSummary>("/seller/orders/summary"), enabled: !!me, refetchInterval: 30_000, refetchIntervalInBackground: false, retry: false });
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-30 border-b bg-white/90 backdrop-blur" data-testid="app-header">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
        <Link to="/dashboard" data-testid="app-header-logo"><Logo /></Link>
        <nav className="ml-auto flex items-center gap-0.5 text-sm sm:ml-4 sm:gap-1">
          <Link to="/dashboard" aria-label="My websites" className={buttonVariants({ variant: "ghost", size: "sm" })} data-testid="nav-dashboard"><LayoutDashboard className="size-4" /><span className="hidden sm:inline">My websites</span></Link>
          <Link to="/orders" aria-label={`Orders${orderSummary?.unread_orders ? `, ${orderSummary.unread_orders} new` : ""}`} className={buttonVariants({ variant: "ghost", size: "sm" })} data-testid="nav-orders"><span className="relative inline-flex"><ClipboardList className="size-4" />{!!orderSummary?.unread_orders && <Badge className="absolute -right-3 -top-2 grid h-4 min-w-4 place-items-center rounded-full border-0 bg-red-600 px-1 text-[10px] leading-none text-white">{orderSummary.unread_orders > 99 ? "99+" : orderSummary.unread_orders}</Badge>}</span><span className="hidden sm:inline">Orders</span></Link>
        </nav>
        <div className="flex items-center gap-1 sm:ml-auto sm:gap-2">
          <button type="button" onClick={() => navigate("/builder")} className={buttonVariants({ size: "sm" }) + " bg-brand px-2 text-white hover:bg-brand/90 sm:px-3"} data-testid="nav-new-website" aria-label="Create new website">
            <Plus className="size-4" /><span className="hidden sm:inline">New website</span>
          </button>
          <Link to="/profile" className={buttonVariants({ variant: "ghost", size: "sm" })} data-testid="nav-profile" aria-label="Profile">
            <UserRound className="size-4" /><span className="hidden md:inline">{me?.name}</span>
          </Link>
          <button type="button" onClick={() => endSession("/login")} className={buttonVariants({ variant: "ghost", size: "icon-sm" })} data-testid="nav-logout" aria-label="Log out">
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
