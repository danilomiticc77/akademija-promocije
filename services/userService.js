const bcrypt = require('bcrypt');
const { getDatabase } = require('../db/database');
const { isValidEmail, isValidPhone } = require('../utils/validation');

const SALT_ROUNDS = 10;
const ALLOWED_ROLES = ['admin', 'professor', 'student'];
const ALLOWED_STATUSES = ['active', 'inactive', 'blocked'];

// Kolone koje smemo da vratimo ka ostatku aplikacije (bez password_hash)
const SAFE_USER_COLUMNS = `
    id, first_name, last_name, username, email, phone,
    role, status, study_program, department, created_at
`;

/**
 * Servis za rad sa korisnicima u SQLite bazi podataka.
 * Svi SQL upiti su parametrizovani radi zaštite od SQL injection napada.
 */
class UserService {
    constructor(db = getDatabase()) {
        this.db = db;
    }

    /**
     * Pomoćna metoda koja broji aktivne administratore u sistemu.
     */
    _countActiveAdmins() {
        const row = this.db
            .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND status = 'active'")
            .get();
        return row.cnt;
    }

    /**
     * Pomoćna metoda koja broji vezane prijave i aktivnosti korisnika (za proveru promene uloge).
     */
    _countUserDependencies(userId) {
        const registrationsCount = this.db
            .prepare('SELECT COUNT(*) AS cnt FROM registrations WHERE student_id = ?')
            .get(Number(userId)).cnt;
        const activitiesCount = this.db
            .prepare('SELECT COUNT(*) AS cnt FROM activities WHERE professor_id = ?')
            .get(Number(userId)).cnt;
        return { registrationsCount, activitiesCount };
    }

    /**
     * Pomoćna metoda za čitanje jedinstvenih grešaka iz baze ili proveru duplikata.
     */
    _ensureUniqueUsernameAndEmail(username, email, excludeUserId = null) {
        const existingUsername = this.db
            .prepare('SELECT id FROM users WHERE username = ?')
            .get(username);
        if (existingUsername && existingUsername.id !== excludeUserId) {
            throw new Error('Korisničko ime je već zauzeto.');
        }

        const existingEmail = this.db
            .prepare('SELECT id FROM users WHERE email = ?')
            .get(email);
        if (existingEmail && existingEmail.id !== excludeUserId) {
            throw new Error('Email adresa je već u upotrebi.');
        }
    }

    /**
     * Pronalazi korisnika po ID-u (bez lozinke).
     */
    findById(id) {
        return this.db
            .prepare(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE id = ?`)
            .get(Number(id)) || null;
    }

    /**
     * Pronalazi korisnika po korisničkom imenu (bez lozinke).
     */
    findByUsername(username) {
        const cleanUsername = String(username || '').trim();
        return this.db
            .prepare(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE username = ?`)
            .get(cleanUsername) || null;
    }

    /**
     * Pronalazi korisnika po ID-u uključujući password_hash (za promenu lozinke).
     */
    findAuthById(id) {
        return this.db
            .prepare('SELECT * FROM users WHERE id = ?')
            .get(Number(id)) || null;
    }

    /**
     * Pronalazi korisnika po korisničkom imenu uključujući password_hash (za prijavu).
     */
    findAuthByUsername(username) {
        const cleanUsername = String(username || '').trim();
        return this.db
            .prepare('SELECT * FROM users WHERE username = ?')
            .get(cleanUsername) || null;
    }

    /**
     * Pronalazi korisnika po korisničkom imenu ili email adresi (za prijavu).
     */
    findAuthByIdentifier(identifier) {
        const clean = String(identifier || '').trim();
        if (!clean) {
            return null;
        }
        return this.db
            .prepare('SELECT * FROM users WHERE username = ? OR lower(email) = lower(?)')
            .get(clean, clean) || null;
    }

    /**
     * Proverava da li uneta obična lozinka odgovara sačuvanom bcrypt hešu.
     */
    verifyPassword(plainPassword, passwordHash) {
        if (!plainPassword || !passwordHash) {
            return false;
        }
        return bcrypt.compareSync(String(plainPassword), passwordHash);
    }

    /**
     * Vraća listu korisnika uz opciono filtriranje po ulozi, statusu ili pretrazi.
     * Upit je potpuno statičan i parametrizovan (bez spajanja SQL teksta).
     */
    listUsers(filters = {}) {
        const role = filters.role && ALLOWED_ROLES.includes(filters.role) ? filters.role : '';
        const status = filters.status && ALLOWED_STATUSES.includes(filters.status) ? filters.status : '';
        const search = filters.search ? String(filters.search).trim() : '';
        const searchPattern = `%${search}%`;

        return this.db.prepare(`
            SELECT ${SAFE_USER_COLUMNS}
            FROM users
            WHERE (@role = '' OR role = @role)
              AND (@status = '' OR status = @status)
              AND (
                  @search = ''
                  OR first_name LIKE @searchPattern
                  OR last_name LIKE @searchPattern
                  OR (first_name || ' ' || last_name) LIKE @searchPattern
                  OR username LIKE @searchPattern
                  OR email LIKE @searchPattern
              )
            ORDER BY id ASC
        `).all({ role, status, search, searchPattern });
    }

    /**
     * Vraća paginiranu listu korisnika uz pretragu i filtere (statičan parametrizovan SQL).
     */
    listUsersPaginated(filters = {}, page = 1, pageSize = 15) {
        const role = filters.role && ALLOWED_ROLES.includes(filters.role) ? filters.role : '';
        const status = filters.status && ALLOWED_STATUSES.includes(filters.status) ? filters.status : '';
        const search = filters.search ? String(filters.search).trim() : '';
        const searchPattern = `%${search}%`;

        const limit = Number.isInteger(Number(pageSize)) && Number(pageSize) > 0 ? Number(pageSize) : 15;
        const requestedPage = Number.isInteger(Number(page)) && Number(page) > 0 ? Number(page) : 1;

        const whereSql = `
            WHERE (@role = '' OR role = @role)
              AND (@status = '' OR status = @status)
              AND (
                  @search = ''
                  OR first_name LIKE @searchPattern
                  OR last_name LIKE @searchPattern
                  OR (first_name || ' ' || last_name) LIKE @searchPattern
                  OR username LIKE @searchPattern
                  OR email LIKE @searchPattern
              )
        `;

        const totalItems = this.db
            .prepare(`SELECT COUNT(*) AS total FROM users ${whereSql}`)
            .get({ role, status, search, searchPattern }).total;

        const totalPages = Math.max(1, Math.ceil(totalItems / limit));
        const currentPage = Math.min(requestedPage, totalPages);
        const offset = (currentPage - 1) * limit;

        const items = this.db.prepare(`
            SELECT ${SAFE_USER_COLUMNS}
            FROM users
            ${whereSql}
            ORDER BY id ASC
            LIMIT @limit OFFSET @offset
        `).all({ role, status, search, searchPattern, limit, offset });

        return {
            items,
            totalItems,
            totalPages,
            currentPage,
            pageSize: limit
        };
    }

    /**
     * Dodaje novog korisnika sa obaveznim bcrypt heširanjem lozinke.
     */
    createUser(data, options = {}) {
        const requireRoleDetails = Boolean(options.requireRoleDetails);
        const firstName = String(data.firstName || '').trim();
        const lastName = String(data.lastName || '').trim();
        const username = String(data.username || '').trim();
        const email = String(data.email || '').trim().toLowerCase();
        const phone = data.phone ? String(data.phone).trim() : null;
        const password = String(data.password || '');
        const role = String(data.role || '').trim();
        const status = data.status ? String(data.status).trim() : 'active';
        const studyProgram = role === 'student' && data.studyProgram ? String(data.studyProgram).trim() : null;
        const department = role === 'professor' && data.department ? String(data.department).trim() : null;

        if (!firstName || !lastName || !username || !email) {
            throw new Error('Ime, prezime, korisničko ime i email su obavezni.');
        }
        if (username.length < 3 || /\s/.test(username)) {
            throw new Error('Korisničko ime mora imati najmanje 3 karaktera bez razmaka.');
        }
        if (!isValidEmail(email)) {
            throw new Error('Unesite ispravnu email adresu.');
        }
        if (!isValidPhone(phone)) {
            throw new Error('Broj telefona nije u ispravnom formatu (unesite 6–15 cifara).');
        }
        if (password.length < 8) {
            throw new Error('Lozinka mora imati najmanje 8 karaktera.');
        }
        if (!ALLOWED_ROLES.includes(role)) {
            throw new Error('Neispravna uloga korisnika.');
        }
        if (!ALLOWED_STATUSES.includes(status)) {
            throw new Error('Neispravan status korisnika.');
        }
        if (requireRoleDetails && role === 'student' && !studyProgram) {
            throw new Error('Studijski program je obavezan za studenta.');
        }
        if (requireRoleDetails && role === 'professor' && !department) {
            throw new Error('Katedra je obavezna za profesora.');
        }

        this._ensureUniqueUsernameAndEmail(username, email);

        const passwordHash = bcrypt.hashSync(password, SALT_ROUNDS);

        const result = this.db.prepare(`
            INSERT INTO users (
                first_name, last_name, username, email, phone,
                password_hash, role, status, study_program, department
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            firstName, lastName, username, email, phone,
            passwordHash, role, status, studyProgram, department
        );

        return this.findById(result.lastInsertRowid);
    }

    /**
     * Menja podatke korisnika (i lozinku samo ako je uneta nova).
     * Primenjuje zaštitna pravila za administratore i promenu uloge.
     */
    updateUser(id, data, options = {}) {
        const currentAdminId = options.currentAdminId !== undefined ? options.currentAdminId : null;
        const requireRoleDetails = Boolean(options.requireRoleDetails);

        const existing = this.findById(id);
        if (!existing) {
            throw new Error('Korisnik nije pronađen.');
        }

        const firstName = data.firstName !== undefined ? String(data.firstName).trim() : existing.first_name;
        const lastName = data.lastName !== undefined ? String(data.lastName).trim() : existing.last_name;
        const email = data.email !== undefined ? String(data.email).trim().toLowerCase() : existing.email;
        const phone = data.phone !== undefined ? (data.phone ? String(data.phone).trim() : null) : existing.phone;
        const role = data.role !== undefined ? String(data.role).trim() : existing.role;
        const status = data.status !== undefined ? String(data.status).trim() : existing.status;

        if (!firstName || !lastName || !email) {
            throw new Error('Ime, prezime i email ne mogu biti prazni.');
        }
        if (!isValidEmail(email)) {
            throw new Error('Unesite ispravnu email adresu.');
        }
        if (!isValidPhone(phone)) {
            throw new Error('Broj telefona nije u ispravnom formatu (unesite 6–15 cifara).');
        }
        if (!ALLOWED_ROLES.includes(role)) {
            throw new Error('Neispravna uloga korisnika.');
        }
        if (!ALLOWED_STATUSES.includes(status)) {
            throw new Error('Neispravan status korisnika.');
        }

        // Zaštita sopstvenog administratorskog naloga
        if (currentAdminId !== null && existing.id === Number(currentAdminId)) {
            if (existing.role === 'admin' && role !== 'admin') {
                throw new Error('Administrator ne može samom sebi da ukloni ulogu administratora.');
            }
            if (existing.role === 'admin' && status !== 'active') {
                throw new Error('Administrator ne može da deaktivira ili blokira samog sebe.');
            }
        }

        // Zaštita poslednjeg aktivnog administratora
        if (existing.role === 'admin' && existing.status === 'active') {
            if ((role !== 'admin' || status !== 'active') && this._countActiveAdmins() <= 1) {
                throw new Error('Ne može se ukloniti status ili uloga poslednjem aktivnom administratoru.');
            }
        }

        // Pravilo promene uloge: dozvoljeno samo ako korisnik nema vezanih prijava ili aktivnosti
        if (role !== existing.role) {
            const deps = this._countUserDependencies(existing.id);
            if (existing.role === 'student' && deps.registrationsCount > 0) {
                throw new Error(
                    `Promena uloge nije dozvoljena: student ima ${deps.registrationsCount} evidentiranih prijava.`
                );
            }
            if (existing.role === 'professor' && deps.activitiesCount > 0) {
                throw new Error(
                    `Promena uloge nije dozvoljena: profesor je zadužen za ${deps.activitiesCount} aktivnosti.`
                );
            }
        }

        const studyProgram = role === 'student'
            ? (data.studyProgram !== undefined ? (data.studyProgram ? String(data.studyProgram).trim() : null) : existing.study_program)
            : null;
        const department = role === 'professor'
            ? (data.department !== undefined ? (data.department ? String(data.department).trim() : null) : existing.department)
            : null;

        if (requireRoleDetails && role === 'student' && !studyProgram) {
            throw new Error('Studijski program je obavezan za studenta.');
        }
        if (requireRoleDetails && role === 'professor' && !department) {
            throw new Error('Katedra je obavezna za profesora.');
        }

        this._ensureUniqueUsernameAndEmail(existing.username, email, existing.id);

        if (data.password && String(data.password).trim() !== '') {
            const newPassword = String(data.password);
            if (newPassword.length < 8) {
                throw new Error('Nova lozinka mora imati najmanje 8 karaktera.');
            }
            const newHash = bcrypt.hashSync(newPassword, SALT_ROUNDS);
            this.db.prepare(`
                UPDATE users
                SET first_name = ?, last_name = ?, email = ?, phone = ?,
                    role = ?, status = ?, study_program = ?, department = ?, password_hash = ?
                WHERE id = ?
            `).run(firstName, lastName, email, phone, role, status, studyProgram, department, newHash, existing.id);
        } else {
            this.db.prepare(`
                UPDATE users
                SET first_name = ?, last_name = ?, email = ?, phone = ?,
                    role = ?, status = ?, study_program = ?, department = ?
                WHERE id = ?
            `).run(firstName, lastName, email, phone, role, status, studyProgram, department, existing.id);
        }

        return this.findById(existing.id);
    }

    /**
     * Menja status korisnika (active, inactive, blocked), uz zaštitu admin naloga.
     */
    changeStatus(id, newStatus, currentAdminId = null) {
        if (!ALLOWED_STATUSES.includes(newStatus)) {
            throw new Error('Neispravan status korisnika.');
        }

        const user = this.findById(id);
        if (!user) {
            throw new Error('Korisnik nije pronađen.');
        }

        if (user.role === 'admin' && newStatus !== 'active') {
            if (currentAdminId !== null && Number(id) === Number(currentAdminId)) {
                throw new Error('Administrator ne može da deaktivira ili blokira samog sebe.');
            }
            if (user.status === 'active' && this._countActiveAdmins() <= 1) {
                throw new Error('Ne može se deaktivirati ili blokirati poslednji aktivni administrator.');
            }
        }

        this.db.prepare('UPDATE users SET status = ? WHERE id = ?').run(newStatus, user.id);
        return this.findById(user.id);
    }

    /**
     * Vraća pregled vezanih zapisa koji će biti obrisani ili anonimizovani
     * pri trajnom brisanju korisnika (koristi se na ekranu potvrde).
     */
    getDeleteSummary(id) {
        const userId = Number(id);
        const registrationsCount = this.db
            .prepare('SELECT COUNT(*) AS cnt FROM registrations WHERE student_id = ?')
            .get(userId).cnt;
        const activitiesAsProfessorCount = this.db
            .prepare('SELECT COUNT(*) AS cnt FROM activities WHERE professor_id = ?')
            .get(userId).cnt;
        const activitiesAsCreatorCount = this.db
            .prepare('SELECT COUNT(*) AS cnt FROM activities WHERE created_by = ?')
            .get(userId).cnt;
        const notificationsCount = this.db
            .prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ?')
            .get(userId).cnt;
        const messagesCount = this.db
            .prepare('SELECT COUNT(*) AS cnt FROM messages WHERE sender_id = ? OR recipient_id = ?')
            .get(userId, userId).cnt;

        return {
            registrationsCount,
            activitiesAsProfessorCount,
            activitiesAsCreatorCount,
            notificationsCount,
            messagesCount
        };
    }

    /**
     * Trajno briše korisnika iz baze uz poštovanje sigurnosnih pravila:
     * - admin ne može obrisati samog sebe
     * - ne može se obrisati poslednji aktivni administrator
     * - brisanjem studenta kaskadno se brišu prijave (ON DELETE CASCADE)
     * - brisanjem profesora/admina aktivnosti ostaju (ON DELETE SET NULL)
     * - obaveštenja i reset tokeni se brišu (CASCADE), poruke se anonimizuju (SET NULL)
     */
    deleteUser(id, currentAdminId = null) {
        const user = this.findById(id);
        if (!user) {
            throw new Error('Korisnik nije pronađen.');
        }

        if (currentAdminId !== null && Number(id) === Number(currentAdminId)) {
            throw new Error('Administrator ne može da obriše samog sebe.');
        }

        if (user.role === 'admin' && user.status === 'active' && this._countActiveAdmins() <= 1) {
            throw new Error('Ne može se obrisati poslednji aktivni administrator.');
        }

        try {
            this.db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
        } catch (err) {
            if (err && String(err.code || '').startsWith('SQLITE_CONSTRAINT')) {
                throw new Error('Korisnika nije moguće obrisati zbog ograničenja vezanih podataka u bazi.');
            }
            throw err;
        }

        return { deleted: true, id: user.id };
    }

    /**
     * Vraća listu profesora sa brojem dodeljenih aktivnosti (bez password_hash).
     */
    listProfessors() {
        return this.db.prepare(`
            SELECT
                u.id, u.first_name, u.last_name, u.username, u.email, u.phone,
                u.status, u.department, u.created_at,
                (SELECT COUNT(*) FROM activities a WHERE a.professor_id = u.id) AS activities_count
            FROM users u
            WHERE u.role = 'professor'
            ORDER BY u.last_name ASC, u.first_name ASC
        `).all();
    }

    /**
     * Vraća listu studenata sa brojem aktivnih prijava (bez password_hash).
     */
    listStudents() {
        return this.db.prepare(`
            SELECT
                u.id, u.first_name, u.last_name, u.username, u.email, u.phone,
                u.status, u.study_program, u.created_at,
                (SELECT COUNT(*) FROM registrations r WHERE r.student_id = u.id AND r.status = 'registered') AS active_registrations_count
            FROM users u
            WHERE u.role = 'student'
            ORDER BY u.last_name ASC, u.first_name ASC
        `).all();
    }

    /**
     * Vraća kompletan profil korisnika (bez password_hash) sa evidencijom prijava/aktivnosti.
     */
    getUserProfile(id) {
        const user = this.findById(id);
        if (!user) {
            return null;
        }

        let registrations = [];
        let activities = [];

        if (user.role === 'student') {
            registrations = this.db.prepare(`
                SELECT
                    r.id AS registration_id,
                    r.status,
                    r.reason,
                    r.registered_at,
                    a.id AS activity_id,
                    a.title AS activity_title,
                    a.activity_date,
                    a.status AS activity_status,
                    ts.start_time,
                    ts.end_time
                FROM registrations r
                JOIN time_slots ts ON ts.id = r.slot_id
                JOIN activities a ON a.id = ts.activity_id
                WHERE r.student_id = ?
                ORDER BY a.activity_date DESC, ts.start_time ASC
            `).all(user.id);
        }

        if (user.role === 'professor') {
            activities = this.db.prepare(`
                SELECT
                    a.id,
                    a.title,
                    a.activity_date,
                    a.status,
                    COALESCE((
                        SELECT COUNT(*)
                        FROM registrations r
                        JOIN time_slots ts ON ts.id = r.slot_id
                        WHERE ts.activity_id = a.id AND r.status = 'registered'
                    ), 0) AS registered_count
                FROM activities a
                WHERE a.professor_id = ?
                ORDER BY a.activity_date DESC
            `).all(user.id);
        }

        return { user, registrations, activities };
    }

    /**
     * Korisnik menja sopstveni profil (bez mogućnosti izmene uloge ili statusa).
     */
    updateOwnProfile(userId, data) {
        const existing = this.findById(userId);
        if (!existing) {
            throw new Error('Korisnik nije pronađen.');
        }

        const firstName = String(data.firstName || '').trim();
        const lastName = String(data.lastName || '').trim();
        const email = String(data.email || '').trim().toLowerCase();
        const phone = data.phone ? String(data.phone).trim() : null;
        const studyProgram = existing.role === 'student' && data.studyProgram ? String(data.studyProgram).trim() : existing.study_program;
        const department = existing.role === 'professor' && data.department ? String(data.department).trim() : existing.department;

        if (!firstName || !lastName || !email) {
            throw new Error('Ime, prezime i email su obavezna polja.');
        }
        if (!isValidEmail(email)) {
            throw new Error('Unesite ispravnu email adresu.');
        }
        if (!isValidPhone(phone)) {
            throw new Error('Broj telefona nije u ispravnom formatu (unesite 6–15 cifara).');
        }
        if (existing.role === 'student' && !studyProgram) {
            throw new Error('Studijski program je obavezan.');
        }
        if (existing.role === 'professor' && !department) {
            throw new Error('Katedra je obavezna.');
        }

        this._ensureUniqueUsernameAndEmail(existing.username, email, existing.id);

        this.db.prepare(`
            UPDATE users
            SET first_name = ?, last_name = ?, email = ?, phone = ?,
                study_program = ?, department = ?
            WHERE id = ?
        `).run(firstName, lastName, email, phone, studyProgram, department, existing.id);

        return this.findById(existing.id);
    }
}

module.exports = UserService;
