const bcrypt = require('bcrypt');
const { getDatabase } = require('../db/database');
const UserService = require('./userService');

const GENERIC_LOGIN_ERROR = 'Pogrešno korisničko ime ili lozinka.';

/**
 * Servis za autentifikaciju korisnika.
 * Obavlja proveru unosa, bcrypt poređenje lozinki i proveru statusa naloga.
 */
class AuthService {
    constructor(db = getDatabase()) {
        this.db = db;
        this.userService = new UserService(db);
    }

    /**
     * Vraća putanju početnog panela na osnovu uloge korisnika.
     */
    getPanelPathByRole(role) {
        const rolePanels = {
            admin: '/admin',
            professor: '/professor',
            student: '/student'
        };
        return rolePanels[role] || '/';
    }

    /**
     * Vraća aktivnog korisnika po ID-u (koristi se za proveru postojeće sesije).
     */
    getActiveUserById(userId) {
        if (!userId) {
            return null;
        }
        const user = this.userService.findById(userId);
        if (!user || user.status !== 'active') {
            return null;
        }
        return user;
    }

    /**
     * Proverava kredencijale korisnika za prijavu.
     * Vraća objekat { ok: true, user } ili { ok: false, statusCode, error }.
     */
    async login(identifier, password) {
        const cleanIdentifier = String(identifier || '').trim();
        const plainPassword = String(password || '');

        // 1. Validacija praznih polja
        if (!cleanIdentifier || !plainPassword) {
            return {
                ok: false,
                statusCode: 400,
                error: 'Unesite korisničko ime (ili email) i lozinku.'
            };
        }

        // 2. Traženje korisnika parametrizovanim SQL upitom
        const user = this.userService.findAuthByIdentifier(cleanIdentifier);
        if (!user) {
            return {
                ok: false,
                statusCode: 401,
                error: GENERIC_LOGIN_ERROR
            };
        }

        // 3. Poređenje unete lozinke sa sačuvanim bcrypt hešom
        const isPasswordValid = await bcrypt.compare(plainPassword, user.password_hash);
        if (!isPasswordValid) {
            return {
                ok: false,
                statusCode: 401,
                error: GENERIC_LOGIN_ERROR
            };
        }

        // 4. Provera statusa naloga (samo 'active' sme da se prijavi)
        if (user.status === 'blocked') {
            return {
                ok: false,
                statusCode: 403,
                error: 'Vaš nalog je blokiran i trenutno nije dostupan. Obratite se administratoru.'
            };
        }

        if (user.status !== 'active') {
            return {
                ok: false,
                statusCode: 403,
                error: 'Vaš nalog je deaktiviran i trenutno nije dostupan. Obratite se administratoru.'
            };
        }

        // Vraćamo samo bezbedne podatke bez password_hash polja
        return {
            ok: true,
            user: {
                id: user.id,
                firstName: user.first_name,
                lastName: user.last_name,
                username: user.username,
                role: user.role
            }
        };
    }
}

module.exports = AuthService;
