import { describe, expect, it } from "vitest";
import { customerStorefrontPath } from "./customer";

describe("store scoped customer navigation", () => {
  it("returns the storefront for the current shop", () => {
    expect(customerStorefrontPath("ashish-selection")).toBe("/s/ashish-selection");
  });

  it("encodes the current shop slug as one route segment", () => {
    expect(customerStorefrontPath("shop name")).toBe("/s/shop%20name");
  });
});
