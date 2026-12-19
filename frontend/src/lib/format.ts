import { ApiError } from "@/lib/api";
import type { Hours, PublicWebsite } from "@/types";

const inrFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

export function inr(value: number | null | undefined): string | null {
  return value === null || value === undefined ? null : `₹${inrFmt.format(value)}`;
}

export function priceWithUnit(value: number | null | undefined, unit: string | null | undefined): string | null {
  const amount = inr(value);
  if (!amount) return null;
  const cleanUnit = unit?.trim();
  return cleanUnit ? `${amount} / ${cleanUnit}` : amount;
}

export function time12(t: string | null): string | null {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function hoursText(h: Hours): string | null {
  if (!h.open || !h.close) return null;
  return `${time12(h.open)} – ${time12(h.close)}`;
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function holidaysText(h: Hours): string {
  return h.holidays.length ? `Closed on ${h.holidays.map(cap).join(", ")}` : "Open all days";
}

/** Open-now status in India time (shops are in IST regardless of visitor timezone). */
export function openNow(h: Hours): boolean | null {
  if (!h.open || !h.close) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", weekday: "long", hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  if (h.holidays.includes(get("weekday").toLowerCase())) return false;
  const now = `${get("hour")}:${get("minute")}`;
  return h.open <= h.close ? now >= h.open && now < h.close : now >= h.open || now < h.close;
}

export function waLink(number: string, message: string): string {
  return `https://wa.me/91${number}?text=${encodeURIComponent(message)}`;
}

export function shopWhatsApp(w: PublicWebsite, product?: string): string | null {
  const num = w.business.whatsapp;
  if (!num) return null;
  const msg = product
    ? `Hi ${w.business.name}, I saw "${product}" on your website. Is it available?`
    : `Hi ${w.business.name}, I found your website and have a question.`;
  return waLink(num, msg);
}

export function telLink(phone: string): string {
  return `tel:+91${phone}`;
}

export function mapsLink(w: PublicWebsite): string | null {
  const a = w.business.address;
  const q = [w.business.name, a.line, a.city, a.state, a.pincode].filter(Boolean).join(", ");
  return a.line || a.city ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}

export function addressText(w: PublicWebsite): string | null {
  const a = w.business.address;
  const s = [a.line, a.city, a.state, a.pincode].filter(Boolean).join(", ");
  return s || null;
}

export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (err instanceof ApiError) {
    const body = err.body as { message?: string; detail?: unknown } | null;
    if (err.status === 429) return "Too many requests. Please wait a moment and try again.";
    if (body?.message) return body.message;
    if (typeof body?.detail === "string") return body.detail;
    if (err.status >= 500) return "Our server had a problem. Please try again.";
  }
  if (err instanceof TypeError) return "Can't reach the server. Check your connection and try again.";
  return fallback;
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const d = Math.round(hr / 24);
  if (d < 30) return `${d} day${d > 1 ? "s" : ""} ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "my-shop";
}

/** Set a dotted path such as "theme.primary_color" or "sections.offers.visible" immutably. */
export function applyChange<T extends object>(obj: T, path: string, value: unknown): T {
  const parts = path.split(".");
  if (parts[0] === "sections" && parts.length === 3) {
    const w = obj as unknown as { sections: { type: string; visible: boolean }[] };
    return {
      ...obj,
      sections: w.sections.map((s) => (s.type === parts[1] ? { ...s, [parts[2]]: value } : s)),
    } as T;
  }
  const clone: Record<string, unknown> = { ...(obj as Record<string, unknown>) };
  let cur = clone;
  for (let i = 0; i < parts.length - 1; i++) {
    cur[parts[i]] = { ...(cur[parts[i]] as Record<string, unknown>) };
    cur = cur[parts[i]] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1]] = value;
  return clone as T;
}

export const TEMPLATE_LABELS: Record<string, string> = {
  electronics: "Volt — Electronics",
  grocery: "Kirana Fresh — Grocery",
  clothing: "Boutique — Clothing",
  bakery: "Artisan Oven — Bakery",
};

export const CATEGORY_LABELS: Record<string, string> = {
  electronics: "Electronics", mobile_accessories: "Mobile accessories", grocery: "Grocery / Kirana",
  clothing: "Clothing", bakery: "Bakery", stationery: "Stationery", hardware: "Hardware", gift: "Gift shop",
  medical: "Medical / General", general: "General store",
};
