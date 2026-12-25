const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

// Podrazumevana putanja do fajla baze podataka i SQL šeme
const DEFAULT_DB_PATH = path.join(__dirname, 'akademija.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

let sharedDb = null;

/**
 * Izvršava migracije nad postojećom bazom podataka (bez gubitka postojećih podataka).
 */
function runMigrations(db) {
    db.exec(`
        CREATE TABLE IF NOT EXISTS password_resets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at TEXT NOT NULL,
            used_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
    `);

    // Dodavanje kolone result_notes u postojeću tabelu activities (ako već ne postoji)
    const activityCols = db.pragma('table_info(activities)');
    const hasResultNotes = activityCols.some((col) => col.name === 'result_notes');
    if (!hasResultNotes) {
        db.exec('ALTER TABLE activities ADD COLUMN result_notes TEXT;');
    }
}

/**
 * Otvara novu konekciju ka SQLite bazi, uključuje strane ključeve,
 * kreira tabele iz schema.sql ako ne postoje i pokreće migracije.
 */
function createDatabase(dbPath = DEFAULT_DB_PATH) {
    // Za fajl baze (kada nije ':memory:') osiguravamo da folder postoji
    if (dbPath !== ':memory:') {
        fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }

    const db = new Database(dbPath);

    // SQLite podrazumevano ne proverava strane ključeve, zato ih uključujemo za svaku konekciju
    db.pragma('foreign_keys = ON');

    // Učitavamo šemu i kreiramo tabele ako već ne postoje
    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    db.exec(schemaSql);

    // Primenjujemo migracije i na već postojeće .db fajlove
    runMigrations(db);

    return db;
}

/**
 * Vraća zajedničku konekciju ka bazi za aplikaciju (otvara je samo jednom).
 */
function getDatabase() {
    if (!sharedDb) {
        const dbPath = process.env.DB_PATH || DEFAULT_DB_PATH;
        sharedDb = createDatabase(dbPath);
    }
    return sharedDb;
}

/**
 * Zatvara zajedničku konekciju ka bazi (korisno pri gašenju aplikacije ili u testovima).
 */
function closeDatabase() {
    if (sharedDb) {
        sharedDb.close();
        sharedDb = null;
    }
}

module.exports = {
    DEFAULT_DB_PATH,
    createDatabase,
    runMigrations,
    getDatabase,
    closeDatabase
};
