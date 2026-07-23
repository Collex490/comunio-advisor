import type { SqliteDatabase } from "./database.js";
import bcrypt from "bcryptjs";

export const seedIds = {
  league: "10000000-0000-4000-8000-000000000001",
  conoUser: "20000000-0000-4000-8000-000000000001",
  conoTeam: "30000000-0000-4000-8000-000000000001",
  rivalUser: "20000000-0000-4000-8000-000000000002",
  rivalTeam: "30000000-0000-4000-8000-000000000002",
  players: [
    "40000000-0000-4000-8000-000000000001",
    "40000000-0000-4000-8000-000000000002",
    "40000000-0000-4000-8000-000000000003",
    "40000000-0000-4000-8000-000000000004",
    "40000000-0000-4000-8000-000000000005"
  ]
} as const;

export type SeedOptions = {
  passwordHashRounds?: number;
  conoPassword?: string;
  rivalPassword?: string;
};

export function seedDatabase(db: SqliteDatabase, options: SeedOptions = {}): void {
  const now = new Date().toISOString();
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const rounds = options.passwordHashRounds ?? 4;
  const conoPassword = options.conoPassword ?? "Cono-Dev-2026!";
  const rivalPassword = options.rivalPassword ?? "Rival-Dev-2026!";

  db.transaction(() => {
    db.prepare(`
      INSERT OR IGNORE INTO users
        (id, email, normalized_email, password_hash, display_name, role, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(seedIds.conoUser, "cono@example.invalid", "cono@example.invalid",
      bcrypt.hashSync(conoPassword, rounds), "Cono", "superadmin", "active", now, now);
    db.prepare(`
      INSERT OR IGNORE INTO users
        (id, email, normalized_email, password_hash, display_name, role, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(seedIds.rivalUser, "seed-rival@example.invalid", "seed-rival@example.invalid",
      bcrypt.hashSync(rivalPassword, rounds), "Beispielgegner", "user", "active", now, now);

    const refreshLegacyHash = db.prepare(`
      UPDATE users SET password_hash = ?, normalized_email = lower(trim(email)), updated_at = ?
      WHERE id = ? AND password_hash NOT LIKE '$2%'
    `);
    refreshLegacyHash.run(bcrypt.hashSync(conoPassword, rounds), now, seedIds.conoUser);
    refreshLegacyHash.run(bcrypt.hashSync(rivalPassword, rounds), now, seedIds.rivalUser);

    const existingLeague = db.prepare("SELECT id FROM leagues WHERE id = ?").get(seedIds.league);
    if (!existingLeague) {
      db.prepare(`
        INSERT INTO leagues
          (id, name, provider, external_community_id, created_at, updated_at)
        VALUES (?, ?, ?, NULL, ?, ?)
      `).run(seedIds.league, "Premier-League-Comunio (Beispieldaten)", "seed", now, now);
    }

    const teamStatement = db.prepare(`
      INSERT OR IGNORE INTO teams
        (id, league_id, user_id, name, external_user_id, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, NULL, 1, ?, ?)
    `);
    teamStatement.run(seedIds.conoTeam, seedIds.league, seedIds.conoUser, "Bellavia Calcio", now, now);
    teamStatement.run(seedIds.rivalTeam, seedIds.league, seedIds.rivalUser, "Seed United", now, now);

    const playerStatement = db.prepare(`
      INSERT OR IGNORE INTO players
        (id, provider, external_player_id, name, position, club, created_at, updated_at)
      VALUES (?, 'seed', ?, ?, ?, ?, ?, ?)
    `);
    const players = [
      [seedIds.players[0], "example-001", "Milo Beispiel", "Torwart", "London Sample FC"],
      [seedIds.players[1], "example-002", "Toni Muster", "Abwehr", "North Seed United"],
      [seedIds.players[2], "example-003", "Ravi Demo", "Mittelfeld", "Example City"],
      [seedIds.players[3], "example-004", "Leo Platzhalter", "Sturm", "Test Athletic"],
      [seedIds.players[4], "example-005", "Nico Vorschau", "Mittelfeld", "Mock Town"]
    ] as const;
    for (const player of players) {
      playerStatement.run(...player, now, now);
    }

    const squadStatement = db.prepare(`
      INSERT OR IGNORE INTO squad_entries
        (id, user_id, team_id, player_id, purchase_price_cents, status, joined_at, left_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'active', ?, NULL, ?, ?)
    `);
    squadStatement.run("50000000-0000-4000-8000-000000000001", seedIds.conoUser, seedIds.conoTeam, seedIds.players[0], 350000000, now, now, now);
    squadStatement.run("50000000-0000-4000-8000-000000000002", seedIds.conoUser, seedIds.conoTeam, seedIds.players[1], 520000000, now, now, now);
    squadStatement.run("50000000-0000-4000-8000-000000000003", seedIds.conoUser, seedIds.conoTeam, seedIds.players[2], 740000000, now, now, now);

    db.prepare(`
      INSERT OR IGNORE INTO budgets
        (id, user_id, team_id, amount_cents, observed_at, source, created_at)
      VALUES (?, ?, ?, ?, ?, 'seed', ?)
    `).run("60000000-0000-4000-8000-000000000001", seedIds.conoUser, seedIds.conoTeam, 1250000000, now, now);

    db.prepare(`
      INSERT OR IGNORE INTO transfer_markets
        (id, league_id, observed_at, source, created_at)
      VALUES (?, ?, ?, 'seed', ?)
    `).run("70000000-0000-4000-8000-000000000001", seedIds.league, now, now);

    const marketStatement = db.prepare(`
      INSERT OR IGNORE INTO transfer_market_entries
        (id, transfer_market_id, player_id, seller_team_id, asking_price_cents, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    marketStatement.run("80000000-0000-4000-8000-000000000001", "70000000-0000-4000-8000-000000000001", seedIds.players[3], seedIds.rivalTeam, 880000000, expires, now);
    marketStatement.run("80000000-0000-4000-8000-000000000002", "70000000-0000-4000-8000-000000000001", seedIds.players[4], null, 610000000, expires, now);

    const recommendationStatement = db.prepare(`
      INSERT OR IGNORE INTO recommendations
        (id, user_id, team_id, player_id, type, title, reason, confidence, source, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'seed', ?, ?, ?)
    `);
    recommendationStatement.run("90000000-0000-4000-8000-000000000001", seedIds.conoUser, seedIds.conoTeam, seedIds.players[3], "buy", "Beispiel-Kaufkandidat", "Nur Seed-Daten: Marktangebot später mit echten Daten prüfen.", "niedrig", "published", now, now);
    recommendationStatement.run("90000000-0000-4000-8000-000000000002", seedIds.conoUser, seedIds.conoTeam, null, "budget", "Budgetreserve halten", "Nur Seed-Daten: Genügend Reserve für spätere echte Angebote einplanen.", "niedrig", "published", now, now);

    db.prepare(`
      INSERT OR IGNORE INTO notes
        (id, user_id, team_id, player_id, body, visibility, created_at, updated_at)
      VALUES (?, ?, ?, NULL, ?, 'private', ?, ?)
    `).run("91000000-0000-4000-8000-000000000001", seedIds.conoUser, seedIds.conoTeam, "Private Seed-Notiz – darf nie im Mirror erscheinen.", now, now);

    db.prepare(`
      INSERT OR IGNORE INTO league_settings
        (league_id, settings_json, created_at, updated_at)
      VALUES (?, ?, ?, ?)
    `).run(seedIds.league, JSON.stringify({ dataClassification: "seed", currency: "EUR" }), now, now);
  })();
}
