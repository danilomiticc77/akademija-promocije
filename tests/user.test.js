const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { createDatabase } = require('../db/database');
const UserService = require('../services/userService');

describe('UserService - dodavanje i brisanje korisnika', () => {
    let db;
    let userService;

    beforeEach(() => {
        // Svaki test dobija čistu bazu u memoriji da ne bi menjao prave podatke
        db = createDatabase(':memory:');
        userService = new UserService(db);
    });

    afterEach(() => {
        db.close();
    });

    it('dodaje novog korisnika sa bcrypt heširanom lozinkom i bez password_hash u povratu', () => {
        const student = userService.createUser({
            firstName: 'Marko',
            lastName: 'Marković',
            username: 'marko1',
            email: 'marko1@akademija.test',
            phone: '064/123-4567',
            password: 'lozinka123',
            role: 'student',
            studyProgram: 'Informacione tehnologije'
        });

        assert.ok(student.id > 0);
        assert.equal(student.username, 'marko1');
        assert.equal(student.role, 'student');
        assert.equal('password_hash' in student, false);

        // Proveravamo da je u bazi sačuvan bcrypt heš, a ne običan tekst
        const authUser = userService.findAuthByUsername('marko1');
        assert.notEqual(authUser.password_hash, 'lozinka123');
        assert.equal(userService.verifyPassword('lozinka123', authUser.password_hash), true);
    });

    it('odbija kreiranje korisnika sa duplim korisničkim imenom ili email adresom', () => {
        userService.createUser({
            firstName: 'Ana',
            lastName: 'Anić',
            username: 'ana1',
            email: 'ana1@akademija.test',
            password: 'lozinka123',
            role: 'student'
        });

        assert.throws(() => {
            userService.createUser({
                firstName: 'Druga',
                lastName: 'Ana',
                username: 'ana1',
                email: 'drugi@akademija.test',
                password: 'lozinka123',
                role: 'student'
            });
        }, /Korisničko ime je već zauzeto/);

        assert.throws(() => {
            userService.createUser({
                firstName: 'Treća',
                lastName: 'Ana',
                username: 'ana2',
                email: 'ana1@akademija.test',
                password: 'lozinka123',
                role: 'student'
            });
        }, /Email adresa je već u upotrebi/);
    });

    it('trajno briše običnog korisnika iz baze', () => {
        const student = userService.createUser({
            firstName: 'Petar',
            lastName: 'Petrović',
            username: 'petar1',
            email: 'petar1@akademija.test',
            password: 'lozinka123',
            role: 'student'
        });

        const res = userService.deleteUser(student.id, 999);
        assert.equal(res.deleted, true);
        assert.equal(userService.findById(student.id), null);
    });

    it('brisanjem studenta kaskadno briše i njegove prijave (ON DELETE CASCADE)', () => {
        const prof = userService.createUser({
            firstName: 'Ivan',
            lastName: 'Ivić',
            username: 'prof_test',
            email: 'prof_test@akademija.test',
            password: 'lozinka123',
            role: 'professor',
            department: 'Računarske nauke'
        });
        const student = userService.createUser({
            firstName: 'Luka',
            lastName: 'Lukić',
            username: 'luka1',
            email: 'luka1@akademija.test',
            password: 'lozinka123',
            role: 'student'
        });

        // Kreiramo aktivnost, termin i prijavu studenta direktno u test bazi
        const actRes = db.prepare(`
            INSERT INTO activities (title, activity_date, duration_minutes, professor_id)
            VALUES ('Test aktivnost', '2027-01-10', 90, ?)
        `).run(prof.id);
        const slotRes = db.prepare(`
            INSERT INTO time_slots (activity_id, start_time, end_time, capacity)
            VALUES (?, '10:00', '11:30', 10)
        `).run(actRes.lastInsertRowid);
        db.prepare(`
            INSERT INTO registrations (student_id, slot_id, status)
            VALUES (?, ?, 'registered')
        `).run(student.id, slotRes.lastInsertRowid);

        const preBrisanja = db.prepare('SELECT COUNT(*) AS cnt FROM registrations WHERE student_id = ?').get(student.id).cnt;
        assert.equal(preBrisanja, 1);

        // Brišemo studenta i proveravamo da je i prijava nestala
        userService.deleteUser(student.id, 999);
        const posleBrisanja = db.prepare('SELECT COUNT(*) AS cnt FROM registrations').get().cnt;
        assert.equal(posleBrisanja, 0);
    });

    it('brisanjem profesora aktivnost ostaje sa professor_id = NULL (ON DELETE SET NULL)', () => {
        const prof = userService.createUser({
            firstName: 'Tamara',
            lastName: 'Tasić',
            username: 'prof_tamara',
            email: 'prof_tamara@akademija.test',
            password: 'lozinka123',
            role: 'professor',
            department: 'Softversko inženjerstvo'
        });

        const actRes = db.prepare(`
            INSERT INTO activities (title, activity_date, duration_minutes, professor_id, created_by)
            VALUES ('Dan otvorenih vrata', '2027-02-01', 120, ?, ?)
        `).run(prof.id, prof.id);

        userService.deleteUser(prof.id, 999);

        const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(actRes.lastInsertRowid);
        assert.ok(activity);
        assert.equal(activity.professor_id, null);
        assert.equal(activity.created_by, null);
    });

    it('zabranjuje administratoru da obriše samog sebe', () => {
        const admin1 = userService.createUser({
            firstName: 'Admin',
            lastName: 'Jedan',
            username: 'admin1',
            email: 'admin1@akademija.test',
            password: 'lozinka123',
            role: 'admin'
        });
        userService.createUser({
            firstName: 'Admin',
            lastName: 'Dva',
            username: 'admin2',
            email: 'admin2@akademija.test',
            password: 'lozinka123',
            role: 'admin'
        });

        assert.throws(() => {
            userService.deleteUser(admin1.id, admin1.id);
        }, /samog sebe/);
    });

    it('zabranjuje brisanje poslednjeg aktivnog administratora', () => {
        const admin1 = userService.createUser({
            firstName: 'Admin',
            lastName: 'Jedan',
            username: 'admin1',
            email: 'admin1@akademija.test',
            password: 'lozinka123',
            role: 'admin'
        });
        const admin2 = userService.createUser({
            firstName: 'Admin',
            lastName: 'Dva',
            username: 'admin2',
            email: 'admin2@akademija.test',
            password: 'lozinka123',
            role: 'admin'
        });

        // Dok postoje dva aktivna admina, admin1 može obrisati admin2
        const res = userService.deleteUser(admin2.id, admin1.id);
        assert.equal(res.deleted, true);

        // Sada je admin1 jedini aktivni admin i ne može biti obrisan čak ni od strane drugog aktera
        assert.throws(() => {
            userService.deleteUser(admin1.id, 999);
        }, /poslednji aktivni administrator/);
    });
});
