const { getDatabase } = require('../db/database');
const { cleanText } = require('../utils/validation');

function createServiceError(message, statusCode = 400) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}

/**
 * Servis za povratne informacije i potvrdu učešća posle završene aktivnosti.
 */
class FeedbackService {
    constructor(db = getDatabase()) {
        this.db = db;
    }

    /**
     * Student unosi ili ažurira povratnu informaciju za svoju završenu prijavu.
     * Jedan unos po prijavi (ponovni unos menja postojeći dok ga niko nije proverio).
     */
    submitStudentFeedback(registrationId, studentId, { comment, confirmed }) {
        const cleanComment = cleanText(comment);
        const confirmedVal = confirmed === 'da' || confirmed === 'on' || confirmed === 'true' ? 'da' : 'ne';

        if (cleanComment.length > 1000) {
            throw createServiceError('Komentar može imati najviše 1000 karaktera.', 400);
        }

        const reg = this.db.prepare(`
            SELECT
                r.id,
                r.student_id,
                r.status AS registration_status,
                a.status AS activity_status
            FROM registrations r
            JOIN time_slots ts ON ts.id = r.slot_id
            JOIN activities a ON a.id = ts.activity_id
            WHERE r.id = ?
        `).get(Number(registrationId));

        if (!reg) {
            throw createServiceError('Prijava nije pronađena.', 404);
        }
        if (Number(reg.student_id) !== Number(studentId)) {
            throw createServiceError('Možete ostaviti povratnu informaciju samo za svoju prijavu.', 403);
        }
        if (reg.registration_status !== 'registered') {
            throw createServiceError('Povratna informacija je moguća samo za aktivno učešće.', 400);
        }
        if (reg.activity_status !== 'completed') {
            throw createServiceError('Povratna informacija je moguća tek nakon završetka aktivnosti.', 400);
        }

        const existing = this.db
            .prepare('SELECT id, checked_by FROM participation_feedback WHERE registration_id = ?')
            .get(reg.id);

        if (existing && existing.checked_by !== null) {
            throw createServiceError('Povratna informacija je već proverena i ne može se menjati.', 400);
        }

        if (existing) {
            this.db.prepare(`
                UPDATE participation_feedback
                SET comment = ?, confirmed = ?
                WHERE id = ?
            `).run(cleanComment || null, confirmedVal, existing.id);
        } else {
            this.db.prepare(`
                INSERT INTO participation_feedback (registration_id, comment, confirmed, checked_by)
                VALUES (?, ?, ?, NULL)
            `).run(reg.id, cleanComment || null, confirmedVal);
        }

        return this.db
            .prepare('SELECT id, registration_id, comment, confirmed, checked_by FROM participation_feedback WHERE registration_id = ?')
            .get(reg.id);
    }

    /**
     * Profesor ili administrator označava povratnu informaciju kao proverenu.
     * Profesor sme da proveri samo prijave na SVOJIM aktivnostima.
     */
    verifyFeedback(feedbackId, actor) {
        const row = this.db.prepare(`
            SELECT pf.id, pf.registration_id, a.professor_id
            FROM participation_feedback pf
            JOIN registrations r ON r.id = pf.registration_id
            JOIN time_slots ts ON ts.id = r.slot_id
            JOIN activities a ON a.id = ts.activity_id
            WHERE pf.id = ?
        `).get(Number(feedbackId));

        if (!row) {
            throw createServiceError('Povratna informacija nije pronađena.', 404);
        }

        if (actor.role === 'student') {
            throw createServiceError('Student ne može da proverava povratne informacije.', 403);
        }
        if (actor.role === 'professor' && Number(row.professor_id) !== Number(actor.id)) {
            throw createServiceError('Možete proveravati učešće samo na svojim aktivnostima.', 403);
        }

        this.db.prepare('UPDATE participation_feedback SET checked_by = ? WHERE id = ?')
            .run(actor.id, row.id);

        return this.db
            .prepare('SELECT id, registration_id, comment, confirmed, checked_by FROM participation_feedback WHERE id = ?')
            .get(row.id);
    }
}

module.exports = FeedbackService;
