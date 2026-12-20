import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Clock3, Loader2, PackageCheck, RefreshCw, X } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, apiGet, apiPatch, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { errorMessage, inr } from "@/lib/format";
import { useMe } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { SellerOrder, SellerOrderFilter, SellerOrderPage, SellerOrderStatus, SellerOrderSummary } from "@/types";

const FILTERS: { id: SellerOrderFilter; label: string }[] = [
  { id: "new", label: "New" },
  { id: "processing", label: "Processing" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

const STATUS_LABEL: Record<SellerOrderStatus, string> = {
  new: "New", accepted: "Accepted", processing: "Processing", ready: "Ready for pickup",
  shipped: "Shipped", delivered: "Delivered", rejected: "Rejected", cancelled: "Cancelled",
  expired: "Expired", refund_pending: "Payment review needed",
};

const STATUS_TONE: Record<SellerOrderStatus, string> = {
  new: "border-blue-200 bg-blue-50 text-blue-800",
  accepted: "border-indigo-200 bg-indigo-50 text-indigo-800",
  processing: "border-amber-200 bg-amber-50 text-amber-900",
  ready: "border-violet-200 bg-violet-50 text-violet-900",
  shipped: "border-cyan-200 bg-cyan-50 text-cyan-900",
  delivered: "border-emerald-200 bg-emerald-50 text-emerald-900",
  rejected: "border-red-200 bg-red-50 text-red-800",
  cancelled: "border-slate-200 bg-slate-100 text-slate-700",
  expired: "border-slate-200 bg-slate-100 text-slate-700",
  refund_pending: "border-amber-200 bg-amber-50 text-amber-900",
};

function rupees(paise: number) {
  return inr(paise / 100) ?? "₹0";
}

function dateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function responseTime(deadline: string | null | undefined) {
  if (!deadline) return null;
  const seconds = Math.max(0, Math.ceil((new Date(deadline).getTime() - Date.now()) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function actionsFor(status: SellerOrderStatus): { status: SellerOrderStatus; label: string; icon: typeof Check; tone?: "outline" | "destructive" }[] {
  switch (status) {
    case "new": return [
      { status: "accepted", label: "Accept order", icon: Check },
      { status: "rejected", label: "Reject", icon: X, tone: "destructive" },
    ];
    case "accepted": return [
      { status: "processing", label: "Start processing", icon: Clock3 },
      { status: "ready", label: "Ready for pickup", icon: PackageCheck, tone: "outline" },
      { status: "shipped", label: "Mark shipped", icon: PackageCheck, tone: "outline" },
      { status: "cancelled", label: "Cancel", icon: X, tone: "destructive" },
    ];
    case "processing": return [
      { status: "ready", label: "Ready for pickup", icon: PackageCheck },
      { status: "shipped", label: "Mark shipped", icon: PackageCheck, tone: "outline" },
      { status: "delivered", label: "Mark delivered", icon: Check, tone: "outline" },
      { status: "cancelled", label: "Cancel", icon: X, tone: "destructive" },
    ];
    case "ready": return [
      { status: "delivered", label: "Mark delivered", icon: Check },
      { status: "cancelled", label: "Cancel", icon: X, tone: "destructive" },
    ];
    case "shipped": return [{ status: "delivered", label: "Mark delivered", icon: Check }];
    default: return [];
  }
}

function SummaryCard({ label, value, detail, icon: Icon }: { label: string; value: string | number; detail?: string; icon: typeof Check }) {
  return <div className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5">
    <div className="flex items-start justify-between gap-3"><p className="text-sm font-medium text-muted-foreground">{label}</p><span className="grid size-9 place-items-center rounded-xl bg-brand/10 text-brand"><Icon className="size-4" /></span></div>
    <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums">{value}</p>
    {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
  </div>;
}

function OrderCard({ order, updating, collecting, onUpdate, onCollect }: { order: SellerOrder; updating: boolean; collecting: boolean; onUpdate: (status: SellerOrderStatus) => void; onCollect: () => void }) {
  const actions = actionsFor(order.seller_status).filter((action) =>
    order.payment_status !== "paid" || !["rejected", "cancelled"].includes(action.status)
  );
  return <article className="overflow-hidden rounded-2xl border bg-white shadow-sm" data-testid={`seller-order-${order.order_id}`}>
    <div className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">Order {order.order_id}</h2><Badge variant="outline" className={STATUS_TONE[order.seller_status]}>{STATUS_LABEL[order.seller_status]}</Badge></div>
          <p className="mt-1 text-sm text-muted-foreground">{order.store_name} · {dateTime(order.created_at)}</p>
          {order.seller_status === "new" && order.response_deadline && <p className="mt-1 text-xs font-medium text-amber-800">Respond by {new Date(order.response_deadline).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} · {responseTime(order.response_deadline)} remaining</p>}
        </div>
        <div className="text-right"><p className="text-lg font-bold tabular-nums">{rupees(order.total)}</p><p className="text-xs text-muted-foreground">Grand total</p></div>
      </div>

      <div className="mt-4 grid gap-3 border-t pt-4 text-sm sm:grid-cols-2">
        <div><p className="font-medium">{order.customer.full_name}</p><a className="text-brand underline-offset-2 hover:underline" href={`tel:+91${order.customer.mobile}`}>{order.customer.mobile}</a>{order.customer.email && <a className="mt-0.5 block text-xs text-brand underline-offset-2 hover:underline" href={`mailto:${order.customer.email}`}>{order.customer.email}</a>}</div>
        <div className="sm:text-right"><p>{order.items.length} product{order.items.length === 1 ? "" : "s"}</p><p className="text-xs text-muted-foreground">{order.items.slice(0, 3).map((item) => item.name).join(", ")}{order.items.length > 3 ? ` +${order.items.length - 3} more` : ""}</p></div>
      </div>

      <details className="group mt-4 border-t pt-3">
        <summary className="cursor-pointer list-none text-sm font-semibold text-brand marker:hidden">View full order and delivery details <span aria-hidden className="ml-1 inline-block transition-transform group-open:rotate-180">⌄</span></summary>
        <div className="mt-4 space-y-5">
          <section aria-label="Order items">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Items</h3>
            <div className="overflow-x-auto rounded-xl border"><table className="w-full min-w-[34rem] text-left text-sm"><thead className="bg-slate-50 text-xs text-muted-foreground"><tr><th className="px-3 py-2.5 font-medium">Product</th><th className="px-3 py-2.5 font-medium">Quantity</th><th className="px-3 py-2.5 text-right font-medium">Unit price</th><th className="px-3 py-2.5 text-right font-medium">Line total</th></tr></thead>
              <tbody className="divide-y">{order.items.map((item) => <tr key={item.product_id}><td className="px-3 py-3 font-medium">{item.image_url && <img src={item.image_url} alt="" className="mr-2 inline-block size-9 rounded-md object-cover" />}{item.name}</td><td className="px-3 py-3">{item.quantity}{item.unit ? ` ${item.unit}` : ""}</td><td className="px-3 py-3 text-right tabular-nums">{rupees(item.unit_price_paise)}{item.unit ? <span className="text-xs text-muted-foreground"> / {item.unit}</span> : null}</td><td className="px-3 py-3 text-right font-medium tabular-nums">{rupees(item.line_total_paise)}</td></tr>)}</tbody></table></div>
          </section>
          <section className="grid gap-4 sm:grid-cols-2">
            <div><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Delivery details</h3><p className="mt-2 font-medium">{order.customer.full_name}</p><p className="text-sm">{order.customer.mobile}</p><p className="mt-1 whitespace-pre-line text-sm">{order.customer.address}</p>{order.customer.landmark && <p className="mt-1 text-sm text-muted-foreground">Landmark: {order.customer.landmark}</p>}</div>
            <div><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Payment</h3><dl className="mt-2 space-y-1.5 text-sm"><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Method</dt><dd className="font-medium">{order.payment_method === "cod" ? "Cash on delivery" : "Online"}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Payment status</dt><dd className="font-medium capitalize">{order.payment_status}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Items subtotal</dt><dd className="tabular-nums">{rupees(order.subtotal)}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Delivery</dt><dd className="tabular-nums">{rupees(order.shipping)}</dd></div><div className="flex justify-between gap-4 border-t pt-1.5 font-semibold"><dt>Total</dt><dd className="tabular-nums">{rupees(order.total)}</dd></div></dl>
              {order.payment_method === "cod" && order.payment_status === "pending" && order.seller_status === "delivered" && <Button className="mt-3" size="sm" onClick={onCollect} disabled={collecting} data-testid={`order-collect-cod-${order.order_id}`}>{collecting && <Loader2 className="size-4 animate-spin" />}Record COD received</Button>}
            </div>
          </section>
        </div>
      </details>

      {actions.length > 0 && <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">{actions.map((action) => {
        const Icon = action.icon;
        return <Button key={action.status} size="sm" variant={action.tone ?? "default"} disabled={updating} onClick={() => onUpdate(action.status)} data-testid={`order-${action.status}-${order.order_id}`}><Icon className="size-4" />{action.label}</Button>;
      })}{updating && <span className="inline-flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" />Saving status…</span>}</div>}
      {order.payment_status === "paid" && ["new", "accepted", "processing", "ready"].includes(order.seller_status) && <p className="mt-3 text-xs text-muted-foreground">Payment is recorded as received. Rejection and cancellation are disabled here because refunds are not managed in Voice2Store yet.</p>}
    </div>
  </article>;
}

export default function OrdersPage() {
  const { data: me } = useMe();
  const [, tickCountdown] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(() => { try { return localStorage.getItem("voice2store:order-sound") === "on"; } catch { return false; } });
  const knownNewIds = useRef<Set<string> | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const [filter, setFilter] = useState<SellerOrderFilter>("new");
  const summary = useQuery({ queryKey: ["seller-order-summary", me?.id], queryFn: () => apiGet<SellerOrderSummary>("/seller/orders/summary"), enabled: !!me, refetchInterval: 30_000, refetchIntervalInBackground: false });
  const orders = useInfiniteQuery({
    queryKey: ["seller-orders", me?.id, filter],
    enabled: !!me,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => apiGet<SellerOrderPage>(`/seller/orders?status=${filter}&offset=${pageParam}&limit=100`),
    getNextPageParam: (last) => last.has_more ? last.offset + last.limit : undefined,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: SellerOrderStatus }) => apiPatch<SellerOrder>(`/seller/orders/${encodeURIComponent(id)}/status`, { status }),
    onSuccess: () => {
      toast.success("Order status updated");
      queryClient.invalidateQueries({ queryKey: ["seller-orders"] });
      queryClient.invalidateQueries({ queryKey: ["seller-order-summary"] });
    },
    onError: (error) => toast.error(errorMessage(error, error instanceof ApiError ? "Could not update this order" : undefined)),
  });
  const collectCod = useMutation({
    mutationFn: (id: string) => apiPost<SellerOrder>(`/seller/orders/${encodeURIComponent(id)}/collect-cod`),
    onSuccess: () => {
      toast.success("COD payment recorded");
      queryClient.invalidateQueries({ queryKey: ["seller-orders"] });
      queryClient.invalidateQueries({ queryKey: ["seller-order-summary"] });
    },
    onError: (error) => toast.error(errorMessage(error, "Could not record this payment")),
  });

  const stats = summary.data;
  const pageData = orders.data?.pages ?? [];
  const orderList = pageData.flatMap((page) => page.orders);
  const selectedTotal = pageData[0]?.total_matching ?? 0;

  useEffect(() => {
    const timer = window.setInterval(() => tickCountdown((tick) => tick + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!me || orders.isLoading || orders.isError) return;
    const ids = new Set(orderList.filter((order) => order.seller_status === "new").map((order) => order.order_id));
    if (knownNewIds.current === null) { knownNewIds.current = ids; return; }
    const incoming = [...ids].filter((id) => !knownNewIds.current?.has(id));
    if (soundEnabled && incoming.length) {
      const key = `voice2store:order-alerted:${me.id}`;
      let alerted: string[] = [];
      try { alerted = JSON.parse(localStorage.getItem(key) || "[]") as string[]; } catch { alerted = []; }
      const fresh = incoming.filter((id) => !alerted.includes(id));
      if (fresh.length) {
        const Ctx = window.AudioContext;
        if (Ctx) {
          const ctx = audioContext.current ?? new Ctx();
          audioContext.current = ctx;
          void ctx.resume().then(() => {
            const at = ctx.currentTime;
            [880, 1175].forEach((frequency, index) => {
              const oscillator = ctx.createOscillator();
              const gain = ctx.createGain();
              oscillator.frequency.value = frequency;
              gain.gain.setValueAtTime(0.0001, at + index * 0.18);
              gain.gain.exponentialRampToValueAtTime(0.12, at + index * 0.18 + 0.025);
              gain.gain.exponentialRampToValueAtTime(0.0001, at + index * 0.18 + 0.14);
              oscillator.connect(gain); gain.connect(ctx.destination);
              oscillator.start(at + index * 0.18); oscillator.stop(at + index * 0.18 + 0.15);
            });
          }).catch(() => undefined);
        }
        try { localStorage.setItem(key, JSON.stringify([...alerted, ...fresh].slice(-500))); } catch { /* sound is best-effort */ }
      }
    }
    if (soundEnabled) knownNewIds.current = ids;
  }, [me, orderList, orders.isError, orders.isLoading, soundEnabled]);

  return <div className="workspace min-h-screen bg-background">
    <AppHeader />
    <main className="mx-auto max-w-7xl px-4 py-7 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm text-muted-foreground">Keep every customer order moving</p><h1 className="mt-1 text-3xl font-bold" data-testid="orders-title">Orders</h1><p className="mt-1 text-sm text-muted-foreground">Refreshes automatically every 30 seconds.</p></div>
        <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" aria-pressed={soundEnabled} onClick={() => { const value = !soundEnabled; setSoundEnabled(value); try { localStorage.setItem("voice2store:order-sound", value ? "on" : "off"); } catch { /* optional preference */ } if (value && window.AudioContext) { audioContext.current = new window.AudioContext(); void audioContext.current.resume(); } }} data-testid="orders-sound-toggle">{soundEnabled ? "🔔 Sound on" : "🔕 Enable sound"}</Button><Button variant="outline" size="sm" onClick={() => { void orders.refetch(); void summary.refetch(); }} disabled={orders.isFetching || summary.isFetching} data-testid="orders-refresh-button"><RefreshCw className={cn("size-4", (orders.isFetching || summary.isFetching) && "animate-spin")} />Refresh</Button></div>
      </div>

      {summary.isError && <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" data-testid="orders-summary-error"><span>Couldn't load order totals.</span><Button variant="outline" size="sm" onClick={() => summary.refetch()}>Try again</Button></div>}
      {stats ? <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6" aria-label="Order summary" data-testid="orders-summary">
        <SummaryCard label="Total orders" value={stats.total_orders} icon={PackageCheck} />
        <SummaryCard label="New orders" value={stats.new_orders} detail="Awaiting your response" icon={Clock3} />
        <SummaryCard label="Pending" value={stats.pending_orders} detail="Accepted and in progress" icon={RefreshCw} />
        <SummaryCard label="Completed" value={stats.completed_orders} icon={Check} />
        <SummaryCard label="Total sales" value={rupees(stats.total_sales_paise)} detail="Accepted orders or paid online" icon={PackageCheck} />
        <SummaryCard label="Today’s sales" value={rupees(stats.today_sales_paise)} detail="IST · excludes cancelled orders" icon={PackageCheck} />
      </section> : summary.isLoading ? <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div> : null}

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Filter orders" className="flex max-w-full gap-1 overflow-x-auto rounded-xl border bg-white p-1">
            {FILTERS.map(({ id, label }) => <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={cn("shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition", filter === id ? "bg-brand text-white" : "text-muted-foreground hover:bg-slate-100 hover:text-foreground")} data-testid={`orders-filter-${id}`}>{label}{id === "new" && stats?.new_orders ? <span className="ml-2 rounded-full bg-white/20 px-1.5 py-0.5 text-xs tabular-nums">{stats.new_orders}</span> : null}</button>)}
          </div>
          <p className="text-sm text-muted-foreground">{selectedTotal} order{selectedTotal === 1 ? "" : "s"}</p>
        </div>

        {orders.isLoading && <div className="mt-4 space-y-3" data-testid="orders-loading">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}</div>}
        {orders.isError && <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800" data-testid="orders-error">Couldn't load orders. <button className="font-semibold underline" onClick={() => orders.refetch()}>Try again</button></div>}
        {!orders.isLoading && !orders.isError && orderList.length === 0 && <div className="mt-4 rounded-2xl border-2 border-dashed bg-white p-10 text-center" data-testid="orders-empty"><span className="mx-auto grid size-12 place-items-center rounded-full bg-slate-100 text-slate-500"><PackageCheck className="size-5" /></span><h2 className="mt-4 text-lg font-semibold">{filter === "new" ? "No new orders" : `No ${filter} orders`}</h2><p className="mt-1 text-sm text-muted-foreground">{filter === "new" ? "New customer orders will appear here." : "Orders in this stage will appear here."}</p></div>}
        {orderList.length > 0 && <div className="mt-4 space-y-3" data-testid="orders-list">{orderList.map((order) => <OrderCard key={order.order_id} order={order} updating={update.isPending && update.variables?.id === order.order_id} collecting={collectCod.isPending && collectCod.variables === order.order_id} onUpdate={(status) => update.mutate({ id: order.order_id, status })} onCollect={() => collectCod.mutate(order.order_id)} />)}</div>}
        {orders.hasNextPage && <div className="mt-5 text-center"><Button variant="outline" onClick={() => orders.fetchNextPage()} disabled={orders.isFetchingNextPage} data-testid="orders-load-more">{orders.isFetchingNextPage && <Loader2 className="size-4 animate-spin" />}Load older orders</Button></div>}
      </section>
      <p className="mt-8 text-center text-xs text-muted-foreground">Accepted orders count once as sales; online payments are included even before acceptance. Cancelled, rejected, expired, and refund-review orders are excluded. Today’s sales uses India Standard Time and order date.</p>
    </main>
  </div>;
}
