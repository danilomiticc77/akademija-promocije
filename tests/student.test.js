const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const session = require('express-session');

const { createDatabase } = require('../db/database');
const UserService = require('../services/userService');
const ActivityService = require('../services/activityService');
const RegistrationService = require('../services/registrationService');
const MessageService = require('../services/messageService');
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

describe('Student panel i poruke (Korak 4.2)', () => {
    let db;
    let userService;
    let activityService;
    let registrationService;
    let messageService;
    let app;
    let admin;
    let prof;
    let stud1;
    let stud2;
    let plannedAct;
    let slot;

    beforeEach(() => {
        db = createDatabase(':memory:');
        userService = new UserService(db);
        activityService = new ActivityService(db);
        registrationService = new RegistrationService(db);
        messageService = new MessageService(db);

        admin = userService.createUser({
            firstName: 'Jelena', lastName: 'Admin', username: 'admin1',
            email: 'admin1@akademija.test', password: 'AdminPassword1', role: 'admin'
        });
        prof = userService.createUser({
            firstName: 'Dragan', lastName: 'Prof', username: 'prof1',
            email: 'prof1@akademija.test', password: 'ProfPassword1', role: 'professor', department: 'IT'
        });
        stud1 = userService.createUser({
            firstName: 'Luka', lastName: 'Jedan', username: 'stud1',
            email: 'stud1@akademija.test', password: 'StudPassword1', role: 'student', studyProgram: 'SI'
        });
        stud2 = userService.createUser({
            firstName: 'Ana', lastName: 'Dva', username: 'stud2',
            email: 'stud2@akademija.test', password: 'StudPassword1', role: 'student', studyProgram: 'IT'
        });

        plannedAct = activityService.createActivity({
            title: 'Planirani sajam',
            activityDate: '2028-06-01',
            durationMinutes: 120,
            professorId: prof.id,
            plannedCost: 1000
        });
        slot = activityService.createSlot(plannedAct.id, { startTime: '10:00', endTime: '12:00', capacity: 2 });

        // Jedna završena i jedna otkazana aktivnost (ne smeju se pojaviti u listi planiranih)
        db.prepare("INSERT INTO activities (title, activity_date, duration_minutes, status, professor_id) VALUES ('Završena promo', '2025-01-01', 90, 'completed', ?)").run(prof.id);
        db.prepare("INSERT INTO activities (title, activity_date, duration_minutes, status, professor_id) VALUES ('Otkazana promo', '2028-07-01', 90, 'cancelled', ?)").run(prof.id);

        app = createApp({ db, sessionStore: new session.MemoryStore() });
    });

    afterEach(() => {
        db.close();
    });

    it('1. student vidi samo planirane aktivnosti sa tačnim brojem slobodnih mesta', async () => {
        registrationService.register(stud2.id, slot.id, stud2.id);

        const agent = request.agent(app);
        await loginAs(agent, 'stud1', 'StudPassword1');

        const res = await agent.get('/student/activities');
        assert.equal(res.status, 200);
        assert.equal(res.text.includes('Planirani sajam'), true);
        assert.equal(res.text.includes('Završena promo'), false);
        assert.equal(res.text.includes('Otkazana promo'), false);
        assert.equal(res.text.includes('>1<') || res.text.includes('1\n') || /status-active">\s*1\s*</.test(res.text), true);
    });

    it('2. prijava i otkazivanje rade kroz HTTP sa CSRF tokenom, a bez tokena vraćaju 403', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'stud1', 'StudPassword1');

        // Bez CSRF tokena -> 403
        const noCsrf = await agent.post(`/student/slots/${slot.id}/register`).type('form').send({});
        assert.equal(noCsrf.status, 403);

        const _csrf = await getCsrf(agent, `/student/activities/${plannedAct.id}`);
        const regRes = await agent.post(`/student/slots/${slot.id}/register`).type('form').send({ _csrf, activityId: plannedAct.id });
        assert.equal(regRes.status, 302);
        assert.equal(registrationService.getFreeSlots(slot.id), 1);

        const regRow = db.prepare('SELECT id FROM registrations WHERE student_id = ? AND slot_id = ?').get(stud1.id, slot.id);
        const cancelRes = await agent.post(`/student/registrations/${regRow.id}/cancel`).type('form').send({ _csrf, reason: 'Obaveza' });
        assert.equal(cancelRes.status, 302);
        assert.equal(registrationService.getFreeSlots(slot.id), 2);
    });

    it('3. povratna informacija je dozvoljena samo za završenu aktivnost gde je bio prijavljen i ne pravi dupli red', async () => {
        const compActId = db.prepare("SELECT id FROM activities WHERE title = 'Završena promo'").get().id;
        const compSlotId = db.prepare("INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '10:00', '11:30', 5)").run(compActId).lastInsertRowid;
        const compRegId = db.prepare("INSERT INTO registrations (student_id, slot_id, status) VALUES (?, ?, 'registered')").run(stud1.id, compSlotId).lastInsertRowid;

        const plannedReg = registrationService.register(stud1.id, slot.id, stud1.id);

        const agent = request.agent(app);
        await loginAs(agent, 'stud1', 'StudPassword1');
        const _csrf = await getCsrf(agent, '/student/registrations');

        // Za planiranu aktivnost se odbija
        await agent.post(`/student/registrations/${plannedReg.id}/feedback`).type('form').send({ _csrf, confirmed: 'da', comment: 'Prerano' });
        assert.equal(db.prepare('SELECT COUNT(*) AS c FROM participation_feedback WHERE registration_id = ?').get(plannedReg.id).c, 0);

        // Za završenu aktivnost prvi unos i izmena istog reda
        await agent.post(`/student/registrations/${compRegId}/feedback`).type('form').send({ _csrf, confirmed: 'da', comment: 'Prvi komentar' });
        await agent.post(`/student/registrations/${compRegId}/feedback`).type('form').send({ _csrf, confirmed: 'da', comment: 'Izmenjen komentar' });

        const rows = db.prepare('SELECT * FROM participation_feedback WHERE registration_id = ?').all(compRegId);
        assert.equal(rows.length, 1);
        assert.equal(rows[0].comment, 'Izmenjen komentar');
    });

    it('4. poruka ne može da se pošalje drugom studentu i ne može se pročitati tuđa poruka (IDOR)', async () => {
        const stud1Agent = request.agent(app);
        await loginAs(stud1Agent, 'stud1', 'StudPassword1');
        const _csrf = await getCsrf(stud1Agent, '/messages');

        // Student -> Student mora biti odbijen sa 403
        const toStud = await stud1Agent.post('/messages').type('form').send({
            _csrf, recipientId: stud2.id, subject: 'Hej', body: 'Poruka drugom studentu'
        });
        assert.equal(toStud.status, 403);

        // Poruka između stud1 i prof je nevidljiva za stud2
        const msg = messageService.sendMessage(stud1, { recipientId: prof.id, subject: 'Tajna', body: 'Pitanje profesoru' });
        const stud2Agent = request.agent(app);
        await loginAs(stud2Agent, 'stud2', 'StudPassword1');

        const idorRes = await stud2Agent.get(`/messages/${msg.id}`);
        assert.equal(idorRes.status, 403);
    });

    it('5. izmena profila radi, a pokušaj izmene uloge/statusa se ignoriše', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'stud1', 'StudPassword1');
        const _csrf = await getCsrf(agent, '/student/profile');

        const res = await agent.post('/student/profile').type('form').send({
            _csrf, firstName: 'LukaNovi', lastName: 'Jedan', email: 'stud1@akademija.test',
            phone: '064/888-7777', studyProgram: 'RN', role: 'admin', status: 'blocked'
        });
        assert.equal(res.status, 302);

        const updated = userService.findById(stud1.id);
        assert.equal(updated.first_name, 'LukaNovi');
        assert.equal(updated.study_program, 'RN');
        assert.equal(updated.role, 'student');
        assert.equal(updated.status, 'active');
    });

    it('6. email koji već postoji kod drugog korisnika se odbija pri izmeni profila', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'stud1', 'StudPassword1');
        const _csrf = await getCsrf(agent, '/student/profile');

        const res = await agent.post('/student/profile').type('form').send({
            _csrf, firstName: 'Luka', lastName: 'Jedan', email: 'stud2@akademija.test',
            phone: '', studyProgram: 'SI'
        });
        assert.equal(res.status, 400);
        assert.match(res.text, /Email adresa je već u upotrebi/);
    });

    it('7. profesor i admin dobijaju 403 na /student/* rutama', async () => {
        for (const [u, p] of [['prof1', 'ProfPassword1'], ['admin1', 'AdminPassword1']]) {
            const agent = request.agent(app);
            await loginAs(agent, u, p);

            assert.equal((await agent.get('/student')).status, 403);
            assert.equal((await agent.get('/student/activities')).status, 403);
            assert.equal((await agent.get('/student/registrations')).status, 403);
            assert.equal((await agent.get('/student/profile')).status, 403);
        }
    });

    it('8. poruka sa <script> u tekstu se ispisuje escape-ovana', async () => {
        const msg = messageService.sendMessage(stud1, {
            recipientId: admin.id,
            subject: 'XSS test',
            body: '<script>alert("xss")</script>'
        });

        const adminAgent = request.agent(app);
        await loginAs(adminAgent, 'admin1', 'AdminPassword1');
        const res = await adminAgent.get(`/messages/${msg.id}`);
        assert.equal(res.status, 200);
        assert.equal(res.text.includes('<script>alert("xss")</script>'), false);
        assert.equal(res.text.includes('&lt;script&gt;alert(&#34;xss&#34;)&lt;/script&gt;'), true);
    });
});
