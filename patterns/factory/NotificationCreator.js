/**
 * Apstraktna klasa kreatora (Creator u Factory Method obrascu).
 * Definiše apstraktnu factory metodu createNotification(data) i zajedničku metodu notify().
 */
class NotificationCreator {
    constructor(notificationService = null) {
        if (new.target === NotificationCreator) {
            throw new Error('Klasa NotificationCreator je apstraktna i ne može se direktno instancirati.');
        }
        this.notificationService = notificationService;
    }

    /**
     * Factory metoda koju svaka podklasa mora da implementira.
     */
    createNotification() {
        throw new Error('Metoda createNotification() mora biti implementirana u podklasi.');
    }

    /**
     * Zajednička metoda: pravi konkretno obaveštenje i čuva ga preko NotificationService.
     */
    notify(recipientId, data) {
        if (!this.notificationService) {
            throw new Error('NotificationService nije prosleđen kreatoru obaveštenja.');
        }
        const notification = this.createNotification(data);
        return this.notificationService.create(
            recipientId,
            notification.getType(),
            notification.getMessage()
        );
    }
}

module.exports = NotificationCreator;
