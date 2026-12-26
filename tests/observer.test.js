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
const EVENTS = require('../patterns/observer/events');
const registerObservers = require('../patterns/observer/registerObservers');

describe('Observer obrazac za događaje (Korak 5.2)', () => {
    let db;
    let bus;
    let tempDir;
    let logPath;
    let userService;
    let notificationService;
    let activityService;
    let registrationService;
    let observers;
    let admin;
    let prof;
    let stud1;
    let stud2;
    let act;
    let slot;

    beforeEach(() => {
        db = createDatabase(':memory:');
        bus = new AppEventBus();
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akademija-obs-'));
        logPath = path.join(tempDir, 'events.log');

        userService = new UserService(db);
        notificationService = new NotificationService(db);
        activityService = new ActivityService(db, bus);
        registrationService = new RegistrationService(db, bus);

        observers = registerObservers(bus, {
            notificationService,
            logPath,
            logger: { error: () => {} }
        });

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

        act = activityService.createActivity({
            title: 'Hakaton Akademije',
            description: 'Početni opis',
            activityDate: '2028-06-15',
            durationMinutes: 180,
            professorId: prof.id,
            plannedCost: 15000
        }, admin.id);
        slot = activityService.createSlot(act.id, { startTime: '10:00', endTime: '13:00', capacity: 2 });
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

    it('1. uspešna prijava objavljuje registration.created tačno jednom sa tačnim podacima', () => {
        const seen = [];
        bus.on(EVENTS.REGISTRATION_CREATED, (p) => seen.push(p));

        registrationService.register(stud1.id, slot.id, stud1.id);

        assert.equal(seen.length, 1);
        assert.equal(seen[0].studentId, stud1.id);
        assert.equal(seen[0].slotId, slot.id);
        assert.equal(seen[0].activityId, act.id);
        assert.equal(seen[0].professorId, prof.id);
        assert.equal(seen[0].byProfessor, false);
    });

    it('2. neuspešna prijava (duplikat / popunjen termin) ne objavljuje događaj i ne stvara obaveštenje', () => {
        const oneSlot = activityService.createSlot(act.id, { startTime: '14:00', endTime: '16:00', capacity: 1 });
        const seen = [];
        bus.on(EVENTS.REGISTRATION_CREATED, (p) => seen.push(p));

        registrationService.register(stud1.id, oneSlot.id, stud1.id);
        const notifCountAfterFirst = db.prepare('SELECT COUNT(*) AS c FROM notifications').get().c;

        assert.throws(() => registrationService.register(stud1.id, oneSlot.id, stud1.id), /već prijavljen/);
        assert.throws(() => registrationService.register(stud2.id, oneSlot.id, stud2.id), /popunjen/);

        assert.equal(seen.length, 1);
        assert.equal(db.prepare('SELECT COUNT(*) AS c FROM notifications').get().c, notifCountAfterFirst);
    });

    it('3. oba posmatrača reaguju na isti događaj (obaveštenja u bazi i JSON red u dnevniku)', () => {
        registrationService.register(stud1.id, slot.id, stud1.id);

        const studNotifs = notificationService.listForUser(stud1.id);
        const profNotifs = notificationService.listForUser(prof.id);
        assert.equal(studNotifs.length, 1);
        assert.equal(profNotifs.length, 1);

        const logs = readLogEntries();
        assert.equal(logs.length, 1);
        assert.equal(logs[0].event, EVENTS.REGISTRATION_CREATED);
        assert.equal(logs[0].payload.studentId, stud1.id);
    });

    it('4. posmatrač koji baca grešku ne ruši prijavu ni drugog posmatrača', () => {
        const brokenBus = new AppEventBus();
        const brokenNotifService = {
            create() {
                throw new Error('Simulirani pad upisa obaveštenja');
            }
        };
        const localReg = new RegistrationService(db, brokenBus);
        const localObs = registerObservers(brokenBus, {
            notificationService: brokenNotifService,
            logPath,
            logger: { error: () => {} }
        });

        // Prijava uspeva uprkos grešci u NotificationObserver-u
        const res = localReg.register(stud1.id, slot.id, stud1.id);
        assert.equal(res.status, 'registered');
        assert.equal(db.prepare('SELECT COUNT(*) AS c FROM registrations').get().c, 1);

        // EventLogObserver je i dalje zabeležio događaj
        const logs = readLogEntries();
        assert.equal(logs.length, 1);
        assert.equal(logs[0].event, EVENTS.REGISTRATION_CREATED);

        localObs.unregister();
    });

    it('5. otkazivanje i uklanjanje objavljuju svoje događaje sa razlogom', () => {
        const reg1 = registrationService.register(stud1.id, slot.id, stud1.id);
        registrationService.cancel(reg1.id, stud1.id, 'Kolokvijum');

        const reg2 = registrationService.register(stud2.id, slot.id, prof.id);
        registrationService.remove(reg2.id, prof.id, 'Promena plana');

        const logs = readLogEntries();
        const cancelLog = logs.find((l) => l.event === EVENTS.REGISTRATION_CANCELLED);
        const removeLog = logs.find((l) => l.event === EVENTS.REGISTRATION_REMOVED);

        assert.ok(cancelLog);
        assert.equal(cancelLog.payload.reason, 'Kolokvijum');
        assert.ok(removeLog);
        assert.equal(removeLog.payload.reason, 'Promena plana');
    });

    it('6. otkazivanje aktivnosti obaveštava aktivno prijavljene i profesora, ali ne i otkazane', () => {
        registrationService.register(stud1.id, slot.id, stud1.id);
        const reg2 = registrationService.register(stud2.id, slot.id, stud2.id);
        registrationService.cancel(reg2.id, stud2.id, 'Odustao');

        activityService.cancelActivity(act.id, 'Renoviranje sale', admin.id);

        const stud1Cancel = notificationService.listForUser(stud1.id).filter((n) => n.type === 'activity_cancelled');
        const stud2Cancel = notificationService.listForUser(stud2.id).filter((n) => n.type === 'activity_cancelled');
        const profCancel = notificationService.listForUser(prof.id).filter((n) => n.type === 'activity_cancelled');

        assert.equal(stud1Cancel.length, 1);
        assert.equal(stud2Cancel.length, 0);
        assert.equal(profCancel.length, 1);
    });

    it('7. promena datuma/termina objavljuje activity.rescheduled, a izmena samo opisa ne', () => {
        registrationService.register(stud1.id, slot.id, stud1.id);

        // Izmena samo opisa -> NE objavljuje activity.rescheduled
        activityService.updateActivity(act.id, {
            title: act.title,
            description: 'Novi opis',
            activityDate: act.activity_date,
            durationMinutes: act.duration_minutes,
            professorId: prof.id,
            plannedCost: act.planned_cost
        });
        assert.equal(readLogEntries().filter((l) => l.event === EVENTS.ACTIVITY_RESCHEDULED).length, 0);

        // Promena datuma -> objavljuje activity.rescheduled sa starim i novim datumom
        activityService.updateActivity(act.id, {
            title: act.title,
            description: 'Novi opis',
            activityDate: '2028-06-20',
            durationMinutes: act.duration_minutes,
            professorId: prof.id,
            plannedCost: act.planned_cost,
            actorId: admin.id
        });
        // Promena vremena termina -> objavljuje activity.rescheduled sa starim i novim vremenom
        activityService.updateSlot(act.id, slot.id, {
            startTime: '11:00',
            endTime: '14:00',
            capacity: slot.capacity,
            actorId: admin.id
        });

        const rescheduledLogs = readLogEntries().filter((l) => l.event === EVENTS.ACTIVITY_RESCHEDULED);
        assert.equal(rescheduledLogs.length, 2);
        assert.equal(rescheduledLogs[0].payload.oldSchedule, '2028-06-15');
        assert.equal(rescheduledLogs[0].payload.newSchedule, '2028-06-20');
        assert.match(rescheduledLogs[1].payload.oldSchedule, /10:00–13:00/);
        assert.match(rescheduledLogs[1].payload.newSchedule, /11:00–14:00/);
    });

    it('8. uklonjen posmatrač (off) više ne reaguje na događaje', () => {
        observers.unregister();
        registrationService.register(stud1.id, slot.id, stud1.id);

        assert.equal(db.prepare('SELECT COUNT(*) AS c FROM notifications').get().c, 0);
        assert.equal(readLogEntries().length, 0);
    });

    it('9. akter (profesor koji prijavljuje studenta) ne dobija obaveštenje o sopstvenoj akciji', () => {
        registrationService.register(stud1.id, slot.id, prof.id);

        assert.equal(notificationService.listForUser(stud1.id).length, 1);
        assert.match(notificationService.listForUser(stud1.id)[0].message, /od strane profesora/);
        assert.equal(notificationService.listForUser(prof.id).length, 0);
    });
});
