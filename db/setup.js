const { execFileSync } = require('child_process');
const path = require('path');
const { getDatabase, closeDatabase } = require('./database');

/**
 * Inicijalizuje bazu iz šeme i puni je testnim podacima samo ako je prazna.
 * Može se bezbedno pokrenuti više puta zaredom (idempotentno).
 */
function setup() {
    const db = getDatabase();
    const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
    closeDatabase();

    if (userCount === 0) {
        console.log('Baza je prazna — pokrećem punjenje testnim podacima (seed)...');
        execFileSync(process.execPath, [path.join(__dirname, 'seed.js')], { stdio: 'inherit' });
    } else {
        console.log(`Baza je već inicijalizovana (${userCount} korisnika). Za reset podataka koristi: npm run seed`);
    }
}

setup();
