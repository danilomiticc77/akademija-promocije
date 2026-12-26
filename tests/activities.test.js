const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const session = require('express-session');

const { createDatabase } = require('../db/database');
const UserService = require('../services/userService');
const LocationService = require('../services/locationService');
const ActivityService = require('../services/activityService');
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

describe('Admin upravljanje aktivnostima, terminima i lokacijama (Faza 3)', () => {
    let db;
    let userService;
    let locationService;
    let activityService;
    let app;
    let prof;
    let stud1;
    let stud2;
    let loc;

    beforeEach(() => {
        db = createDatabase(':memory:');
        userService = new UserService(db);
        locationService = new LocationService(db);
        activityService = new ActivityService(db);

        userService.createUser({
            firstName: 'Jelena',
            lastName: 'Admin',
            username: 'admin1',
            email: 'admin1@akademija.test',
            password: 'AdminPassword1',
            role: 'admin'
        });
        prof = userService.createUser({
            firstName: 'Dragan',
            lastName: 'Prof',
            username: 'prof1',
            email: 'prof1@akademija.test',
            password: 'ProfPassword1',
            role: 'professor',
            department: 'IT'
        });
        stud1 = userService.createUser({
            firstName: 'Luka',
            lastName: 'Student',
            username: 'stud1',
            email: 'stud1@akademija.test',
            password: 'StudPassword1',
            role: 'student',
            studyProgram: 'SI'
        });
        stud2 = userService.createUser({
            firstName: 'Ana',
            lastName: 'Student',
            username: 'stud2',
            email: 'stud2@akademija.test',
            password: 'StudPassword1',
            role: 'student',
            studyProgram: 'IT'
        });
        loc = locationService.createLocation({
            name: 'Amfiteatar A1',
            address: 'Studentski trg 10',
            city: 'Beograd'
        });

        app = createApp({ db, sessionStore: new session.MemoryStore() });
    });

    afterEach(() => {
        db.close();
    });

    it('15. kreira i menja aktivnost, a odbija negativan trošak i prošli datum', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, '/admin/activities/new');

        const negCost = await agent.post('/admin/activities').type('form').send({
            _csrf, title: 'Loša aktivnost', activityDate: '2028-05-01',
            durationMinutes: '90', locationId: loc.id, professorId: prof.id, plannedCost: '-100'
        });
        const pastDate = await agent.post('/admin/activities').type('form').send({
            _csrf, title: 'Prošla aktivnost', activityDate: '2020-01-01',
            durationMinutes: '90', locationId: loc.id, professorId: prof.id, plannedCost: '500'
        });
        assert.equal(negCost.status, 400);
        assert.equal(pastDate.status, 400);

        const created = await agent.post('/admin/activities').type('form').send({
            _csrf, title: 'Otvoreni dan', description: 'Promocija', activityDate: '2028-05-01',
            durationMinutes: '120', locationId: loc.id, professorId: prof.id, plannedCost: '15000'
        });
        assert.equal(created.status, 302);

        const act = activityService.listActivities()[0];
        const edited = await agent.post(`/admin/activities/${act.id}`).type('form').send({
            _csrf, title: 'Otvoreni dan - Izmenjeno', description: 'Novi opis', activityDate: '2028-05-02',
            durationMinutes: '150', locationId: loc.id, professorId: prof.id, plannedCost: '18000'
        });
        assert.equal(edited.status, 302);
        assert.equal(activityService.findById(act.id).title, 'Otvoreni dan - Izmenjeno');
    });

    it('16. otkazivanje bez razloga se odbija, sa razlogom stvara obaveštenja za prijavljene studente', async () => {
        const act = activityService.createActivity({
            title: 'Sajam obrazovanja',
            activityDate: '2028-06-10',
            durationMinutes: 180,
            locationId: loc.id,
            professorId: prof.id,
            plannedCost: 10000
        });
        const slot = activityService.createSlot(act.id, { startTime: '10:00', endTime: '12:00', capacity: 10 });
        db.prepare("INSERT INTO registrations (student_id, slot_id, status) VALUES (?, ?, 'registered')").run(stud1.id, slot.id);
        db.prepare("INSERT INTO registrations (student_id, slot_id, status) VALUES (?, ?, 'registered')").run(stud2.id, slot.id);

        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, `/admin/activities/${act.id}/cancel`);

        const failNoReason = await agent.post(`/admin/activities/${act.id}/cancel`).type('form').send({ _csrf, reason: '   ' });
        assert.equal(failNoReason.status, 400);

        const okCancel = await agent.post(`/admin/activities/${act.id}/cancel`).type('form').send({ _csrf, reason: 'Otkazano zbog renoviranja' });
        assert.equal(okCancel.status, 302);
        assert.equal(activityService.findById(act.id).status, 'cancelled');

        const notifications = db.prepare('SELECT user_id, message FROM notifications').all();
        // U Fazi 5 obaveštenje dobijaju oba prijavljena studenta I odgovorni profesor (ukupno 3)
        assert.equal(notifications.length, 3);
        assert.ok(notifications.every((n) => n.message.includes('Otkazano zbog renoviranja')));
    });

    it('17. odbija brisanje završene aktivnosti', async () => {
        const completedId = db.prepare(`
            INSERT INTO activities (title, activity_date, duration_minutes, status)
            VALUES ('Završena promocija', '2025-01-10', 90, 'completed')
        `).run().lastInsertRowid;

        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, `/admin/activities/${completedId}/delete`);

        const res = await agent.post(`/admin/activities/${completedId}/delete`).type('form').send({ _csrf });
        assert.equal(res.status, 400);
        assert.ok(activityService.findById(completedId));
    });

    it('18. odbija smanjenje kapaciteta ispod broja već prijavljenih studenata', async () => {
        const act = activityService.createActivity({
            title: 'Hakaton',
            activityDate: '2028-07-01',
            durationMinutes: 240,
            plannedCost: 5000
        });
        const slot = activityService.createSlot(act.id, { startTime: '09:00', endTime: '13:00', capacity: 5 });
        db.prepare("INSERT INTO registrations (student_id, slot_id, status) VALUES (?, ?, 'registered')").run(stud1.id, slot.id);
        db.prepare("INSERT INTO registrations (student_id, slot_id, status) VALUES (?, ?, 'registered')").run(stud2.id, slot.id);

        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, `/admin/activities/${act.id}/slots/${slot.id}/edit`);

        const resFail = await agent.post(`/admin/activities/${act.id}/slots/${slot.id}`).type('form').send({
            _csrf, startTime: '09:00', endTime: '13:00', capacity: '1'
        });
        assert.equal(resFail.status, 400);
        assert.equal(activityService.findSlotById(slot.id, act.id).capacity, 5);
    });

    it('19. odbija brisanje lokacije koja se koristi u aktivnosti', async () => {
        activityService.createActivity({
            title: 'Poseta školi',
            activityDate: '2028-08-01',
            durationMinutes: 90,
            locationId: loc.id,
            plannedCost: 2000
        });

        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, `/admin/locations/${loc.id}/delete`);

        const res = await agent.post(`/admin/locations/${loc.id}/delete`).type('form').send({ _csrf });
        assert.equal(res.status, 400);
        assert.match(res.text, /koristi u 1 aktivnosti/);
        assert.ok(locationService.findById(loc.id));
    });

    it('20. odbija završavanje aktivnosti čiji datum još nije prošao', async () => {
        const futureAct = activityService.createActivity({
            title: 'Budući sajam',
            activityDate: '2028-09-15',
            durationMinutes: 120,
            plannedCost: 8000
        });

        const agent = request.agent(app);
        await loginAs(agent, 'admin1', 'AdminPassword1');
        const _csrf = await getCsrf(agent, `/admin/activities/${futureAct.id}`);

        const res = await agent.post(`/admin/activities/${futureAct.id}/complete`).type('form').send({
            _csrf, resultNotes: 'Prerano završeno'
        });
        assert.equal(res.status, 400);
        assert.equal(activityService.findById(futureAct.id).status, 'planned');
    });
});
