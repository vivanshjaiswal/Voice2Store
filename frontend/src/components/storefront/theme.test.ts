import { describe, expect, it } from "vitest";
import { SAMPLES } from "@/lib/samples";
import { customerStoreThemeKey, verifiedStoreTheme } from "@/lib/customerStoreTheme";
import type { StoreData, TemplateName } from "@/types";
import { contrastRatio, storefrontTemplate, themeVars } from "./theme";

const cssVars = (data: StoreData) => themeVars(data.website) as Record<string, string>;

describe("store-specific storefront theme", () => {
  it.each(Object.keys(SAMPLES) as TemplateName[])("keeps %s theme buttons contrasted with their page", (template) => {
    const vars = cssVars(SAMPLES[template]);
    expect(contrastRatio(vars["--button-bg"], vars["--store-bg"])).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(vars["--button-fg"], vars["--button-bg"])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(vars["--button-fg"], vars["--button-hover-bg"])).toBeGreaterThanOrEqual(4.5);
  });

  it("repairs white-on-white, dark-on-dark and invalid custom colors with safe fallbacks", () => {
    const light = { ...SAMPLES.grocery, website: { ...SAMPLES.grocery.website, theme: { primary_color: "#FFFFFF", accent_color: "bad" } } };
    const dark = { ...SAMPLES.electronics, website: { ...SAMPLES.electronics.website, theme: { primary_color: "#000000", accent_color: "#000000" } } };
    const invalid = { ...SAMPLES.clothing, website: { ...SAMPLES.clothing.website, theme: { primary_color: "nope", accent_color: "" } } };
    for (const vars of [cssVars(light), cssVars(dark), cssVars(invalid)]) {
      expect(contrastRatio(vars["--button-bg"], vars["--store-bg"])).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(vars["--button-fg"], vars["--button-bg"])).toBeGreaterThanOrEqual(4.5);
      for (const color of [vars["--p"], vars["--a"]]) {
        for (const surface of [vars["--store-bg"], vars["--store-surface"], vars["--store-raised"]]) {
          expect(contrastRatio(color, surface)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
    expect(cssVars(invalid)["--p"]).toBe("#713F3E");
  });

  it("uses a contrasting accent when the saved primary is the same color as a light surface", () => {
    const data = { ...SAMPLES.grocery, website: { ...SAMPLES.grocery.website, theme: { primary_color: "#FFFFFF", accent_color: "#000000" } } };
    const vars = cssVars(data);
    expect(vars["--button-bg"]).toBe("#000000");
    expect(vars["--button-fg"]).toBe("#FFFFFF");
  });

  it("accepts theme data only for the store verified by the customer session", () => {
    const electronics = SAMPLES.electronics;
    expect(verifiedStoreTheme(electronics, electronics.website.id)).toEqual(electronics.website);
    expect(verifiedStoreTheme(electronics, SAMPLES.grocery.website.id)).toBeUndefined();
    expect(customerStoreThemeKey("shop-a", "site-a")).not.toEqual(customerStoreThemeKey("shop-b", "site-b"));
  });

  it("maps legacy theme mismatches from each website’s business category", () => {
    const legacy = {
      ...SAMPLES.electronics.website,
      template: "grocery" as const,
      business: { ...SAMPLES.electronics.website.business, category: "electronics" },
    };
    expect(storefrontTemplate(legacy)).toBe("electronics");
    expect(cssVars({ ...SAMPLES.electronics, website: legacy })["--store-bg"]).toBe("#090F19");

    const custom = { ...legacy, business: { ...legacy.business, category: "custom_business" } };
    expect(storefrontTemplate(custom)).toBe("grocery");
  });

  it.each(Object.keys(SAMPLES) as TemplateName[])("keeps the %s palette and status text readable", (template) => {
    const vars = cssVars(SAMPLES[template]);
    expect(contrastRatio(vars["--store-text"], vars["--store-bg"])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(vars["--store-muted"], vars["--store-bg"])).toBeGreaterThanOrEqual(4.5);
    for (const color of [vars["--p"], vars["--a"]]) {
      for (const surface of [vars["--store-bg"], vars["--store-surface"], vars["--store-raised"]]) {
        expect(contrastRatio(color, surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
    for (const surface of [vars["--store-bg"], vars["--store-surface"], vars["--store-raised"]]) {
      expect(contrastRatio(vars["--button-bg"], surface)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(vars["--button-hover-bg"], surface)).toBeGreaterThanOrEqual(3);
    }
    for (const tone of ["success", "warning", "danger", "info"]) {
      expect(contrastRatio(vars[`--store-status-${tone}-fg`], vars[`--store-status-${tone}-bg`])).toBeGreaterThanOrEqual(4.5);
    }
  });
});
