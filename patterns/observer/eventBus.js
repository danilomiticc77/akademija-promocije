const EventEmitter = require('events');

/**
 * Zajednički objekat događaja (Subject u Observer obrascu).
 * Poslovni servisi objavljuju događaje preko emit(), a posmatrači se pretplaćuju preko on()/off().
 */
class AppEventBus extends EventEmitter {
    publish(eventName, payload) {
        return this.emit(eventName, payload);
    }
}

const eventBus = new AppEventBus();

module.exports = {
    AppEventBus,
    eventBus
};
