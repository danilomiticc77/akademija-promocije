const { getDatabase } = require('../db/database');
const { cleanText, getTodayDateString } = require('../utils/validation');
const { eventBus: defaultEventBus } = require('../patterns/observer/eventBus');
const EVENTS = require('../patterns/observer/events');

/**
 * Kreira grešku sa opcionim HTTP status kodom (npr. 403 za IDOR ili 404).
 */
function createServiceError(message, statusCode = 400) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}

/**
 * Zajednički servis za prijavu, otkazivanje i uklanjanje studenata sa termina.
 * Koriste ga i student i profesor (sva pravila su ovde, ne u rutama).
 */
class RegistrationService {
    constructor(db = getDatabase(), eventBus = defaultEventBus) {
        this.db = db;
        this.eventBus = eventBus;
    }

    /**
     * Vraća broj slobodnih mesta za zadati termin (kapacitet minus aktivne prijave).
     */
    getFreeSlots(slotId) {
        const row = this.db.prepare(`
            SELECT
                ts.capacity,
                COUNT(CASE WHEN r.status = 'registered' THEN 1 END) AS active_count
            FROM time_slots ts
            LEFT JOIN registrations r ON r.slot_id = ts.id
            WHERE ts.id = ?
            GROUP BY ts.id
        `).get(Number(slotId));

        if (!row) {
            return null;
        }
        return row.capacity - row.active_count;
    }

    /**
     * Pronalazi termin zajedno sa osnovnim podacima o pripadajućoj aktivnosti.
     */
    _getSlotWithActivity(slotId) {
        return this.db.prepare(`
            SELECT
                ts.id AS slot_id,
                ts.activity_id,
                ts.start_time,
                ts.end_time,
                ts.capacity,
                a.title AS activity_title,
                a.activity_date,
                a.status AS activity_status,
                a.professor_id
            FROM time_slots ts
            JOIN activities a ON a.id = ts.activity_id
            WHERE ts.id = ?
        `).get(Number(slotId)) || null;
    }

    /**
     * Pronalazi prijavu zajedno sa podacima o studentu, terminu i aktivnosti.
     */
    _getRegistrationWithContext(registrationId) {
        return this.db.prepare(`
            SELECT
                r.id,
                r.student_id,
                r.slot_id,
                r.status,
                r.reason,
                u.first_name || ' ' || u.last_name AS student_name,
                ts.activity_id,
                ts.start_time,
                ts.end_time,
                a.title AS activity_title,
                a.activity_date,
                a.status AS activity_status,
                a.professor_id
            FROM registrations r
            JOIN users u ON u.id = r.student_id
            JOIN time_slots ts ON ts.id = r.slot_id
            JOIN activities a ON a.id = ts.activity_id
            WHERE r.id = ?
        `).get(Number(registrationId)) || null;
    }

    /**
     * Prijavljuje studenta na termin unutar jedne SQLite transakcije.
     * Sprečava duplu prijavu, prekoračenje kapaciteta i ponovo aktivira ranije otkazan red.
     * Događaj se objavljuje tek NAKON uspešnog završetka transakcije.
     */
    register(studentId, slotId, byUserId) {
        const runRegister = this.db.transaction(() => {
            const student = this.db
                .prepare('SELECT id, first_name, last_name, role, status FROM users WHERE id = ?')
                .get(Number(studentId));

            if (!student || student.role !== 'student') {
                throw createServiceError('Student nije pronađen.', 404);
            }
            if (student.status !== 'active') {
                throw createServiceError('Prijava nije moguća jer studentski nalog nije aktivan.', 403);
            }

            const slot = this._getSlotWithActivity(slotId);
            if (!slot) {
                throw createServiceError('Termin nije pronađen.', 404);
            }

            // Ako prijavu radi drugi korisnik (profesor), proveravamo vlasništvo nad aktivnošću
            let byProfessor = false;
            if (byUserId !== undefined && Number(byUserId) !== Number(student.id)) {
                const actor = this.db.prepare('SELECT id, role FROM users WHERE id = ?').get(Number(byUserId));
                if (actor && actor.role === 'professor') {
                    if (Number(slot.professor_id) !== Number(actor.id)) {
                        throw createServiceError('Možete prijavljivati studente samo na svoje aktivnosti.', 403);
                    }
                    byProfessor = true;
                }
            }

            if (slot.activity_status !== 'planned') {
                throw createServiceError('Prijava je moguća samo na planirane aktivnosti.', 400);
            }
            if (slot.activity_date <= getTodayDateString()) {
                throw createServiceError('Prijava je moguća samo na aktivnosti čiji je datum u budućnosti.', 400);
            }

            const existing = this.db
                .prepare('SELECT id, status FROM registrations WHERE student_id = ? AND slot_id = ?')
                .get(student.id, slot.slot_id);

            if (existing && existing.status === 'registered') {
                throw createServiceError('Student je već prijavljen na ovaj termin.', 400);
            }

            const freeSlots = this.getFreeSlots(slot.slot_id);
            if (freeSlots === null || freeSlots <= 0) {
                throw createServiceError('Termin je popunjen — nema slobodnih mesta.', 400);
            }

            let registrationId;
            if (existing) {
                // Ponovna prijava posle otkazivanja ili uklanjanja: reaktiviramo postojeći red zbog UNIQUE ograničenja
                this.db.prepare(`
                    UPDATE registrations
                    SET status = 'registered', reason = NULL, registered_at = datetime('now')
                    WHERE id = ?
                `).run(existing.id);
                registrationId = existing.id;
            } else {
                const res = this.db.prepare(`
                    INSERT INTO registrations (student_id, slot_id, status)
                    VALUES (?, ?, 'registered')
                `).run(student.id, slot.slot_id);
                registrationId = res.lastInsertRowid;
            }

            return {
                result: {
                    id: registrationId,
                    studentId: student.id,
                    slotId: slot.slot_id,
                    status: 'registered',
                    freeSlotsAfter: freeSlots - 1
                },
                eventPayload: {
                    registrationId,
                    studentId: student.id,
                    studentName: `${student.first_name} ${student.last_name}`,
                    slotId: slot.slot_id,
                    activityId: slot.activity_id,
                    activityTitle: slot.activity_title,
                    activityDate: slot.activity_date,
                    startTime: slot.start_time,
                    endTime: slot.end_time,
                    professorId: slot.professor_id,
                    actorId: byUserId !== undefined ? Number(byUserId) : student.id,
                    byProfessor
                }
            };
        });

        const { result, eventPayload } = runRegister();

        // Objava događaja TEK POSLE uspešnog završetka transakcije (commit)
        if (this.eventBus) {
            this.eventBus.emit(EVENTS.REGISTRATION_CREATED, eventPayload);
        }

        return result;
    }

    /**
     * Student otkazuje sopstvenu prijavu (provera vlasništva štiti od IDOR napada).
     */
    cancel(registrationId, byUserId, reason = '') {
        const runCancel = this.db.transaction(() => {
            const reg = this._getRegistrationWithContext(registrationId);
            if (!reg) {
                throw createServiceError('Prijava nije pronađena.', 404);
            }

            // Provera vlasništva: student može da otkaže isključivo svoju prijavu
            if (Number(reg.student_id) !== Number(byUserId)) {
                throw createServiceError('Nemate dozvolu da otkažete tuđu prijavu.', 403);
            }

            if (reg.status !== 'registered') {
                throw createServiceError('Ova prijava nije aktivna.', 400);
            }
            if (reg.activity_status !== 'planned') {
                throw createServiceError('Otkazivanje je moguće samo za planirane aktivnosti.', 400);
            }
            if (reg.activity_date <= getTodayDateString()) {
                throw createServiceError('Otkazivanje nije moguće na dan ili nakon datuma održavanja aktivnosti.', 400);
            }

            const cleanReason = cleanText(reason) || null;
            this.db.prepare(`
                UPDATE registrations
                SET status = 'cancelled', reason = ?
                WHERE id = ?
            `).run(cleanReason, reg.id);

            return {
                result: {
                    id: reg.id,
                    status: 'cancelled',
                    freeSlotsAfter: this.getFreeSlots(reg.slot_id)
                },
                eventPayload: {
                    registrationId: reg.id,
                    studentId: reg.student_id,
                    studentName: reg.student_name,
                    slotId: reg.slot_id,
                    activityId: reg.activity_id,
                    activityTitle: reg.activity_title,
                    activityDate: reg.activity_date,
                    startTime: reg.start_time,
                    endTime: reg.end_time,
                    professorId: reg.professor_id,
                    actorId: Number(byUserId),
                    reason: cleanReason || ''
                }
            };
        });

        const { result, eventPayload } = runCancel();

        if (this.eventBus) {
            this.eventBus.emit(EVENTS.REGISTRATION_CANCELLED, eventPayload);
        }

        return result;
    }

    /**
     * Profesor uklanja studenta sa svoje aktivnosti (razlog je obavezan).
     */
    remove(registrationId, byUserId, reason) {
        const runRemove = this.db.transaction(() => {
            const reg = this._getRegistrationWithContext(registrationId);
            if (!reg) {
                throw createServiceError('Prijava nije pronađena.', 404);
            }

            // Provera vlasništva: profesor može da ukloni studenta samo sa svoje aktivnosti
            if (Number(reg.professor_id) !== Number(byUserId)) {
                throw createServiceError('Možete uklanjati studente samo sa svojih aktivnosti.', 403);
            }

            if (reg.status !== 'registered') {
                throw createServiceError('Ova prijava nije aktivna.', 400);
            }

            const cleanReason = cleanText(reason);
            if (!cleanReason) {
                throw createServiceError('Razlog uklanjanja studenta je obavezan.', 400);
            }

            this.db.prepare(`
                UPDATE registrations
                SET status = 'removed', reason = ?
                WHERE id = ?
            `).run(cleanReason, reg.id);

            return {
                result: {
                    id: reg.id,
                    status: 'removed',
                    freeSlotsAfter: this.getFreeSlots(reg.slot_id)
                },
                eventPayload: {
                    registrationId: reg.id,
                    studentId: reg.student_id,
                    studentName: reg.student_name,
                    slotId: reg.slot_id,
                    activityId: reg.activity_id,
                    activityTitle: reg.activity_title,
                    activityDate: reg.activity_date,
                    startTime: reg.start_time,
                    endTime: reg.end_time,
                    professorId: reg.professor_id,
                    actorId: Number(byUserId),
                    reason: cleanReason
                }
            };
        });

        const { result, eventPayload } = runRemove();

        if (this.eventBus) {
            this.eventBus.emit(EVENTS.REGISTRATION_REMOVED, eventPayload);
        }

        return result;
    }

    /**
     * Zbirni brojevi za početnu stranicu studenta.
     */
    getStudentDashboardStats(studentId) {
        const activeRegistrations = this.db.prepare(`
            SELECT COUNT(*) AS cnt
            FROM registrations
            WHERE student_id = ? AND status = 'registered'
        `).get(Number(studentId)).cnt;

        const upcomingActivities = this.db.prepare(`
            SELECT COUNT(*) AS cnt
            FROM activities
            WHERE status = 'planned' AND activity_date > ?
        `).get(getTodayDateString()).cnt;

        return { activeRegistrations, upcomingActivities };
    }

    /**
     * Zbirni brojevi za početnu stranicu profesora.
     */
    getProfessorDashboardStats(professorId) {
        const myActivities = this.db.prepare(`
            SELECT COUNT(*) AS cnt
            FROM activities
            WHERE professor_id = ?
        `).get(Number(professorId)).cnt;

        const totalRegisteredStudents = this.db.prepare(`
            SELECT COUNT(*) AS cnt
            FROM registrations r
            JOIN time_slots ts ON ts.id = r.slot_id
            JOIN activities a ON a.id = ts.activity_id
            WHERE a.professor_id = ? AND r.status = 'registered'
        `).get(Number(professorId)).cnt;

        return { myActivities, totalRegisteredStudents };
    }

    /**
     * Lista planiranih aktivnosti za studenta sa terminima, slobodnim mestima i statusom prijave.
     */
    listPlannedActivitiesForStudent(studentId, filters = {}) {
        const search = cleanText(filters.search);
        const searchPattern = `%${search}%`;
        const onlyAvailable = Boolean(filters.onlyAvailable);
        const today = getTodayDateString();

        const activities = this.db.prepare(`
            SELECT
                a.id, a.title, a.description, a.activity_date, a.duration_minutes,
                l.name AS location_name, l.city AS location_city,
                CASE
                    WHEN u.id IS NOT NULL THEN u.first_name || ' ' || u.last_name
                    ELSE 'Nije dodeljen'
                END AS professor_name
            FROM activities a
            LEFT JOIN locations l ON l.id = a.location_id
            LEFT JOIN users u ON u.id = a.professor_id
            WHERE a.status = 'planned'
              AND (@search = '' OR a.title LIKE @searchPattern)
            ORDER BY a.activity_date ASC, a.id ASC
        `).all({ search, searchPattern });

        const slotsStmt = this.db.prepare(`
            SELECT
                ts.id,
                ts.start_time,
                ts.end_time,
                ts.capacity,
                COUNT(CASE WHEN r.status = 'registered' THEN 1 END) AS active_count,
                ts.capacity - COUNT(CASE WHEN r.status = 'registered' THEN 1 END) AS free_slots,
                (
                    SELECT mr.status
                    FROM registrations mr
                    WHERE mr.slot_id = ts.id AND mr.student_id = ?
                ) AS my_status,
                (
                    SELECT mr.id
                    FROM registrations mr
                    WHERE mr.slot_id = ts.id AND mr.student_id = ?
                ) AS my_registration_id
            FROM time_slots ts
            LEFT JOIN registrations r ON r.slot_id = ts.id
            WHERE ts.activity_id = ?
            GROUP BY ts.id
            ORDER BY ts.start_time ASC, ts.id ASC
        `);

        const result = activities.map((act) => {
            const slots = slotsStmt.all(Number(studentId), Number(studentId), act.id);
            const totalFree = slots.reduce((sum, s) => sum + Math.max(0, s.free_slots), 0);
            const isRegistered = slots.some((s) => s.my_status === 'registered');
            const isUpcoming = act.activity_date > today;

            let summaryStatus = 'not_registered';
            if (isRegistered) {
                summaryStatus = 'registered';
            } else if (totalFree <= 0) {
                summaryStatus = 'full';
            }

            return { ...act, slots, totalFree, isRegistered, isUpcoming, summaryStatus };
        });

        return onlyAvailable ? result.filter((a) => a.totalFree > 0) : result;
    }

    /**
     * Detalj jedne aktivnosti za studenta sa svim terminima i njegovim prijavama.
     */
    getActivityDetailForStudent(activityId, studentId) {
        const list = this.listPlannedActivitiesForStudent(studentId, {});
        return list.find((a) => a.id === Number(activityId)) || null;
    }

    /**
     * Lista svih prijava studenta (aktivne, otkazane/uklonjene i prošle) sa povratnom informacijom.
     */
    listStudentRegistrations(studentId) {
        const today = getTodayDateString();
        const rows = this.db.prepare(`
            SELECT
                r.id,
                r.slot_id,
                r.status,
                r.reason,
                r.registered_at,
                a.id AS activity_id,
                a.title AS activity_title,
                a.activity_date,
                a.status AS activity_status,
                l.name AS location_name,
                l.city AS location_city,
                ts.start_time,
                ts.end_time,
                pf.id AS feedback_id,
                pf.comment AS feedback_comment,
                pf.confirmed AS feedback_confirmed,
                pf.checked_by AS feedback_checked_by
            FROM registrations r
            JOIN time_slots ts ON ts.id = r.slot_id
            JOIN activities a ON a.id = ts.activity_id
            LEFT JOIN locations l ON l.id = a.location_id
            LEFT JOIN participation_feedback pf ON pf.registration_id = r.id
            WHERE r.student_id = ?
            ORDER BY a.activity_date DESC, ts.start_time ASC
        `).all(Number(studentId));

        return rows.map((r) => ({
            ...r,
            canCancel: r.status === 'registered' && r.activity_status === 'planned' && r.activity_date > today,
            canFeedback: r.status === 'registered' && r.activity_status === 'completed' && r.feedback_checked_by === null
        }));
    }
}

module.exports = RegistrationService;
