const { getDatabase } = require('../db/database');
const UserService = require('./userService');

/**
 * Servis za autentifikaciju (prijava, provera statusa, promena i reset lozinke).
 * Logika za prijavu i reset lozinke biće implementirana u koracima 2.3 i 2.7.
 */
class AuthService {
    constructor(db = getDatabase()) {
        this.db = db;
        this.userService = new UserService(db);
    }
}

module.exports = AuthService;
