/**
 * Centralizovane konstante imena događaja (Observer obrazac).
 */
const EVENTS = Object.freeze({
    REGISTRATION_CREATED: 'registration.created',
    REGISTRATION_CANCELLED: 'registration.cancelled',
    REGISTRATION_REMOVED: 'registration.removed',
    ACTIVITY_CANCELLED: 'activity.cancelled',
    ACTIVITY_RESCHEDULED: 'activity.rescheduled'
});

module.exports = EVENTS;
