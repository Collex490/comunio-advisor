import { randomUUID } from "node:crypto";
import type {
  LeagueSummary,
  PlayerDetails,
  Recommendation,
  SquadPlayer,
  TeamSummary,
  TransferMarketEntry
} from "@comunio/contracts";
import type { SqliteDatabase } from "../database/database.js";
import { NotFoundError } from "../errors.js";
import { AuthRepository } from "./auth-repository.js";
import { ComunioConnectionRepository } from "./comunio-connection-repository.js";
import { ComunioSyncRepository } from "./comunio-sync-repository.js";
import { ComunioHistoryRepository } from "./comunio-history-repository.js";
import { NewsRepository } from "./news-repository.js";
import { AiRepository } from "./ai-repository.js";
import { NotificationRepository } from "./notification-repository.js";
import { ClubProfileRepository } from "./club-profile-repository.js";

export class LeagueRepository {
  constructor(private readonly db: SqliteDatabase) {}

  getSingle(): LeagueSummary {
    const row = this.db.prepare("SELECT id, name, provider FROM leagues LIMIT 1").get() as
      { id: string; name: string; provider: string } | undefined;
    if (!row) throw new NotFoundError("Keine Liga eingerichtet.");
    return row;
  }

  listMembers(): Array<{ teamId: string; teamName: string; displayName: string }> {
    return this.db.prepare(`
      SELECT t.id AS teamId, t.name AS teamName, u.display_name AS displayName
      FROM teams t JOIN users u ON u.id = t.user_id
      WHERE t.is_active = 1 ORDER BY t.name
    `).all() as Array<{ teamId: string; teamName: string; displayName: string }>;
  }
}

export class TeamRepository {
  constructor(private readonly db: SqliteDatabase) {}

  getForUser(userId: string): TeamSummary {
    const row = this.db.prepare(`
      SELECT id, league_id AS leagueId, name, is_active AS isActive
      FROM teams WHERE user_id = ?
    `).get(userId) as { id: string; leagueId: string; name: string; isActive: number } | undefined;
    if (!row) throw new NotFoundError("Kein Team für den Benutzer gefunden.");
    return { ...row, isActive: Boolean(row.isActive) };
  }

  getOwnerId(teamId: string): string | undefined {
    return (this.db.prepare("SELECT user_id AS userId FROM teams WHERE id = ?").get(teamId) as
      { userId: string } | undefined)?.userId;
  }

  getSquad(userId: string, teamId: string): SquadPlayer[] {
    return this.db.prepare(`
      SELECT se.id, p.id AS playerId, p.name, p.position, p.club,
             se.purchase_price_cents AS purchasePriceCents, se.status
      FROM squad_entries se
      JOIN players p ON p.id = se.player_id
      WHERE se.user_id = ? AND se.team_id = ? AND se.left_at IS NULL
      ORDER BY p.position, p.name
    `).all(userId, teamId) as SquadPlayer[];
  }

  getLatestBudget(userId: string, teamId: string): { amountCents: number; observedAt: string; source: string } {
    const row = this.db.prepare(`
      SELECT amount_cents AS amountCents, observed_at AS observedAt, source
      FROM budgets WHERE user_id = ? AND team_id = ?
      ORDER BY observed_at DESC LIMIT 1
    `).get(userId, teamId) as { amountCents: number; observedAt: string; source: string } | undefined;
    if (!row) throw new NotFoundError("Kein Budget erfasst.");
    return row;
  }

  getRecommendations(userId: string, teamId: string, publishedOnly = false): Recommendation[] {
    const statusClause = publishedOnly ? " AND status = 'published'" : "";
    return this.db.prepare(`
      SELECT id, player_id AS playerId, type, title, reason, confidence, source, status
      FROM recommendations
      WHERE user_id = ? AND team_id = ?${statusClause}
      ORDER BY created_at DESC
    `).all(userId, teamId) as Recommendation[];
  }

  countPrivateNotes(userId: string, teamId: string): number {
    const row = this.db.prepare(
      "SELECT COUNT(*) AS count FROM notes WHERE user_id = ? AND team_id = ? AND visibility = 'private'"
    ).get(userId, teamId) as { count: number };
    return row.count;
  }

  insertBudget(input: { id: string; userId: string; teamId: string; amountCents: number; now: string }): void {
    this.db.prepare(`
      INSERT INTO budgets(id, user_id, team_id, amount_cents, observed_at, source, created_at)
      VALUES (?, ?, ?, ?, ?, 'test', ?)
    `).run(input.id, input.userId, input.teamId, input.amountCents, input.now, input.now);
  }
}

export class PlayerRepository {
  constructor(private readonly db: SqliteDatabase) {}

  getOrCreateByExternalId(provider: string, externalPlayerId: string, playerData: { name: string; position: string; club: string }): PlayerDetails {
    const now = new Date().toISOString();
    const existing = this.getByExternalId(provider, externalPlayerId);
    if (existing) {
      this.db.prepare("UPDATE players SET name = ?, position = ?, club = ?, updated_at = ? WHERE id = ?")
        .run(playerData.name, playerData.position, playerData.club, now, existing.id);
      return this.getById(existing.id);
    }
    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO players(id, provider, external_player_id, name, position, club, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, provider, externalPlayerId, playerData.name, playerData.position, playerData.club, now, now);
    return this.getById(id);
  }

  getOrCreateManyByExternalId(provider: string, players: Array<{ externalPlayerId: string; name: string; position: string; club: string }>): Map<string, PlayerDetails> {
    const result = new Map<string, PlayerDetails>();
    const transaction = this.db.transaction(() => {
      for (const player of players) {
        result.set(player.externalPlayerId, this.getOrCreateByExternalId(provider, player.externalPlayerId, player));
      }
    });
    transaction();
    return result;
  }

  getByExternalId(provider: string, externalPlayerId: string): PlayerDetails | null {
    const player = this.db.prepare(`
      SELECT id, provider, external_player_id AS externalPlayerId, name, position, club
      FROM players WHERE provider = ? AND external_player_id = ?
    `).get(provider, externalPlayerId) as PlayerDetails | undefined;
    return player ?? null;
  }

  getExternalIdByUuid(playerUuid: string, provider = "comunio"): string | null {
    const row = this.db.prepare("SELECT external_player_id AS externalPlayerId FROM players WHERE id = ? AND provider = ?")
      .get(playerUuid, provider) as { externalPlayerId: string } | undefined;
    return row?.externalPlayerId ?? null;
  }

  resolveIdentifier(provider: string, playerIdOrRemoteId: string): PlayerDetails | null {
    return this.getByIdOrNull(playerIdOrRemoteId) ?? this.getByExternalId(provider, playerIdOrRemoteId);
  }

  list(): PlayerDetails[] {
    return this.db.prepare(`
      SELECT id, provider, external_player_id AS externalPlayerId, name, position, club
      FROM players ORDER BY name
    `).all() as PlayerDetails[];
  }

  getById(id: string): PlayerDetails {
    const player = this.getByIdOrNull(id);
    if (!player) throw new NotFoundError("Spieler nicht gefunden.");
    return player;
  }

  getByIdOrNull(id: string): PlayerDetails | null {
    const player = this.db.prepare(`
      SELECT id, provider, external_player_id AS externalPlayerId, name, position, club
      FROM players WHERE id = ?
    `).get(id) as PlayerDetails | undefined;
    return player ?? null;
  }
}

export class TransferMarketRepository {
  constructor(private readonly db: SqliteDatabase) {}

  getLatest(): { observedAt: string; source: string; entries: TransferMarketEntry[] } {
    const market = this.db.prepare(`
      SELECT id, observed_at AS observedAt, source
      FROM transfer_markets ORDER BY observed_at DESC LIMIT 1
    `).get() as { id: string; observedAt: string; source: string } | undefined;
    if (!market) throw new NotFoundError("Kein Transfermarkt erfasst.");

    const entries = this.db.prepare(`
      SELECT e.id,
             p.id AS player_id, p.provider, p.external_player_id, p.name, p.position, p.club,
             t.name AS seller_team_name, e.asking_price_cents, e.expires_at
      FROM transfer_market_entries e
      JOIN players p ON p.id = e.player_id
      LEFT JOIN teams t ON t.id = e.seller_team_id
      WHERE e.transfer_market_id = ?
      ORDER BY e.asking_price_cents DESC
    `).all(market.id) as Array<{
      id: string; player_id: string; provider: string; external_player_id: string;
      name: string; position: string; club: string; seller_team_name: string | null;
      asking_price_cents: number; expires_at: string | null;
    }>;

    return {
      observedAt: market.observedAt,
      source: market.source,
      entries: entries.map((row) => ({
        id: row.id,
        player: {
          id: row.player_id,
          provider: row.provider,
          externalPlayerId: row.external_player_id,
          name: row.name,
          position: row.position,
          club: row.club
        },
        sellerTeamName: row.seller_team_name,
        askingPriceCents: row.asking_price_cents,
        expiresAt: row.expires_at
      }))
    };
  }
}

export type Repositories = {
  db: SqliteDatabase;
  auth: AuthRepository;
  leagues: LeagueRepository;
  teams: TeamRepository;
  players: PlayerRepository;
  transferMarket: TransferMarketRepository;
  comunioConnections: ComunioConnectionRepository;
  comunioSync: ComunioSyncRepository;
  comunioHistory: ComunioHistoryRepository;
  news: NewsRepository;
  ai: AiRepository;
  notifications: NotificationRepository;
  clubProfiles: ClubProfileRepository;
};

export function createRepositories(db: SqliteDatabase): Repositories {
  return {
    db,
    auth: new AuthRepository(db),
    leagues: new LeagueRepository(db),
    teams: new TeamRepository(db),
    players: new PlayerRepository(db),
    transferMarket: new TransferMarketRepository(db),
    comunioConnections: new ComunioConnectionRepository(db),
    comunioSync: new ComunioSyncRepository(db),
    comunioHistory: new ComunioHistoryRepository(db),
    news: new NewsRepository(db),
    ai: new AiRepository(db), notifications: new NotificationRepository(db), clubProfiles: new ClubProfileRepository(db)
  };
}
