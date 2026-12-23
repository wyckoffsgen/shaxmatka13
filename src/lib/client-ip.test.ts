import { describe, expect, it } from "vitest";
import { getTrustedClientIp, isValidIpAddress } from "./client-ip.server";

describe("client IP validation", () => {
  it("accepts valid IPv4 and IPv6 addresses", () => {
    expect(isValidIpAddress("203.0.113.9")).toBe(true);
    expect(isValidIpAddress("2001:db8::1")).toBe(true);
    expect(isValidIpAddress("::1")).toBe(true);
  });

  it("rejects malformed and non-IP values", () => {
    expect(isValidIpAddress("999.1.1.1")).toBe(false);
    expect(isValidIpAddress(":::")).toBe(false);
    expect(isValidIpAddress("not-an-ip")).toBe(false);
    expect(isValidIpAddress("")).toBe(false);
  });

  it("prefers the trusted Cloudflare client IP header", () => {
    const request = new Request("https://example.test", {
      headers: {
        "cf-connecting-ip": "203.0.113.9",
        "x-real-ip": "203.0.113.10",
        "x-forwarded-for": "203.0.113.11, 203.0.113.12",
      },
    });
    expect(getTrustedClientIp(request)).toBe("203.0.113.9");
  });

  it("falls back to the first forwarded address", () => {
    const request = new Request("https://example.test", {
      headers: { "x-forwarded-for": "203.0.113.11, 203.0.113.12" },
    });
    expect(getTrustedClientIp(request)).toBe("203.0.113.11");
  });
});
