const { getDatabase } = require('../db/database');

/**
 * Servis za pregled i označavanje sopstvenih obaveštenja korisnika.
 */
class NotificationService {
    constructor(db = getDatabase()) {
        this.db = db;
    }

    /**
     * Jedino mesto u aplikaciji koje upisuje obaveštenje u tabelu notifications.
     */
    create(userId, type, message) {
        const cleanUserId = Number(userId);
        const cleanType = String(type || '').trim();
        const cleanMessage = String(message || '').trim();

        if (!Number.isInteger(cleanUserId) || cleanUserId <= 0) {
            throw new Error('ID primaoca obaveštenja nije ispravan.');
        }
        if (!cleanType || !cleanMessage) {
            throw new Error('Tip i tekst obaveštenja su obavezni.');
        }

        const res = this.db.prepare(`
            INSERT INTO notifications (user_id, type, message, is_read)
            VALUES (?, ?, ?, 0)
        `).run(cleanUserId, cleanType, cleanMessage);

        return this.db.prepare(`
            SELECT id, user_id, type, message, is_read, created_at
            FROM notifications
            WHERE id = ?
        `).get(res.lastInsertRowid);
    }

    /**
     * Vraća sva obaveštenja koja pripadaju isključivo zadatom korisniku.
     */
    listForUser(userId) {
        return this.db.prepare(`
            SELECT id, user_id, type, message, is_read, created_at
            FROM notifications
            WHERE user_id = ?
            ORDER BY is_read ASC, id DESC
        `).all(Number(userId));
    }

    /**
     * Broji nepročitana obaveštenja korisnika.
     */
    countUnreadForUser(userId) {
        return this.db.prepare(`
            SELECT COUNT(*) AS cnt
            FROM notifications
            WHERE user_id = ? AND is_read = 0
        `).get(Number(userId)).cnt;
    }

    /**
     * Označava obaveštenje kao pročitano samo ako pripada tom korisniku (zaštita od IDOR-a).
     */
    markAsRead(notificationId, userId) {
        const res = this.db.prepare(`
            UPDATE notifications
            SET is_read = 1
            WHERE id = ? AND user_id = ?
        `).run(Number(notificationId), Number(userId));

        return res.changes > 0;
    }

    /**
     * Označava sva obaveštenja korisnika kao pročitana.
     */
    markAllAsRead(userId) {
        const res = this.db.prepare(`
            UPDATE notifications
            SET is_read = 1
            WHERE user_id = ? AND is_read = 0
        `).run(Number(userId));

        return res.changes;
    }
}

module.exports = NotificationService;
