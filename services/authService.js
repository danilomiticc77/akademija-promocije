const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { getDatabase } = require('../db/database');
const UserService = require('./userService');
const NotificationService = require('./notificationService');
const { PasswordResetNotificationCreator } = require('../patterns/factory');

const SALT_ROUNDS = 10;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // Rok važenja tokena za reset: 30 minuta
const GENERIC_LOGIN_ERROR = 'Pogrešno korisničko ime ili lozinka.';
const GENERIC_FORGOT_PASSWORD_MSG = 'Ako nalog postoji, poslato je uputstvo za reset lozinke.';

/**
 * Servis za autentifikaciju korisnika.
 * Obavlja prijavu, proveru statusa, promenu lozinke i reset zaboravljene lozinke.
 */
class AuthService {
    constructor(db = getDatabase()) {
        this.db = db;
        this.userService = new UserService(db);
        this.notificationService = new NotificationService(db);
        this.passwordResetCreator = new PasswordResetNotificationCreator(this.notificationService);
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
     * Računa SHA-256 heš reset tokena (u bazi se nikada ne čuva sirovi token).
     */
    _hashResetToken(rawToken) {
        return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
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

    /**
     * Menja lozinku prijavljenom korisniku nakon provere stare i validacije nove lozinke.
     */
    async changePassword(userId, currentPassword, newPassword, confirmPassword) {
        const oldPass = String(currentPassword || '');
        const newPass = String(newPassword || '');
        const confirmPass = String(confirmPassword || '');

        if (!oldPass || !newPass || !confirmPass) {
            return { ok: false, statusCode: 400, error: 'Popunite sva polja za promenu lozinke.' };
        }
        if (newPass.length < 8) {
            return { ok: false, statusCode: 400, error: 'Nova lozinka mora imati najmanje 8 karaktera.' };
        }
        if (newPass !== confirmPass) {
            return { ok: false, statusCode: 400, error: 'Nova lozinka i potvrda lozinke se ne poklapaju.' };
        }

        const user = this.userService.findAuthById(userId);
        if (!user || user.status !== 'active') {
            return { ok: false, statusCode: 403, error: 'Korisnički nalog nije dostupan.' };
        }

        const isCurrentValid = await bcrypt.compare(oldPass, user.password_hash);
        if (!isCurrentValid) {
            return { ok: false, statusCode: 400, error: 'Trenutna lozinka nije tačna.' };
        }

        const isSameAsOld = await bcrypt.compare(newPass, user.password_hash);
        if (isSameAsOld) {
            return { ok: false, statusCode: 400, error: 'Nova lozinka mora da se razlikuje od stare lozinke.' };
        }

        const newHash = await bcrypt.hash(newPass, SALT_ROUNDS);
        this.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, user.id);

        return { ok: true };
    }

    /**
     * Kreira zahtev za reset zaboravljene lozinke.
     * Uvek vraća istu opštu poruku da ne bi otkrila da li email postoji u bazi.
     */
    requestPasswordReset(email, baseUrl = 'http://localhost:3000') {
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail) {
            return { ok: false, statusCode: 400, error: 'Unesite email adresu.' };
        }

        const user = this.db
            .prepare('SELECT id, email, status FROM users WHERE lower(email) = ?')
            .get(cleanEmail);

        if (user && user.status === 'active') {
            const rawToken = crypto.randomBytes(32).toString('hex');
            const tokenHash = this._hashResetToken(rawToken);
            const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS).toISOString();
            const nowIso = new Date().toISOString();
            const resetLink = `${baseUrl}/reset-password/${rawToken}`;

            const saveReset = this.db.transaction(() => {
                // Prethodni neiskorišćeni zahtevi prestaju da važe kada se zatraži novi
                this.db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL')
                    .run(nowIso, user.id);

                this.db.prepare(`
                    INSERT INTO password_resets (user_id, token_hash, expires_at)
                    VALUES (?, ?, ?)
                `).run(user.id, tokenHash, expiresAt);

                // NAPOMENA: Slanje mejla je simulirano preko Factory Method kreatora (bez Observer-a)
                // i upisa linka u konzolu servera. U produkciji bi se ovde koristio SMTP servis.
                this.passwordResetCreator.notify(user.id, { resetLink });
            });

            saveReset();

            console.log(`[SIMULACIJA MEJLA] Zahtev za reset lozinke (${user.email}): ${resetLink}`);
        }

        return { ok: true, message: GENERIC_FORGOT_PASSWORD_MSG };
    }

    /**
     * Proverava da li je reset token ispravan (postoji, nije iskorišćen i nije istekao).
     */
    validateResetToken(rawToken) {
        const cleanToken = String(rawToken || '').trim();
        if (!cleanToken) {
            return { valid: false, error: 'Link za reset lozinke nije ispravan.' };
        }

        const tokenHash = this._hashResetToken(cleanToken);
        const row = this.db.prepare(`
            SELECT pr.id, pr.user_id, pr.expires_at, pr.used_at, u.status AS user_status
            FROM password_resets pr
            JOIN users u ON u.id = pr.user_id
            WHERE pr.token_hash = ?
        `).get(tokenHash);

        if (!row) {
            return { valid: false, error: 'Link za reset lozinke je nevažeći.' };
        }
        if (row.used_at !== null) {
            return { valid: false, error: 'Ovaj link za reset lozinke je već iskorišćen.' };
        }
        if (Date.parse(row.expires_at) <= Date.now()) {
            return { valid: false, error: 'Link za reset lozinke je istekao. Zatražite novi.' };
        }
        if (row.user_status !== 'active') {
            return { valid: false, error: 'Nalog je blokiran ili deaktiviran.' };
        }

        return { valid: true, resetRecord: row };
    }

    /**
     * Postavlja novu lozinku na osnovu važećeg jednokratnog tokena i označava token kao iskorišćen.
     */
    async resetPassword(rawToken, newPassword, confirmPassword) {
        const newPass = String(newPassword || '');
        const confirmPass = String(confirmPassword || '');

        const check = this.validateResetToken(rawToken);
        if (!check.valid) {
            return { ok: false, statusCode: 400, error: check.error };
        }

        if (newPass.length < 8) {
            return { ok: false, statusCode: 400, error: 'Nova lozinka mora imati najmanje 8 karaktera.' };
        }
        if (newPass !== confirmPass) {
            return { ok: false, statusCode: 400, error: 'Nova lozinka i potvrda lozinke se ne poklapaju.' };
        }

        const newHash = await bcrypt.hash(newPass, SALT_ROUNDS);
        const nowIso = new Date().toISOString();

        const applyReset = this.db.transaction(() => {
            // Atomično označavamo token kao iskorišćen da ne bi mogao da se upotrebi dva puta
            const markUsed = this.db.prepare(`
                UPDATE password_resets
                SET used_at = ?
                WHERE id = ? AND used_at IS NULL
            `).run(nowIso, check.resetRecord.id);

            if (markUsed.changes !== 1) {
                throw new Error('Token je već iskorišćen.');
            }

            this.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
                .run(newHash, check.resetRecord.user_id);
        });

        try {
            applyReset();
        } catch (err) {
            return { ok: false, statusCode: 400, error: 'Ovaj link za reset lozinke je već iskorišćen.' };
        }

        return { ok: true };
    }
}

module.exports = AuthService;
