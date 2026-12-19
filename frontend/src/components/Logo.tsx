import { Mic } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className, dark = false }: { className?: string; dark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-heading text-lg font-bold tracking-tight", dark ? "text-white" : "text-slate-900", className)}>
      <span className="grid size-8 place-items-center rounded-lg bg-brand text-white"><Mic className="size-4" /></span>
      Voice2Store
    </span>
  );
}
