const path = require('path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const Database = require('better-sqlite3');
const SqliteStore = require('better-sqlite3-session-store')(session);

const { getDatabase } = require('./db/database');
const AuthService = require('./services/authService');
const UserService = require('./services/userService');
const LocationService = require('./services/locationService');
const ActivityService = require('./services/activityService');
const AdminDashboardService = require('./services/adminDashboardService');
const StatsService = require('./services/statsService');
const RegistrationService = require('./services/registrationService');
const RegistrationFacade = require('./patterns/facade/RegistrationFacade');
const NotificationService = require('./services/notificationService');
const MessageService = require('./services/messageService');
const FeedbackService = require('./services/feedbackService');
const { AppEventBus } = require('./patterns/observer/eventBus');
const registerObservers = require('./patterns/observer/registerObservers');
const { createLoadUser } = require('./middleware/auth');
const { csrfProtection } = require('./middleware/csrf');
const { flashMessages } = require('./middleware/flash');
const createAuthRouter = require('./routes/auth');
const createAdminRouter = require('./routes/admin');
const createStudentRouter = require('./routes/student');
const createProfessorRouter = require('./routes/professor');
const createMessagesRouter = require('./routes/messages');
const createPanelsRouter = require('./routes/panels');

// Podklasa koja osigurava da interval za čišćenje isteklih sesija ne blokira gašenje Node procesa
class AppSqliteSessionStore extends SqliteStore {
    startInterval() {
        const timer = setInterval(this.clearExpiredSessions.bind(this), this.expired.intervalMs);
        if (typeof timer.unref === 'function') {
            timer.unref();
        }
        return timer;
    }
}

/**
 * Kreira i konfiguriše Express aplikaciju bez pokretanja porta.
 * Omogućava da server.js pokrene aplikaciju na portu, a testovi da je
 * učitaju direktno preko supertest biblioteke.
 */
function createApp(options = {}) {
    const app = express();
    const isProduction = process.env.NODE_ENV === 'production';

    if (isProduction && !process.env.SESSION_SECRET) {
        throw new Error('SESSION_SECRET mora biti podešen u produkciji.');
    }

    // Sigurnosna HTTP zaglavlja (prilagođeno za lokalne stilove, skripte i Chart.js bez CDN-a)
    app.use(helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", 'data:'],
                connectSrc: ["'self'"],
                objectSrc: ["'none'"],
                frameAncestors: ["'none'"]
            }
        }
    }));

    if (isProduction) {
        app.set('trust proxy', 1);
    }

    const db = options.db || getDatabase();

    // Poseban SQLite fajl za sesije (odvojen od glavne baze akademija.db)
    const sessionDbPath = options.sessionDbPath || path.join(__dirname, 'db', 'sessions.db');
    const sessionDb = options.sessionDb || new Database(sessionDbPath);
    const sessionStore = options.sessionStore || new AppSqliteSessionStore({
        client: sessionDb,
        expired: {
            clear: true,
            intervalMs: 15 * 60 * 1000 // Čišćenje isteklih sesija na svakih 15 minuta
        }
    });

    // Podešavanje EJS šablona i foldera sa prikazima
    app.set('view engine', 'ejs');
    app.set('views', path.join(__dirname, 'views'));

    // Middleware za čitanje podataka iz HTML formi i JSON zahteva
    app.use(express.urlencoded({ extended: false }));
    app.use(express.json());

    // Konfiguracija sesije (u sesiji se čuvaju samo userId i role, nikada heš lozinke)
    app.use(session({
        name: 'akademija.sid',
        secret: process.env.SESSION_SECRET || 'dev-privremena-tajna-za-testove',
        store: sessionStore,
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: 'lax',
            secure: isProduction,
            maxAge: 2 * 60 * 60 * 1000 // Sesija traje 2 sata
        }
    }));

    // Statički fajlovi (CSS, JavaScript, slike)
    app.use(express.static(path.join(__dirname, 'public')));

    // Flash poruke i CSRF zaštita za sve POST forme
    app.use(flashMessages);
    app.use(csrfProtection);

    // Servisi, događaji (Observer), provera korisnika iz baze i rute
    const eventBus = options.eventBus || new AppEventBus();
    const authService = new AuthService(db);
    const userService = new UserService(db);
    const locationService = new LocationService(db);
    const activityService = new ActivityService(db, eventBus);
    const adminDashboardService = new AdminDashboardService(db);
    const statsService = new StatsService(db);
    const registrationService = new RegistrationService(db, eventBus);
    const registrationFacade = new RegistrationFacade(registrationService);
    const notificationService = new NotificationService(db);
    const messageService = new MessageService(db);
    const feedbackService = new FeedbackService(db);

    // Registracija posmatrača na jednom mestu (u testovima se može proslediti eventLogPath: null)
    const eventLogPath = options.eventLogPath !== undefined ? options.eventLogPath : undefined;
    registerObservers(eventBus, { notificationService, logPath: eventLogPath });

    app.use(createLoadUser(authService, options.sessionCookieName || 'akademija.sid'));

    app.use('/', createAuthRouter(authService, options));
    app.use('/admin', createAdminRouter({ adminDashboardService, userService, locationService, activityService, feedbackService, statsService, notificationService }));
    app.use('/student', createStudentRouter({ registrationFacade, feedbackService, userService }));
    app.use('/professor', createProfessorRouter({ activityService, registrationFacade, feedbackService, userService }));
    app.use('/messages', createMessagesRouter({ messageService }));
    app.use('/', createPanelsRouter({ registrationService, notificationService }));

    // Pomoćna provera da li klijent očekuje JSON odgovor umesto HTML stranice
    function expectsJson(req) {
        return req.path === '/admin/statistics/data'
            || (req.headers.accept && req.headers.accept.includes('application/json') && !req.headers.accept.includes('text/html'));
    }

    // Stranica za nepostojeće rute (404)
    app.use((req, res) => {
        if (expectsJson(req)) {
            return res.status(404).json({ ok: false, message: 'Traženi resurs nije pronađen.' });
        }
        return res.status(404).render('errors/404', {
            title: '404 — Stranica nije pronađena'
        });
    });

    // Globalni handler za serverske greške (500) — bez prikazivanja internih detalja ni SQL teksta
    app.use((err, req, res, next) => {
        console.error(err);
        if (expectsJson(req)) {
            return res.status(500).json({ ok: false, message: 'Došlo je do greške na serveru.' });
        }
        return res.status(500).render('errors/500', {
            title: '500 — Greška na serveru'
        });
    });

    return app;
}

module.exports = { createApp };
