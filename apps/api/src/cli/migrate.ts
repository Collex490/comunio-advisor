import { env } from "../config/env.js";
import { openDatabase, runMigrations } from "../database/database.js";

const db = openDatabase(env.DATABASE_PATH);
runMigrations(db, env.MIGRATIONS_DIR);
db.close();
console.log(`Migrationen angewendet: ${env.DATABASE_PATH}`);
