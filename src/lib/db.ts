import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";

const DB_PATH = path.join(process.cwd(), "data", "production.db");

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL");
    migrate(db);
    seed(db);
  }
  return db;
}

function migrate(database: Database.Database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS production_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      shift_key TEXT NOT NULL,
      total_barang INTEGER NOT NULL DEFAULT 0,
      last_signal_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS production_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tanggal TEXT NOT NULL,
      shift TEXT NOT NULL,
      total_barang INTEGER NOT NULL,
      target_per_jam INTEGER NOT NULL DEFAULT 1800,
      target_per_shift INTEGER NOT NULL DEFAULT 16200,
      timestamp_saved TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      target_per_jam INTEGER NOT NULL DEFAULT 1800
    );
  `);
}

function seed(database: Database.Database) {
  const userCount = database.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number };
  if (userCount.c === 0) {
    const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD || "admin123", 10);
    database.prepare("INSERT INTO users (username, password_hash) VALUES (?, ?)").run(
      process.env.ADMIN_USERNAME || "admin",
      hash,
    );
  }

  const settingsCount = database.prepare("SELECT COUNT(*) as c FROM settings").get() as { c: number };
  if (settingsCount.c === 0) {
    database.prepare("INSERT INTO settings (id, target_per_jam) VALUES (1, 1800)").run();
  }

  const stateCount = database.prepare("SELECT COUNT(*) as c FROM production_state").get() as { c: number };
  if (stateCount.c === 0) {
    const now = new Date().toISOString();
    database.prepare(
      "INSERT INTO production_state (id, shift_key, total_barang, last_signal_at, updated_at) VALUES (1, '', 0, NULL, ?)",
    ).run(now);
  }

  const logCount = database.prepare("SELECT COUNT(*) as c FROM production_logs").get() as { c: number };
  if (logCount.c === 0) {
    const demoLogs = [
      ["2026-06-10", "Shift 1", 1420, 1800, 16200, "2026-06-10T16:00:05.000Z"],
      ["2026-06-09", "Shift 3", 930, 1800, 14400, "2026-06-10T07:00:02.000Z"],
      ["2026-06-09", "Shift 2", 1185, 1800, 12600, "2026-06-09T23:00:03.000Z"],
      ["2026-06-09", "Shift 1", 1350, 1800, 16200, "2026-06-09T16:00:04.000Z"],
      ["2026-06-08", "Shift 3", 1100, 1800, 14400, "2026-06-09T07:00:01.000Z"],
      ["2026-06-08", "Shift 2", 1500, 1800, 12600, "2026-06-08T23:00:02.000Z"],
      ["2026-06-08", "Shift 1", 1600, 1800, 16200, "2026-06-08T16:00:03.000Z"],
    ];
    const insert = database.prepare(
      `INSERT INTO production_logs (tanggal, shift, total_barang, target_per_jam, target_per_shift, timestamp_saved)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const row of demoLogs) {
      insert.run(...row);
    }
  }
}

export interface ProductionLogRow {
  id: number;
  tanggal: string;
  shift: string;
  total_barang: number;
  target_per_jam: number;
  target_per_shift: number;
  timestamp_saved: string;
}
