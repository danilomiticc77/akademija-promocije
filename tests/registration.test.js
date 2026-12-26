const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const session = require('express-session');

const { createDatabase } = require('../db/database');
const UserService = require('../services/userService');
const ActivityService = require('../services/activityService');
const RegistrationService = require('../services/registrationService');
const NotificationService = require('../services/notificationService');
const { AppEventBus } = require('../patterns/observer/eventBus');
const { createApp } = require('../app');

function extractCsrfToken(html) {
    const match = html.match(/name="_csrf"\s+value="([^"]+)"/);
    return match ? match[1] : '';
}

async function loginAs(agent, identifier, password) {
    const home = await agent.get('/');
    const _csrf = extractCsrfToken(home.text);
    return agent.post('/login').type('form').send({ _csrf, identifier, password });
}

describe('Jezgro prijavljivanja i obaveštenja (Korak 4.1)', () => {
    let db;
    let bus;
    let userService;
    let activityService;
    let registrationService;
    let notificationService;
    let app;
    let prof;
    let stud1;
    let stud2;
    let blockedStud;
    let inactiveStud;
    let plannedAct;
    let slot;

    beforeEach(() => {
        db = createDatabase(':memory:');
        bus = new AppEventBus();
        userService = new UserService(db);
        activityService = new ActivityService(db, bus);
        registrationService = new RegistrationService(db, bus);
        notificationService = new NotificationService(db);

        prof = userService.createUser({
            firstName: 'Dragan', lastName: 'Prof', username: 'prof1',
            email: 'prof1@akademija.test', password: 'ProfPassword1', role: 'professor', department: 'IT'
        });
        stud1 = userService.createUser({
            firstName: 'Luka', lastName: 'Student', username: 'stud1',
            email: 'stud1@akademija.test', password: 'StudPassword1', role: 'student', studyProgram: 'SI'
        });
        stud2 = userService.createUser({
            firstName: 'Ana', lastName: 'Student', username: 'stud2',
            email: 'stud2@akademija.test', password: 'StudPassword1', role: 'student', studyProgram: 'IT'
        });
        blockedStud = userService.createUser({
            firstName: 'Blok', lastName: 'Student', username: 'stud_blk',
            email: 'blk@akademija.test', password: 'StudPassword1', role: 'student', studyProgram: 'RN'
        });
        userService.changeStatus(blockedStud.id, 'blocked');

        inactiveStud = userService.createUser({
            firstName: 'Neakt', lastName: 'Student', username: 'stud_ina',
            email: 'ina@akademija.test', password: 'StudPassword1', role: 'student', studyProgram: 'RN'
        });
        userService.changeStatus(inactiveStud.id, 'inactive');

        plannedAct = activityService.createActivity({
            title: 'Sajam obrazovanja',
            activityDate: '2028-05-15',
            durationMinutes: 120,
            professorId: prof.id,
            plannedCost: 10000
        });
        slot = activityService.createSlot(plannedAct.id, { startTime: '10:00', endTime: '12:00', capacity: 2 });

        app = createApp({ db, sessionStore: new session.MemoryStore(), eventBus: bus, eventLogPath: null });
    });

    afterEach(() => {
        db.close();
    });

    it('1. uspešna prijava smanjuje broj slobodnih mesta', () => {
        assert.equal(registrationService.getFreeSlots(slot.id), 2);
        const res = registrationService.register(stud1.id, slot.id, stud1.id);
        assert.equal(res.status, 'registered');
        assert.equal(registrationService.getFreeSlots(slot.id), 1);
    });

    it('2. dupla prijava se odbija', () => {
        registrationService.register(stud1.id, slot.id, stud1.id);
        assert.throws(() => registrationService.register(stud1.id, slot.id, stud1.id), /već prijavljen/);
    });

    it('3. prijava na popunjen termin se odbija', () => {
        const oneSeatSlot = activityService.createSlot(plannedAct.id, { startTime: '13:00', endTime: '15:00', capacity: 1 });
        registrationService.register(stud1.id, oneSeatSlot.id, stud1.id);
        assert.throws(() => registrationService.register(stud2.id, oneSeatSlot.id, stud2.id), /popunjen/);
    });

    it('4. prijava na otkazanu, završenu i prošlu aktivnost se odbija', () => {
        const cancelledId = db.prepare("INSERT INTO activities (title, activity_date, duration_minutes, status) VALUES ('Otk', '2028-06-01', 60, 'cancelled')").run().lastInsertRowid;
        const cancelledSlot = db.prepare("INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '10:00', '11:00', 5)").run(cancelledId).lastInsertRowid;

        const completedId = db.prepare("INSERT INTO activities (title, activity_date, duration_minutes, status) VALUES ('Zav', '2025-01-01', 60, 'completed')").run().lastInsertRowid;
        const completedSlot = db.prepare("INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '10:00', '11:00', 5)").run(completedId).lastInsertRowid;

        const pastId = db.prepare("INSERT INTO activities (title, activity_date, duration_minutes, status) VALUES ('Prosla', '2025-02-01', 60, 'planned')").run().lastInsertRowid;
        const pastSlot = db.prepare("INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '10:00', '11:00', 5)").run(pastId).lastInsertRowid;

        assert.throws(() => registrationService.register(stud1.id, cancelledSlot, stud1.id), /planirane/);
        assert.throws(() => registrationService.register(stud1.id, completedSlot, stud1.id), /planirane/);
        assert.throws(() => registrationService.register(stud1.id, pastSlot, stud1.id), /budućnosti/);
    });

    it('5. prijava blokiranog ili deaktiviranog studenta se odbija', () => {
        assert.throws(() => registrationService.register(blockedStud.id, slot.id, blockedStud.id), /nije aktivan/);
        assert.throws(() => registrationService.register(inactiveStud.id, slot.id, inactiveStud.id), /nije aktivan/);
    });

    it('6. otkazivanje oslobađa mesto', () => {
        const reg = registrationService.register(stud1.id, slot.id, stud1.id);
        assert.equal(registrationService.getFreeSlots(slot.id), 1);

        const cancelled = registrationService.cancel(reg.id, stud1.id, 'Kolokvijum');
        assert.equal(cancelled.status, 'cancelled');
        assert.equal(registrationService.getFreeSlots(slot.id), 2);
    });

    it('7. ponovna prijava posle otkazivanja radi i poštuje kapacitet', () => {
        const oneSeatSlot = activityService.createSlot(plannedAct.id, { startTime: '15:00', endTime: '16:00', capacity: 1 });
        const reg = registrationService.register(stud1.id, oneSeatSlot.id, stud1.id);
        registrationService.cancel(reg.id, stud1.id, 'Greška');

        // Ako u međuvremenu drugi student zauzme poslednje mesto, reaktivacija se odbija
        const reg2 = registrationService.register(stud2.id, oneSeatSlot.id, stud2.id);
        assert.throws(() => registrationService.register(stud1.id, oneSeatSlot.id, stud1.id), /popunjen/);

        // Kada se mesto oslobodi, ponovna prijava reaktivira postojeći red bez UNIQUE greške
        registrationService.cancel(reg2.id, stud2.id, 'Odustao');
        const reReg = registrationService.register(stud1.id, oneSeatSlot.id, stud1.id);
        assert.equal(reReg.id, reg.id);
        assert.equal(reReg.status, 'registered');
        assert.equal(db.prepare('SELECT COUNT(*) AS c FROM registrations WHERE slot_id = ? AND student_id = ?').get(oneSeatSlot.id, stud1.id).c, 1);
    });

    it('8. student ne može da otkaže tuđu prijavu (IDOR)', () => {
        const reg = registrationService.register(stud1.id, slot.id, stud1.id);
        assert.throws(
            () => registrationService.cancel(reg.id, stud2.id, 'Tuđi zahtev'),
            (err) => err.statusCode === 403
        );
    });

    it('9. dve "istovremene" prijave na poslednje mesto: samo jedna uspeva', () => {
        const lastSeatSlot = activityService.createSlot(plannedAct.id, { startTime: '16:30', endTime: '17:30', capacity: 1 });

        const outcomes = [stud1.id, stud2.id].map((sid) => {
            try {
                registrationService.register(sid, lastSeatSlot.id, sid);
                return 'ok';
            } catch (err) {
                return 'rejected';
            }
        });

        assert.equal(outcomes.filter((o) => o === 'ok').length, 1);
        assert.equal(outcomes.filter((o) => o === 'rejected').length, 1);
        assert.equal(registrationService.getFreeSlots(lastSeatSlot.id), 0);
    });

    it('10. obaveštenja: korisnik vidi samo svoja i ne može da označi tuđe kao pročitano', async () => {
        registrationService.register(stud1.id, slot.id, stud1.id);
        const stud1Notif = notificationService.listForUser(stud1.id)[0];
        assert.ok(stud1Notif);

        const stud2Agent = request.agent(app);
        await loginAs(stud2Agent, 'stud2', 'StudPassword1');

        const page = await stud2Agent.get('/notifications');
        assert.equal(page.status, 200);
        assert.equal(page.text.includes(stud1Notif.message), false);

        const _csrf = extractCsrfToken(page.text);
        const markOther = await stud2Agent.post(`/notifications/${stud1Notif.id}/read`).type('form').send({ _csrf });
        assert.equal(markOther.status, 403);
        assert.equal(notificationService.countUnreadForUser(stud1.id), 1);
    });
});
