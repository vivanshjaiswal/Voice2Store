import type { CSSProperties } from "react";
import type { PublicWebsite, TemplateName } from "@/types";

/** Category palettes are the stable design system; saved primary/accent colors personalize it. */
const TEMPLATE_TOKENS: Record<TemplateName, {
  page: string; surface: string; raised: string; text: string; muted: string; border: string;
  hover: string; font: string; heading: string; cardRadius: string; controlRadius: string;
  defaultPrimary: string; defaultAccent: string; actionFallback: string;
  successBg: string; successFg: string; warningBg: string; warningFg: string; dangerBg: string; dangerFg: string;
  infoBg: string; infoFg: string;
}> = {
  grocery: {
    page: "#F4F8F1", surface: "#FFFFFF", raised: "#EAF2E8", text: "#17392D", muted: "#52695D", border: "#D9E4DA", hover: "#EDF4EB",
    font: "'DM Sans Variable', sans-serif", heading: "'Outfit Variable', sans-serif", cardRadius: "22px", controlRadius: "999px",
    defaultPrimary: "#1F6B4F", defaultAccent: "#B86132", actionFallback: "#1F6B4F",
    successBg: "#E8F3EB", successFg: "#175338", warningBg: "#FFF2D8", warningFg: "#754400", dangerBg: "#FCE9E8", dangerFg: "#862E28",
    infoBg: "#E8EDF4", infoFg: "#30465D",
  },
  electronics: {
    page: "#090F19", surface: "#121D2C", raised: "#1A293B", text: "#F2F5FA", muted: "#AAB8CC", border: "#2D3C51", hover: "#1C2B40",
    font: "'DM Sans Variable', sans-serif", heading: "'Space Grotesk Variable', sans-serif", cardRadius: "16px", controlRadius: "10px",
    defaultPrimary: "#F28C28", defaultAccent: "#64B5D5", actionFallback: "#F4A340",
    successBg: "#183629", successFg: "#A6E9C5", warningBg: "#3D321C", warningFg: "#FFDE9A", dangerBg: "#412526", dangerFg: "#FFC0BC",
    infoBg: "#1C2B40", infoFg: "#C5D4E8",
  },
  clothing: {
    page: "#F8F5F0", surface: "#FFFDF9", raised: "#F0EAE1", text: "#241F1B", muted: "#675D54", border: "#E3D9CC", hover: "#F2ECE4",
    font: "'Instrument Sans Variable', sans-serif", heading: "'Playfair Display Variable', serif", cardRadius: "8px", controlRadius: "5px",
    defaultPrimary: "#713F3E", defaultAccent: "#A8805B", actionFallback: "#603638",
    successBg: "#EAF1E7", successFg: "#31573C", warningBg: "#F7EFD9", warningFg: "#705319", dangerBg: "#F6E9E7", dangerFg: "#7E3A33",
    infoBg: "#E8EDF1", infoFg: "#394B59",
  },
  bakery: {
    page: "#FBF4EA", surface: "#FFFDF8", raised: "#F3E5D5", text: "#3A241C", muted: "#765C4A", border: "#EAD7C4", hover: "#F7EBDD",
    font: "'DM Sans Variable', sans-serif", heading: "'Lora Variable', serif", cardRadius: "24px", controlRadius: "999px",
    defaultPrimary: "#85452F", defaultAccent: "#C17A3D", actionFallback: "#713D2D",
    successBg: "#EAF1E7", successFg: "#31573C", warningBg: "#F7EFD9", warningFg: "#705319", dangerBg: "#F6E9E7", dangerFg: "#7E3A33",
    infoBg: "#E8EDF1", infoFg: "#394B59",
  },
};

const CATEGORY_TEMPLATE: Record<string, TemplateName> = {
  electronics: "electronics", mobile_accessories: "electronics",
  grocery: "grocery", general: "grocery", general_store: "grocery", hardware: "grocery",
  stationery: "grocery", stationary: "grocery", medical: "grocery", pharmacy: "grocery",
  clothing: "clothing", gift: "clothing",
  bakery: "bakery",
};

/** Category mapping also corrects legacy records whose saved template no longer matches their business category. */
export function storefrontTemplate(website: Pick<PublicWebsite, "template" | "business">): TemplateName {
  const category = website.business.category.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return CATEGORY_TEMPLATE[category] ?? website.template;
}

type RGB = readonly [number, number, number];

function parseHex(value: unknown): RGB | null {
  if (typeof value !== "string") return null;
  const match = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  let hex = match[1];
  if (hex.length === 3) hex = [...hex].map((digit) => digit + digit).join("");
  return [0, 2, 4].map((index) => Number.parseInt(hex.slice(index, index + 2), 16)) as unknown as RGB;
}

function hex(rgb: RGB): string {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(color: string): number {
  const [r, g, b] = parseHex(color) ?? [0, 0, 0];
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG relative luminance contrast ratio. */
export function contrastRatio(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function blend(from: RGB, to: RGB, amount: number): RGB {
  return from.map((value, index) => value * (1 - amount) + to[index] * amount) as unknown as RGB;
}

function colorDistance(first: string, second: string): number {
  const a = parseHex(first) ?? [0, 0, 0];
  const b = parseHex(second) ?? [0, 0, 0];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function contrastOnSurfaces(color: string, surfaces: string[]) {
  return Math.min(...surfaces.map((surface) => contrastRatio(color, surface)));
}

function accessibleTextColor(color: string, surfaces: string[], fallback: string) {
  if (contrastOnSurfaces(color, surfaces) >= 4.5) return color;
  const source = parseHex(color) ?? parseHex(fallback)!;
  const black: RGB = [0, 0, 0];
  const white: RGB = [255, 255, 255];
  const candidates: string[] = [fallback];
  for (let step = 1; step <= 25; step++) {
    const amount = step / 25;
    candidates.push(hex(blend(source, black, amount)), hex(blend(source, white, amount)));
  }
  return Array.from(new Set(candidates))
    .filter((candidate) => contrastOnSurfaces(candidate, surfaces) >= 4.5)
    .sort((a, b) => colorDistance(a, color) - colorDistance(b, color))[0] ?? fallback;
}

function buttonPalette(primary: string, accent: string, surfaces: string[], fallback: string) {
  const source = parseHex(primary) ?? parseHex(fallback)!;
  const accentSource = parseHex(accent) ?? parseHex(fallback)!;
  const black: RGB = [0, 0, 0];
  const white: RGB = [255, 255, 255];
  const candidates = [primary, accent];
  for (let step = 1; step <= 25; step++) {
    const amount = step / 25;
    candidates.push(hex(blend(source, black, amount)), hex(blend(source, white, amount)));
    candidates.push(hex(blend(accentSource, black, amount)), hex(blend(accentSource, white, amount)));
  }
  candidates.push(fallback, "#111111", "#FFFFFF");

  const valid = Array.from(new Set(candidates)).filter((candidate) =>
    contrastOnSurfaces(candidate, surfaces) >= 3 && Math.max(contrastRatio("#000000", candidate), contrastRatio("#FFFFFF", candidate)) >= 4.5,
  );
  const safe = (color: string) => valid.includes(color);
  const background = safe(primary) ? primary : safe(accent) ? accent : (valid.length ? valid : [fallback])
    .sort((a, b) => Math.min(colorDistance(a, primary), colorDistance(a, accent)) - Math.min(colorDistance(b, primary), colorDistance(b, accent)))[0];
  const foreground = contrastRatio("#000000", background) >= contrastRatio("#FFFFFF", background) ? "#000000" : "#FFFFFF";
  const target = foreground === "#FFFFFF" ? black : white;
  const base = parseHex(background)!;
  let hover = background;
  for (let step = 1; step <= 8; step++) {
    const candidate = hex(blend(base, target, step * 0.06));
    if (contrastOnSurfaces(candidate, surfaces) >= 3 && contrastRatio(candidate, foreground) >= 4.5) {
      hover = candidate;
      break;
    }
  }
  return { background, foreground, hover };
}

export function storefrontThemeTokens(template: TemplateName) {
  return TEMPLATE_TOKENS[template] ?? TEMPLATE_TOKENS.grocery;
}

/**
 * Applies the current store's validated theme plus accessible action colors. The website document
 * is the sole source; no cross-store browser storage or global theme state is consulted.
 */
export function themeVars(w: PublicWebsite): CSSProperties {
  const tokens = storefrontThemeTokens(storefrontTemplate(w));
  const theme = w.theme as { primary_color?: unknown; accent_color?: unknown } | undefined;
  const primary = parseHex(theme?.primary_color) ? hex(parseHex(theme?.primary_color)!) : tokens.defaultPrimary;
  const accent = parseHex(theme?.accent_color) ? hex(parseHex(theme?.accent_color)!) : tokens.defaultAccent;
  const surfaces = [tokens.page, tokens.surface, tokens.raised];
  const button = buttonPalette(primary, accent, surfaces, tokens.actionFallback);
  const readablePrimary = accessibleTextColor(primary, surfaces, tokens.defaultPrimary);
  const readableAccent = accessibleTextColor(accent, surfaces, tokens.defaultAccent);
  return {
    "--p": readablePrimary,
    "--a": readableAccent,
    "--button-bg": button.background,
    "--button-fg": button.foreground,
    "--button-hover-bg": button.hover,
    "--store-bg": tokens.page,
    "--store-surface": tokens.surface,
    "--store-raised": tokens.raised,
    "--store-text": tokens.text,
    "--store-link": tokens.text,
    "--store-muted": tokens.muted,
    "--store-border": tokens.border,
    "--store-hover": tokens.hover,
    "--store-status-success-bg": tokens.successBg,
    "--store-status-success-fg": tokens.successFg,
    "--store-status-warning-bg": tokens.warningBg,
    "--store-status-warning-fg": tokens.warningFg,
    "--store-status-danger-bg": tokens.dangerBg,
    "--store-status-danger-fg": tokens.dangerFg,
    "--store-status-info-bg": tokens.infoBg,
    "--store-status-info-fg": tokens.infoFg,
    "--store-font": tokens.font,
    "--store-heading-font": tokens.heading,
    "--store-card-radius": tokens.cardRadius,
    "--store-control-radius": tokens.controlRadius,
  } as CSSProperties;
}

export const primaryActionClasses = "bg-[var(--button-bg,#1F6B4F)] text-[var(--button-fg,#FFFFFF)] transition-colors duration-150 hover:bg-[var(--button-hover-bg,#174C39)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60";
