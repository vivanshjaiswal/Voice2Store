import { Minus, Plus } from "lucide-react";
import { MAX_QUANTITY } from "@/lib/checkout/cart";
import { cn } from "@/lib/utils";

/** Compact − n + control. Removal is a separate action; a cart line stays at one or more units. */
export function QuantityStepper({ name, quantity, unit, onChange, className }: {
  name: string;
  quantity: number;
  unit?: string | null;
  onChange: (quantity: number) => void;
  className?: string;
}) {
  const btn = "grid size-9 place-items-center rounded-full text-[var(--store-text)] transition-colors hover:bg-[var(--store-surface)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent motion-safe:active:scale-90";
  return (
    <div className={cn("inline-flex min-h-10 items-center rounded-full border border-[var(--store-border)] bg-[var(--store-raised)] p-0.5 text-[var(--store-text)]", className)}>
      <button type="button" className={btn} onClick={() => onChange(quantity - 1)} disabled={quantity <= 1} aria-label={`Decrease quantity of ${name}`}>
        <Minus className="size-3.5" aria-hidden />
      </button>
      <span className="min-w-7 px-1 text-center text-sm font-semibold tabular-nums" aria-live="polite" aria-label={`Quantity of ${name}: ${quantity}${unit ? ` ${unit}` : ""}`}>{quantity}{unit && <span className="ml-1 text-xs font-medium text-[var(--store-muted)]">{unit}</span>}</span>
      <button type="button" className={btn} onClick={() => onChange(quantity + 1)} disabled={quantity >= MAX_QUANTITY} aria-label={`Increase quantity of ${name}`}>
        <Plus className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
