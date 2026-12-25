const { getDatabase } = require('../db/database');
const { cleanText } = require('../utils/validation');

function createServiceError(message, statusCode = 400) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}

/**
 * Zajednički servis za razmenu poruka između korisnika sistema.
 * Student može da piše samo administratoru ili profesoru.
 */
class MessageService {
    constructor(db = getDatabase()) {
        this.db = db;
    }

    /**
     * Vraća dozvoljene primaoce poruka za datog pošiljaoca.
     */
    listAllowedRecipients(sender) {
        if (!sender) {
            return [];
        }

        if (sender.role === 'student') {
            return this.db.prepare(`
                SELECT id, first_name, last_name, username, role, department
                FROM users
                WHERE id != ? AND status = 'active' AND role IN ('admin', 'professor')
                ORDER BY role ASC, last_name ASC, first_name ASC
            `).all(sender.id);
        }

        return this.db.prepare(`
            SELECT id, first_name, last_name, username, role, department, study_program
            FROM users
            WHERE id != ? AND status = 'active'
            ORDER BY role ASC, last_name ASC, first_name ASC
        `).all(sender.id);
    }

    /**
     * Šalje poruku uz proveru dozvoljenog primaoca i dužine polja.
     */
    sendMessage(sender, { recipientId, subject, body }) {
        const cleanSubject = cleanText(subject);
        const cleanBody = cleanText(body);
        const targetId = Number(recipientId);

        if (!Number.isInteger(targetId) || targetId <= 0) {
            throw createServiceError('Izaberite ispravnog primaoca poruke.', 400);
        }
        if (targetId === Number(sender.id)) {
            throw createServiceError('Ne možete poslati poruku samom sebi.', 400);
        }
        if (!cleanSubject || cleanSubject.length > 150) {
            throw createServiceError('Naslov poruke je obavezan (najviše 150 karaktera).', 400);
        }
        if (!cleanBody || cleanBody.length > 2000) {
            throw createServiceError('Tekst poruke je obavezan (najviše 2000 karaktera).', 400);
        }

        const recipient = this.db
            .prepare('SELECT id, role, status FROM users WHERE id = ?')
            .get(targetId);

        if (!recipient || recipient.status !== 'active') {
            throw createServiceError('Izabrani primalac ne postoji ili nije aktivan.', 404);
        }

        // Student sme da šalje poruke samo administratoru ili profesoru
        if (sender.role === 'student' && !['admin', 'professor'].includes(recipient.role)) {
            throw createServiceError('Student može slati poruke samo administratoru ili profesoru.', 403);
        }

        const res = this.db.prepare(`
            INSERT INTO messages (sender_id, recipient_id, subject, body)
            VALUES (?, ?, ?, ?)
        `).run(sender.id, recipient.id, cleanSubject, cleanBody);

        return this.getMessageByIdForUser(res.lastInsertRowid, sender.id);
    }

    /**
     * Vraća primljene poruke korisnika.
     */
    listInbox(userId) {
        return this.db.prepare(`
            SELECT
                m.id, m.sender_id, m.recipient_id, m.subject, m.body, m.created_at,
                CASE
                    WHEN s.id IS NOT NULL THEN s.first_name || ' ' || s.last_name
                    ELSE 'Obrisan korisnik'
                END AS sender_name,
                s.role AS sender_role
            FROM messages m
            LEFT JOIN users s ON s.id = m.sender_id
            WHERE m.recipient_id = ?
            ORDER BY m.id DESC
        `).all(Number(userId));
    }

    /**
     * Vraća poslate poruke korisnika.
     */
    listSent(userId) {
        return this.db.prepare(`
            SELECT
                m.id, m.sender_id, m.recipient_id, m.subject, m.body, m.created_at,
                CASE
                    WHEN r.id IS NOT NULL THEN r.first_name || ' ' || r.last_name
                    ELSE 'Obrisan korisnik'
                END AS recipient_name,
                r.role AS recipient_role
            FROM messages m
            LEFT JOIN users r ON r.id = m.recipient_id
            WHERE m.sender_id = ?
            ORDER BY m.id DESC
        `).all(Number(userId));
    }

    /**
     * Vraća poruku samo ako je korisnik pošiljalac ili primalac (IDOR zaštita).
     */
    getMessageByIdForUser(messageId, userId) {
        const msg = this.db.prepare(`
            SELECT
                m.id, m.sender_id, m.recipient_id, m.subject, m.body, m.created_at,
                CASE
                    WHEN s.id IS NOT NULL THEN s.first_name || ' ' || s.last_name
                    ELSE 'Obrisan korisnik'
                END AS sender_name,
                s.role AS sender_role,
                CASE
                    WHEN r.id IS NOT NULL THEN r.first_name || ' ' || r.last_name
                    ELSE 'Obrisan korisnik'
                END AS recipient_name,
                r.role AS recipient_role
            FROM messages m
            LEFT JOIN users s ON s.id = m.sender_id
            LEFT JOIN users r ON r.id = m.recipient_id
            WHERE m.id = ?
        `).get(Number(messageId));

        if (!msg) {
            return null;
        }

        if (Number(msg.sender_id) !== Number(userId) && Number(msg.recipient_id) !== Number(userId)) {
            throw createServiceError('Nemate dozvolu da vidite ovu poruku.', 403);
        }

        return msg;
    }
}

module.exports = MessageService;
