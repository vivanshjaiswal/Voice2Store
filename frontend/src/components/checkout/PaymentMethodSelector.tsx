import type { ReactNode } from "react";
import { Banknote, CreditCard, MessageCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getMethodAvailability } from "@/lib/checkout/gateway";
import type { PaymentMethod } from "@/lib/checkout/types";
import { cn } from "@/lib/utils";

interface Option {
  id: PaymentMethod;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Shown under the list while this option is selected. */
  note: ReactNode;
}

const OPTIONS: Option[] = [
  { id: "online", title: "Pay online", description: "UPI, cards and net banking", icon: CreditCard, note: "You'll complete the payment on the next step. Your order is confirmed once the payment is verified." },
  { id: "cod", title: "Cash on delivery", description: "Pay in cash when your order arrives", icon: Banknote, note: "Pay the delivery person when your order arrives. The shop confirms your order before it's sent." },
  { id: "whatsapp", title: "Order on WhatsApp", description: "Send your order to the shop and settle details in chat", icon: MessageCircle, note: "We'll open WhatsApp with your order already written. You press send yourself, so nothing is placed until you do." },
];

export function PaymentMethodSelector({ value, onChange, hasUnpriced, shopWhatsApp }: {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
  hasUnpriced: boolean;
  shopWhatsApp: string | null;
}) {
  const selected = OPTIONS.find((o) => o.id === value);
  return (
    <fieldset>
      <legend className="sr-only">Payment method</legend>
      <div className="space-y-3">
        {OPTIONS.map((option) => {
          const { enabled, reason } = getMethodAvailability(option.id, { hasUnpriced, shopWhatsApp });
          const checked = value === option.id;
          return (
            <label
              key={option.id}
              data-testid={`payment-method-${option.id}`}
              className={cn(
                "relative flex items-start gap-3.5 rounded-[var(--store-card-radius)] border bg-[var(--store-surface)] p-4 text-[var(--store-text)] transition-[border-color,box-shadow,background-color] duration-150 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[var(--button-bg)]",
                enabled ? "cursor-pointer hover:border-[var(--button-bg)]" : "cursor-not-allowed bg-[var(--store-hover)]",
                checked ? "border-[var(--button-bg)] bg-[color-mix(in_srgb,var(--button-bg)_8%,var(--store-surface))] shadow-[0_0_0_1px_var(--button-bg)] hover:border-[var(--button-bg)]" : "border-[var(--store-border)]",
              )}
            >
              <input
                type="radio"
                name="payment-method"
                value={option.id}
                checked={checked}
                disabled={!enabled}
                onChange={() => onChange(option.id)}
                className="peer sr-only"
              />
              <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors", checked ? "border-[var(--button-bg)]" : "border-[var(--store-muted)]", !enabled && "opacity-60")} aria-hidden>
                <span className={cn("size-2.5 rounded-full bg-[var(--button-bg)] transition-transform duration-150", checked ? "scale-100" : "scale-0")} />
              </span>
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--store-raised)] text-[var(--store-text)]", option.id === "whatsapp" && enabled && "text-[var(--p)]", !enabled && "opacity-60")}>
                <option.icon className="size-5" aria-hidden />
              </span>
              <span className={cn("min-w-0 flex-1", !enabled && "opacity-70")}>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[0.95rem] font-semibold text-[var(--store-text)]">{option.title}</span>
                  {!enabled && reason && <span className="rounded-full bg-[var(--store-raised)] px-2 py-0.5 text-xs font-medium text-[var(--store-muted)]">{reason}</span>}
                </span>
                <span className="mt-0.5 block text-sm text-[var(--store-muted)]">{option.description}</span>
              </span>
            </label>
          );
        })}
      </div>
      {selected && getMethodAvailability(selected.id, { hasUnpriced, shopWhatsApp }).enabled && (
        <p key={selected.id} className="mt-3 rounded-[var(--store-card-radius)] bg-[var(--store-hover)] px-4 py-3 text-sm leading-relaxed text-[var(--store-text)] motion-safe:animate-[note-in_180ms_ease-out]">{selected.note}</p>
      )}
    </fieldset>
  );
}
