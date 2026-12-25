const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const session = require('express-session');

const { createDatabase } = require('../db/database');
const UserService = require('../services/userService');
const { createApp } = require('../app');

function extractCsrfToken(html) {
    const match = html.match(/name="_csrf"\s+value="([^"]+)"/);
    return match ? match[1] : '';
}

async function getCsrf(agent, path = '/') {
    const page = await agent.get(path);
    return extractCsrfToken(page.text);
}

async function loginAs(agent, identifier, password) {
    const _csrf = await getCsrf(agent, '/');
    return agent.post('/login').type('form').send({ _csrf, identifier, password });
}

describe('Admin upravljanje korisnicima i zaštita (Faza 3)', () => {
    let db;
    let userService;
    let app;
    let admin1;
    let admin2;
    let prof1;
    let stud1;

    beforeEach(() => {
        db = createDatabase(':memory:');
        userService = new UserService(db);

        admin1 = userService.createUser({
            firstName: 'Jelena',
            lastName: 'Kovačević',
            username: 'admin1',
            email: 'admin1@akademija.test',
            password: 'AdminPassword1',
            role: 'admin'
        });
        admin2 = userService.createUser({
            firstName: 'Milan',
            lastName: 'Petrović',
            username: 'admin2',
            email: 'admin2@akademija.test',
            password: 'AdminPassword2',
            role: 'admin'
        });
        prof1 = userService.createUser({
            firstName: 'Dragan',
            lastName: 'Nikolić',
            username: 'prof1',
            email: 'prof1@akademija.test',
            password: 'ProfPassword1',
            role: 'professor',
            department: 'Računarske nauke'
        });
        stud1 = userService.createUser({
            firstName: 'Luka',
            lastName: 'Jovanović',
            username: 'student1',
            email: 'student1@akademija.test',
            password: 'StudentPassword1',
            role: 'student',
            studyProgram: 'Softversko inženjerstvo'
        });

        app = createApp({ db, sessionStore: new session.MemoryStore() });
    });

    afterEach(() => {
        db.close();
    });

    it('1. admin uspešno dodaje studenta, profesora i admina', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, '/admin/users/new');

        const rStud = await agent.post('/admin/users').type('form').send({
            _csrf, firstName: 'Ana', lastName: 'Anić', username: 'novistud',
            email: 'novistud@akademija.test', phone: '064/111-2222', role: 'student',
            status: 'active', studyProgram: 'IT', password: 'Password123'
        });
        const rProf = await agent.post('/admin/users').type('form').send({
            _csrf, firstName: 'Ivana', lastName: 'Ivić', username: 'noviprof',
            email: 'noviprof@akademija.test', phone: '064/222-3333', role: 'professor',
            status: 'active', department: 'Matematika', password: 'Password123'
        });
        const rAdmin = await agent.post('/admin/users').type('form').send({
            _csrf, firstName: 'Marko', lastName: 'Marković', username: 'noviadmin',
            email: 'noviadmin@akademija.test', phone: '064/333-4444', role: 'admin',
            status: 'active', password: 'Password123'
        });

        assert.equal(rStud.status, 302);
        assert.equal(rProf.status, 302);
        assert.equal(rAdmin.status, 302);
        assert.equal(userService.findByUsername('novistud').role, 'student');
        assert.equal(userService.findByUsername('noviprof').role, 'professor');
        assert.equal(userService.findByUsername('noviadmin').role, 'admin');
    });

    it('2. odbija duplo korisničko ime i dupli email', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, '/admin/users/new');

        const dupUser = await agent.post('/admin/users').type('form').send({
            _csrf, firstName: 'Neko', lastName: 'Drugi', username: 'student1',
            email: 'jedinstven@akademija.test', role: 'student', status: 'active',
            studyProgram: 'IT', password: 'Password123'
        });
        const dupEmail = await agent.post('/admin/users').type('form').send({
            _csrf, firstName: 'Neko', lastName: 'Treci', username: 'jedinstvenuser',
            email: 'student1@akademija.test', role: 'student', status: 'active',
            studyProgram: 'IT', password: 'Password123'
        });

        assert.equal(dupUser.status, 400);
        assert.match(dupUser.text, /Korisničko ime je već zauzeto/);
        assert.equal(dupEmail.status, 400);
        assert.match(dupEmail.text, /Email adresa je već u upotrebi/);
    });

    it('3. odbija neispravan email, kratku lozinku i prazna obavezna polja', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, '/admin/users/new');

        const badEmail = await agent.post('/admin/users').type('form').send({
            _csrf, firstName: 'Ana', lastName: 'Anić', username: 'ana_bad',
            email: 'nije-email', role: 'admin', status: 'active', password: 'Password123'
        });
        const shortPass = await agent.post('/admin/users').type('form').send({
            _csrf, firstName: 'Ana', lastName: 'Anić', username: 'ana_short',
            email: 'ana_short@akademija.test', role: 'admin', status: 'active', password: '123'
        });
        const emptyFields = await agent.post('/admin/users').type('form').send({
            _csrf, firstName: '', lastName: '', username: '',
            email: '', role: 'admin', status: 'active', password: 'Password123'
        });

        assert.equal(badEmail.status, 400);
        assert.equal(shortPass.status, 400);
        assert.equal(emptyFields.status, 400);
    });

    it('4. odbija studenta bez studijskog programa i profesora bez katedre', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, '/admin/users/new');

        const studNoProg = await agent.post('/admin/users').type('form').send({
            _csrf, firstName: 'Petar', lastName: 'Perić', username: 'petar_noprog',
            email: 'petar_noprog@akademija.test', role: 'student', status: 'active',
            studyProgram: '', password: 'Password123'
        });
        const profNoDept = await agent.post('/admin/users').type('form').send({
            _csrf, firstName: 'Sara', lastName: 'Sarić', username: 'sara_nodept',
            email: 'sara_nodept@akademija.test', role: 'professor', status: 'active',
            department: '', password: 'Password123'
        });

        assert.equal(studNoProg.status, 400);
        assert.match(studNoProg.text, /Studijski program je obavezan/);
        assert.equal(profNoDept.status, 400);
        assert.match(profNoDept.text, /Katedra je obavezna/);
    });

    it('5. novi korisnik može da se prijavi, a lozinka u bazi je bcrypt heš', async () => {
        const adminAgent = request.agent(app);
        await loginAs(adminAgent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(adminAgent, '/admin/users/new');

        await adminAgent.post('/admin/users').type('form').send({
            _csrf, firstName: 'Mina', lastName: 'Minić', username: 'mina_new',
            email: 'mina_new@akademija.test', role: 'student', status: 'active',
            studyProgram: 'RN', password: 'MinaPassword1'
        });

        const stored = userService.findAuthByUsername('mina_new');
        assert.notEqual(stored.password_hash, 'MinaPassword1');
        assert.match(stored.password_hash, /^\$2[ab]\$/);

        const userAgent = request.agent(app);
        const loginRes = await loginAs(userAgent, 'mina_new', 'MinaPassword1');
        assert.equal(loginRes.status, 302);
        assert.equal(loginRes.headers.location, '/student');
    });

    it('6. izmena podataka radi, a prazna lozinka ne menja staru', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, `/admin/users/${stud1.id}/edit`);

        const res = await agent.post(`/admin/users/${stud1.id}`).type('form').send({
            _csrf, firstName: 'LukaIzmenjen', lastName: 'Jovanović',
            email: 'student1@akademija.test', phone: '064/999-8888',
            role: 'student', status: 'active', studyProgram: 'Računarske nauke', password: ''
        });
        assert.equal(res.status, 302);

        const updated = userService.findAuthById(stud1.id);
        assert.equal(updated.first_name, 'LukaIzmenjen');
        assert.equal(updated.study_program, 'Računarske nauke');
        assert.equal(userService.verifyPassword('StudentPassword1', updated.password_hash), true);
    });

    it('7. blokiran korisnik ne može da se prijavi, a prijavljen gubi pristup pri sledećem zahtevu', async () => {
        const studAgent = request.agent(app);
        await loginAs(studAgent, 'student1', 'StudentPassword1');
        assert.equal((await studAgent.get('/student')).status, 200);

        const adminAgent = request.agent(app);
        await loginAs(adminAgent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(adminAgent, `/admin/users/${stud1.id}/status`);
        await adminAgent.post(`/admin/users/${stud1.id}/status`).type('form').send({ _csrf, status: 'blocked' });

        // Prijavljen gubi pristup odmah
        const nextReq = await studAgent.get('/student');
        assert.equal(nextReq.status, 302);
        assert.equal(nextReq.headers.location, '/?notice=unavailable');

        // Nova prijava blokiranog naloga se odbija
        const freshAgent = request.agent(app);
        const relogin = await loginAs(freshAgent, 'student1', 'StudentPassword1');
        assert.equal(relogin.status, 403);
    });

    it('8. admin ne može da blokira ni obriše samog sebe', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, `/admin/users/${admin1.id}/status`);

        const selfBlock = await agent.post(`/admin/users/${admin1.id}/status`).type('form').send({ _csrf, status: 'blocked' });
        const selfDelete = await agent.post(`/admin/users/${admin1.id}/delete`).type('form').send({ _csrf });

        assert.equal(selfBlock.status, 400);
        assert.equal(selfDelete.status, 400);
        assert.equal(userService.findById(admin1.id).status, 'active');
    });

    it('9. ne može se obrisati ni blokirati poslednji aktivni admin', () => {
        userService.changeStatus(admin2.id, 'inactive', admin1.id);

        assert.throws(() => userService.changeStatus(admin1.id, 'blocked', 999), /poslednji aktivni administrator/);
        assert.throws(() => userService.deleteUser(admin1.id, 999), /poslednji aktivni administrator/);
    });

    it('10. brisanje studenta briše njegove prijave', async () => {
        const actId = db.prepare("INSERT INTO activities (title, activity_date, duration_minutes) VALUES ('Test', '2027-02-01', 60)").run().lastInsertRowid;
        const slotId = db.prepare("INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '10:00', '11:00', 10)").run(actId).lastInsertRowid;
        db.prepare("INSERT INTO registrations (student_id, slot_id, status) VALUES (?, ?, 'registered')").run(stud1.id, slotId);

        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, `/admin/users/${stud1.id}/delete`);

        const delRes = await agent.post(`/admin/users/${stud1.id}/delete`).type('form').send({ _csrf });
        assert.equal(delRes.status, 302);
        assert.equal(db.prepare('SELECT COUNT(*) AS c FROM registrations WHERE student_id = ?').get(stud1.id).c, 0);
    });

    it('11. brisanje profesora ostavlja aktivnosti sa praznom vezom (NULL)', async () => {
        const actId = db.prepare("INSERT INTO activities (title, activity_date, duration_minutes, professor_id) VALUES ('Sajam', '2027-02-01', 60, ?)").run(prof1.id).lastInsertRowid;

        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, `/admin/users/${prof1.id}/delete`);

        const delRes = await agent.post(`/admin/users/${prof1.id}/delete`).type('form').send({ _csrf });
        assert.equal(delRes.status, 302);
        const act = db.prepare('SELECT professor_id FROM activities WHERE id = ?').get(actId);
        assert.ok(act);
        assert.equal(act.professor_id, null);
    });

    it('12. student i profesor dobijaju 403 na /admin GET i POST rutama', async () => {
        for (const [username, pass] of [['student1', 'StudentPassword1'], ['prof1', 'ProfPassword1']]) {
            const agent = request.agent(app);
            await loginAs(agent, username, pass);
            const _csrf = await getCsrf(agent, username === 'student1' ? '/student' : '/professor');

            assert.equal((await agent.get('/admin')).status, 403);
            assert.equal((await agent.get('/admin/users')).status, 403);
            assert.equal((await agent.get('/admin/activities')).status, 403);
            assert.equal((await agent.post('/admin/users').type('form').send({ _csrf, username: 'hack' })).status, 403);
            assert.equal((await agent.post('/admin/locations').type('form').send({ _csrf, name: 'Hack' })).status, 403);
            assert.equal((await agent.post('/admin/activities').type('form').send({ _csrf, title: 'Hack' })).status, 403);
        }
    });

    it('13. POST bez CSRF tokena se odbija statusom 403', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');

        const res = await agent.post('/admin/locations').type('form').send({
            name: 'Bez CSRF', address: 'Adresa 1', city: 'Beograd'
        });
        assert.equal(res.status, 403);
    });

    it('14. korisničko ime sa <script> se u listi ispisuje escape-ovano', async () => {
        userService.createUser({
            firstName: 'Test',
            lastName: 'XSS',
            username: '<script>alert(1)</script>',
            email: 'xss@akademija.test',
            password: 'Password123',
            role: 'student',
            studyProgram: 'IT'
        });

        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');

        const listRes = await agent.get('/admin/users');
        assert.equal(listRes.status, 200);
        assert.equal(listRes.text.includes('<script>alert(1)</script>'), false);
        assert.equal(listRes.text.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);
    });
});
