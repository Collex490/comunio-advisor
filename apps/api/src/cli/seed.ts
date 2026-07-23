import { env } from "../config/env.js";
import { openDatabase, runMigrations } from "../database/database.js";
import { seedDatabase } from "../database/seed.js";

const db = openDatabase(env.DATABASE_PATH);
runMigrations(db, env.MIGRATIONS_DIR);
seedDatabase(db, {
  passwordHashRounds: env.PASSWORD_HASH_ROUNDS,
  conoPassword: env.SEED_USER_PASSWORD,
  rivalPassword: env.SEED_RIVAL_PASSWORD
});
db.close();
console.log(`Seed-Daten angelegt: ${env.DATABASE_PATH}`);
