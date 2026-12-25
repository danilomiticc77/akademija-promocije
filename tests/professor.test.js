const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const session = require('express-session');

const { createDatabase } = require('../db/database');
const UserService = require('../services/userService');
const ActivityService = require('../services/activityService');
const RegistrationService = require('../services/registrationService');
const FeedbackService = require('../services/feedbackService');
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

describe('Profesor panel, vlasništvo, statistika i provera učešća (Korak 4.3)', () => {
    let db;
    let userService;
    let activityService;
    let registrationService;
    let feedbackService;
    let app;
    let admin;
    let prof1;
    let prof2;
    let stud1;
    let stud2;
    let blockedStud;
    let myAct;
    let mySlot;
    let otherAct;
    let otherSlot;

    beforeEach(() => {
        db = createDatabase(':memory:');
        userService = new UserService(db);
        activityService = new ActivityService(db);
        registrationService = new RegistrationService(db);
        feedbackService = new FeedbackService(db);

        admin = userService.createUser({
            firstName: 'Jelena', lastName: 'Admin', username: 'admin1',
            email: 'admin1@akademija.test', password: 'AdminPassword1', role: 'admin'
        });
        prof1 = userService.createUser({
            firstName: 'Dragan', lastName: 'Jedan', username: 'prof1',
            email: 'prof1@akademija.test', password: 'ProfPassword1', role: 'professor', department: 'IT'
        });
        prof2 = userService.createUser({
            firstName: 'Ivana', lastName: 'Dva', username: 'prof2',
            email: 'prof2@akademija.test', password: 'ProfPassword1', role: 'professor', department: 'SI'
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

        myAct = activityService.createActivity({
            title: 'Moja promocija', activityDate: '2028-05-20', durationMinutes: 90, professorId: prof1.id, plannedCost: 5000
        });
        mySlot = activityService.createSlot(myAct.id, { startTime: '10:00', endTime: '11:30', capacity: 2 });

        otherAct = activityService.createActivity({
            title: 'Tuđa promocija', activityDate: '2028-05-25', durationMinutes: 90, professorId: prof2.id, plannedCost: 5000
        });
        otherSlot = activityService.createSlot(otherAct.id, { startTime: '12:00', endTime: '13:30', capacity: 2 });

        app = createApp({ db, sessionStore: new session.MemoryStore() });
    });

    afterEach(() => {
        db.close();
    });

    it('1. profesor prijavljuje studenta na svoju aktivnost, a na tuđu dobija 403 (IDOR)', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'prof1', 'ProfPassword1');
        const _csrf = await getCsrf(agent, `/professor/my-activities/${myAct.id}`);

        const okRes = await agent.post(`/professor/slots/${mySlot.id}/register`).type('form').send({ _csrf, studentId: stud1.id });
        assert.equal(okRes.status, 302);
        assert.equal(registrationService.getFreeSlots(mySlot.id), 1);

        const idorRes = await agent.post(`/professor/slots/${otherSlot.id}/register`).type('form').send({ _csrf, studentId: stud1.id });
        assert.equal(idorRes.status, 403);
    });

    it('2. pravila kapaciteta i duplikata važe i kada prijavljuje profesor', () => {
        const oneSlot = activityService.createSlot(myAct.id, { startTime: '14:00', endTime: '15:00', capacity: 1 });
        registrationService.register(stud1.id, oneSlot.id, prof1.id);

        assert.throws(() => registrationService.register(stud1.id, oneSlot.id, prof1.id), /već prijavljen/);
        assert.throws(() => registrationService.register(stud2.id, oneSlot.id, prof1.id), /popunjen/);
    });

    it('3. neaktivan ili blokiran student ne može da se prijavi preko profesora', () => {
        assert.throws(() => registrationService.register(blockedStud.id, mySlot.id, prof1.id), /nije aktivan/);
    });

    it('4. uklanjanje bez razloga se odbija, sa razlogom radi i stvara obaveštenje', async () => {
        const reg = registrationService.register(stud1.id, mySlot.id, prof1.id);

        const agent = request.agent(app);
        await loginAs(agent, 'prof1', 'ProfPassword1');
        const _csrf = await getCsrf(agent, `/professor/my-activities/${myAct.id}`);

        await agent.post(`/professor/registrations/${reg.id}/remove`).type('form').send({ _csrf, activityId: myAct.id, reason: '   ' });
        assert.equal(db.prepare('SELECT status FROM registrations WHERE id = ?').get(reg.id).status, 'registered');

        const okRemove = await agent.post(`/professor/registrations/${reg.id}/remove`).type('form').send({ _csrf, activityId: myAct.id, reason: 'Promena rasporeda' });
        assert.equal(okRemove.status, 302);
        assert.equal(db.prepare('SELECT status FROM registrations WHERE id = ?').get(reg.id).status, 'removed');

        const notif = db.prepare("SELECT message FROM notifications WHERE user_id = ? AND type = 'removed'").get(stud1.id);
        assert.ok(notif);
        assert.match(notif.message, /Promena rasporeda/);
    });

    it('5. student uklonjen od profesora može ponovo da se prijavi ako ima mesta', () => {
        const reg = registrationService.register(stud1.id, mySlot.id, prof1.id);
        registrationService.remove(reg.id, prof1.id, 'Privremeno uklonjen');
        const reReg = registrationService.register(stud1.id, mySlot.id, stud1.id);
        assert.equal(reReg.id, reg.id);
        assert.equal(reReg.status, 'registered');
    });

    it('6. izmena kapaciteta: svoja aktivnost radi, tuđa 403, ispod prijavljenih i završena se odbija', async () => {
        registrationService.register(stud1.id, mySlot.id, stud1.id);
        registrationService.register(stud2.id, mySlot.id, stud2.id);

        const compId = db.prepare("INSERT INTO activities (title, activity_date, duration_minutes, status, professor_id) VALUES ('Završena', '2025-01-01', 60, 'completed', ?)").run(prof1.id).lastInsertRowid;
        const compSlotId = db.prepare("INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '10:00', '11:00', 5)").run(compId).lastInsertRowid;

        const agent = request.agent(app);
        await loginAs(agent, 'prof1', 'ProfPassword1');
        const _csrf = await getCsrf(agent, `/professor/my-activities/${myAct.id}`);

        // Ispod broja prijavljenih (1 < 2) -> ostaje 2
        await agent.post(`/professor/activities/${myAct.id}/slots/${mySlot.id}`).type('form').send({ _csrf, capacity: '1' });
        assert.equal(activityService.findSlotById(mySlot.id).capacity, 2);

        // Povećanje na 5 radi
        const okRes = await agent.post(`/professor/activities/${myAct.id}/slots/${mySlot.id}`).type('form').send({ _csrf, capacity: '5' });
        assert.equal(okRes.status, 302);
        assert.equal(activityService.findSlotById(mySlot.id).capacity, 5);

        // Tuđa aktivnost -> 403
        const idorRes = await agent.post(`/professor/activities/${otherAct.id}/slots/${otherSlot.id}`).type('form').send({ _csrf, capacity: '10' });
        assert.equal(idorRes.status, 403);

        // Završena aktivnost -> kapacitet ostaje 5
        await agent.post(`/professor/activities/${compId}/slots/${compSlotId}`).type('form').send({ _csrf, capacity: '10' });
        assert.equal(activityService.findSlotById(compSlotId).capacity, 5);
    });

    it('7. statistika realizacije profesora vraća tačne brojeve i zbir', () => {
        const reg1 = registrationService.register(stud1.id, mySlot.id, stud1.id);
        const reg2 = registrationService.register(stud2.id, mySlot.id, stud2.id);
        registrationService.cancel(reg2.id, stud2.id, 'Kolokvijum');

        const { items, totals } = activityService.listProfessorActivitiesWithStats(prof1.id);
        assert.equal(items.length, 1);
        assert.equal(items[0].total_capacity, 2);
        assert.equal(items[0].registered_count, 1);
        assert.equal(items[0].cancelled_count, 1);
        assert.equal(items[0].fillPercent, 50);
        assert.equal(totals.totalCapacity, 2);
        assert.equal(totals.registeredCount, 1);
        assert.equal(totals.fillPercent, 50);
        assert.ok(reg1.id > 0);
    });

    it('8. provera učešća: profesor samo svoje, admin sve, student ne može', async () => {
        const compMyId = db.prepare("INSERT INTO activities (title, activity_date, duration_minutes, status, professor_id) VALUES ('Moja Završena', '2025-01-01', 60, 'completed', ?)").run(prof1.id).lastInsertRowid;
        const compMySlot = db.prepare("INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '10:00', '11:00', 5)").run(compMyId).lastInsertRowid;
        const regMy = db.prepare("INSERT INTO registrations (student_id, slot_id, status) VALUES (?, ?, 'registered')").run(stud1.id, compMySlot).lastInsertRowid;
        const fbMy = feedbackService.submitStudentFeedback(regMy, stud1.id, { confirmed: 'da', comment: 'Super' });

        const compOtherId = db.prepare("INSERT INTO activities (title, activity_date, duration_minutes, status, professor_id) VALUES ('Tuđa Završena', '2025-01-01', 60, 'completed', ?)").run(prof2.id).lastInsertRowid;
        const compOtherSlot = db.prepare("INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '10:00', '11:00', 5)").run(compOtherId).lastInsertRowid;
        const regOther = db.prepare("INSERT INTO registrations (student_id, slot_id, status) VALUES (?, ?, 'registered')").run(stud1.id, compOtherSlot).lastInsertRowid;
        const fbOther = feedbackService.submitStudentFeedback(regOther, stud1.id, { confirmed: 'da', comment: 'Ok' });

        // Student ne može
        assert.throws(() => feedbackService.verifyFeedback(fbMy.id, stud1), (err) => err.statusCode === 403);

        // Profesor1 proverava svoje, a tuđe odbija (403)
        const profAgent = request.agent(app);
        await loginAs(profAgent, 'prof1', 'ProfPassword1');
        const profCsrf = await getCsrf(profAgent, `/professor/my-activities/${compMyId}`);

        const okVerify = await profAgent.post(`/professor/feedback/${fbMy.id}/verify`).type('form').send({ _csrf: profCsrf, activityId: compMyId });
        assert.equal(okVerify.status, 302);
        assert.equal(db.prepare('SELECT checked_by FROM participation_feedback WHERE id = ?').get(fbMy.id).checked_by, prof1.id);

        const failVerify = await profAgent.post(`/professor/feedback/${fbOther.id}/verify`).type('form').send({ _csrf: profCsrf, activityId: compOtherId });
        assert.equal(failVerify.status, 403);

        // Admin može da proveri bilo koju povratnu informaciju
        const adminAgent = request.agent(app);
        await loginAs(adminAgent, 'admin1', 'AdminPassword1');
        const adminCsrf = await getCsrf(adminAgent, `/admin/activities/${compOtherId}`);
        const adminVerify = await adminAgent.post(`/admin/feedback/${fbOther.id}/verify`).type('form').send({ _csrf: adminCsrf, activityId: compOtherId });
        assert.equal(adminVerify.status, 302);
        assert.equal(db.prepare('SELECT checked_by FROM participation_feedback WHERE id = ?').get(fbOther.id).checked_by, admin.id);
    });

    it('9. student i admin dobijaju 403 na /professor/* rutama', async () => {
        for (const [u, p] of [['stud1', 'StudPassword1'], ['admin1', 'AdminPassword1']]) {
            const agent = request.agent(app);
            await loginAs(agent, u, p);

            assert.equal((await agent.get('/professor')).status, 403);
            assert.equal((await agent.get('/professor/activities')).status, 403);
            assert.equal((await agent.get('/professor/my-activities')).status, 403);
            assert.equal((await agent.get('/professor/profile')).status, 403);
        }
    });

    it('10. POST bez CSRF tokena se odbija statusom 403', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'prof1', 'ProfPassword1');

        const res = await agent.post(`/professor/slots/${mySlot.id}/register`).type('form').send({ studentId: stud1.id });
        assert.equal(res.status, 403);
    });

    it('11. profesor dodaje termin na svoju aktivnost (radi), na tuđu (403), na otkazanu/završenu (odbijeno)', async () => {
        const cancelledId = db.prepare("INSERT INTO activities (title, activity_date, duration_minutes, status, professor_id) VALUES ('Otkazana', '2028-09-01', 60, 'cancelled', ?)").run(prof1.id).lastInsertRowid;
        const completedId = db.prepare("INSERT INTO activities (title, activity_date, duration_minutes, status, professor_id) VALUES ('Završena', '2025-01-01', 60, 'completed', ?)").run(prof1.id).lastInsertRowid;

        const agent = request.agent(app);
        await loginAs(agent, 'prof1', 'ProfPassword1');
        const _csrf = await getCsrf(agent, `/professor/my-activities/${myAct.id}`);

        // Svoja planirana aktivnost -> uspešno dodavanje
        const addOk = await agent.post(`/professor/activities/${myAct.id}/slots`).type('form').send({
            _csrf, startTime: '14:00', endTime: '16:00', capacity: '8'
        });
        assert.equal(addOk.status, 302);
        assert.equal(activityService.listSlotsForActivity(myAct.id).length, 2);

        // Pogrešan vremenski opseg (početak >= kraj) -> ne dodaje se
        await agent.post(`/professor/activities/${myAct.id}/slots`).type('form').send({
            _csrf, startTime: '16:00', endTime: '14:00', capacity: '8'
        });
        assert.equal(activityService.listSlotsForActivity(myAct.id).length, 2);

        // Tuđa aktivnost -> 403
        const addOther = await agent.post(`/professor/activities/${otherAct.id}/slots`).type('form').send({
            _csrf, startTime: '14:00', endTime: '16:00', capacity: '8'
        });
        assert.equal(addOther.status, 403);
        assert.equal(activityService.listSlotsForActivity(otherAct.id).length, 1);

        // Otkazana i završena -> odbijeno (ne dodaje se nijedan termin)
        await agent.post(`/professor/activities/${cancelledId}/slots`).type('form').send({
            _csrf, startTime: '14:00', endTime: '16:00', capacity: '8'
        });
        await agent.post(`/professor/activities/${completedId}/slots`).type('form').send({
            _csrf, startTime: '14:00', endTime: '16:00', capacity: '8'
        });
        assert.equal(activityService.listSlotsForActivity(cancelledId).length, 0);
        assert.equal(activityService.listSlotsForActivity(completedId).length, 0);
    });

    it('12. profesor briše prazan termin, a termin sa prijavama ne može da obriše', async () => {
        const emptySlot = activityService.createSlot(myAct.id, { startTime: '16:00', endTime: '18:00', capacity: 6 });
        registrationService.register(stud1.id, mySlot.id, stud1.id);

        const agent = request.agent(app);
        await loginAs(agent, 'prof1', 'ProfPassword1');
        const _csrf = await getCsrf(agent, `/professor/my-activities/${myAct.id}`);

        // Termin sa prijavom -> odbijeno, ostaje u bazi
        await agent.post(`/professor/activities/${myAct.id}/slots/${mySlot.id}/delete`).type('form').send({ _csrf });
        assert.ok(activityService.findSlotById(mySlot.id, myAct.id));

        // Prazan termin -> uspešno obrisan
        const delEmpty = await agent.post(`/professor/activities/${myAct.id}/slots/${emptySlot.id}/delete`).type('form').send({ _csrf });
        assert.equal(delEmpty.status, 302);
        assert.equal(activityService.findSlotById(emptySlot.id, myAct.id), null);
    });
});
