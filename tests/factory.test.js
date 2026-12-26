const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');
const session = require('express-session');

const { createDatabase } = require('../db/database');
const UserService = require('../services/userService');
const NotificationService = require('../services/notificationService');
const AuthService = require('../services/authService');
const { createApp } = require('../app');
const {
    Notification,
    NotificationCreator,
    getNotificationCreator,
    getSupportedNotificationTypes,
    RegistrationConfirmedNotification,
    RegistrationCancelledNotification,
    RemovedFromActivityNotification,
    ActivityCancelledNotification,
    ActivityRescheduledNotification,
    NewRegistrationForProfessorNotification,
    PasswordResetNotification
} = require('../patterns/factory');

function extractCsrfToken(html) {
    const match = html.match(/name="_csrf"\s+value="([^"]+)"/);
    return match ? match[1] : '';
}

async function loginAs(agent, identifier, password) {
    const home = await agent.get('/');
    const _csrf = extractCsrfToken(home.text);
    return agent.post('/login').type('form').send({ _csrf, identifier, password });
}

describe('Factory Method obrazac za obaveštenja (Korak 5.1 — 7 tipova)', () => {
    let db;
    let userService;
    let notificationService;
    let stud;
    let prof;

    beforeEach(() => {
        db = createDatabase(':memory:');
        userService = new UserService(db);
        notificationService = new NotificationService(db);

        stud = userService.createUser({
            firstName: 'Luka', lastName: 'Jovanović', username: 'stud1',
            email: 'stud1@akademija.test', password: 'StudPassword1', role: 'student', studyProgram: 'SI'
        });
        prof = userService.createUser({
            firstName: 'Dragan', lastName: 'Nikolić', username: 'prof1',
            email: 'prof1@akademija.test', password: 'ProfPassword1', role: 'professor', department: 'IT'
        });
    });

    afterEach(() => {
        db.close();
    });

    it('1. svih 7 kreatora vraća proizvod tačnog tipa, klase i teksta', () => {
        const cases = [
            ['registration', RegistrationConfirmedNotification, { activityTitle: 'Sajam', activityDate: '2028-05-01', startTime: '10:00', endTime: '12:00' }, /potvrđena/],
            ['cancellation', RegistrationCancelledNotification, { activityTitle: 'Sajam', activityDate: '2028-05-01', startTime: '10:00', endTime: '12:00', reason: 'Kolokvijum' }, /Kolokvijum/],
            ['removed', RemovedFromActivityNotification, { activityTitle: 'Sajam', activityDate: '2028-05-01', startTime: '10:00', endTime: '12:00', reason: 'Promena plana' }, /Promena plana/],
            ['activity_cancelled', ActivityCancelledNotification, { activityTitle: 'Sajam', reason: 'Renoviranje', recipientRole: 'student' }, /Renoviranje/],
            ['activity_rescheduled', ActivityRescheduledNotification, { activityTitle: 'Sajam', oldSchedule: '10:00–12:00', newSchedule: '14:00–16:00', recipientRole: 'student' }, /14:00–16:00/],
            ['professor_registration_update', NewRegistrationForProfessorNotification, { activityTitle: 'Sajam', studentName: 'Luka Jovanović', action: 'registered' }, /Luka Jovanović/],
            ['password_reset', PasswordResetNotification, { resetLink: 'http://localhost:3000/reset-password/abc123' }, /abc123/]
        ];

        assert.equal(getSupportedNotificationTypes().length, 7);

        for (const [type, ExpectedClass, data, pattern] of cases) {
            const creator = getNotificationCreator(type, notificationService);
            assert.ok(creator instanceof NotificationCreator);
            const product = creator.createNotification(data);
            assert.ok(product instanceof Notification);
            assert.ok(product instanceof ExpectedClass);
            assert.equal(product.getType(), type);
            assert.match(product.getMessage(), pattern);
        }

        // Apstraktne klase ne mogu se direktno instancirati
        assert.throws(() => new Notification('a', 'b', 'c'), /apstraktna/);
        assert.throws(() => new NotificationCreator(notificationService), /apstraktna/);
    });

    it('2. tekst se razlikuje za studenta i profesora na istom događaju', () => {
        const regStud = getNotificationCreator('registration').createNotification({
            activityTitle: 'Hakaton', activityDate: '2028-06-01', startTime: '09:00', endTime: '15:00'
        });
        const regProf = getNotificationCreator('professor_registration_update').createNotification({
            activityTitle: 'Hakaton', studentName: 'Luka Jovanović', action: 'registered', activityDate: '2028-06-01', startTime: '09:00', endTime: '15:00'
        });
        assert.notEqual(regStud.getMessage(), regProf.getMessage());
        assert.match(regStud.getMessage(), /potvrđena/);
        assert.match(regProf.getMessage(), /Student Luka Jovanović se prijavio/);

        const cancelStud = getNotificationCreator('activity_cancelled').createNotification({
            activityTitle: 'Hakaton', reason: 'Nevreme', recipientRole: 'student'
        });
        const cancelProf = getNotificationCreator('activity_cancelled').createNotification({
            activityTitle: 'Hakaton', reason: 'Nevreme', recipientRole: 'professor'
        });
        assert.notEqual(cancelStud.getMessage(), cancelProf.getMessage());
        assert.match(cancelProf.getMessage(), /Vaša dodeljena aktivnost/);
    });

    it('3. nepoznat tip događaja baca jasnu grešku', () => {
        assert.throws(() => getNotificationCreator('nepostojeci_tip', notificationService), /Nepoznat tip obaveštenja/);
    });

    it('4. nedostajući obavezni podaci bacaju grešku i ne stvaraju prazno obaveštenje', () => {
        const regCreator = getNotificationCreator('registration', notificationService);
        const remCreator = getNotificationCreator('removed', notificationService);
        const resetCreator = getNotificationCreator('password_reset', notificationService);

        assert.throws(() => regCreator.notify(stud.id, { activityTitle: '' }), /naziv aktivnosti/);
        assert.throws(() => remCreator.notify(stud.id, { activityTitle: 'Sajam', reason: '' }), /razlog uklanjanja/);
        assert.throws(() => resetCreator.notify(stud.id, { resetLink: '' }), /link za reset/);

        assert.equal(db.prepare('SELECT COUNT(*) AS c FROM notifications').get().c, 0);
    });

    it('5. notify() upisuje svih 7 tipova u bazu za pravog primaoca i tipovi se poklapaju sa fabrikom', () => {
        const supported = new Set(getSupportedNotificationTypes());

        getNotificationCreator('registration', notificationService).notify(stud.id, { activityTitle: 'Sajam' });
        getNotificationCreator('cancellation', notificationService).notify(stud.id, { activityTitle: 'Sajam', reason: 'Put' });
        getNotificationCreator('removed', notificationService).notify(stud.id, { activityTitle: 'Sajam', reason: 'Raspored' });
        getNotificationCreator('activity_cancelled', notificationService).notify(stud.id, { activityTitle: 'Sajam', reason: 'Otkaz' });
        getNotificationCreator('activity_rescheduled', notificationService).notify(stud.id, { activityTitle: 'Sajam', oldSchedule: '10:00', newSchedule: '12:00' });
        getNotificationCreator('professor_registration_update', notificationService).notify(prof.id, { activityTitle: 'Sajam', studentName: 'Luka', action: 'registered' });
        getNotificationCreator('password_reset', notificationService).notify(stud.id, { resetLink: 'http://localhost:3000/reset-password/xyz' });

        const rows = db.prepare('SELECT user_id, type FROM notifications').all();
        assert.equal(rows.length, 7);

        for (const row of rows) {
            assert.equal(supported.has(row.type), true);
        }
        assert.equal(notificationService.listForUser(prof.id).length, 1);
        assert.equal(notificationService.listForUser(stud.id).length, 6);
    });

    it('6. tekst sa <script> se u bazi čuva neizmenjen, a u prikazu /notifications escape-uje', async () => {
        const xssTitle = '<script>alert("xss")</script>';
        getNotificationCreator('registration', notificationService).notify(stud.id, { activityTitle: xssTitle });

        const saved = notificationService.listForUser(stud.id)[0];
        assert.equal(saved.message.includes(xssTitle), true);

        const app = createApp({ db, sessionStore: new session.MemoryStore() });
        const agent = request.agent(app);
        await loginAs(agent, 'stud1', 'StudPassword1');

        const res = await agent.get('/notifications');
        assert.equal(res.status, 200);
        assert.equal(res.text.includes(xssTitle), false);
        assert.equal(res.text.includes('&lt;script&gt;alert(&#34;xss&#34;)&lt;/script&gt;'), true);
    });

    it('7. reset lozinke preko PasswordResetNotificationCreator radi (ispravan, istekao i iskorišćen token)', async () => {
        const authService = new AuthService(db);
        authService.requestPasswordReset('stud1@akademija.test', 'http://localhost:3000');

        const saved = db.prepare("SELECT type, message FROM notifications WHERE user_id = ?").get(stud.id);
        assert.equal(saved.type, 'password_reset');
        assert.match(saved.message, /Uputstvo za reset lozinke:/);

        const token = saved.message.split('/reset-password/')[1].trim();
        assert.equal(authService.validateResetToken(token).valid, true);

        const okReset = await authService.resetPassword(token, 'NovaLozinka99', 'NovaLozinka99');
        assert.equal(okReset.ok, true);

        // Već iskorišćen token se odbija
        const reused = await authService.resetPassword(token, 'DrugaLozinka99', 'DrugaLozinka99');
        assert.equal(reused.ok, false);
        assert.match(reused.error, /iskorišćen/);

        // Istekao token se odbija
        const expiredRaw = crypto.randomBytes(32).toString('hex');
        const expiredHash = crypto.createHash('sha256').update(expiredRaw).digest('hex');
        const pastIso = new Date(Date.now() - 60 * 1000).toISOString();
        db.prepare('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)')
            .run(stud.id, expiredHash, pastIso);

        const expiredCheck = authService.validateResetToken(expiredRaw);
        assert.equal(expiredCheck.valid, false);
        assert.match(expiredCheck.error, /istekao/);
    });
});
