const bcrypt = require('bcrypt');
const { getDatabase, closeDatabase } = require('./database');

// Broj rundi za bcrypt heširanje (10 je standardan balans bezbednosti i brzine)
const SALT_ROUNDS = 10;

/**
 * Briše postojeće podatke iz svih tabela i ubacuje izmišljene testne podatke.
 * Koristi transakciju tako da ili sve uspe, ili se ništa ne menja u slučaju greške.
 */
function seedDatabase(db) {
    // Pripremamo bcrypt heševe za podrazumevane test lozinke
    const adminHash = bcrypt.hashSync('admin123', SALT_ROUNDS);
    const profHash = bcrypt.hashSync('prof123', SALT_ROUNDS);
    const studentHash = bcrypt.hashSync('student123', SALT_ROUNDS);

    const runSeed = db.transaction(() => {
        // 1. Brisanje starih podataka od zavisnih ka glavnim tabelama
        db.exec(`
            DELETE FROM password_resets;
            DELETE FROM expenses;
            DELETE FROM messages;
            DELETE FROM notifications;
            DELETE FROM participation_feedback;
            DELETE FROM registrations;
            DELETE FROM time_slots;
            DELETE FROM activities;
            DELETE FROM locations;
            DELETE FROM users;
            DELETE FROM sqlite_sequence;
        `);

        // 2. Ubacivanje korisnika: 2 administratora, 5 profesora, 30 studenata
        const insertUser = db.prepare(`
            INSERT INTO users (
                first_name, last_name, username, email, phone,
                password_hash, role, status, study_program, department
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        // Administratori (ID 1 i 2)
        const admins = [
            ['Jelena', 'Kovačević', 'admin1', 'admin1@akademija.test', '060/111-0001'],
            ['Milan', 'Petrović', 'admin2', 'admin2@akademija.test', '060/111-0002']
        ];
        for (const [first, last, username, email, phone] of admins) {
            insertUser.run(first, last, username, email, phone, adminHash, 'admin', 'active', null, null);
        }

        // Profesori (ID 3 do 7)
        const professors = [
            ['Dragan', 'Nikolić', 'prof1', 'prof1@akademija.test', '061/222-0001', 'Računarske nauke'],
            ['Ivana', 'Simić', 'prof2', 'prof2@akademija.test', '061/222-0002', 'Softversko inženjerstvo'],
            ['Marko', 'Stojanović', 'prof3', 'prof3@akademija.test', '061/222-0003', 'Informacioni sistemi'],
            ['Tamara', 'Đorđević', 'prof4', 'prof4@akademija.test', '061/222-0004', 'Matematika i informatika'],
            ['Stefan', 'Ilić', 'prof5', 'prof5@akademija.test', '061/222-0005', 'Elektrotehnika i računarstvo']
        ];
        for (const [first, last, username, email, phone, dept] of professors) {
            insertUser.run(first, last, username, email, phone, profHash, 'professor', 'active', null, dept);
        }

        // 30 izmišljenih studenata (ID 8 do 37)
        const firstNames = [
            'Luka', 'Ana', 'Nikola', 'Sara', 'Filip', 'Milica',
            'Petar', 'Teodora', 'Aleksa', 'Jovana', 'Nemanja', 'Katarina',
            'Vuk', 'Mina', 'Uroš', 'Sofija', 'Mateja', 'Dunja',
            'Ognjen', 'Lena', 'Lazar', 'Iva', 'Mihajlo', 'Tara',
            'Veljko', 'Nađa', 'Bogdan', 'Elena', 'Đorđe', 'Maša'
        ];
        const lastNames = [
            'Jovanović', 'Marković', 'Pavlović', 'Popović', 'Lukić', 'Ristić',
            'Milošević', 'Todorović', 'Savić', 'Kostić', 'Vasić', 'Živković',
            'Radovanović', 'Mladenović', 'Babić', 'Cvetković', 'Krasić', 'Gajić',
            'Stanković', 'Obradović', 'Božić', 'Simović', 'Vuković', 'Stevanović',
            'Blagojević', 'Dragić', 'Tomović', 'Matović', 'Janković', 'Pešić'
        ];
        const programs = [
            'Informacione tehnologije',
            'Softversko inženjerstvo',
            'Računarske nauke',
            'Poslovna informatika'
        ];

        for (let i = 0; i < 30; i++) {
            const num = i + 1;
            const username = `student${num}`;
            const email = `${username}@akademija.test`;
            const phone = `064/300-${String(num).padStart(4, '0')}`;
            const program = programs[i % programs.length];
            // Jedan neaktivan i jedan blokiran nalog radi kasnijeg testiranja statusa
            let status = 'active';
            if (num === 29) status = 'inactive';
            if (num === 30) status = 'blocked';

            insertUser.run(
                firstNames[i],
                lastNames[i],
                username,
                email,
                phone,
                studentHash,
                'student',
                status,
                program,
                null
            );
        }

        // 3. Lokacije (ID 1 do 6)
        const insertLocation = db.prepare(`
            INSERT INTO locations (name, address, city) VALUES (?, ?, ?)
        `);
        const locations = [
            ['Zgrada Akademije - Amfiteatar A1', 'Studentski trg 10', 'Beograd'],
            ['Gimnazija „Sveti Sava“', 'Resavska 58', 'Beograd'],
            ['Tehnička škola „Nikola Tesla“', 'Kraljice Natalije 31', 'Beograd'],
            ['Sajam obrazovanja - Hala 1', 'Bulevar vojvode Mišića 14', 'Beograd'],
            ['Gimnazija „Jovan Jovanović Zmaj“', 'Zlatne grede 4', 'Novi Sad'],
            ['Naučno-tehnološki park', 'Bulevar Nikole Tesle 61', 'Niš']
        ];
        for (const loc of locations) {
            insertLocation.run(...loc);
        }

        // 4. 10 promotivnih aktivnosti (ID 1 do 10)
        // ID profesora su 3..7, ID admina su 1..2
        const insertActivity = db.prepare(`
            INSERT INTO activities (
                title, description, activity_date, duration_minutes,
                location_id, planned_cost, status, professor_id, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const activities = [
            // 1: ZAVRŠENA aktivnost
            ['Dan otvorenih vrata - Jesen', 'Predstavljanje studijskih programa maturantima uz obilazak laboratorija.', '2026-11-15', 180, 1, 25000, 'completed', 3, 1],
            // 2: POTPUNO PUNA aktivnost (sva mesta zauzeta)
            ['Studentski hakaton Akademije', 'Ekipno programersko takmičenje i promocija smera Softversko inženjerstvo.', '2026-12-20', 360, 1, 45000, 'planned', 4, 1],
            // 3: SKORO PUNA (9/10)
            ['Poseta Gimnaziji Sveti Sava', 'Prezentacija upisa i studentskih projekata učenicima četvrtog razreda.', '2026-12-22', 90, 2, 8000, 'planned', 5, 1],
            // 4: SKORO PUNA (7/8)
            ['Radionica robotike u Tehničkoj školi', 'Praktična demonstracija mikrokontrolera i senzora za srednjoškolce.', '2027-01-14', 120, 3, 12000, 'planned', 7, 2],
            // 5: SKORO PUNA (10/12)
            ['Sajam obrazovanja - Štand Akademije', 'Celodnevni promo štand i razgovor sa budućim studentima.', '2027-01-25', 420, 4, 60000, 'planned', 3, 1],
            // 6: Aktivnost sa dosta slobodnih mesta
            ['Promocija u Novom Sadu', 'Susret sa maturantima i podela informatora o prijemnom ispitu.', '2027-02-03', 120, 5, 19000, 'planned', 6, 2],
            // 7: Aktivnost sa dosta slobodnih mesta
            ['IT karijerni dan u Nišu', 'Prezentacija praksi i saradnje Akademije sa IT kompanijama.', '2027-02-10', 180, 6, 28000, 'planned', 4, 1],
            // 8: Aktivnost sa više termina
            ['Prolećni dan otvorenih vrata', 'Probna predavanja i konsultacije za prijemni ispit iz matematike i programiranja.', '2027-02-18', 240, 1, 30000, 'planned', 6, 1],
            // 9: Aktivnost sa slobodnim mestima
            ['Mini radionica veb dizajna', 'Uvod u HTML/CSS i prikaz najboljih studentskih sajtova.', '2027-02-24', 120, 2, 9500, 'planned', 5, 2],
            // 10: OTKAZANA aktivnost
            ['Zimska promocija u školi Jug', 'Otkazano zbog pomeranja školskog rasporeda.', '2026-12-05', 90, 3, 7000, 'cancelled', 7, 2]
        ];
        for (const act of activities) {
            insertActivity.run(...act);
        }

        // 5. Termini (time_slots) za svaku aktivnost (ID 1 do 13)
        const insertSlot = db.prepare(`
            INSERT INTO time_slots (activity_id, start_time, end_time, capacity)
            VALUES (?, ?, ?, ?)
        `);

        const slots = [
            // Aktivnost 1 (završena): 2 termina
            [1, '10:00', '11:30', 8],   // slot 1
            [1, '12:00', '13:30', 8],   // slot 2
            // Aktivnost 2 (potpuno puna): 1 termin kapaciteta 8 -> 8 prijava
            [2, '09:00', '15:00', 8],   // slot 3 (PUN: 8/8)
            // Aktivnost 3 (skoro puna): 1 termin kapaciteta 10 -> 9 prijava
            [3, '11:00', '12:30', 10],  // slot 4 (SKORO PUN: 9/10)
            // Aktivnost 4 (skoro puna): 1 termin kapaciteta 8 -> 7 prijava
            [4, '13:00', '15:00', 8],   // slot 5 (SKORO PUN: 7/8)
            // Aktivnost 5 (skoro puna): 2 termina po 6 mesta (6+6 = 12, ukupno 10 prijava)
            [5, '09:00', '12:30', 6],   // slot 6 (5/6)
            [5, '13:00', '16:30', 6],   // slot 7 (5/6)
            // Aktivnost 6: 1 termin, dosta mesta
            [6, '10:00', '12:00', 12],  // slot 8 (4/12)
            // Aktivnost 7: 1 termin, dosta mesta
            [7, '11:00', '14:00', 15],  // slot 9 (5/15)
            // Aktivnost 8: 2 termina
            [8, '10:00', '12:00', 15],  // slot 10 (6/15)
            [8, '12:30', '14:30', 15],  // slot 11 (3/15)
            // Aktivnost 9: 1 termin
            [9, '14:00', '16:00', 10],  // slot 12 (3/10)
            // Aktivnost 10 (otkazana): 1 termin
            [10, '10:00', '11:30', 10]  // slot 13
        ];
        for (const s of slots) {
            insertSlot.run(...s);
        }

        // 6. Prijave studenata (studenti su ID 8..35 aktivni, 36 neaktivan, 37 blokiran)
        const insertRegistration = db.prepare(`
            INSERT INTO registrations (student_id, slot_id, status, reason)
            VALUES (?, ?, ?, ?)
        `);

        // Pomoćna funkcija za upis niza studenata u termin
        function registerStudents(slotId, studentIds, status = 'registered', reason = null) {
            for (const studentId of studentIds) {
                insertRegistration.run(studentId, slotId, status, reason);
            }
        }

        // Završena aktivnost (slot 1 i 2)
        registerStudents(1, [8, 9, 10, 11, 12, 13]);
        registerStudents(2, [14, 15, 16, 17, 18]);

        // Potpuno puna aktivnost (slot 3, kapacitet 8 -> 8 aktivnih prijava)
        registerStudents(3, [8, 9, 10, 11, 12, 13, 14, 15]);
        // Jedna otkazana prijava na istom terminu (ne zauzima mesto)
        registerStudents(3, [16], 'cancelled', 'Kolokvijum u istom terminu');

        // Skoro pune aktivnosti
        registerStudents(4, [17, 18, 19, 20, 21, 22, 23, 24, 25]); // 9/10
        registerStudents(5, [8, 10, 12, 14, 16, 18, 20]);          // 7/8
        registerStudents(6, [21, 22, 23, 24, 25]);                 // 5/6
        registerStudents(7, [26, 27, 28, 29, 30]);                 // 5/6
        registerStudents(7, [31], 'removed', 'Raspoređen na drugu školu');

        // Aktivnosti sa dosta slobodnih mesta
        registerStudents(8, [9, 11, 13, 15]);                      // 4/12
        registerStudents(9, [17, 19, 21, 23, 25]);                 // 5/15
        registerStudents(10, [26, 27, 28, 29, 30, 31]);            // 6/15
        registerStudents(11, [32, 33, 34]);                        // 3/15
        registerStudents(12, [8, 19, 35]);                         // 3/10

        // Otkazana aktivnost - prijave otkazane
        registerStudents(13, [10, 11], 'cancelled', 'Aktivnost je otkazana');

        // 7. Povratne informacije za završenu aktivnost (registracije 1..11 pripadaju slotu 1 i 2)
        const insertFeedback = db.prepare(`
            INSERT INTO participation_feedback (registration_id, comment, confirmed, checked_by)
            VALUES (?, ?, ?, ?)
        `);
        insertFeedback.run(1, 'Odlična organizacija, maturanti su imali puno pitanja.', 'da', 3);
        insertFeedback.run(2, 'Sve je proteklo po planu u amfiteatru.', 'da', 3);
        insertFeedback.run(3, 'Korisno iskustvo za promociju našeg smera.', 'da', 3);
        insertFeedback.run(4, 'Student nije stigao na početak termina.', 'ne', 3);
        insertFeedback.run(7, 'Veoma posećen popodnevni termin.', 'da', 3);

        // 8. Troškovi (expenses)
        const insertExpense = db.prepare(`
            INSERT INTO expenses (activity_id, description, amount) VALUES (?, ?, ?)
        `);
        insertExpense.run(1, 'Štampanje brošura i flajera', 14500);
        insertExpense.run(1, 'Osveženje za goste i volontere', 8200);
        insertExpense.run(2, 'Nagrade i sertifikati za učesnike', 22000);
        insertExpense.run(5, 'Zakup promo štanda i opreme', 48000);
        insertExpense.run(6, 'Putni troškovi tima (Beograd - Novi Sad)', 11500);

        // 9. Primer obaveštenja (notifications)
        const insertNotification = db.prepare(`
            INSERT INTO notifications (user_id, type, message, is_read) VALUES (?, ?, ?, ?)
        `);
        insertNotification.run(8, 'registration', 'Uspešno ste prijavljeni na aktivnost: Studentski hakaton Akademije.', 1);
        insertNotification.run(16, 'cancellation', 'Vaša prijava na Studentski hakaton Akademije je otkazana.', 0);
        insertNotification.run(31, 'removed', 'Profesor vas je uklonio sa termina Sajma obrazovanja.', 0);

        // 10. Primer poruka (messages)
        const insertMessage = db.prepare(`
            INSERT INTO messages (sender_id, recipient_id, subject, body) VALUES (?, ?, ?, ?)
        `);
        insertMessage.run(8, 3, 'Pitanje za Dan otvorenih vrata', 'Poštovani profesore, da li treba poneti laptop na prezentaciju?');
        insertMessage.run(9, 1, 'Potvrda prevoza za Novi Sad', 'Pozdrav, u koliko sati je polazak autobusa ispred Akademije?');
    });

    runSeed();
}

// Ako se fajl pokrene direktno komandom `node db/seed.js` ili `npm run seed`
if (require.main === module) {
    const db = getDatabase();
    try {
        seedDatabase(db);
        const userCount = db.prepare('SELECT COUNT(*) AS total FROM users').get().total;
        const activityCount = db.prepare('SELECT COUNT(*) AS total FROM activities').get().total;
        const regCount = db.prepare('SELECT COUNT(*) AS total FROM registrations').get().total;
        console.log(`Baza je uspešno popunjena: ${userCount} korisnika, ${activityCount} aktivnosti, ${regCount} prijava.`);
    } finally {
        closeDatabase();
    }
}

module.exports = { seedDatabase };
