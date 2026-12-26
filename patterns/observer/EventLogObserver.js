const fs = require('fs');
const path = require('path');
const EVENTS = require('./events');

/**
 * Observer 2: upisuje svaki objavljeni događaj kao jedan JSON red u fajl dnevnika.
 * Pokazuje da više nezavisnih posmatrača može da reaguje na isti događaj.
 */
class EventLogObserver {
    constructor(logPath = path.join(__dirname, '..', '..', 'logs', 'events.log'), logger = console) {
        this.logPath = logPath;
        this.logger = logger;
        this.handlers = {};

        for (const eventName of Object.values(EVENTS)) {
            this.handlers[eventName] = (payload) => this.writeEntry(eventName, payload);
        }
    }

    writeEntry(eventName, payload) {
        try {
            if (!this.logPath) {
                return;
            }
            fs.mkdirSync(path.dirname(this.logPath), { recursive: true });
            const entry = {
                timestamp: new Date().toISOString(),
                event: eventName,
                payload: payload || {}
            };
            fs.appendFileSync(this.logPath, `${JSON.stringify(entry)}\n`, 'utf8');
        } catch (err) {
            if (this.logger && typeof this.logger.error === 'function') {
                this.logger.error(`[EventLogObserver] Greška pri upisu događaja "${eventName}":`, err.message);
            }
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

module.exports = EventLogObserver;
