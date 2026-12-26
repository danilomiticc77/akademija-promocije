const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { createDatabase } = require('../db/database');
const UserService = require('../services/userService');
const ActivityService = require('../services/activityService');
const RegistrationService = require('../services/registrationService');
const NotificationService = require('../services/notificationService');
const { AppEventBus } = require('../patterns/observer/eventBus');
const registerObservers = require('../patterns/observer/registerObservers');
const RegistrationFacade = require('../patterns/facade/RegistrationFacade');

describe('Facade obrazac — RegistrationFacade (Korak 5.3)', () => {
    let db;
    let bus;
    let observers;
    let tempDir;
    let logPath;
    let userService;
    let activityService;
    let registrationService;
    let notificationService;
    let facade;
    let prof1;
    let prof2;
    let stud1;
    let stud2;
    let blockedStud;
    let act;
    let slot;

    beforeEach(() => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akademija-facade-'));
        logPath = path.join(tempDir, 'events.log');
        db = createDatabase(':memory:');
        bus = new AppEventBus();
        userService = new UserService(db);
        activityService = new ActivityService(db, bus);
        registrationService = new RegistrationService(db, bus);
        notificationService = new NotificationService(db);
        observers = registerObservers(bus, { notificationService, logPath });
        facade = new RegistrationFacade(registrationService);

        prof1 = userService.createUser({
            firstName: 'Marko', lastName: 'Prof', username: 'f_prof1',
            email: 'f_prof1@akademija.test', password: 'Password1', role: 'professor', department: 'IT'
        });
        prof2 = userService.createUser({
            firstName: 'Jelena', lastName: 'Prof', username: 'f_prof2',
            email: 'f_prof2@akademija.test', password: 'Password1', role: 'professor', department: 'SI'
        });
        stud1 = userService.createUser({
            firstName: 'Luka', lastName: 'Stud', username: 'f_stud1',
            email: 'f_stud1@akademija.test', password: 'Password1', role: 'student', studyProgram: 'SI'
        });
        stud2 = userService.createUser({
            firstName: 'Ana', lastName: 'Stud', username: 'f_stud2',
            email: 'f_stud2@akademija.test', password: 'Password1', role: 'student', studyProgram: 'IT'
        });
        blockedStud = userService.createUser({
            firstName: 'Blok', lastName: 'Stud', username: 'f_blk',
            email: 'f_blk@akademija.test', password: 'Password1', role: 'student', studyProgram: 'RN'
        });
        userService.changeStatus(blockedStud.id, 'blocked');

        act = activityService.createActivity({
            title: 'Hakaton Akademije',
            activityDate: '2028-09-20',
            durationMinutes: 240,
            professorId: prof1.id,
            plannedCost: 15000
        });
        slot = activityService.createSlot(act.id, { startTime: '09:00', endTime: '13:00', capacity: 1 });
    });

    afterEach(() => {
        observers.unregister();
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

    it('1. uspešna prijava kroz fasadu pokreće ceo lanac (baza, obaveštenja, dnevnik)', () => {
        const res = facade.registerStudent(stud1.id, slot.id, stud1);

        assert.equal(res.ok, true);
        assert.equal(res.registration.status, 'registered');
        assert.equal(res.registration.freeSlotsAfter, 0);

        const rows = db.prepare('SELECT * FROM registrations WHERE student_id = ?').all(stud1.id);
        assert.equal(rows.length, 1);

        // Student i odgovorni profesor dobijaju obaveštenje preko Observer + Factory
        assert.equal(notificationService.listForUser(stud1.id).length, 1);
        assert.equal(notificationService.listForUser(prof1.id).length, 1);

        const logs = readLogEntries();
        assert.equal(logs.length, 1);
        assert.equal(logs[0].event, 'registration.created');
    });

    it('2. duplikat, popunjen termin, blokiran student, otkazana i prošla aktivnost vraćaju grešku bez upisa', () => {
        const first = facade.registerStudent(stud1.id, slot.id, stud1);
        assert.equal(first.ok, true);
        const notifsAfterFirst = db.prepare('SELECT COUNT(*) AS c FROM notifications').get().c;
        const logsAfterFirst = readLogEntries().length;

        const dup = facade.registerStudent(stud1.id, slot.id, stud1);
        assert.equal(dup.ok, false);
        assert.equal(dup.code, 'DUPLICATE_REGISTRATION');

        const full = facade.registerStudent(stud2.id, slot.id, stud2);
        assert.equal(full.ok, false);
        assert.equal(full.code, 'SLOT_FULL');

        const blk = facade.registerStudent(blockedStud.id, slot.id, blockedStud);
        assert.equal(blk.ok, false);
        assert.equal(blk.code, 'INACTIVE_STUDENT');

        const pastAct = activityService.createActivity({
            title: 'Prošla aktivnost',
            activityDate: '2028-10-05',
            durationMinutes: 60,
            professorId: prof1.id
        });
        db.prepare('UPDATE activities SET activity_date = ? WHERE id = ?').run('2020-01-10', pastAct.id);
        const pastSlot = activityService.createSlot(pastAct.id, { startTime: '10:00', endTime: '11:00', capacity: 5 });
        const pastRes = facade.registerStudent(stud2.id, pastSlot.id, stud2);
        assert.equal(pastRes.ok, false);
        assert.equal(pastRes.code, 'ACTIVITY_NOT_OPEN');

        const cancelAct = activityService.createActivity({
            title: 'Otkazana aktivnost',
            activityDate: '2028-10-10',
            durationMinutes: 60,
            professorId: prof1.id
        });
        const cancelSlot = activityService.createSlot(cancelAct.id, { startTime: '10:00', endTime: '11:00', capacity: 5 });
        activityService.cancelActivity(cancelAct.id, 'Nedostatak prostora', prof1.id);
        const cancelRes = facade.registerStudent(stud2.id, cancelSlot.id, stud2);
        assert.equal(cancelRes.ok, false);
        assert.equal(cancelRes.code, 'ACTIVITY_NOT_OPEN');

        // Nijedna neuspela prijava nije povećala broj prijava, obaveštenja ili log redova
        const regsCount = db.prepare('SELECT COUNT(*) AS c FROM registrations').get().c;
        assert.equal(regsCount, 1);
        assert.equal(db.prepare('SELECT COUNT(*) AS c FROM notifications').get().c, notifsAfterFirst + 0);
        assert.equal(readLogEntries().length, logsAfterFirst + 1); // +1 samo za activity.cancelled
    });

    it('3. otkazivanje i uklanjanje kroz fasadu rade po pravilima (razlog za uklanjanje obavezan)', () => {
        const reg = facade.registerStudent(stud1.id, slot.id, stud1);
        assert.equal(reg.ok, true);

        const cancelRes = facade.cancelRegistration(reg.registration.id, stud1, 'Službeni put');
        assert.equal(cancelRes.ok, true);
        assert.equal(cancelRes.registration.status, 'cancelled');

        const regAgain = facade.registerStudent(stud1.id, slot.id, stud1);
        assert.equal(regAgain.ok, true);

        const noReason = facade.removeStudent(regAgain.registration.id, prof1, '');
        assert.equal(noReason.ok, false);
        assert.equal(noReason.code, 'REASON_REQUIRED');

        const withReason = facade.removeStudent(regAgain.registration.id, prof1, 'Nije ispunio uslov');
        assert.equal(withReason.ok, true);
        assert.equal(withReason.registration.status, 'removed');

        const studNotifs = notificationService.listForUser(stud1.id);
        assert.ok(studNotifs.some((n) => n.type === 'removed' && n.message.includes('Nije ispunio uslov')));
    });

    it('4. profesor ne može da prijavi studenta na tuđu aktivnost kroz fasadu (IDOR)', () => {
        const res = facade.registerStudent(stud1.id, slot.id, prof2);
        assert.equal(res.ok, false);
        assert.equal(res.code, 'FORBIDDEN');
        assert.equal(res.statusCode, 403);
    });

    it('5. rute za prijavu (student.js i professor.js) ne uvoze niti koriste registrationService direktno', () => {
        const studentRoute = fs.readFileSync(path.join(__dirname, '..', 'routes', 'student.js'), 'utf8');
        const professorRoute = fs.readFileSync(path.join(__dirname, '..', 'routes', 'professor.js'), 'utf8');

        assert.equal(studentRoute.includes('registrationService'), false);
        assert.equal(professorRoute.includes('registrationService'), false);
        assert.equal(studentRoute.includes('registrationFacade'), true);
        assert.equal(professorRoute.includes('registrationFacade'), true);
    });

    it('6. istovremene prijave na poslednje mesto kroz fasadu: samo jedna uspeva', async () => {
        const results = await Promise.all([
            Promise.resolve().then(() => facade.registerStudent(stud1.id, slot.id, stud1)),
            Promise.resolve().then(() => facade.registerStudent(stud2.id, slot.id, stud2))
        ]);

        assert.equal(results.filter((r) => r.ok).length, 1);
        assert.equal(results.filter((r) => !r.ok && r.code === 'SLOT_FULL').length, 1);
        assert.equal(registrationService.getFreeSlots(slot.id), 0);
    });
});
