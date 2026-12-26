const fs = require('fs');
const path = require('path');
const { getDatabase, closeDatabase } = require('./database');

const TABLES = [
    'users',
    'locations',
    'activities',
    'time_slots',
    'registrations',
    'participation_feedback',
    'notifications',
    'messages',
    'expenses',
    'password_resets'
];

function escapeSqlValue(value) {
    if (value === null || value === undefined) {
        return 'NULL';
    }
    if (typeof value === 'number') {
        return Number.isFinite(value) ? String(value) : 'NULL';
    }
    return `'${String(value).replace(/'/g, "''")}'`;
}

/**
 * Pravi rezervnu kopiju šeme i trenutnih (izmišljenih) testnih podataka u db/dump.sql.
 */
function createDump() {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const outPath = path.join(__dirname, 'dump.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    const db = getDatabase();

    const lines = [
        '-- Automatski generisani dump baze (samo izmišljeni testni podaci)',
        `-- Datum: ${new Date().toISOString()}`,
        'PRAGMA foreign_keys = OFF;',
        'BEGIN TRANSACTION;',
        '',
        schemaSql.trim(),
        ''
    ];

    for (const table of TABLES) {
        const exists = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
        if (!exists) continue;

        const rows = db.prepare(`SELECT * FROM ${table}`).all();
        if (rows.length === 0) continue;

        lines.push(`-- Podaci za tabelu: ${table} (${rows.length} redova)`);
        const columns = Object.keys(rows[0]);
        for (const row of rows) {
            const values = columns.map((col) => escapeSqlValue(row[col])).join(', ');
            lines.push(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${values});`);
        }
        lines.push('');
    }

    lines.push('COMMIT;');
    lines.push('PRAGMA foreign_keys = ON;');
    lines.push('');

    fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
    closeDatabase();
    console.log(`Dump uspešno sačuvan u: ${outPath}`);
}

createDump();
