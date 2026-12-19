import { Link, useNavigate } from "react-router-dom";
import { LogOut, Plus, UserRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { useMe } from "@/lib/auth";
import { endSession } from "@/lib/session";

export function AppHeader() {
  const { data: me } = useMe();
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-30 border-b bg-white/90 backdrop-blur" data-testid="app-header">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
        <Link to="/dashboard" data-testid="app-header-logo"><Logo /></Link>
        <nav className="ml-4 hidden gap-1 text-sm sm:flex">
          <Link to="/dashboard" className={buttonVariants({ variant: "ghost", size: "sm" })} data-testid="nav-dashboard">My websites</Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => navigate("/builder")} className={buttonVariants({ size: "sm" }) + " bg-brand text-white hover:bg-brand/90"} data-testid="nav-new-website">
            <Plus className="size-4" /> New website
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
