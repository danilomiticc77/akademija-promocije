const NotificationCreator = require('./NotificationCreator');
const {
    RegistrationConfirmedNotification,
    RegistrationCancelledNotification,
    RemovedFromActivityNotification,
    ActivityCancelledNotification,
    ActivityRescheduledNotification,
    NewRegistrationForProfessorNotification,
    PasswordResetNotification
} = require('./notifications');

class RegistrationConfirmedNotificationCreator extends NotificationCreator {
    createNotification(data) {
        return new RegistrationConfirmedNotification(data);
    }
}

class RegistrationCancelledNotificationCreator extends NotificationCreator {
    createNotification(data) {
        return new RegistrationCancelledNotification(data);
    }
}

class RemovedFromActivityNotificationCreator extends NotificationCreator {
    createNotification(data) {
        return new RemovedFromActivityNotification(data);
    }
}

class ActivityCancelledNotificationCreator extends NotificationCreator {
    createNotification(data) {
        return new ActivityCancelledNotification(data);
    }
}

class ActivityRescheduledNotificationCreator extends NotificationCreator {
    createNotification(data) {
        return new ActivityRescheduledNotification(data);
    }
}

class NewRegistrationForProfessorNotificationCreator extends NotificationCreator {
    createNotification(data) {
        return new NewRegistrationForProfessorNotification(data);
    }
}

class PasswordResetNotificationCreator extends NotificationCreator {
    createNotification(data) {
        return new PasswordResetNotification(data);
    }
}

module.exports = {
    RegistrationConfirmedNotificationCreator,
    RegistrationCancelledNotificationCreator,
    RemovedFromActivityNotificationCreator,
    ActivityCancelledNotificationCreator,
    ActivityRescheduledNotificationCreator,
    NewRegistrationForProfessorNotificationCreator,
    PasswordResetNotificationCreator
};
