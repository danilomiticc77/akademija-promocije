/**
 * Apstraktna bazna klasa (Product u Factory Method obrascu).
 * Ne može se direktno instancirati; svaka podklasa predstavlja jedan tip obaveštenja.
 */
class Notification {
    constructor(type, title, message) {
        if (new.target === Notification) {
            throw new Error('Klasa Notification je apstraktna i ne može se direktno instancirati.');
        }
        if (!type || !title || !message) {
            throw new Error('Tip, naslov i tekst obaveštenja su obavezni.');
        }
        this.type = String(type).trim();
        this.title = String(title).trim();
        this.message = String(message).trim();
    }

    getType() {
        return this.type;
    }

    getTitle() {
        return this.title;
    }

    getMessage() {
        return this.message;
    }
}

module.exports = Notification;
