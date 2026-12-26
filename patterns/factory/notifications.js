const Notification = require('./Notification');

/**
 * Proverava da li obavezno polje postoji i nije prazan string.
 */
function requireField(data, fieldName, label) {
    const value = data && data[fieldName] !== undefined && data[fieldName] !== null
        ? String(data[fieldName]).trim()
        : '';
    if (!value) {
        throw new Error(`Nedostaje obavezno polje za obaveštenje: ${label}.`);
    }
    return value;
}

/**
 * Formatira termin u čitljiv oblik (npr. "2028-05-15, 10:00–12:00").
 */
function formatSlot(data) {
    const date = data && data.activityDate ? String(data.activityDate).trim() : '';
    const start = data && data.startTime ? String(data.startTime).trim() : '';
    const end = data && data.endTime ? String(data.endTime).trim() : '';
    if (date && start && end) {
        return `${date}, ${start}–${end}`;
    }
    if (start && end) {
        return `${start}–${end}`;
    }
    return date;
}

/**
 * 1. Potvrda prijave za studenta (sam se prijavio ili ga je prijavio profesor).
 */
class RegistrationConfirmedNotification extends Notification {
    constructor(data) {
        const activityTitle = requireField(data, 'activityTitle', 'naziv aktivnosti');
        const slotText = formatSlot(data);
        const byProfessor = Boolean(data && data.byProfessor);
        const suffix = slotText ? ` (${slotText})` : '';
        const message = byProfessor
            ? `Prijavljeni ste od strane profesora na aktivnost "${activityTitle}"${suffix}.`
            : `Prijava na aktivnost "${activityTitle}"${suffix} je potvrđena.`;

        super('registration', 'Potvrda prijave', message);
    }
}

/**
 * 2. Potvrda otkazivanja prijave za studenta.
 */
class RegistrationCancelledNotification extends Notification {
    constructor(data) {
        const activityTitle = requireField(data, 'activityTitle', 'naziv aktivnosti');
        const slotText = formatSlot(data);
        const reason = data && data.reason ? String(data.reason).trim() : '';
        const suffix = slotText ? ` (${slotText})` : '';
        const reasonText = reason ? ` Razlog: ${reason}` : '';
        const message = `Otkazali ste prijavu na aktivnost "${activityTitle}"${suffix}.${reasonText}`;

        super('cancellation', 'Prijava otkazana', message);
    }
}

/**
 * 3. Obaveštenje studentu da ga je profesor uklonio sa aktivnosti.
 */
class RemovedFromActivityNotification extends Notification {
    constructor(data) {
        const activityTitle = requireField(data, 'activityTitle', 'naziv aktivnosti');
        const reason = requireField(data, 'reason', 'razlog uklanjanja');
        const slotText = formatSlot(data);
        const suffix = slotText ? ` (${slotText})` : '';
        const message = `Uklonjeni ste sa aktivnosti "${activityTitle}"${suffix}. Razlog: ${reason}`;

        super('removed', 'Uklanjanje sa aktivnosti', message);
    }
}

/**
 * 4. Obaveštenje studentima i odgovornom profesoru da je aktivnost otkazana.
 */
class ActivityCancelledNotification extends Notification {
    constructor(data) {
        const activityTitle = requireField(data, 'activityTitle', 'naziv aktivnosti');
        const reason = requireField(data, 'reason', 'razlog otkazivanja');
        const isProfessor = data && data.recipientRole === 'professor';
        const message = isProfessor
            ? `Vaša dodeljena aktivnost "${activityTitle}" je otkazana. Razlog: ${reason}`
            : `Aktivnost "${activityTitle}" je otkazana. Razlog: ${reason}`;

        super('activity_cancelled', 'Aktivnost otkazana', message);
    }
}

/**
 * 5. Obaveštenje o promeni datuma ili termina aktivnosti.
 */
class ActivityRescheduledNotification extends Notification {
    constructor(data) {
        const activityTitle = requireField(data, 'activityTitle', 'naziv aktivnosti');
        const oldSchedule = requireField(data, 'oldSchedule', 'stari termin');
        const newSchedule = requireField(data, 'newSchedule', 'novi termin');
        const isProfessor = data && data.recipientRole === 'professor';
        const message = isProfessor
            ? `Promenjen je termin vaše aktivnosti "${activityTitle}". Stari termin: ${oldSchedule}. Novi termin: ${newSchedule}.`
            : `Promenjen je termin aktivnosti "${activityTitle}". Stari termin: ${oldSchedule}. Novi termin: ${newSchedule}.`;

        super('activity_rescheduled', 'Promena termina aktivnosti', message);
    }
}

/**
 * 6. Obaveštenje odgovornom profesoru kada se student prijavi ili otkaže prijavu.
 */
class NewRegistrationForProfessorNotification extends Notification {
    constructor(data) {
        const activityTitle = requireField(data, 'activityTitle', 'naziv aktivnosti');
        const studentName = requireField(data, 'studentName', 'ime studenta');
        const action = requireField(data, 'action', 'vrsta događaja');
        const slotText = formatSlot(data);
        const suffix = slotText ? ` (${slotText})` : '';
        const reason = data && data.reason ? String(data.reason).trim() : '';

        let message;
        if (action === 'cancelled') {
            const reasonText = reason ? ` Razlog: ${reason}` : '';
            message = `Student ${studentName} je otkazao prijavu na aktivnost "${activityTitle}"${suffix}.${reasonText}`;
        } else {
            message = `Student ${studentName} se prijavio na aktivnost "${activityTitle}"${suffix}.`;
        }

        super('professor_registration_update', 'Promena prijava studenata', message);
    }
}

/**
 * 7. Obaveštenje sa linkom za reset zaboravljene lozinke (simulacija mejla).
 */
class PasswordResetNotification extends Notification {
    constructor(data) {
        const resetLink = requireField(data, 'resetLink', 'link za reset lozinke');
        super('password_reset', 'Reset lozinke', `Uputstvo za reset lozinke: ${resetLink}`);
    }
}

module.exports = {
    RegistrationConfirmedNotification,
    RegistrationCancelledNotification,
    RemovedFromActivityNotification,
    ActivityCancelledNotification,
    ActivityRescheduledNotification,
    NewRegistrationForProfessorNotification,
    PasswordResetNotification
};
