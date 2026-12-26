const EVENTS = require('./events');
const { getNotificationCreator } = require('../factory');

/**
 * Observer 1: reaguje na poslovne događaje i koristi Factory Method
 * da kreira obaveštenja za sve primaoce prema pravilima aplikacije.
 */
class NotificationObserver {
    constructor(notificationService, logger = console) {
        this.notificationService = notificationService;
        this.logger = logger;

        this.handlers = {
            [EVENTS.REGISTRATION_CREATED]: (p) => this._handleSafely(EVENTS.REGISTRATION_CREATED, () => this.onRegistrationCreated(p)),
            [EVENTS.REGISTRATION_CANCELLED]: (p) => this._handleSafely(EVENTS.REGISTRATION_CANCELLED, () => this.onRegistrationCancelled(p)),
            [EVENTS.REGISTRATION_REMOVED]: (p) => this._handleSafely(EVENTS.REGISTRATION_REMOVED, () => this.onRegistrationRemoved(p)),
            [EVENTS.ACTIVITY_CANCELLED]: (p) => this._handleSafely(EVENTS.ACTIVITY_CANCELLED, () => this.onActivityCancelled(p)),
            [EVENTS.ACTIVITY_RESCHEDULED]: (p) => this._handleSafely(EVENTS.ACTIVITY_RESCHEDULED, () => this.onActivityRescheduled(p))
        };
    }

    /**
     * Izoluje grešku posmatrača da ne bi srušila glavnu akciju niti druge posmatrače.
     */
    _handleSafely(eventName, fn) {
        try {
            fn();
        } catch (err) {
            if (this.logger && typeof this.logger.error === 'function') {
                this.logger.error(`[NotificationObserver] Greška na događaju "${eventName}":`, err.message);
            }
        }
    }

    onRegistrationCreated(payload) {
        const regCreator = getNotificationCreator('registration', this.notificationService);
        regCreator.notify(payload.studentId, {
            activityTitle: payload.activityTitle,
            activityDate: payload.activityDate,
            startTime: payload.startTime,
            endTime: payload.endTime,
            byProfessor: Boolean(payload.byProfessor)
        });

        // Ako se student prijavio sam, obaveštava se i odgovorni profesor (akter ne dobija duplikat)
        if (!payload.byProfessor && payload.professorId && Number(payload.professorId) !== Number(payload.actorId)) {
            const profCreator = getNotificationCreator('professor_registration_update', this.notificationService);
            profCreator.notify(payload.professorId, {
                activityTitle: payload.activityTitle,
                studentName: payload.studentName,
                action: 'registered',
                activityDate: payload.activityDate,
                startTime: payload.startTime,
                endTime: payload.endTime
            });
        }
    }

    onRegistrationCancelled(payload) {
        const cancelCreator = getNotificationCreator('cancellation', this.notificationService);
        cancelCreator.notify(payload.studentId, {
            activityTitle: payload.activityTitle,
            activityDate: payload.activityDate,
            startTime: payload.startTime,
            endTime: payload.endTime,
            reason: payload.reason || ''
        });

        if (payload.professorId && Number(payload.professorId) !== Number(payload.actorId)) {
            const profCreator = getNotificationCreator('professor_registration_update', this.notificationService);
            profCreator.notify(payload.professorId, {
                activityTitle: payload.activityTitle,
                studentName: payload.studentName,
                action: 'cancelled',
                activityDate: payload.activityDate,
                startTime: payload.startTime,
                endTime: payload.endTime,
                reason: payload.reason || ''
            });
        }
    }

    onRegistrationRemoved(payload) {
        const removedCreator = getNotificationCreator('removed', this.notificationService);
        removedCreator.notify(payload.studentId, {
            activityTitle: payload.activityTitle,
            activityDate: payload.activityDate,
            startTime: payload.startTime,
            endTime: payload.endTime,
            reason: payload.reason
        });
    }

    onActivityCancelled(payload) {
        const creator = getNotificationCreator('activity_cancelled', this.notificationService);
        const studentIds = Array.isArray(payload.studentIds) ? payload.studentIds : [];

        for (const studentId of studentIds) {
            creator.notify(studentId, {
                activityTitle: payload.activityTitle,
                reason: payload.reason,
                recipientRole: 'student'
            });
        }

        if (payload.professorId && Number(payload.professorId) !== Number(payload.actorId)) {
            creator.notify(payload.professorId, {
                activityTitle: payload.activityTitle,
                reason: payload.reason,
                recipientRole: 'professor'
            });
        }
    }

    onActivityRescheduled(payload) {
        const creator = getNotificationCreator('activity_rescheduled', this.notificationService);
        const studentIds = Array.isArray(payload.studentIds) ? payload.studentIds : [];

        for (const studentId of studentIds) {
            creator.notify(studentId, {
                activityTitle: payload.activityTitle,
                oldSchedule: payload.oldSchedule,
                newSchedule: payload.newSchedule,
                recipientRole: 'student'
            });
        }

        if (payload.professorId && Number(payload.professorId) !== Number(payload.actorId)) {
            creator.notify(payload.professorId, {
                activityTitle: payload.activityTitle,
                oldSchedule: payload.oldSchedule,
                newSchedule: payload.newSchedule,
                recipientRole: 'professor'
            });
        }
    }

    attach(bus) {
        for (const [eventName, handler] of Object.entries(this.handlers)) {
            bus.on(eventName, handler);
        }
    }

    detach(bus) {
        for (const [eventName, handler] of Object.entries(this.handlers)) {
            bus.off(eventName, handler);
        }
    }
}

module.exports = NotificationObserver;
