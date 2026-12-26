-- Automatski generisani dump baze (samo izmišljeni testni podaci)
-- Datum: 2026-12-26T12:29:12.274Z
PRAGMA foreign_keys = OFF;
BEGIN TRANSACTION;

-- Uključivanje podrške za strane ključeve u SQLite bazi
PRAGMA foreign_keys = ON;

-- 1. Korisnici sistema (administrator, profesor, student)
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'professor', 'student')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'blocked')),
    study_program TEXT,
    department TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Lokacije na kojima se održavaju promotivne aktivnosti
CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL
);

-- 3. Promotivne aktivnosti Akademije
CREATE TABLE IF NOT EXISTS activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    activity_date TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    location_id INTEGER,
    planned_cost REAL NOT NULL DEFAULT 0 CHECK (planned_cost >= 0),
    status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'completed', 'cancelled')),
    result_notes TEXT,
    professor_id INTEGER,
    created_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL,
    FOREIGN KEY (professor_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 4. Termini i kapaciteti za svaku aktivnost
CREATE TABLE IF NOT EXISTS time_slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activity_id INTEGER NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    CHECK (end_time > start_time),
    FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE
);

-- 5. Prijave studenata na termine aktivnosti
CREATE TABLE IF NOT EXISTS registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    slot_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'cancelled', 'removed')),
    reason TEXT,
    registered_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (student_id, slot_id),
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (slot_id) REFERENCES time_slots(id) ON DELETE CASCADE
);

-- 6. Povratne informacije i potvrde učešća posle aktivnosti
CREATE TABLE IF NOT EXISTS participation_feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_id INTEGER NOT NULL UNIQUE,
    comment TEXT,
    confirmed TEXT NOT NULL DEFAULT 'ne' CHECK (confirmed IN ('da', 'ne')),
    checked_by INTEGER,
    FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
    FOREIGN KEY (checked_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 7. Obaveštenja za korisnike (koristiće Factory Method u Fazi 5)
CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 8. Poruke između studenata, profesora i administratora
CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER,
    recipient_id INTEGER,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 9. Stvarni troškovi po aktivnosti
CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activity_id INTEGER NOT NULL,
    description TEXT NOT NULL,
    amount REAL NOT NULL CHECK (amount >= 0),
    FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE
);

-- 10. Zahtevi za reset zaboravljene lozinke (jednokratni tokeni sa rokom važenja)
CREATE TABLE IF NOT EXISTS password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Podaci za tabelu: users (37 redova)
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (1, 'Jelena', 'Kovačević', 'admin1', 'admin1@akademija.test', '060/111-0001', '$2b$10$Wux1Xo20rNIk2HdDnmI/auQI5CKSDZIGi7GkVb8Bz5Eo3VsygxmEm', 'admin', 'active', NULL, NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (2, 'Milan', 'Petrović', 'admin2', 'admin2@akademija.test', '060/111-0002', '$2b$10$Wux1Xo20rNIk2HdDnmI/auQI5CKSDZIGi7GkVb8Bz5Eo3VsygxmEm', 'admin', 'active', NULL, NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (3, 'Dragan', 'Nikolić', 'prof1', 'prof1@akademija.test', '061/222-0001', '$2b$10$JJCxCBX4vJCyAQNYBpJbzOSmg4.Nj3fIEACxSYf7tWHTDZB9LbH7K', 'professor', 'active', NULL, 'Računarske nauke', '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (4, 'Ivana', 'Simić', 'prof2', 'prof2@akademija.test', '061/222-0002', '$2b$10$JJCxCBX4vJCyAQNYBpJbzOSmg4.Nj3fIEACxSYf7tWHTDZB9LbH7K', 'professor', 'active', NULL, 'Softversko inženjerstvo', '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (5, 'Marko', 'Stojanović', 'prof3', 'prof3@akademija.test', '061/222-0003', '$2b$10$JJCxCBX4vJCyAQNYBpJbzOSmg4.Nj3fIEACxSYf7tWHTDZB9LbH7K', 'professor', 'active', NULL, 'Informacioni sistemi', '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (6, 'Tamara', 'Đorđević', 'prof4', 'prof4@akademija.test', '061/222-0004', '$2b$10$JJCxCBX4vJCyAQNYBpJbzOSmg4.Nj3fIEACxSYf7tWHTDZB9LbH7K', 'professor', 'active', NULL, 'Matematika i informatika', '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (7, 'Stefan', 'Ilić', 'prof5', 'prof5@akademija.test', '061/222-0005', '$2b$10$JJCxCBX4vJCyAQNYBpJbzOSmg4.Nj3fIEACxSYf7tWHTDZB9LbH7K', 'professor', 'active', NULL, 'Elektrotehnika i računarstvo', '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (8, 'Luka', 'Jovanović', 'student1', 'student1@akademija.test', '064/300-0001', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Informacione tehnologije', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (9, 'Ana', 'Marković', 'student2', 'student2@akademija.test', '064/300-0002', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Softversko inženjerstvo', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (10, 'Nikola', 'Pavlović', 'student3', 'student3@akademija.test', '064/300-0003', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Računarske nauke', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (11, 'Sara', 'Popović', 'student4', 'student4@akademija.test', '064/300-0004', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Poslovna informatika', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (12, 'Filip', 'Lukić', 'student5', 'student5@akademija.test', '064/300-0005', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Informacione tehnologije', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (13, 'Milica', 'Ristić', 'student6', 'student6@akademija.test', '064/300-0006', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Softversko inženjerstvo', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (14, 'Petar', 'Milošević', 'student7', 'student7@akademija.test', '064/300-0007', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Računarske nauke', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (15, 'Teodora', 'Todorović', 'student8', 'student8@akademija.test', '064/300-0008', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Poslovna informatika', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (16, 'Aleksa', 'Savić', 'student9', 'student9@akademija.test', '064/300-0009', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Informacione tehnologije', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (17, 'Jovana', 'Kostić', 'student10', 'student10@akademija.test', '064/300-0010', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Softversko inženjerstvo', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (18, 'Nemanja', 'Vasić', 'student11', 'student11@akademija.test', '064/300-0011', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Računarske nauke', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (19, 'Katarina', 'Živković', 'student12', 'student12@akademija.test', '064/300-0012', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Poslovna informatika', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (20, 'Vuk', 'Radovanović', 'student13', 'student13@akademija.test', '064/300-0013', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Informacione tehnologije', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (21, 'Mina', 'Mladenović', 'student14', 'student14@akademija.test', '064/300-0014', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Softversko inženjerstvo', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (22, 'Uroš', 'Babić', 'student15', 'student15@akademija.test', '064/300-0015', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Računarske nauke', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (23, 'Sofija', 'Cvetković', 'student16', 'student16@akademija.test', '064/300-0016', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Poslovna informatika', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (24, 'Mateja', 'Krasić', 'student17', 'student17@akademija.test', '064/300-0017', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Informacione tehnologije', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (25, 'Dunja', 'Gajić', 'student18', 'student18@akademija.test', '064/300-0018', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Softversko inženjerstvo', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (26, 'Ognjen', 'Stanković', 'student19', 'student19@akademija.test', '064/300-0019', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Računarske nauke', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (27, 'Lena', 'Obradović', 'student20', 'student20@akademija.test', '064/300-0020', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Poslovna informatika', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (28, 'Lazar', 'Božić', 'student21', 'student21@akademija.test', '064/300-0021', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Informacione tehnologije', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (29, 'Iva', 'Simović', 'student22', 'student22@akademija.test', '064/300-0022', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Softversko inženjerstvo', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (30, 'Mihajlo', 'Vuković', 'student23', 'student23@akademija.test', '064/300-0023', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Računarske nauke', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (31, 'Tara', 'Stevanović', 'student24', 'student24@akademija.test', '064/300-0024', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Poslovna informatika', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (32, 'Veljko', 'Blagojević', 'student25', 'student25@akademija.test', '064/300-0025', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Informacione tehnologije', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (33, 'Nađa', 'Dragić', 'student26', 'student26@akademija.test', '064/300-0026', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Softversko inženjerstvo', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (34, 'Bogdan', 'Tomović', 'student27', 'student27@akademija.test', '064/300-0027', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Računarske nauke', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (35, 'Elena', 'Matović', 'student28', 'student28@akademija.test', '064/300-0028', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'active', 'Poslovna informatika', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (36, 'Đorđe', 'Janković', 'student29', 'student29@akademija.test', '064/300-0029', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'inactive', 'Informacione tehnologije', NULL, '2026-12-13 17:42:32');
INSERT INTO users (id, first_name, last_name, username, email, phone, password_hash, role, status, study_program, department, created_at) VALUES (37, 'Maša', 'Pešić', 'student30', 'student30@akademija.test', '064/300-0030', '$2b$10$NyIXLRhj9bGAwLJY9UlC3OLNr6KQoF79y8tLNDia3KGyaehYJWcJ.', 'student', 'blocked', 'Softversko inženjerstvo', NULL, '2026-12-13 17:42:32');

-- Podaci za tabelu: locations (6 redova)
INSERT INTO locations (id, name, address, city) VALUES (1, 'Zgrada Akademije - Amfiteatar A1', 'Studentski trg 10', 'Beograd');
INSERT INTO locations (id, name, address, city) VALUES (2, 'Gimnazija „Sveti Sava“', 'Resavska 58', 'Beograd');
INSERT INTO locations (id, name, address, city) VALUES (3, 'Tehnička škola „Nikola Tesla“', 'Kraljice Natalije 31', 'Beograd');
INSERT INTO locations (id, name, address, city) VALUES (4, 'Sajam obrazovanja - Hala 1', 'Bulevar vojvode Mišića 14', 'Beograd');
INSERT INTO locations (id, name, address, city) VALUES (5, 'Gimnazija „Jovan Jovanović Zmaj“', 'Zlatne grede 4', 'Novi Sad');
INSERT INTO locations (id, name, address, city) VALUES (6, 'Naučno-tehnološki park', 'Bulevar Nikole Tesle 61', 'Niš');

-- Podaci za tabelu: activities (10 redova)
INSERT INTO activities (id, title, description, activity_date, duration_minutes, location_id, planned_cost, status, professor_id, created_by, created_at, result_notes) VALUES (1, 'Dan otvorenih vrata - Jesen', 'Predstavljanje studijskih programa maturantima uz obilazak laboratorija.', '2026-11-15', 180, 1, 25000, 'completed', 3, 1, '2026-12-13 17:42:32', NULL);
INSERT INTO activities (id, title, description, activity_date, duration_minutes, location_id, planned_cost, status, professor_id, created_by, created_at, result_notes) VALUES (2, 'Studentski hakaton Akademije', 'Ekipno programersko takmičenje i promocija smera Softversko inženjerstvo.', '2026-12-20', 360, 1, 45000, 'planned', 4, 1, '2026-12-13 17:42:32', NULL);
INSERT INTO activities (id, title, description, activity_date, duration_minutes, location_id, planned_cost, status, professor_id, created_by, created_at, result_notes) VALUES (3, 'Poseta Gimnaziji Sveti Sava', 'Prezentacija upisa i studentskih projekata učenicima četvrtog razreda.', '2026-12-22', 90, 2, 8000, 'planned', 5, 1, '2026-12-13 17:42:32', NULL);
INSERT INTO activities (id, title, description, activity_date, duration_minutes, location_id, planned_cost, status, professor_id, created_by, created_at, result_notes) VALUES (4, 'Radionica robotike u Tehničkoj školi', 'Praktična demonstracija mikrokontrolera i senzora za srednjoškolce.', '2027-01-14', 120, 3, 12000, 'planned', 7, 2, '2026-12-13 17:42:32', NULL);
INSERT INTO activities (id, title, description, activity_date, duration_minutes, location_id, planned_cost, status, professor_id, created_by, created_at, result_notes) VALUES (5, 'Sajam obrazovanja - Štand Akademije', 'Celodnevni promo štand i razgovor sa budućim studentima.', '2027-01-25', 420, 4, 60000, 'planned', 3, 1, '2026-12-13 17:42:32', NULL);
INSERT INTO activities (id, title, description, activity_date, duration_minutes, location_id, planned_cost, status, professor_id, created_by, created_at, result_notes) VALUES (6, 'Promocija u Novom Sadu', 'Susret sa maturantima i podela informatora o prijemnom ispitu.', '2027-02-03', 120, 5, 19000, 'planned', 6, 2, '2026-12-13 17:42:32', NULL);
INSERT INTO activities (id, title, description, activity_date, duration_minutes, location_id, planned_cost, status, professor_id, created_by, created_at, result_notes) VALUES (7, 'IT karijerni dan u Nišu', 'Prezentacija praksi i saradnje Akademije sa IT kompanijama.', '2027-02-10', 180, 6, 28000, 'planned', 4, 1, '2026-12-13 17:42:32', NULL);
INSERT INTO activities (id, title, description, activity_date, duration_minutes, location_id, planned_cost, status, professor_id, created_by, created_at, result_notes) VALUES (8, 'Prolećni dan otvorenih vrata', 'Probna predavanja i konsultacije za prijemni ispit iz matematike i programiranja.', '2027-02-18', 240, 1, 30000, 'planned', 6, 1, '2026-12-13 17:42:32', NULL);
INSERT INTO activities (id, title, description, activity_date, duration_minutes, location_id, planned_cost, status, professor_id, created_by, created_at, result_notes) VALUES (9, 'Mini radionica veb dizajna', 'Uvod u HTML/CSS i prikaz najboljih studentskih sajtova.', '2027-02-24', 120, 2, 9500, 'planned', 5, 2, '2026-12-13 17:42:32', NULL);
INSERT INTO activities (id, title, description, activity_date, duration_minutes, location_id, planned_cost, status, professor_id, created_by, created_at, result_notes) VALUES (10, 'Zimska promocija u školi Jug', 'Otkazano zbog pomeranja školskog rasporeda.', '2026-12-05', 90, 3, 7000, 'cancelled', 7, 2, '2026-12-13 17:42:32', NULL);

-- Podaci za tabelu: time_slots (13 redova)
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (1, 1, '10:00', '11:30', 8);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (2, 1, '12:00', '13:30', 8);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (3, 2, '09:00', '15:00', 8);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (4, 3, '11:00', '12:30', 10);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (5, 4, '13:00', '15:00', 8);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (6, 5, '09:00', '12:30', 6);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (7, 5, '13:00', '16:30', 6);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (8, 6, '10:00', '12:00', 12);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (9, 7, '11:00', '14:00', 15);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (10, 8, '10:00', '12:00', 15);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (11, 8, '12:30', '14:30', 15);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (12, 9, '14:00', '16:00', 10);
INSERT INTO time_slots (id, activity_id, start_time, end_time, capacity) VALUES (13, 10, '10:00', '11:30', 10);

-- Podaci za tabelu: registrations (70 redova)
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (1, 8, 1, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (2, 9, 1, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (3, 10, 1, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (4, 11, 1, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (5, 12, 1, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (6, 13, 1, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (7, 14, 2, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (8, 15, 2, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (9, 16, 2, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (10, 17, 2, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (11, 18, 2, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (12, 8, 3, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (13, 9, 3, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (14, 10, 3, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (15, 11, 3, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (16, 12, 3, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (17, 13, 3, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (18, 14, 3, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (19, 15, 3, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (20, 16, 3, 'cancelled', 'Kolokvijum u istom terminu', '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (21, 17, 4, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (22, 18, 4, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (23, 19, 4, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (24, 20, 4, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (25, 21, 4, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (26, 22, 4, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (27, 23, 4, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (28, 24, 4, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (29, 25, 4, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (30, 8, 5, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (31, 10, 5, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (32, 12, 5, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (33, 14, 5, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (34, 16, 5, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (35, 18, 5, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (36, 20, 5, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (37, 21, 6, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (38, 22, 6, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (39, 23, 6, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (40, 24, 6, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (41, 25, 6, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (42, 26, 7, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (43, 27, 7, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (44, 28, 7, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (45, 29, 7, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (46, 30, 7, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (47, 31, 7, 'removed', 'Raspoređen na drugu školu', '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (48, 9, 8, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (49, 11, 8, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (50, 13, 8, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (51, 15, 8, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (52, 17, 9, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (53, 19, 9, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (54, 21, 9, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (55, 23, 9, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (56, 25, 9, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (57, 26, 10, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (58, 27, 10, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (59, 28, 10, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (60, 29, 10, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (61, 30, 10, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (62, 31, 10, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (63, 32, 11, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (64, 33, 11, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (65, 34, 11, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (66, 8, 12, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (67, 19, 12, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (68, 35, 12, 'registered', NULL, '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (69, 10, 13, 'cancelled', 'Aktivnost je otkazana', '2026-12-13 17:42:32');
INSERT INTO registrations (id, student_id, slot_id, status, reason, registered_at) VALUES (70, 11, 13, 'cancelled', 'Aktivnost je otkazana', '2026-12-13 17:42:32');

-- Podaci za tabelu: participation_feedback (5 redova)
INSERT INTO participation_feedback (id, registration_id, comment, confirmed, checked_by) VALUES (1, 1, 'Odlična organizacija, maturanti su imali puno pitanja.', 'da', 3);
INSERT INTO participation_feedback (id, registration_id, comment, confirmed, checked_by) VALUES (2, 2, 'Sve je proteklo po planu u amfiteatru.', 'da', 3);
INSERT INTO participation_feedback (id, registration_id, comment, confirmed, checked_by) VALUES (3, 3, 'Korisno iskustvo za promociju našeg smera.', 'da', 3);
INSERT INTO participation_feedback (id, registration_id, comment, confirmed, checked_by) VALUES (4, 4, 'Student nije stigao na početak termina.', 'ne', 3);
INSERT INTO participation_feedback (id, registration_id, comment, confirmed, checked_by) VALUES (5, 7, 'Veoma posećen popodnevni termin.', 'da', 3);

-- Podaci za tabelu: notifications (3 redova)
INSERT INTO notifications (id, user_id, type, message, is_read, created_at) VALUES (1, 8, 'registration', 'Uspešno ste prijavljeni na aktivnost: Studentski hakaton Akademije.', 1, '2026-12-13 17:42:32');
INSERT INTO notifications (id, user_id, type, message, is_read, created_at) VALUES (2, 16, 'cancellation', 'Vaša prijava na Studentski hakaton Akademije je otkazana.', 0, '2026-12-13 17:42:32');
INSERT INTO notifications (id, user_id, type, message, is_read, created_at) VALUES (3, 31, 'removed', 'Profesor vas je uklonio sa termina Sajma obrazovanja.', 0, '2026-12-13 17:42:32');

-- Podaci za tabelu: messages (2 redova)
INSERT INTO messages (id, sender_id, recipient_id, subject, body, created_at) VALUES (1, 8, 3, 'Pitanje za Dan otvorenih vrata', 'Poštovani profesore, da li treba poneti laptop na prezentaciju?', '2026-12-13 17:42:32');
INSERT INTO messages (id, sender_id, recipient_id, subject, body, created_at) VALUES (2, 9, 1, 'Potvrda prevoza za Novi Sad', 'Pozdrav, u koliko sati je polazak autobusa ispred Akademije?', '2026-12-13 17:42:32');

-- Podaci za tabelu: expenses (5 redova)
INSERT INTO expenses (id, activity_id, description, amount) VALUES (1, 1, 'Štampanje brošura i flajera', 14500);
INSERT INTO expenses (id, activity_id, description, amount) VALUES (2, 1, 'Osveženje za goste i volontere', 8200);
INSERT INTO expenses (id, activity_id, description, amount) VALUES (3, 2, 'Nagrade i sertifikati za učesnike', 22000);
INSERT INTO expenses (id, activity_id, description, amount) VALUES (4, 5, 'Zakup promo štanda i opreme', 48000);
INSERT INTO expenses (id, activity_id, description, amount) VALUES (5, 6, 'Putni troškovi tima (Beograd - Novi Sad)', 11500);

COMMIT;
PRAGMA foreign_keys = ON;
