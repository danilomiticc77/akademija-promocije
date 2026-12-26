const Notification = require('./Notification');
const NotificationCreator = require('./NotificationCreator');
const notifications = require('./notifications');
const {
    RegistrationConfirmedNotificationCreator,
    RegistrationCancelledNotificationCreator,
    RemovedFromActivityNotificationCreator,
    ActivityCancelledNotificationCreator,
    ActivityRescheduledNotificationCreator,
    NewRegistrationForProfessorNotificationCreator,
    PasswordResetNotificationCreator
} = require('./creators');

// Mapa koja povezuje tip obaveštenja sa odgovarajućom klasom konkretnog kreatora
const CREATOR_REGISTRY = new Map([
    ['registration', RegistrationConfirmedNotificationCreator],
    ['cancellation', RegistrationCancelledNotificationCreator],
    ['removed', RemovedFromActivityNotificationCreator],
    ['activity_cancelled', ActivityCancelledNotificationCreator],
    ['activity_rescheduled', ActivityRescheduledNotificationCreator],
    ['professor_registration_update', NewRegistrationForProfessorNotificationCreator],
    ['password_reset', PasswordResetNotificationCreator]
]);

/**
 * Vraća odgovarajući konkretni kreator za zadati tip obaveštenja.
 */
function getNotificationCreator(type, notificationService = null) {
    const CreatorClass = CREATOR_REGISTRY.get(String(type || '').trim());
    if (!CreatorClass) {
        throw new Error(`Nepoznat tip obaveštenja: "${type}".`);
    }
    return new CreatorClass(notificationService);
}

/**
 * Vraća spisak svih podržanih tipova obaveštenja u fabrici.
 */
function getSupportedNotificationTypes() {
    return Array.from(CREATOR_REGISTRY.keys());
}

module.exports = {
    Notification,
    NotificationCreator,
    CREATOR_REGISTRY,
    getNotificationCreator,
    getSupportedNotificationTypes,
    ...notifications,
    RegistrationConfirmedNotificationCreator,
    RegistrationCancelledNotificationCreator,
    RemovedFromActivityNotificationCreator,
    ActivityCancelledNotificationCreator,
    ActivityRescheduledNotificationCreator,
    NewRegistrationForProfessorNotificationCreator,
    PasswordResetNotificationCreator
};
