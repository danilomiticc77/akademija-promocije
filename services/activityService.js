const { getDatabase } = require('../db/database');
const { eventBus: defaultEventBus } = require('../patterns/observer/eventBus');
const EVENTS = require('../patterns/observer/events');
const {
    cleanText,
    isPositiveInt,
    isNonNegativeNumber,
    isValidDateString,
    isDateNotInPast,
    getTodayDateString,
    isValidTimeString
} = require('../utils/validation');

const ALLOWED_STATUSES = ['planned', 'completed', 'cancelled'];

/**
 * Servis za upravljanje promotivnim aktivnostima Akademije.
 * Svi SQL upiti su statični i parametrizovani (bez spajanja SQL teksta).
 */
class ActivityService {
    constructor(db = getDatabase(), eventBus = defaultEventBus) {
        this.db = db;
        this.eventBus = eventBus;
    }

    /**
     * Vraća jedinstvene ID-jeve studenata koji imaju aktivnu prijavu na aktivnosti.
     */
    _getRegisteredStudentIdsForActivity(activityId) {
        return this.db.prepare(`
            SELECT DISTINCT r.student_id
            FROM registrations r
            JOIN time_slots ts ON ts.id = r.slot_id
            WHERE ts.activity_id = ? AND r.status = 'registered'
        `).all(Number(activityId)).map((row) => row.student_id);
    }

    /**
     * Vraća listu aktivnosti uz filter po statusu i pretragu po nazivu, sortiranu po datumu.
     */
    listActivities(filters = {}) {
        const status = filters.status && ALLOWED_STATUSES.includes(filters.status) ? filters.status : '';
        const search = cleanText(filters.search);
        const searchPattern = `%${search}%`;

        return this.db.prepare(`
            SELECT
                a.id,
                a.title,
                a.description,
                a.activity_date,
                a.duration_minutes,
                a.location_id,
                a.planned_cost,
                a.status,
                a.result_notes,
                a.professor_id,
                a.created_by,
                a.created_at,
                l.name AS location_name,
                l.city AS location_city,
                CASE
                    WHEN u.id IS NOT NULL THEN u.first_name || ' ' || u.last_name
                    ELSE NULL
                END AS professor_name,
                COALESCE((
                    SELECT COUNT(*)
                    FROM registrations r
                    JOIN time_slots ts ON ts.id = r.slot_id
                    WHERE ts.activity_id = a.id AND r.status = 'registered'
                ), 0) AS active_registrations_count,
                COALESCE((
                    SELECT SUM(ts.capacity)
                    FROM time_slots ts
                    WHERE ts.activity_id = a.id
                ), 0) AS total_capacity,
                COALESCE((
                    SELECT SUM(e.amount)
                    FROM expenses e
                    WHERE e.activity_id = a.id
                ), 0) AS actual_cost
            FROM activities a
            LEFT JOIN locations l ON l.id = a.location_id
            LEFT JOIN users u ON u.id = a.professor_id
            WHERE (@status = '' OR a.status = @status)
              AND (@search = '' OR a.title LIKE @searchPattern)
            ORDER BY a.activity_date ASC, a.id ASC
        `).all({ status, search, searchPattern });
    }

    /**
     * Pronalazi jednu aktivnost po ID-u sa nazivom lokacije i profesora.
     */
    findById(id) {
        return this.db.prepare(`
            SELECT
                a.id,
                a.title,
                a.description,
                a.activity_date,
                a.duration_minutes,
                a.location_id,
                a.planned_cost,
                a.status,
                a.result_notes,
                a.professor_id,
                a.created_by,
                a.created_at,
                l.name AS location_name,
                l.address AS location_address,
                l.city AS location_city,
                CASE
                    WHEN u.id IS NOT NULL THEN u.first_name || ' ' || u.last_name
                    ELSE NULL
                END AS professor_name
            FROM activities a
            LEFT JOIN locations l ON l.id = a.location_id
            LEFT JOIN users u ON u.id = a.professor_id
            WHERE a.id = ?
        `).get(Number(id)) || null;
    }

    /**
     * Vraća listu aktivnih profesora za izbor odgovornog profesora na aktivnosti.
     */
    listActiveProfessors() {
        return this.db.prepare(`
            SELECT id, first_name, last_name, department
            FROM users
            WHERE role = 'professor' AND status = 'active'
            ORDER BY last_name ASC, first_name ASC
        `).all();
    }

    /**
     * Broji termine i prijave vezane za aktivnost (za ekran potvrde brisanja).
     */
    getDeleteSummary(activityId) {
        const id = Number(activityId);
        const slotsCount = this.db
            .prepare('SELECT COUNT(*) AS cnt FROM time_slots WHERE activity_id = ?')
            .get(id).cnt;
        const registrationsCount = this.db.prepare(`
            SELECT COUNT(*) AS cnt
            FROM registrations r
            JOIN time_slots ts ON ts.id = r.slot_id
            WHERE ts.activity_id = ?
        `).get(id).cnt;
        const activeRegistrationsCount = this.db.prepare(`
            SELECT COUNT(*) AS cnt
            FROM registrations r
            JOIN time_slots ts ON ts.id = r.slot_id
            WHERE ts.activity_id = ? AND r.status = 'registered'
        `).get(id).cnt;

        return { slotsCount, registrationsCount, activeRegistrationsCount };
    }

    /**
     * Validira polja aktivnosti pre upisa ili izmene.
     */
    _validateActivityData(data, { requireFutureDate = false } = {}) {
        const title = cleanText(data.title);
        const description = cleanText(data.description) || null;
        const activityDate = cleanText(data.activityDate);
        const durationRaw = data.durationMinutes;
        const costRaw = data.plannedCost === '' || data.plannedCost === undefined ? '0' : data.plannedCost;
        const locationId = data.locationId ? Number(data.locationId) : null;
        const professorId = data.professorId ? Number(data.professorId) : null;

        if (!title) {
            throw new Error('Naziv aktivnosti je obavezan.');
        }
        if (title.length > 150) {
            throw new Error('Naziv aktivnosti ne sme biti duži od 150 karaktera.');
        }
        if (!isValidDateString(activityDate)) {
            throw new Error('Unesite ispravan datum aktivnosti (GGGG-MM-DD).');
        }
        if (requireFutureDate && !isDateNotInPast(activityDate)) {
            throw new Error('Datum nove planirane aktivnosti ne može biti u prošlosti.');
        }
        if (!isPositiveInt(durationRaw)) {
            throw new Error('Trajanje aktivnosti mora biti ceo pozitivan broj (u minutima).');
        }
        if (!isNonNegativeNumber(costRaw)) {
            throw new Error('Predviđeni trošak ne može biti negativan broj.');
        }

        if (locationId !== null) {
            if (!isPositiveInt(locationId)) {
                throw new Error('Izabrana lokacija nije ispravna.');
            }
            const loc = this.db.prepare('SELECT id FROM locations WHERE id = ?').get(locationId);
            if (!loc) {
                throw new Error('Izabrana lokacija ne postoji.');
            }
        }

        if (professorId !== null) {
            if (!isPositiveInt(professorId)) {
                throw new Error('Izabrani profesor nije ispravan.');
            }
            const prof = this.db
                .prepare("SELECT id FROM users WHERE id = ? AND role = 'professor' AND status = 'active'")
                .get(professorId);
            if (!prof) {
                throw new Error('Izabrani profesor ne postoji ili nije aktivan.');
            }
        }

        return {
            title,
            description,
            activityDate,
            durationMinutes: Number(durationRaw),
            locationId,
            plannedCost: Number(costRaw),
            professorId
        };
    }

    /**
     * Kreira novu planiranu promotivnu aktivnost.
     */
    createActivity(data, createdByAdminId = null) {
        const clean = this._validateActivityData(data, { requireFutureDate: true });

        const result = this.db.prepare(`
            INSERT INTO activities (
                title, description, activity_date, duration_minutes,
                location_id, planned_cost, status, professor_id, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, 'planned', ?, ?)
        `).run(
            clean.title,
            clean.description,
            clean.activityDate,
            clean.durationMinutes,
            clean.locationId,
            clean.plannedCost,
            clean.professorId,
            createdByAdminId ? Number(createdByAdminId) : null
        );

        return this.findById(result.lastInsertRowid);
    }

    /**
     * Menja postojeću aktivnost (osnovni podaci, datum, trajanje, lokacija, trošak, profesor).
     */
    updateActivity(id, data) {
        const existing = this.findById(id);
        if (!existing) {
            throw new Error('Aktivnost nije pronađena.');
        }

        const clean = this._validateActivityData(data, { requireFutureDate: false });

        const dateChanged = existing.activity_date !== clean.activityDate;

        this.db.prepare(`
            UPDATE activities
            SET title = ?, description = ?, activity_date = ?, duration_minutes = ?,
                location_id = ?, planned_cost = ?, professor_id = ?
            WHERE id = ?
        `).run(
            clean.title,
            clean.description,
            clean.activityDate,
            clean.durationMinutes,
            clean.locationId,
            clean.plannedCost,
            clean.professorId,
            existing.id
        );

        const updated = this.findById(existing.id);

        // Događaj se objavljuje samo ako je datum zaista promenjen
        if (dateChanged && this.eventBus) {
            const studentIds = this._getRegisteredStudentIdsForActivity(existing.id);
            this.eventBus.emit(EVENTS.ACTIVITY_RESCHEDULED, {
                activityId: updated.id,
                activityTitle: updated.title,
                oldSchedule: existing.activity_date,
                newSchedule: updated.activity_date,
                studentIds,
                professorId: updated.professor_id,
                actorId: data.actorId ? Number(data.actorId) : null
            });
        }

        return updated;
    }

    /**
     * Otkazuje aktivnost uz obavezan razlog i objavljuje događaj nakon commit-a.
     */
    cancelActivity(id, reason, actorId = null) {
        const existing = this.findById(id);
        if (!existing) {
            throw new Error('Aktivnost nije pronađena.');
        }
        if (existing.status === 'completed') {
            throw new Error('Završenu aktivnost nije moguće otkazati.');
        }
        if (existing.status === 'cancelled') {
            throw new Error('Aktivnost je već otkazana.');
        }

        const cleanReason = cleanText(reason);
        if (!cleanReason) {
            throw new Error('Razlog otkazivanja je obavezan.');
        }

        let studentIds = [];

        const runCancel = this.db.transaction(() => {
            this.db.prepare("UPDATE activities SET status = 'cancelled' WHERE id = ?")
                .run(existing.id);

            // Prikupljamo jedinstvene studente sa aktivnom prijavom pre objave događaja
            studentIds = this._getRegisteredStudentIdsForActivity(existing.id);
        });

        runCancel();

        if (this.eventBus) {
            this.eventBus.emit(EVENTS.ACTIVITY_CANCELLED, {
                activityId: existing.id,
                activityTitle: existing.title,
                reason: cleanReason,
                studentIds,
                professorId: existing.professor_id,
                actorId: actorId !== null ? Number(actorId) : null
            });
        }

        return {
            activity: this.findById(existing.id),
            notifiedCount: studentIds.length
        };
    }

    /**
     * Briše samo planiranu ili otkazanu aktivnost (završene se čuvaju radi evidencije).
     * Brisanjem aktivnosti automatski se brišu i njeni termini i prijave.
     */
    deleteActivity(id) {
        const existing = this.findById(id);
        if (!existing) {
            throw new Error('Aktivnost nije pronađena.');
        }
        if (existing.status === 'completed') {
            throw new Error('Završenu aktivnost nije moguće obrisati jer se čuva evidencija realizacije.');
        }

        this.db.prepare('DELETE FROM activities WHERE id = ?').run(existing.id);
        return { deleted: true, id: existing.id };
    }

    // --- TERMINI (time_slots) I KAPACITETI ---

    /**
     * Vraća sve termine za datu aktivnost sa dinamički izračunatim slobodnim mestima.
     */
    listSlotsForActivity(activityId) {
        return this.db.prepare(`
            SELECT
                ts.id,
                ts.activity_id,
                ts.start_time,
                ts.end_time,
                ts.capacity,
                COUNT(CASE WHEN r.status = 'registered' THEN 1 END) AS active_registrations_count,
                COUNT(r.id) AS total_registrations_count,
                ts.capacity - COUNT(CASE WHEN r.status = 'registered' THEN 1 END) AS available_spots
            FROM time_slots ts
            LEFT JOIN registrations r ON r.slot_id = ts.id
            WHERE ts.activity_id = ?
            GROUP BY ts.id
            ORDER BY ts.start_time ASC, ts.id ASC
        `).all(Number(activityId));
    }

    /**
     * Pronalazi jedan termin (po slotId i activityId) sa brojem aktivnih i ukupnih prijava.
     */
    findSlotById(slotId, activityId = null) {
        const row = this.db.prepare(`
            SELECT
                ts.id,
                ts.activity_id,
                ts.start_time,
                ts.end_time,
                ts.capacity,
                COUNT(CASE WHEN r.status = 'registered' THEN 1 END) AS active_registrations_count,
                COUNT(r.id) AS total_registrations_count,
                ts.capacity - COUNT(CASE WHEN r.status = 'registered' THEN 1 END) AS available_spots
            FROM time_slots ts
            LEFT JOIN registrations r ON r.slot_id = ts.id
            WHERE ts.id = ?
              AND (? IS NULL OR ts.activity_id = ?)
            GROUP BY ts.id
        `).get(Number(slotId), activityId === null ? null : Number(activityId), activityId === null ? null : Number(activityId));

        return row || null;
    }

    /**
     * Validira polja termina (početno/završno vreme i kapacitet).
     */
    _validateSlotData(data) {
        const startTime = cleanText(data.startTime);
        const endTime = cleanText(data.endTime);
        const capacityRaw = data.capacity;

        if (!isValidTimeString(startTime) || !isValidTimeString(endTime)) {
            throw new Error('Unesite ispravno vreme početka i kraja (format HH:MM).');
        }
        if (startTime >= endTime) {
            throw new Error('Vreme početka mora biti pre vremena kraja termina.');
        }
        if (!isPositiveInt(capacityRaw)) {
            throw new Error('Kapacitet mora biti ceo broj veći od 0.');
        }

        return {
            startTime,
            endTime,
            capacity: Number(capacityRaw)
        };
    }

    /**
     * Dodaje novi termin aktivnosti.
     */
    createSlot(activityId, data) {
        const activity = this.findById(activityId);
        if (!activity) {
            throw new Error('Aktivnost nije pronađena.');
        }
        if (activity.status === 'completed') {
            throw new Error('Nije moguće dodavati termine na završenu aktivnost.');
        }

        const clean = this._validateSlotData(data);
        const result = this.db.prepare(`
            INSERT INTO time_slots (activity_id, start_time, end_time, capacity)
            VALUES (?, ?, ?, ?)
        `).run(activity.id, clean.startTime, clean.endTime, clean.capacity);

        return this.findSlotById(result.lastInsertRowid, activity.id);
    }

    /**
     * Menja termin i sprečava smanjenje kapaciteta ispod broja aktivno prijavljenih studenata.
     */
    updateSlot(activityId, slotId, data) {
        const slot = this.findSlotById(slotId, activityId);
        if (!slot) {
            throw new Error('Termin nije pronađen.');
        }

        const clean = this._validateSlotData(data);
        if (clean.capacity < slot.active_registrations_count) {
            throw new Error(
                `Kapacitet ne može biti manji od broja već prijavljenih studenata (${slot.active_registrations_count}).`
            );
        }

        const timeChanged = slot.start_time !== clean.startTime || slot.end_time !== clean.endTime;

        this.db.prepare(`
            UPDATE time_slots
            SET start_time = ?, end_time = ?, capacity = ?
            WHERE id = ? AND activity_id = ?
        `).run(clean.startTime, clean.endTime, clean.capacity, slot.id, Number(activityId));

        const updatedSlot = this.findSlotById(slot.id, activityId);

        if (timeChanged && this.eventBus) {
            const activity = this.findById(activityId);
            const studentIds = this.db.prepare(`
                SELECT DISTINCT student_id
                FROM registrations
                WHERE slot_id = ? AND status = 'registered'
            `).all(slot.id).map((row) => row.student_id);

            if (activity) {
                this.eventBus.emit(EVENTS.ACTIVITY_RESCHEDULED, {
                    activityId: activity.id,
                    activityTitle: activity.title,
                    oldSchedule: `${activity.activity_date}, ${slot.start_time}–${slot.end_time}`,
                    newSchedule: `${activity.activity_date}, ${updatedSlot.start_time}–${updatedSlot.end_time}`,
                    studentIds,
                    professorId: activity.professor_id,
                    actorId: data.actorId ? Number(data.actorId) : null
                });
            }
        }

        return updatedSlot;
    }

    /**
     * Briše termin (zajedno sa svim njegovim prijavama).
     */
    deleteSlot(activityId, slotId) {
        const slot = this.findSlotById(slotId, activityId);
        if (!slot) {
            throw new Error('Termin nije pronađen.');
        }

        this.db.prepare('DELETE FROM time_slots WHERE id = ? AND activity_id = ?')
            .run(slot.id, Number(activityId));
        return { deleted: true, id: slot.id, removedRegistrations: slot.total_registrations_count };
    }

    // --- UČESNICI, ZAVRŠETAK AKTIVNOSTI I STVARNI TROŠKOVI ---

    /**
     * Vraća sve prijave/učesnike za aktivnost po terminima, uključujući potvrdu učešća ako postoji.
     */
    listParticipantsByActivity(activityId) {
        return this.db.prepare(`
            SELECT
                r.id AS registration_id,
                r.slot_id,
                r.status AS registration_status,
                r.reason,
                r.registered_at,
                u.id AS student_id,
                u.first_name || ' ' || u.last_name AS student_name,
                u.username AS student_username,
                u.study_program,
                ts.start_time,
                ts.end_time,
                pf.confirmed AS feedback_confirmed,
                pf.comment AS feedback_comment
            FROM registrations r
            JOIN time_slots ts ON ts.id = r.slot_id
            JOIN users u ON u.id = r.student_id
            LEFT JOIN participation_feedback pf ON pf.registration_id = r.id
            WHERE ts.activity_id = ?
            ORDER BY ts.start_time ASC, u.last_name ASC, u.first_name ASC
        `).all(Number(activityId));
    }

    /**
     * Vraća sve stvarne troškove za aktivnost i njihov zbir.
     */
    listExpensesForActivity(activityId) {
        const items = this.db.prepare(`
            SELECT id, activity_id, description, amount
            FROM expenses
            WHERE activity_id = ?
            ORDER BY id ASC
        `).all(Number(activityId));

        const totalActualCost = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
        return { items, totalActualCost };
    }

    /**
     * Dodaje stavku stvarnog troška za aktivnost.
     */
    addExpense(activityId, data) {
        const activity = this.findById(activityId);
        if (!activity) {
            throw new Error('Aktivnost nije pronađena.');
        }

        const description = cleanText(data.description);
        const amountRaw = data.amount;

        if (!description) {
            throw new Error('Opis troška je obavezan.');
        }
        if (!isNonNegativeNumber(amountRaw)) {
            throw new Error('Iznos troška mora biti nenegativan broj.');
        }

        const result = this.db.prepare(`
            INSERT INTO expenses (activity_id, description, amount)
            VALUES (?, ?, ?)
        `).run(activity.id, description, Number(amountRaw));

        return this.db
            .prepare('SELECT id, activity_id, description, amount FROM expenses WHERE id = ?')
            .get(result.lastInsertRowid);
    }

    /**
     * Briše stavku stvarnog troška aktivnosti.
     */
    deleteExpense(activityId, expenseId) {
        const result = this.db
            .prepare('DELETE FROM expenses WHERE id = ? AND activity_id = ?')
            .run(Number(expenseId), Number(activityId));
        if (result.changes === 0) {
            throw new Error('Stavka troška nije pronađena.');
        }
        return { deleted: true, id: Number(expenseId) };
    }

    /**
     * Označava planiranu aktivnost kao završenu (samo ako je njen datum prošao)
     * i čuva napomenu o rezultatima realizacije.
     */
    completeActivity(id, resultNotes) {
        const existing = this.findById(id);
        if (!existing) {
            throw new Error('Aktivnost nije pronađena.');
        }
        if (existing.status === 'completed') {
            throw new Error('Aktivnost je već označena kao završena.');
        }
        if (existing.status === 'cancelled') {
            throw new Error('Otkazanu aktivnost nije moguće označiti kao završenu.');
        }
        if (existing.activity_date >= getTodayDateString()) {
            throw new Error('Aktivnost se može označiti kao završena tek nakon što datum održavanja prođe.');
        }

        const notes = cleanText(resultNotes) || null;
        this.db.prepare(`
            UPDATE activities
            SET status = 'completed', result_notes = ?
            WHERE id = ?
        `).run(notes, existing.id);

        return this.findById(existing.id);
    }

    // --- PROFESORSKI PREGLEDI I STATISTIKA REALIZACIJE ---

    /**
     * Lista svih planiranih aktivnosti za profesora sa terminima (dostupna/popunjena)
     * i oznakom da li je profesor zadužen za aktivnost.
     */
    listPlannedActivitiesForProfessor(professorId) {
        const activities = this.db.prepare(`
            SELECT
                a.id, a.title, a.activity_date, a.duration_minutes, a.professor_id,
                l.name AS location_name, l.city AS location_city,
                CASE WHEN u.id IS NOT NULL THEN u.first_name || ' ' || u.last_name ELSE 'Nije dodeljen' END AS professor_name
            FROM activities a
            LEFT JOIN locations l ON l.id = a.location_id
            LEFT JOIN users u ON u.id = a.professor_id
            WHERE a.status = 'planned'
            ORDER BY a.activity_date ASC, a.id ASC
        `).all();

        return activities.map((act) => {
            const slots = this.listSlotsForActivity(act.id);
            const totalFree = slots.reduce((sum, s) => sum + Math.max(0, s.available_spots), 0);
            return {
                ...act,
                isMine: Number(act.professor_id) === Number(professorId),
                slots,
                totalFree
            };
        });
    }

    /**
     * Lista profesorovih aktivnosti sa osnovnom statistikom realizacije i ukupnim zbirom.
     */
    listProfessorActivitiesWithStats(professorId) {
        const rows = this.db.prepare(`
            SELECT
                a.id,
                a.title,
                a.activity_date,
                a.status,
                (SELECT COUNT(*) FROM time_slots ts WHERE ts.activity_id = a.id) AS slots_count,
                COALESCE((SELECT SUM(ts.capacity) FROM time_slots ts WHERE ts.activity_id = a.id), 0) AS total_capacity,
                COALESCE((
                    SELECT COUNT(*) FROM registrations r
                    JOIN time_slots ts ON ts.id = r.slot_id
                    WHERE ts.activity_id = a.id AND r.status = 'registered'
                ), 0) AS registered_count,
                COALESCE((
                    SELECT COUNT(*) FROM registrations r
                    JOIN time_slots ts ON ts.id = r.slot_id
                    WHERE ts.activity_id = a.id AND r.status = 'cancelled'
                ), 0) AS cancelled_count,
                COALESCE((
                    SELECT COUNT(*) FROM registrations r
                    JOIN time_slots ts ON ts.id = r.slot_id
                    WHERE ts.activity_id = a.id AND r.status = 'removed'
                ), 0) AS removed_count
            FROM activities a
            WHERE a.professor_id = ?
            ORDER BY a.activity_date DESC, a.id DESC
        `).all(Number(professorId));

        const items = rows.map((row) => ({
            ...row,
            fillPercent: row.total_capacity > 0
                ? Math.round((row.registered_count / row.total_capacity) * 100)
                : 0
        }));

        const totals = items.reduce((acc, row) => ({
            slotsCount: acc.slotsCount + row.slots_count,
            totalCapacity: acc.totalCapacity + row.total_capacity,
            registeredCount: acc.registeredCount + row.registered_count,
            cancelledCount: acc.cancelledCount + row.cancelled_count,
            removedCount: acc.removedCount + row.removed_count
        }), { slotsCount: 0, totalCapacity: 0, registeredCount: 0, cancelledCount: 0, removedCount: 0 });

        totals.fillPercent = totals.totalCapacity > 0
            ? Math.round((totals.registeredCount / totals.totalCapacity) * 100)
            : 0;

        return { items, totals };
    }

    /**
     * Vraća učesnike aktivnosti sa ID-em povratne informacije i statusom provere.
     */
    listParticipantsWithFeedback(activityId) {
        return this.db.prepare(`
            SELECT
                r.id AS registration_id,
                r.slot_id,
                r.status AS registration_status,
                r.reason,
                r.registered_at,
                u.id AS student_id,
                u.first_name || ' ' || u.last_name AS student_name,
                u.username AS student_username,
                u.study_program,
                ts.start_time,
                ts.end_time,
                pf.id AS feedback_id,
                pf.confirmed AS feedback_confirmed,
                pf.comment AS feedback_comment,
                pf.checked_by AS feedback_checked_by
            FROM registrations r
            JOIN time_slots ts ON ts.id = r.slot_id
            JOIN users u ON u.id = r.student_id
            LEFT JOIN participation_feedback pf ON pf.registration_id = r.id
            WHERE ts.activity_id = ?
            ORDER BY ts.start_time ASC, u.last_name ASC, u.first_name ASC
        `).all(Number(activityId));
    }

    /**
     * Pretražuje aktivne studente po imenu, prezimenu ili korisničkom imenu.
     */
    searchActiveStudents(search = '') {
        const clean = cleanText(search);
        const pattern = `%${clean}%`;
        return this.db.prepare(`
            SELECT id, first_name, last_name, username, study_program
            FROM users
            WHERE role = 'student' AND status = 'active'
              AND (
                  @clean = ''
                  OR first_name LIKE @pattern
                  OR last_name LIKE @pattern
                  OR (first_name || ' ' || last_name) LIKE @pattern
                  OR username LIKE @pattern
              )
            ORDER BY last_name ASC, first_name ASC
            LIMIT 25
        `).all({ clean, pattern });
    }
}

module.exports = ActivityService;
