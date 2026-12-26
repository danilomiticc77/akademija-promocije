const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const session = require('express-session');

const { createDatabase } = require('../db/database');
const UserService = require('../services/userService');
const ActivityService = require('../services/activityService');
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

describe('Obrasci projektovanja — završni HTTP scenariji od kraja do kraja (Korak 5.4)', () => {
    let db;
    let bus;
    let tempDir;
    let logPath;
    let app;
    let userService;
    let activityService;
    let notificationService;
    let admin;
    let prof;
    let stud1;
    let stud2;
    let act;
    let slot;

    beforeEach(() => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akademija-patterns-e2e-'));
        logPath = path.join(tempDir, 'events.log');
        db = createDatabase(':memory:');
        bus = new AppEventBus();
        userService = new UserService(db);
        activityService = new ActivityService(db, bus);
        notificationService = new NotificationService(db);

        admin = userService.createUser({
            firstName: 'Admin', lastName: 'Glavni', username: 'e2e_admin',
            email: 'e2e_admin@akademija.test', password: 'AdminPassword1', role: 'admin'
        });
        prof = userService.createUser({
            firstName: 'Petar', lastName: 'Prof', username: 'e2e_prof',
            email: 'e2e_prof@akademija.test', password: 'ProfPassword1', role: 'professor', department: 'IT'
        });
        stud1 = userService.createUser({
            firstName: 'Milica', lastName: 'Stud', username: 'e2e_stud1',
            email: 'e2e_stud1@akademija.test', password: 'StudPassword1', role: 'student', studyProgram: 'SI'
        });
        stud2 = userService.createUser({
            firstName: 'Nikola', lastName: 'Stud', username: 'e2e_stud2',
            email: 'e2e_stud2@akademija.test', password: 'StudPassword1', role: 'student', studyProgram: 'IT'
        });

        act = activityService.createActivity({
            title: 'Dan otvorenih vrata E2E',
            activityDate: '2028-11-15',
            durationMinutes: 180,
            professorId: prof.id,
            plannedCost: 12000
        });
        slot = activityService.createSlot(act.id, { startTime: '10:00', endTime: '13:00', capacity: 5 });

        app = createApp({
            db,
            sessionStore: new session.MemoryStore(),
            eventBus: bus,
            eventLogPath: logPath
        });
    });

    afterEach(() => {
        db.close();
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    function readLogEntries() {
        if (!fs.existsSync(logPath)) {
            return [];
        }
        return fs.readFileSync(logPath, 'utf8')
            .trim()
            .split('\n')
            .filter(Boolean)
            .map((line) => JSON.parse(line));
    }

    it('E2E 1: student se prijavljuje preko HTTP rute sa CSRF — obaveštenja za studenta i profesora i red u dnevniku', async () => {
        const studAgent = request.agent(app);
        await loginAs(studAgent, 'e2e_stud1', 'StudPassword1');

        const detailPage = await studAgent.get(`/student/activities/${act.id}`);
        assert.equal(detailPage.status, 200);
        const _csrf = extractCsrfToken(detailPage.text);

        const regRes = await studAgent
            .post(`/student/slots/${slot.id}/register`)
            .type('form')
            .send({ _csrf, activityId: act.id });
        assert.equal(regRes.status, 302);

        const studNotifs = notificationService.listForUser(stud1.id);
        const profNotifs = notificationService.listForUser(prof.id);
        assert.equal(studNotifs.length, 1);
        assert.equal(profNotifs.length, 1);
        assert.equal(studNotifs[0].type, 'registration');
        assert.equal(profNotifs[0].type, 'professor_registration_update');

        const logs = readLogEntries();
        assert.equal(logs.length, 1);
        assert.equal(logs[0].event, 'registration.created');
        assert.equal(logs[0].payload.studentId, stud1.id);
    });

    it('E2E 2: profesor uklanja studenta sa razlogom preko HTTP rute sa CSRF — student dobija obaveštenje sa razlogom', async () => {
        const studAgent = request.agent(app);
        await loginAs(studAgent, 'e2e_stud1', 'StudPassword1');
        const detailPage = await studAgent.get(`/student/activities/${act.id}`);
        await studAgent
            .post(`/student/slots/${slot.id}/register`)
            .type('form')
            .send({ _csrf: extractCsrfToken(detailPage.text), activityId: act.id });

        const reg = db.prepare('SELECT id FROM registrations WHERE student_id = ? AND slot_id = ?').get(stud1.id, slot.id);
        assert.ok(reg);

        const profAgent = request.agent(app);
        await loginAs(profAgent, 'e2e_prof', 'ProfPassword1');
        const myActPage = await profAgent.get(`/professor/my-activities/${act.id}`);
        assert.equal(myActPage.status, 200);

        const removeRes = await profAgent
            .post(`/professor/registrations/${reg.id}/remove`)
            .type('form')
            .send({
                _csrf: extractCsrfToken(myActPage.text),
                activityId: act.id,
                reason: 'Nije dostavio saglasnost'
            });
        assert.equal(removeRes.status, 302);

        const updatedReg = db.prepare('SELECT status, reason FROM registrations WHERE id = ?').get(reg.id);
        assert.equal(updatedReg.status, 'removed');
        assert.equal(updatedReg.reason, 'Nije dostavio saglasnost');

        const studNotifs = notificationService.listForUser(stud1.id);
        assert.ok(studNotifs.some((n) => n.type === 'removed' && n.message.includes('Nije dostavio saglasnost')));

        const logs = readLogEntries();
        assert.ok(logs.some((e) => e.event === 'registration.removed' && e.payload.reason === 'Nije dostavio saglasnost'));
    });

    it('E2E 3: admin otkazuje aktivnost sa prijavama preko HTTP rute sa CSRF — svi prijavljeni i profesor dobijaju obaveštenje', async () => {
        const s1 = request.agent(app);
        await loginAs(s1, 'e2e_stud1', 'StudPassword1');
        const p1 = await s1.get(`/student/activities/${act.id}`);
        await s1.post(`/student/slots/${slot.id}/register`).type('form').send({ _csrf: extractCsrfToken(p1.text), activityId: act.id });

        const s2 = request.agent(app);
        await loginAs(s2, 'e2e_stud2', 'StudPassword1');
        const p2 = await s2.get(`/student/activities/${act.id}`);
        await s2.post(`/student/slots/${slot.id}/register`).type('form').send({ _csrf: extractCsrfToken(p2.text), activityId: act.id });

        const adminAgent = request.agent(app);
        await loginAs(adminAgent, 'e2e_admin', 'AdminPassword1');
        const adminActPage = await adminAgent.get(`/admin/activities/${act.id}`);
        assert.equal(adminActPage.status, 200);

        const cancelRes = await adminAgent
            .post(`/admin/activities/${act.id}/cancel`)
            .type('form')
            .send({
                _csrf: extractCsrfToken(adminActPage.text),
                reason: 'Tehnički radovi u sali'
            });
        assert.equal(cancelRes.status, 302);

        const updatedAct = db.prepare('SELECT status FROM activities WHERE id = ?').get(act.id);
        assert.equal(updatedAct.status, 'cancelled');

        assert.ok(notificationService.listForUser(stud1.id).some((n) => n.type === 'activity_cancelled' && n.message.includes('Tehnički radovi u sali')));
        assert.ok(notificationService.listForUser(stud2.id).some((n) => n.type === 'activity_cancelled' && n.message.includes('Tehnički radovi u sali')));
        assert.ok(notificationService.listForUser(prof.id).some((n) => n.type === 'activity_cancelled' && n.message.includes('Tehnički radovi u sali')));

        const logs = readLogEntries();
        assert.ok(logs.some((e) => e.event === 'activity.cancelled' && e.payload.reason === 'Tehnički radovi u sali'));
    });
});
