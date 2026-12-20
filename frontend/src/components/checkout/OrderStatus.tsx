import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Clock, PackageCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { OrderStatusKind } from "@/lib/checkout/types";
import { cn } from "@/lib/utils";

const STATUS: Record<OrderStatusKind, { icon: LucideIcon; tone: string; title: string; description: string; badge: string }> = {
  pending: {
    icon: Clock,
    tone: "bg-[var(--store-status-warning-bg)] text-[var(--store-status-warning-fg)] ring-[var(--store-status-warning-fg)]",
    title: "Order pending",
    description: "We're waiting for this order to be completed. It isn't confirmed yet.",
    badge: "Pending",
  },
  payment_successful: {
    icon: CircleCheck,
    tone: "bg-[var(--store-status-success-bg)] text-[var(--store-status-success-fg)] ring-[var(--store-status-success-fg)]",
    title: "Payment received",
    description: "Your payment went through. The shop will confirm your order next.",
    badge: "Paid",
  },
  payment_failed: {
    icon: CircleAlert,
    tone: "bg-[var(--store-status-danger-bg)] text-[var(--store-status-danger-fg)] ring-[var(--store-status-danger-fg)]",
    title: "Payment didn't go through",
    description: "No order was placed and you haven't been charged for it. You can try again or choose another payment method.",
    badge: "Payment failed",
  },
  confirmed: {
    icon: PackageCheck,
    tone: "bg-[var(--store-status-info-bg)] text-[var(--store-status-info-fg)] ring-[var(--store-status-info-fg)]",
    title: "Order confirmed",
    description: "The shop has confirmed your order and is getting it ready.",
    badge: "Confirmed",
  },
};

/**
 * Status UI is presentational only. Render "payment_successful" and "confirmed" only from a status the
 * backend returned: the types below require the backend-issued `orderId` for those two states, so the
 * client can't show them from local state alone.
 */
type StatusProps =
  | { status: "pending" | "payment_failed"; orderId?: string }
  | { status: "payment_successful" | "confirmed"; orderId: string };

type CardProps = StatusProps & {
  /** Overrides the default heading, e.g. for a pending state that isn't about payment. */
  title?: string;
  description?: string;
  /** Buttons or links shown under the text. */
  children?: ReactNode;
  className?: string;
};

export function OrderStatusBadge({ status, className }: { status: OrderStatusKind; className?: string }) {
  const s = STATUS[status];
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", s.tone, className)}><s.icon className="size-3.5" aria-hidden />{s.badge}</span>;
}

export function OrderStatusCard({ status, orderId, title, description, children, className }: CardProps) {
  const s = STATUS[status];
  return (
    <section
      role={status === "payment_failed" ? "alert" : "status"}
      data-testid={`order-status-${status}`}
      className={cn("rounded-[var(--store-card-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] p-6 text-center text-[var(--store-text)] shadow-sm sm:p-10", className)}
    >
      <span className={cn("mx-auto grid size-14 place-items-center rounded-full ring-1 ring-inset", s.tone)}><s.icon className="size-7" aria-hidden /></span>
      <h1 className="mt-5 font-[var(--store-heading-font)] text-2xl font-semibold tracking-tight text-[var(--store-text)]">{title ?? s.title}</h1>
      <p className="mx-auto mt-2 max-w-md text-[0.95rem] leading-relaxed text-[var(--store-muted)]">{description ?? s.description}</p>
      {orderId && <p className="mt-4 text-sm text-[var(--store-muted)]">Order reference <span className="font-mono font-medium text-[var(--store-text)]">{orderId}</span></p>}
      {children && <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">{children}</div>}
    </section>
  );
}
