import { describe, expect, it } from "vitest";
import { PRODUCTION_API_BASE, resolveApiBase } from "./api";

describe("API base URL configuration", () => {
  it("keeps localhost for local development and uses the Vite proxy when unset", () => {
    expect(resolveApiBase("http://localhost:8001/api/", false)).toBe("http://localhost:8001/api");
    expect(resolveApiBase(undefined, false)).toBe("/api");
  });

  it("uses Render in production when the API URL is missing or local", () => {
    expect(resolveApiBase(undefined, true)).toBe(PRODUCTION_API_BASE);
    expect(resolveApiBase("http://localhost:8001/api", true)).toBe(PRODUCTION_API_BASE);
    expect(resolveApiBase("http://127.0.0.1:8001/api", true)).toBe(PRODUCTION_API_BASE);
    expect(resolveApiBase("/api", true)).toBe(PRODUCTION_API_BASE);
  });

  it("respects an explicit non-local production API URL", () => {
    expect(resolveApiBase("https://voice2store-api.onrender.com/api/", true)).toBe(PRODUCTION_API_BASE);
    expect(resolveApiBase("https://staging-api.example.com/api", true)).toBe("https://staging-api.example.com/api");
  });
});
