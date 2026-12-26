const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const { createDatabase } = require('../db/database');
const StatsService = require('../services/statsService');
const { round2 } = require('../services/statsService');

describe('StatsService — tačnost proračuna i zamke (Korak 6.1)', () => {
    let db;
    let statsService;

    beforeEach(() => {
        db = createDatabase(':memory:');
        statsService = new StatsService(db);

        // Kreiramo 6 studenata
        const insertUser = db.prepare(`
            INSERT INTO users (first_name, last_name, username, email, password_hash, role, status, study_program)
            VALUES (?, ?, ?, ?, 'hash', 'student', 'active', 'SI')
        `);
        for (let i = 1; i <= 6; i += 1) {
            insertUser.run(`Ime${i}`, `Prezime${i}`, `st_${i}`, `st${i}@akademija.test`);
        }

        // Aktivnost 1 (completed, 2026-01-10): ZAMKA FAN-OUT — 2 termina (cap 4 + 6 = 10), 3 troška (100+200+50 = 350), 5 aktivnih prijava (s1..s5)
        const a1 = db.prepare(`
            INSERT INTO activities (title, activity_date, duration_minutes, planned_cost, status)
            VALUES ('A1 Fan-out', '2026-01-10', 120, 300.00, 'completed')
        `).run().lastInsertRowid;
        const s1a = db.prepare(`INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '09:00', '11:00', 4)`).run(a1).lastInsertRowid;
        const s1b = db.prepare(`INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '12:00', '14:00', 6)`).run(a1).lastInsertRowid;
        db.prepare(`INSERT INTO expenses (activity_id, description, amount) VALUES (?, 'Materijal', 100.00)`).run(a1);
        db.prepare(`INSERT INTO expenses (activity_id, description, amount) VALUES (?, 'Prevoz', 200.00)`).run(a1);
        db.prepare(`INSERT INTO expenses (activity_id, description, amount) VALUES (?, 'Osveženje', 50.00)`).run(a1);
        // 5 aktivnih prijava (studenti 1,2,3 na termin A; studenti 4,5 na termin B)
        db.prepare(`INSERT INTO registrations (student_id, slot_id, status) VALUES (1, ?, 'registered')`).run(s1a);
        db.prepare(`INSERT INTO registrations (student_id, slot_id, status) VALUES (2, ?, 'registered')`).run(s1a);
        db.prepare(`INSERT INTO registrations (student_id, slot_id, status) VALUES (3, ?, 'registered')`).run(s1a);
        db.prepare(`INSERT INTO registrations (student_id, slot_id, status) VALUES (4, ?, 'registered')`).run(s1b);
        db.prepare(`INSERT INTO registrations (student_id, slot_id, status) VALUES (5, ?, 'registered')`).run(s1b);
        // 1 otkazana prijava (student 6) — ne računa se kao učesnik
        db.prepare(`INSERT INTO registrations (student_id, slot_id, status, reason) VALUES (6, ?, 'cancelled', 'Bolest')`).run(s1b);

        // Aktivnost 2 (completed, 2026-01-20): rounding test 0.10 + 0.20 = 0.30; student 1 ponovo prijavljen (provera uniqueStudents)
        const a2 = db.prepare(`
            INSERT INTO activities (title, activity_date, duration_minutes, planned_cost, status)
            VALUES ('A2 Zaokruživanje', '2026-01-20', 60, 1.00, 'completed')
        `).run().lastInsertRowid;
        const s2 = db.prepare(`INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '10:00', '11:00', 2)`).run(a2).lastInsertRowid;
        db.prepare(`INSERT INTO expenses (activity_id, description, amount) VALUES (?, 'Stavka 1', 0.10)`).run(a2);
        db.prepare(`INSERT INTO expenses (activity_id, description, amount) VALUES (?, 'Stavka 2', 0.20)`).run(a2);
        db.prepare(`INSERT INTO registrations (student_id, slot_id, status) VALUES (1, ?, 'registered')`).run(s2);
        // 1 uklonjena prijava (student 2) — ne računa se kao učesnik
        db.prepare(`INSERT INTO registrations (student_id, slot_id, status, reason) VALUES (2, ?, 'removed', 'Test')`).run(s2);

        // Aktivnost 3 (cancelled, 2026-03-05): otkazana aktivnost koja je imala prijavu i trošak (stvarni trošak se NE računa jer nije completed)
        const a3 = db.prepare(`
            INSERT INTO activities (title, activity_date, duration_minutes, planned_cost, status)
            VALUES ('A3 Otkazana', '2026-03-05', 90, 50.00, 'cancelled')
        `).run().lastInsertRowid;
        const s3 = db.prepare(`INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '10:00', '11:30', 5)`).run(a3).lastInsertRowid;
        db.prepare(`INSERT INTO expenses (activity_id, description, amount) VALUES (?, 'Rezervacija', 999.00)`).run(a3);
        db.prepare(`INSERT INTO registrations (student_id, slot_id, status) VALUES (3, ?, 'registered')`).run(s3);

        // Aktivnost 4 (planned, 2026-03-10): bez termina i bez troškova (popunjenost = null / "n/a", stvarni trošak = 0)
        db.prepare(`
            INSERT INTO activities (title, activity_date, duration_minutes, planned_cost, status)
            VALUES ('A4 Bez termina', '2026-03-10', 60, 20.00, 'planned')
        `).run();

        // Aktivnost 5 (planned, 2026-03-15): sa kapacitetom (3), ali bez prijava (popunjenost = 0%)
        const a5 = db.prepare(`
            INSERT INTO activities (title, activity_date, duration_minutes, planned_cost, status)
            VALUES ('A5 Prazna', '2026-03-15', 60, 10.00, 'planned')
        `).run().lastInsertRowid;
        db.prepare(`INSERT INTO time_slots (activity_id, start_time, end_time, capacity) VALUES (?, '14:00', '15:00', 3)`).run(a5);
    });

    afterEach(() => {
        db.close();
    });

    it('1. fan-out zamka: troškovi aktivnosti sa 2 termina, 3 stavke i 5 prijava nisu pomnoženi', () => {
        const list = statsService.getPerActivity();
        const a1 = list.find((a) => a.title === 'A1 Fan-out');

        assert.equal(a1.capacity, 10);
        assert.equal(a1.activeRegistrations, 5);
        assert.equal(a1.occupancyPercent, 50);
        assert.equal(round2(a1.plannedCost), 300);
        assert.equal(round2(a1.actualCost), 350); // 100 + 200 + 50 (NE 350*5=1750 niti 350*2=700)
        assert.equal(round2(a1.costDiff), 50);
    });

    it('2. otkazana aktivnost se broji kao otkazana i njen trošak ne ulazi u stvarni trošak', () => {
        const a3 = statsService.getPerActivity().find((a) => a.title === 'A3 Otkazana');
        assert.equal(a3.status, 'cancelled');
        assert.equal(a3.actualCost, 0);
        assert.equal(a3.activeRegistrations, 1);
    });

    it('3. aktivnost bez termina i bez stavki troška ima popunjenost null (n/a) i stvarni trošak 0', () => {
        const a4 = statsService.getPerActivity().find((a) => a.title === 'A4 Bez termina');
        assert.equal(a4.capacity, 0);
        assert.equal(a4.occupancyPercent, null);
        assert.equal(a4.actualCost, 0);
    });

    it('4. aktivnost sa kapacitetom a bez prijava ima popunjenost 0%', () => {
        const a5 = statsService.getPerActivity().find((a) => a.title === 'A5 Prazna');
        assert.equal(a5.capacity, 3);
        assert.equal(a5.activeRegistrations, 0);
        assert.equal(a5.occupancyPercent, 0);
    });

    it('5. različiti studenti naspram broja prijava (student 1 na dve završene aktivnosti)', () => {
        const ov = statsService.getOverview();
        // A1: 5 aktivnih (s1,s2,s3,s4,s5), A2: 1 aktivna (s1) -> ukupno 6 prijava učesnika, 5 različitih studenata
        assert.equal(ov.participants, 6);
        assert.equal(ov.uniqueStudents, 5);
    });

    it('6. otkazane i uklonjene prijave se ne računaju kao učesnici', () => {
        const ov = statsService.getOverview();
        assert.equal(ov.cancelledRegistrations, 1);
        assert.equal(ov.removedRegistrations, 1);
        assert.equal(ov.activeRegistrations, 7); // 5 (A1) + 1 (A2) + 1 (A3)
        assert.equal(ov.participants, 6); // samo na completed aktivnostima (A1 + A2)
    });

    it('7. granice perioda: datumi od i do su uključeni', () => {
        const ov = statsService.getOverview({ from: '2026-01-10', to: '2026-01-20' });
        assert.equal(ov.totalActivities, 2);
        assert.equal(ov.completedActivities, 2);
        assert.equal(ov.cancelledActivities, 0);
        assert.equal(ov.plannedActivities, 0);
    });

    it('8. prazan period vraća nule i null (n/a) bez grešaka i NaN vrednosti', () => {
        const ov = statsService.getOverview({ from: '2035-01-01', to: '2035-12-31' });
        assert.equal(ov.totalActivities, 0);
        assert.equal(ov.activeRegistrations, 0);
        assert.equal(ov.participants, 0);
        assert.equal(ov.uniqueStudents, 0);
        assert.equal(ov.occupancyPercent, null);
        assert.equal(ov.realizationPercent, null);
        assert.equal(ov.costPerParticipant, null);
        assert.equal(ov.plannedCost, 0);
        assert.equal(ov.actualCost, 0);
    });

    it('9. zaokruživanje: 0.10 + 0.20 daje tačno 0.30', () => {
        const a2 = statsService.getPerActivity().find((a) => a.title === 'A2 Zaokruživanje');
        assert.equal(round2(a2.actualCost), 0.30);

        // Meseci bez aktivnosti u opsegu (2026-02) pojavljuju se kao 0
        const byMonth = statsService.getActivitiesByMonth();
        assert.deepEqual(byMonth.map((m) => m.month), ['2026-01', '2026-02', '2026-03']);
        assert.equal(byMonth[1].planned, 0);
        assert.equal(byMonth[1].completed, 0);
        assert.equal(byMonth[1].cancelled, 0);
    });

    it('10. konzistentnost: zbir vrednosti po aktivnosti jednak je ukupnim brojevima iz getOverview', () => {
        const per = statsService.getPerActivity();
        const ov = statsService.getOverview();

        assert.equal(per.reduce((s, a) => s + a.capacity, 0), ov.totalCapacity);
        assert.equal(per.reduce((s, a) => s + a.activeRegistrations, 0), ov.activeRegistrations);
        assert.equal(round2(per.reduce((s, a) => s + a.plannedCost, 0)), round2(ov.plannedCost));
        assert.equal(round2(per.reduce((s, a) => s + a.actualCost, 0)), round2(ov.actualCost));
        assert.equal(round2(ov.costDiff), round2(ov.actualCost - ov.plannedCost));
    });

    it('11. neispravni filteri (loš format, od posle do) se odbijaju', () => {
        assert.equal(statsService.validateFilter({ from: '2026-13-45' }).valid, false);
        assert.equal(statsService.validateFilter({ from: '10.01.2026' }).valid, false);
        assert.equal(statsService.validateFilter({ from: '2026-05-10', to: '2026-05-01' }).valid, false);
        assert.equal(statsService.validateFilter({ from: '2026-05-01', to: '2026-05-10' }).valid, true);
        assert.equal(statsService.validateFilter({}).valid, true);
    });

    it('12. unakrsna provera nad pravom seed bazom sa nezavisnim kontrolnim upitima', () => {
        const seedDbPath = path.join(__dirname, '..', 'db', 'akademija.db');
        if (!fs.existsSync(seedDbPath)) {
            assert.fail('Seed baza db/akademija.db ne postoji. Pokreni npm run seed.');
        }

        const seedDb = createDatabase(seedDbPath);
        try {
            const seedStats = new StatsService(seedDb);
            const ov = seedStats.getOverview();

            const checkPlanned = seedDb.prepare(`SELECT COUNT(*) AS c FROM activities WHERE status = 'planned'`).get().c;
            const checkCompleted = seedDb.prepare(`SELECT COUNT(*) AS c FROM activities WHERE status = 'completed'`).get().c;
            const checkCancelled = seedDb.prepare(`SELECT COUNT(*) AS c FROM activities WHERE status = 'cancelled'`).get().c;
            const checkActiveReg = seedDb.prepare(`SELECT COUNT(*) AS c FROM registrations WHERE status = 'registered'`).get().c;
            const checkCap = seedDb.prepare(`SELECT COALESCE(SUM(capacity), 0) AS c FROM time_slots`).get().c;
            const checkPlannedCost = seedDb.prepare(`SELECT COALESCE(SUM(planned_cost), 0) AS c FROM activities`).get().c;
            const checkActualCost = seedDb.prepare(`
                SELECT COALESCE(SUM(e.amount), 0) AS c
                FROM expenses e
                JOIN activities a ON a.id = e.activity_id
                WHERE a.status = 'completed'
            `).get().c;

            assert.equal(ov.plannedActivities, checkPlanned);
            assert.equal(ov.completedActivities, checkCompleted);
            assert.equal(ov.cancelledActivities, checkCancelled);
            assert.equal(ov.activeRegistrations, checkActiveReg);
            assert.equal(ov.totalCapacity, checkCap);
            assert.equal(round2(ov.plannedCost), round2(checkPlannedCost));
            assert.equal(round2(ov.actualCost), round2(checkActualCost));
        } finally {
            seedDb.close();
        }
    });
});
