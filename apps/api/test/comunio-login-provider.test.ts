import { describe, expect, it, vi } from "vitest";
import { VerifiedComunioLoginProvider } from "../src/integrations/comunio/login-provider.js";

describe("VerifiedComunioLoginProvider", () => {
  it("sends the verified form request and validates tokens", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.method).toBe("POST");
      expect(new URLSearchParams(String(init.body)).get("username")).toBe("user@example.test");
      expect(new URLSearchParams(String(init.body)).get("password")).toBe("p&ass");
      expect(new URLSearchParams(String(init.body)).has("tzoffset")).toBe(true);
      expect(new Headers(init.headers).get("x-timezone")).toBe("Europe/Berlin");
      return new Response(JSON.stringify({ access_token: "access", refresh_token: "refresh", expires_in: 1800, token_type: "Bearer" }), { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    try { await expect(new VerifiedComunioLoginProvider(1000).login("user@example.test", "p&ass")).resolves.toMatchObject({ access_token: "access", refresh_token: "refresh", expires_in: 1800 }); }
    finally { vi.unstubAllGlobals(); }
  });

  it("rejects an invalid login response without exposing tokens", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ token_type: "Bearer" }), { status: 200, headers: { "content-type": "application/json" } })));
    try { await expect(new VerifiedComunioLoginProvider(1000).login("user", "password")).rejects.toMatchObject({ code: "COMMUNIO_INVALID_LOGIN_RESPONSE" }); }
    finally { vi.unstubAllGlobals(); }
  });
});
