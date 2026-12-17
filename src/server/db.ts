import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

export interface DatabaseHandle {
  db: BetterSQLite3Database<typeof schema>;
  sqlite: Database.Database;
  close: () => void;
}

const CREATE_TABLES = `
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  organizer_name TEXT,
  gift_date TEXT,
  budget TEXT,
  message TEXT,
  invite_token_hash TEXT NOT NULL UNIQUE,
  admin_token_hash TEXT NOT NULL UNIQUE,
  registrations_open INTEGER NOT NULL DEFAULT 1,
  organizer_sees_assignments INTEGER NOT NULL DEFAULT 0,
  drawn_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  wish TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  receiver_id TEXT,
  stay_anonymous INTEGER NOT NULL DEFAULT 1,
  gift_given_at TEXT,
  reminded_at TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS participants_event_name_unique
  ON participants (event_id, normalized_name);
CREATE INDEX IF NOT EXISTS participants_event_idx ON participants (event_id);
`;

/**
 * Ajoute les colonnes apparues après la première version aux bases déjà
 * déployées. Idempotent : sans effet si la colonne existe déjà.
 */
function migrate(sqlite: Database.Database): void {
  const eventColumns = sqlite
    .prepare('PRAGMA table_info(events)')
    .all() as Array<{ name: string }>;
  const existingEventColumns = new Set(eventColumns.map((column) => column.name));
  if (!existingEventColumns.has('organizer_sees_assignments')) {
    sqlite.exec(
      'ALTER TABLE events ADD COLUMN organizer_sees_assignments INTEGER NOT NULL DEFAULT 0',
    );
  }

  const participantColumns = sqlite
    .prepare('PRAGMA table_info(participants)')
    .all() as Array<{ name: string }>;
  const existingParticipantColumns = new Set(
    participantColumns.map((column) => column.name),
  );
  if (!existingParticipantColumns.has('stay_anonymous')) {
    sqlite.exec(
      'ALTER TABLE participants ADD COLUMN stay_anonymous INTEGER NOT NULL DEFAULT 1',
    );
  }
  if (!existingParticipantColumns.has('gift_given_at')) {
    sqlite.exec('ALTER TABLE participants ADD COLUMN gift_given_at TEXT');
  }
  if (!existingParticipantColumns.has('reminded_at')) {
    sqlite.exec('ALTER TABLE participants ADD COLUMN reminded_at TEXT');
  }
}

export function openDatabase(databasePath: string): DatabaseHandle {
  if (databasePath !== ':memory:') {
    mkdirSync(dirname(resolve(databasePath)), { recursive: true });
  }
  const sqlite = new Database(databasePath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.exec(CREATE_TABLES);
  migrate(sqlite);
  const db = drizzle(sqlite, { schema });
  return { db, sqlite, close: () => sqlite.close() };
}
