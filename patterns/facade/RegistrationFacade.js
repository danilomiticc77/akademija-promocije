const { isPositiveInt } = require('../../utils/validation');

/**
 * Određuje simbolički kod greške za jednostavan rezultat koji vraća fasada.
 */
function mapErrorCode(err) {
    const status = err && err.statusCode ? err.statusCode : 400;
    const msg = (err && err.message ? err.message : '').toLowerCase();

    if (status === 404) {
        return 'NOT_FOUND';
    }
    if (msg.includes('nije aktivan')) {
        return 'INACTIVE_STUDENT';
    }
    if (status === 403) {
        return 'FORBIDDEN';
    }
    if (msg.includes('već prijavljen')) {
        return 'DUPLICATE_REGISTRATION';
    }
    if (msg.includes('popunjen')) {
        return 'SLOT_FULL';
    }
    if (msg.includes('planirane') || msg.includes('budućnosti')) {
        return 'ACTIVITY_NOT_OPEN';
    }
    if (msg.includes('razlog')) {
        return 'REASON_REQUIRED';
    }
    return 'VALIDATION_ERROR';
}

/**
 * Izvlači ID korisnika iz actor objekta ({ id, role }) ili numeričkog ID-ja.
 */
function resolveActorId(actor) {
    if (actor && typeof actor === 'object' && actor.id !== undefined) {
        return Number(actor.id);
    }
    if (actor !== undefined && actor !== null && actor !== '') {
        return Number(actor);
    }
    return null;
}

/**
 * Facade obrazac: jedinstven, jednostavan ulaz za ceo postupak prijavljivanja,
 * otkazivanja i uklanjanja studenata sa aktivnosti.
 *
 * Skriva složenost podsistema (provera uslova, transakcija u RegistrationService,
 * objava događaja kroz Observer i slanje obaveštenja kroz Factory Method) i
 * ne duplira poslovna pravila — autoritativna provera kapaciteta, duplikata i
 * vlasništva ostaje unutar transakcije u RegistrationService.
 */
class RegistrationFacade {
    constructor(registrationService) {
        this.registrationService = registrationService;
    }

    /**
     * Prijavljuje studenta na termin (tri koraka: provera ulaza, upis kroz servis
     * sa transakcijom, automatska objava događaja i obaveštenja kroz Observer).
     */
    registerStudent(studentId, slotId, actor) {
        // Korak 1: Osnovna provera ulaznih parametara (bez dupliranja pravila iz transakcije)
        const actorId = resolveActorId(actor);
        if (!isPositiveInt(studentId) || !isPositiveInt(slotId) || !isPositiveInt(actorId)) {
            return {
                ok: false,
                code: 'INVALID_INPUT',
                statusCode: 400,
                message: 'Neispravni podaci za prijavu na termin.'
            };
        }

        try {
            // Korak 2 i 3: RegistrationService izvršava transakciju (kapacitet, duplikat,
            // vlasništvo) i odmah posle commit-a objavljuje registration.created
            const registration = this.registrationService.register(
                Number(studentId),
                Number(slotId),
                actorId
            );
            return { ok: true, registration };
        } catch (err) {
            return {
                ok: false,
                code: mapErrorCode(err),
                statusCode: err.statusCode || 400,
                message: err.message
            };
        }
    }

    /**
     * Student otkazuje sopstvenu prijavu kroz fasadu.
     */
    cancelRegistration(registrationId, actor, reason = '') {
        const actorId = resolveActorId(actor);
        if (!isPositiveInt(registrationId) || !isPositiveInt(actorId)) {
            return {
                ok: false,
                code: 'INVALID_INPUT',
                statusCode: 400,
                message: 'Neispravni podaci za otkazivanje prijave.'
            };
        }

        try {
            const registration = this.registrationService.cancel(
                Number(registrationId),
                actorId,
                reason
            );
            return { ok: true, registration };
        } catch (err) {
            return {
                ok: false,
                code: mapErrorCode(err),
                statusCode: err.statusCode || 400,
                message: err.message
            };
        }
    }

    /**
     * Profesor uklanja studenta sa svoje aktivnosti kroz fasadu (razlog obavezan).
     */
    removeStudent(registrationId, actor, reason) {
        const actorId = resolveActorId(actor);
        if (!isPositiveInt(registrationId) || !isPositiveInt(actorId)) {
            return {
                ok: false,
                code: 'INVALID_INPUT',
                statusCode: 400,
                message: 'Neispravni podaci za uklanjanje studenta.'
            };
        }

        try {
            const registration = this.registrationService.remove(
                Number(registrationId),
                actorId,
                reason
            );
            return { ok: true, registration };
        } catch (err) {
            return {
                ok: false,
                code: mapErrorCode(err),
                statusCode: err.statusCode || 400,
                message: err.message
            };
        }
    }

    // Delegirane metode samo za čitanje, da rute studenta ne moraju direktno da znaju za servis
    listPlannedActivitiesForStudent(studentId, filters) {
        return this.registrationService.listPlannedActivitiesForStudent(studentId, filters);
    }

    getActivityDetailForStudent(activityId, studentId) {
        return this.registrationService.getActivityDetailForStudent(activityId, studentId);
    }

    listStudentRegistrations(studentId) {
        return this.registrationService.listStudentRegistrations(studentId);
    }
}

module.exports = RegistrationFacade;
