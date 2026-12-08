import { afterEach, describe, expect, test } from "vitest";
import { ipClient } from "@/src/auth/http";

const req = (h: Record<string, string>) => ({ headers: new Headers(h) });

afterEach(() => {
  delete process.env.TRUSTED_PROXY_HOPS;
});

describe("ipClient", () => {
  test("1 saut : dernière entrée, les entrées forgées à gauche sont ignorées", () => {
    expect(ipClient(req({ "x-forwarded-for": "6.6.6.6, 7.7.7.7, 203.0.113.9" }))).toBe("203.0.113.9");
    expect(ipClient(req({ "x-forwarded-for": "203.0.113.9" }))).toBe("203.0.113.9");
  });
  test("2 sauts", () => {
    process.env.TRUSTED_PROXY_HOPS = "2";
    expect(ipClient(req({ "x-forwarded-for": "6.6.6.6, 198.51.100.4, 10.0.0.1" }))).toBe("198.51.100.4");
  });
  test("repli sur x-real-ip, sinon null", () => {
    expect(ipClient(req({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    expect(ipClient(req({}))).toBeNull();
  });
  test("moins d'entrées que de sauts : repli, jamais une entrée forgée", () => {
    process.env.TRUSTED_PROXY_HOPS = "3";
    expect(ipClient(req({ "x-forwarded-for": "6.6.6.6, 7.7.7.7" }))).toBeNull();
  });
});
