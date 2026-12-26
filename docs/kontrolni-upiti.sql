-- ============================================================================
-- Kontrolni SQL upiti za proveru tačnosti statistike (Korak 6.3)
-- Izvršeno nad aktuelnom seed bazom: db/akademija.db
-- Svrha: nezavisna provera brojeva sa stranice /admin/statistics u DB Browser
--        for SQLite (bez oslanjanja na kod aplikacije).
-- ============================================================================

-- 1. Ukupno aktivnosti po statusu
-- Očekivani/dobijeni rezultat: cancelled = 1, completed = 1, planned = 8 (ukupno 10)
SELECT status, COUNT(*) AS broj
FROM activities
GROUP BY status
ORDER BY status;

-- 2. Ukupan broj prijava po statusu
-- Očekivani/dobijeni rezultat: cancelled = 3, registered = 66, removed = 1 (ukupno 70)
SELECT status, COUNT(*) AS broj
FROM registrations
GROUP BY status
ORDER BY status;

-- 3. Ukupan kapacitet svih termina
-- Očekivani/dobijeni rezultat: ukupan_kapacitet = 131
-- (Provera popunjenosti: 66 / 131 * 100 = 50.38%)
SELECT COALESCE(SUM(capacity), 0) AS ukupan_kapacitet
FROM time_slots;

-- 4. Učesnici na realizovanim aktivnostima (broj prijava i različiti studenti)
-- Očekivani/dobijeni rezultat: prijave_ucesnika = 11, razlicitih_studenata = 11
SELECT
    COUNT(*) AS prijave_ucesnika,
    COUNT(DISTINCT r.student_id) AS razlicitih_studenata
FROM registrations r
JOIN time_slots ts ON ts.id = r.slot_id
JOIN activities a ON a.id = ts.activity_id
WHERE a.status = 'completed' AND r.status = 'registered';

-- 5. Ukupan predviđeni trošak svih aktivnosti (RSD)
-- Očekivani/dobijeni rezultat: predvidjeni_trosak = 243500.00
SELECT ROUND(COALESCE(SUM(planned_cost), 0), 2) AS predvidjeni_trosak
FROM activities;

-- 6. Ukupan stvarni trošak za realizovane aktivnosti (RSD)
-- Očekivani/dobijeni rezultat: stvarni_trosak = 22700.00
-- (Razlika: 22700 - 243500 = -220800.00 RSD; trošak po učesniku: 22700 / 11 = 2063.64 RSD)
SELECT ROUND(COALESCE(SUM(e.amount), 0), 2) AS stvarni_trosak
FROM expenses e
JOIN activities a ON a.id = e.activity_id
WHERE a.status = 'completed';

-- 7. Kapacitet i aktivne prijave po svakoj aktivnosti (zasebni podupiti, bez fan-out greške)
-- Dobijeni rezultati:
--   1 | Dan otvorenih vrata - Jesen         | completed | 16 | 11
--   2 | Studentski hakaton Akademije        | planned   |  8 |  8
--   3 | Poseta Gimnaziji Sveti Sava         | planned   | 10 |  9
--   4 | Radionica robotike u Tehničkoj školi| planned   |  8 |  7
--   5 | Sajam obrazovanja - Štand Akademije | planned   | 12 | 10
--   6 | Promocija u Novom Sadu              | planned   | 12 |  4
--   7 | IT karijerni dan u Nišu             | planned   | 15 |  5
--   8 | Prolećni dan otvorenih vrata        | planned   | 30 |  9
--   9 | Mini radionica veb dizajna          | planned   | 10 |  3
--  10 | Zimska promocija u školi Jug        | cancelled | 10 |  0
SELECT
    a.id,
    a.title,
    a.status,
    (SELECT COALESCE(SUM(ts.capacity), 0)
     FROM time_slots ts
     WHERE ts.activity_id = a.id) AS kapacitet,
    (SELECT COUNT(*)
     FROM registrations r
     JOIN time_slots ts ON ts.id = r.slot_id
     WHERE ts.activity_id = a.id AND r.status = 'registered') AS aktivne_prijave
FROM activities a
ORDER BY a.id;
