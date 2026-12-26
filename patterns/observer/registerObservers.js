const path = require('path');
const NotificationObserver = require('./NotificationObserver');
const EventLogObserver = require('./EventLogObserver');

/**
 * Registruje sve posmatrače na zadatom eventBus-u.
 * Vraća funkciju unregister() za čisto uklanjanje (npr. u testovima).
 */
function registerObservers(bus, { notificationService, logPath, logger = console } = {}) {
    const resolvedLogPath = logPath !== undefined
        ? logPath
        : (process.env.EVENT_LOG_PATH || path.join(__dirname, '..', '..', 'logs', 'events.log'));

    const notificationObserver = new NotificationObserver(notificationService, logger);
    const eventLogObserver = new EventLogObserver(resolvedLogPath, logger);

    notificationObserver.attach(bus);
    eventLogObserver.attach(bus);

    function unregister() {
        notificationObserver.detach(bus);
        eventLogObserver.detach(bus);
    }

    return {
        notificationObserver,
        eventLogObserver,
        unregister
    };
}

module.exports = registerObservers;
