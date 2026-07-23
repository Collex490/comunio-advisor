import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { ComunioReadOnlyClient } from "../src/integrations/comunio/read-only-client.js";
import type { ReadOnlyRemoteData } from "../src/integrations/comunio/read-only-client.js";
import { seedIds } from "../src/database/seed.js";
import { createTestApplication } from "./helpers.js";

const remotePayload = (overrides: { name?: string; clubName?: string; secondId?: string } = {}) => ({
  root: { user: { budget: 500_000, teamValue: 1_000_000, teamCount: 1, teamCountLinedup: 1 } },
  squad: { items: [{ id: "remote-one", name: overrides.name ?? "Example Player", position: "midfielder", club: { id: "club-one", name: overrides.clubName ?? "Example FC" }, quotedprice: 1_000_000, points: 20 }], tactic: "4-4-2" },
  lineup: { items: { lineup: { midfielder: { id: "remote-one", name: overrides.name ?? "Example Player", position: "midfielder", club: { id: "club-one", name: overrides.clubName ?? "Example FC" } } } }, tactic: "4-4-2" },
  market: { items: [{ _embedded: { player: { id: overrides.secondId ?? "remote-one", name: overrides.name ?? "Example Player", position: "midfielder", club: { id: "club-one", name: overrides.clubName ?? "Example FC" }, quotedprice: 1_000_000, points: 20 } } }], remaining: 0 },
  offers: { credit: 500_000, items: [] },
  standings: { items: [{ id: "remote-user", totalPoints: 20, _embedded: { user: { id: "remote-user", position: 1 } } }] },
  stats: { points: 20, position: 1 },
  matchday: { id: "matchday-one", matchdayKey: "1", items: [] }
}) as unknown as ReadOnlyRemoteData;

async function login(agent: ReturnType<typeof request.agent>) {
  await agent.post("/api/v1/auth/login").send({ email: "cono@example.invalid", password: "Cono-Dev-2026!" });
}

describe("Comunio Remote-ID to UUID mapping", () => {
  it("mapped Comunio players are unique by provider and external id", () => {
    const context = createTestApplication();
    try {
      const first = context.repositories.players.getOrCreateByExternalId("comunio", "remote-one", { name: "First Name", position: "midfielder", club: "First Club" });
      const second = context.repositories.players.getOrCreateByExternalId("comunio", "remote-one", { name: "Updated Name", position: "forward", club: "New Club" });
      const otherProvider = context.repositories.players.getOrCreateByExternalId("other-provider", "remote-one", { name: "Other", position: "midfielder", club: "Other Club" });

      expect(second.id).toBe(first.id);
      expect(second).toMatchObject({ externalPlayerId: "remote-one", name: "Updated Name", position: "forward", club: "New Club" });
      expect(otherProvider.id).not.toBe(first.id);
      expect(context.repositories.players.getByExternalId("comunio", "remote-one")?.id).toBe(first.id);
      expect(context.repositories.players.getExternalIdByUuid(first.id)).toBe("remote-one");
    } finally {
      context.cleanup();
    }
  });

  it("sync enriches squad, lineup, market and history with the same playerUuid", async () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true, comunioCommunityId: "community-one", comunioRemoteUserId: "remote-user" });
    const fetchAll = vi.spyOn(ComunioReadOnlyClient.prototype, "fetchAll")
      .mockResolvedValueOnce(remotePayload())
      .mockResolvedValueOnce(remotePayload({ name: "Renamed Player", clubName: "New FC" }));
    try {
      context.services.comunioConnections.saveOwn(seedIds.conoUser, { accountLabel: "Mapping sync", externalUsername: "remote-user", secret: "synthetic-secret" });
      const firstRun = await context.services.comunioSync.sync(seedIds.conoUser);
      const firstPlayer = context.repositories.players.getByExternalId("comunio", "remote-one");
      const secondRun = await context.services.comunioSync.sync(seedIds.conoUser);
      const secondPlayer = context.repositories.players.getByExternalId("comunio", "remote-one");

      expect(firstRun.status).toBe("success");
      expect(secondRun.status).toBe("success");
      expect(secondPlayer?.id).toBe(firstPlayer?.id);
      expect(secondPlayer).toMatchObject({ name: "Renamed Player", club: "New FC" });
      expect((context.db.prepare("SELECT COUNT(*) AS count FROM players WHERE provider='comunio' AND external_player_id='remote-one'").get() as { count: number }).count).toBe(1);

      const squad = context.repositories.comunioSync.latestView(seedIds.conoUser, "squad") as { players: Array<{ id: string; playerUuid: string; remotePlayerId: string }> };
      const market = context.repositories.comunioSync.latestView(seedIds.conoUser, "market") as { players: Array<{ id: string; playerUuid: string; remotePlayerId: string }> };
      const lineup = context.repositories.comunioSync.latestView(seedIds.conoUser, "lineup") as { players: Array<{ id: string; playerUuid: string; remotePlayerId: string }> };
      expect(squad.players[0]).toMatchObject({ id: "remote-one", remotePlayerId: "remote-one", playerUuid: firstPlayer?.id });
      expect(market.players[0]).toMatchObject({ id: "remote-one", remotePlayerId: "remote-one", playerUuid: firstPlayer?.id });
      expect(lineup.players[0]).toMatchObject({ id: "remote-one", remotePlayerId: "remote-one", playerUuid: firstPlayer?.id });

      const history = context.repositories.comunioHistory.player(seedIds.conoUser, firstPlayer!.id, { limit: 20, granularity: "raw" });
      expect(history.player).toMatchObject({ playerId: firstPlayer?.id, playerUuid: firstPlayer?.id, remotePlayerId: "remote-one" });
      expect(history.points.map((point) => point.playerUuid)).toEqual([firstPlayer?.id, firstPlayer?.id]);
    } finally {
      fetchAll.mockRestore();
      context.cleanup();
    }
  });

  it("API exposes playerUuid and remotePlayerId while keeping legacy id as remote id", async () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true, comunioCommunityId: "community-one", comunioRemoteUserId: "remote-user" });
    const fetchAll = vi.spyOn(ComunioReadOnlyClient.prototype, "fetchAll").mockResolvedValue(remotePayload());
    try {
      context.services.comunioConnections.saveOwn(seedIds.conoUser, { accountLabel: "Mapping sync", externalUsername: "remote-user", secret: "synthetic-secret" });
      await context.services.comunioSync.sync(seedIds.conoUser);
      const mapped = context.repositories.players.getByExternalId("comunio", "remote-one")!;
      const agent = request.agent(context.app);
      await login(agent);

      const squad = await agent.get("/api/v1/me/comunio/squad");
      const market = await agent.get("/api/v1/me/comunio/transfer-market");
      const lineup = await agent.get("/api/v1/me/comunio/lineup");

      for (const response of [squad, market, lineup]) {
        expect(response.status).toBe(200);
        expect(response.body.players[0]).toMatchObject({ id: "remote-one", remotePlayerId: "remote-one", playerUuid: mapped.id });
      }
    } finally {
      fetchAll.mockRestore();
      context.cleanup();
    }
  });

  it("legacy remote ids resolve centrally for News and AI routes", async () => {
    const context = createTestApplication({ comunioReadOnlyEnabled: true, comunioCommunityId: "community-one", comunioRemoteUserId: "remote-user" });
    const fetchAll = vi.spyOn(ComunioReadOnlyClient.prototype, "fetchAll").mockResolvedValue(remotePayload());
    try {
      context.services.comunioConnections.saveOwn(seedIds.conoUser, { accountLabel: "Mapping sync", externalUsername: "remote-user", secret: "synthetic-secret" });
      await context.services.comunioSync.sync(seedIds.conoUser);
      const mapped = context.repositories.players.getByExternalId("comunio", "remote-one")!;
      const agent = request.agent(context.app);
      await login(agent);

      const newsByRemote = await agent.get("/api/v1/me/comunio/news/players/remote-one");
      const aiByRemote = await agent.get("/api/v1/me/comunio/ai/players/remote-one");
      const aiRefreshByRemote = await agent.post("/api/v1/me/comunio/ai/players/remote-one/refresh");

      expect(newsByRemote.status).toBe(200);
      expect(newsByRemote.body.player.playerId).toBe(mapped.id);
      expect(aiByRemote.status).toBe(200);
      expect(aiRefreshByRemote.status).toBe(202);
      expect((await agent.get(`/api/v1/me/comunio/ai/players/${mapped.id}`)).body.insight.playerId).toBe(mapped.id);
    } finally {
      fetchAll.mockRestore();
      context.cleanup();
    }
  });
});
