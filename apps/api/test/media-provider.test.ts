import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { NullMediaProvider, StaticMediaProvider, validateMediaUrl } from "../src/media/media-provider.js";
import { createTestApplication } from "./helpers.js";

const allowed = new Set(["media.example.invalid"]);

describe("kontrollierte Medienauflösung", () => {
  it("akzeptiert ausschließlich HTTPS auf erlaubten Domains", () => {
    expect(validateMediaUrl("https://media.example.invalid/player.jpg", allowed)).toBe("valid");
    expect(validateMediaUrl("http://media.example.invalid/player.jpg", allowed)).toBe("invalid");
    expect(validateMediaUrl("javascript:alert(1)", allowed)).toBe("invalid");
    expect(validateMediaUrl("data:image/png;base64,AAAA", allowed)).toBe("invalid");
    expect(validateMediaUrl("https://other.invalid/player.jpg", allowed)).toBe("blocked");
    expect(validateMediaUrl("https://user:password@media.example.invalid/player.jpg", allowed)).toBe("invalid");
  });

  it("liefert erlaubte statische Medien und cached Auflösungen", () => {
    const provider = new StaticMediaProvider({
      allowedDomains: [...allowed],
      players: [{
        playerId: "player-1", imageUrl: "https://media.example.invalid/player.jpg", thumbnailUrl: "https://media.example.invalid/thumb.jpg",
        source: "static", attribution: "Example", license: "Test", fetchedAt: null, status: "available"
      }],
      clubs: [{
        clubKey: "club-1", logoUrl: "https://media.example.invalid/logo.svg", source: "static", attribution: "Example", license: "Test",
        primaryColor: "#112233", secondaryColor: "#ffffff", fetchedAt: null, status: "available"
      }]
    });
    expect(provider.resolvePlayerMedia("player-1")).toMatchObject({ status: "available", source: "static" });
    expect(provider.resolvePlayerMedia("player-1")).toBe(provider.resolvePlayerMedia("player-1"));
    expect(provider.resolveClubMedia("club-1")).toMatchObject({ status: "available", primaryColor: "#112233" });
    expect(provider.catalog()).toMatchObject({ allowedDomains: ["media.example.invalid"] });
  });

  it("blockiert fremde Domains und behandelt fehlende Medien als normalen Zustand", () => {
    const provider = new StaticMediaProvider({
      allowedDomains: [...allowed],
      players: [{ playerId: "blocked", imageUrl: "https://other.invalid/player.jpg", thumbnailUrl: null, source: "static", attribution: null, license: null, fetchedAt: null, status: "available" }],
      clubs: []
    });
    expect(provider.resolvePlayerMedia("blocked")).toMatchObject({ imageUrl: null, status: "blocked" });
    expect(provider.resolvePlayerMedia("missing")).toMatchObject({ imageUrl: null, source: "none", status: "missing" });
    expect(new NullMediaProvider().resolveClubMedia("missing")).toMatchObject({ logoUrl: null, status: "missing" });
  });

  it("liefert den lokalen Medienkatalog ohne externe Requests oder Secrets", async () => {
    const context = createTestApplication();
    const externalFetch = vi.fn();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", externalFetch);
    try {
      const agent = request.agent(context.app);
      await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
      const catalog = await agent.get("/api/v1/media/catalog");
      const player = await agent.get("/api/v1/media/players/remote-player-1");
      const club = await agent.get("/api/v1/media/clubs/Example%20FC");
      expect(catalog.status).toBe(200);
      expect(catalog.headers["cache-control"]).toBe("private, max-age=300");
      expect(catalog.body).toEqual({ players: [], clubs: [], allowedDomains: [] });
      expect(player.body).toMatchObject({ playerId: "remote-player-1", status: "missing", imageUrl: null });
      expect(player.headers["cache-control"]).toBe("private, max-age=3600");
      expect(club.body).toMatchObject({ clubKey: "Example FC", status: "missing", logoUrl: null });
      expect(externalFetch).not.toHaveBeenCalled();
      expect(JSON.stringify(warning.mock.calls)).not.toMatch(/cookie|authorization|token/i);
    } finally {
      vi.unstubAllGlobals();
      warning.mockRestore();
      context.cleanup();
    }
  });
});
