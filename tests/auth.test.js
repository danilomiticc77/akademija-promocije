const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');
const session = require('express-session');

const { createDatabase } = require('../db/database');
const UserService = require('../services/userService');
const { createApp } = require('../app');

/**
 * Izvlači tekst greške ili status poruke iz HTML odgovora radi jasnih provera.
 */
function extractAlertMessage(html) {
    const match = html.match(/role="(?:alert|status)">\s*([^<]+)/);
    return match ? match[1].trim() : '';
}

describe('Autentifikacija, sesije, uloge i reset lozinke (Faza 2)', () => {
    let db;
    let userService;
    let app;
    let adminUser;
    let profUser;
    let studentUser;

    beforeEach(() => {
        db = createDatabase(':memory:');
        userService = new UserService(db);

        adminUser = userService.createUser({
            firstName: 'Jelena',
            lastName: 'Kovačević',
            username: 'admin1',
            email: 'admin1@akademija.test',
            password: 'AdminPassword1',
            role: 'admin'
        });

        profUser = userService.createUser({
            firstName: 'Dragan',
            lastName: 'Nikolić',
            username: 'prof1',
            email: 'prof1@akademija.test',
            password: 'ProfPassword1',
            role: 'professor',
            department: 'Računarske nauke'
        });

        studentUser = userService.createUser({
            firstName: 'Luka',
            lastName: 'Jovanović',
            username: 'student1',
            email: 'student1@akademija.test',
            password: 'StudentPassword1',
            role: 'student',
            studyProgram: 'Informacione tehnologije'
        });

        userService.createUser({
            firstName: 'Blokiran',
            lastName: 'Korisnik',
            username: 'blocked1',
            email: 'blocked1@akademija.test',
            password: 'BlockedPassword1',
            role: 'student'
        });
        userService.changeStatus(4, 'blocked');

        userService.createUser({
            firstName: 'Neaktivan',
            lastName: 'Korisnik',
            username: 'inactive1',
            email: 'inactive1@akademija.test',
            password: 'InactivePassword1',
            role: 'student'
        });
        userService.changeStatus(5, 'inactive');

        app = createApp({ db, sessionStore: new session.MemoryStore() });
    });

    afterEach(() => {
        db.close();
    });

    it('1. uspešno prijavljuje admina, profesora i studenta i preusmerava na pravi panel', async () => {
        const adminAgent = request.agent(app);
        const rAdmin = await adminAgent.post('/login').type('form').send({ identifier: 'admin1', password: 'AdminPassword1' });
        assert.equal(rAdmin.status, 302);
        assert.equal(rAdmin.headers.location, '/admin');

        const profAgent = request.agent(app);
        const rProf = await profAgent.post('/login').type('form').send({ identifier: 'prof1@akademija.test', password: 'ProfPassword1' });
        assert.equal(rProf.status, 302);
        assert.equal(rProf.headers.location, '/professor');

        const studAgent = request.agent(app);
        const rStud = await studAgent.post('/login').type('form').send({ identifier: 'student1', password: 'StudentPassword1' });
        assert.equal(rStud.status, 302);
        assert.equal(rStud.headers.location, '/student');
    });

    it('2. neuspešna prijava sa pogrešnom lozinkom vraća 401 i opštu poruku', async () => {
        const res = await request(app).post('/login').type('form').send({
            identifier: 'student1',
            password: 'PogresnaLozinka'
        });

        assert.equal(res.status, 401);
        assert.equal(extractAlertMessage(res.text), 'Pogrešno korisničko ime ili lozinka.');
    });

    it('3. neuspešna prijava za nepostojeće korisničko ime vraća 401 i istu opštu poruku', async () => {
        const resWrongPass = await request(app).post('/login').type('form').send({
            identifier: 'student1',
            password: 'PogresnaLozinka'
        });
        const resNoUser = await request(app).post('/login').type('form').send({
            identifier: 'nepostojeci_nalog',
            password: 'BiloKojaLozinka'
        });

        assert.equal(resNoUser.status, 401);
        assert.equal(extractAlertMessage(resNoUser.text), 'Pogrešno korisničko ime ili lozinka.');
        assert.equal(extractAlertMessage(resNoUser.text), extractAlertMessage(resWrongPass.text));
    });

    it('4. odbija prijavu blokiranog i deaktiviranog naloga', async () => {
        const resBlocked = await request(app).post('/login').type('form').send({
            identifier: 'blocked1',
            password: 'BlockedPassword1'
        });
        assert.equal(resBlocked.status, 403);
        assert.match(extractAlertMessage(resBlocked.text), /blokiran/i);

        const resInactive = await request(app).post('/login').type('form').send({
            identifier: 'inactive1',
            password: 'InactivePassword1'
        });
        assert.equal(resInactive.status, 403);
        assert.match(extractAlertMessage(resInactive.text), /deaktiviran/i);
    });

    it('5. odbija prazna polja u formi prijave sa statusom 400', async () => {
        const res = await request(app).post('/login').type('form').send({
            identifier: '   ',
            password: ''
        });

        assert.equal(res.status, 400);
        assert.match(extractAlertMessage(res.text), /Unesite korisničko ime/i);
    });

    it('6. neprijavljen korisnik koji otvara /admin biva preusmeren na prijavu', async () => {
        const res = await request(app).get('/admin');

        assert.equal(res.status, 302);
        assert.equal(res.headers.location, '/?notice=login_required');
    });

    it('7. student koji otvara /admin dobija HTTP 403 Nemate pristup', async () => {
        const agent = request.agent(app);
        await agent.post('/login').type('form').send({ identifier: 'student1', password: 'StudentPassword1' });

        const res = await agent.get('/admin');
        assert.equal(res.status, 403);
        assert.match(res.text, /403 — Nemate pristup/);
    });

    it('8. profesor koji otvara /student dobija HTTP 403 Nemate pristup', async () => {
        const agent = request.agent(app);
        await agent.post('/login').type('form').send({ identifier: 'prof1', password: 'ProfPassword1' });

        const res = await agent.get('/student');
        assert.equal(res.status, 403);
        assert.match(res.text, /403 — Nemate pristup/);
    });

    it('9. odjava uništava sesiju, pa /admin više nije dostupan', async () => {
        const agent = request.agent(app);
        await agent.post('/login').type('form').send({ identifier: 'admin1', password: 'AdminPassword1' });

        const beforeLogout = await agent.get('/admin');
        assert.equal(beforeLogout.status, 200);
        assert.match(beforeLogout.headers['cache-control'], /no-store/);

        const logoutRes = await agent.post('/logout');
        assert.equal(logoutRes.status, 302);
        assert.equal(logoutRes.headers.location, '/');

        const afterLogout = await agent.get('/admin');
        assert.equal(afterLogout.status, 302);
        assert.equal(afterLogout.headers.location, '/?notice=login_required');
    });

    it('10. korisnik koji je blokiran dok je prijavljen gubi pristup pri sledećem zahtevu', async () => {
        const agent = request.agent(app);
        await agent.post('/login').type('form').send({ identifier: 'student1', password: 'StudentPassword1' });

        const okBefore = await agent.get('/student');
        assert.equal(okBefore.status, 200);

        // Administrator blokira studenta dok je sesija još aktivna
        userService.changeStatus(studentUser.id, 'blocked', adminUser.id);

        const blockedNext = await agent.get('/student');
        assert.equal(blockedNext.status, 302);
        assert.equal(blockedNext.headers.location, '/?notice=unavailable');
    });

    it('11. promena lozinke odbija pogrešnu staru lozinku i uspeva sa dobrom', async () => {
        const agent = request.agent(app);
        await agent.post('/login').type('form').send({ identifier: 'student1', password: 'StudentPassword1' });

        const wrongOld = await agent.post('/change-password').type('form').send({
            currentPassword: 'PogresnaStara',
            newPassword: 'NovaLozinka123',
            confirmPassword: 'NovaLozinka123'
        });
        assert.equal(wrongOld.status, 400);
        assert.match(extractAlertMessage(wrongOld.text), /Trenutna lozinka nije tačna/);

        const goodChange = await agent.post('/change-password').type('form').send({
            currentPassword: 'StudentPassword1',
            newPassword: 'NovaLozinka123',
            confirmPassword: 'NovaLozinka123'
        });
        assert.equal(goodChange.status, 200);
        assert.match(extractAlertMessage(goodChange.text), /uspešno promenjena/);

        // Provera prijave novom lozinkom
        const newLogin = await request(app).post('/login').type('form').send({
            identifier: 'student1',
            password: 'NovaLozinka123'
        });
        assert.equal(newLogin.status, 302);
        assert.equal(newLogin.headers.location, '/student');
    });

    it('12. reset lozinke radi sa ispravnim tokenom, a odbija istekao i već iskorišćen token', async () => {
        // 12a. Zahtev za reset i uspešan reset sa ispravnim tokenom
        const forgotRes = await request(app).post('/forgot-password').type('form').send({
            email: 'prof1@akademija.test'
        });
        assert.equal(forgotRes.status, 200);
        assert.equal(extractAlertMessage(forgotRes.text), 'Ako nalog postoji, poslato je uputstvo za reset lozinke.');

        const notif = db.prepare('SELECT message FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(profUser.id);
        const token = notif.message.split('/reset-password/')[1].trim();

        const resetOk = await request(app).post(`/reset-password/${token}`).type('form').send({
            newPassword: 'ResetProfPass99',
            confirmPassword: 'ResetProfPass99'
        });
        assert.equal(resetOk.status, 200);
        assert.match(extractAlertMessage(resetOk.text), /uspešno promenjena/);

        // 12b. Pokušaj ponovnog korišćenja već iskorišćenog tokena
        const reuseRes = await request(app).post(`/reset-password/${token}`).type('form').send({
            newPassword: 'DrugaLozinka99',
            confirmPassword: 'DrugaLozinka99'
        });
        assert.equal(reuseRes.status, 400);
        assert.match(extractAlertMessage(reuseRes.text), /već iskorišćen/);

        // 12c. Istekao token (direktno ubačen sa prošlim expires_at vremenom)
        const expiredRawToken = crypto.randomBytes(32).toString('hex');
        const expiredHash = crypto.createHash('sha256').update(expiredRawToken).digest('hex');
        const pastIso = new Date(Date.now() - 60 * 1000).toISOString();
        db.prepare('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)')
            .run(profUser.id, expiredHash, pastIso);

        const expiredGet = await request(app).get(`/reset-password/${expiredRawToken}`);
        assert.equal(expiredGet.status, 400);
        assert.match(extractAlertMessage(expiredGet.text), /istekao/);
    });

    it('13. ograničava broj pokušaja prijave (rate limiting vraća HTTP 429)', async () => {
        for (let i = 0; i < 10; i++) {
            const attempt = await request(app).post('/login').type('form').send({
                identifier: 'student1',
                password: 'PogresnaLozinka'
            });
            assert.equal(attempt.status, 401);
        }

        const eleventh = await request(app).post('/login').type('form').send({
            identifier: 'student1',
            password: 'PogresnaLozinka'
        });
        assert.equal(eleventh.status, 429);
        assert.match(extractAlertMessage(eleventh.text), /Previše pokušaja prijave/);
    });
});
