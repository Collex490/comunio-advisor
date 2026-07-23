import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export type SqliteDatabase = Database.Database;

export function openDatabase(filePath: string): SqliteDatabase {
  if (filePath !== ":memory:") {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
  }
  const db = new Database(filePath);
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = WAL");
  return db;
}

export function runMigrations(db: SqliteDatabase, migrationsDir: string): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);

  const applied = db
    .prepare("SELECT version FROM schema_migrations")
    .all()
    .map((row) => (row as { version: string }).version);

  const files = fs.readdirSync(migrationsDir).filter((file) => file.endsWith(".sql")).sort();
  for (const file of files) {
    if (applied.includes(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    if (sql.includes("-- @no-transaction")) {
      db.exec(sql);
      db.prepare("INSERT OR REPLACE INTO schema_migrations(version, applied_at) VALUES (?, ?)")
        .run(file, new Date().toISOString());
      continue;
    }
    db.transaction(() => {
      db.exec(sql);
      db.prepare("INSERT OR REPLACE INTO schema_migrations(version, applied_at) VALUES (?, ?)")
        .run(file, new Date().toISOString());
    })();
  }
}
