const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

// Podrazumevana putanja do fajla baze podataka i SQL šeme
const DEFAULT_DB_PATH = path.join(__dirname, 'akademija.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

let sharedDb = null;

/**
 * Otvara novu konekciju ka SQLite bazi, uključuje strane ključeve
 * i kreira sve tabele iz schema.sql ako već ne postoje.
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
    getDatabase,
    closeDatabase
};
