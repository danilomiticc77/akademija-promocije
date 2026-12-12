-- Pomoćni SQL upiti za pregled baze u alatu DB Browser for SQLite

-- 1. Broj korisnika po ulozi i statusu
SELECT role, status, COUNT(*) AS broj_korisnika
FROM users
GROUP BY role, status
ORDER BY role, status;

-- 2. Popunjenost termina i broj prijava po aktivnosti
SELECT
    a.id,
    a.title AS aktivnost,
    a.status AS status_aktivnosti,
    ts.start_time || '-' || ts.end_time AS termin,
    ts.capacity AS kapacitet,
    COUNT(CASE WHEN r.status = 'registered' THEN 1 END) AS aktivne_prijave,
    ts.capacity - COUNT(CASE WHEN r.status = 'registered' THEN 1 END) AS slobodna_mesta
FROM activities a
JOIN time_slots ts ON ts.activity_id = a.id
LEFT JOIN registrations r ON r.slot_id = ts.id
GROUP BY ts.id
ORDER BY a.id, ts.id;

-- 3. Aktivnosti sa lokacijom, profesorom i troškovima
SELECT
    a.id,
    a.title AS naziv,
    a.activity_date AS datum,
    l.name AS lokacija,
    u.first_name || ' ' || u.last_name AS profesor,
    a.planned_cost AS planirani_trosak,
    COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.activity_id = a.id), 0) AS stvarni_trosak
FROM activities a
LEFT JOIN locations l ON l.id = a.location_id
LEFT JOIN users u ON u.id = a.professor_id
ORDER BY a.id;

-- 4. Povratne informacije i potvrde učešća za završenu aktivnost
SELECT
    a.title AS aktivnost,
    s.first_name || ' ' || s.last_name AS student,
    pf.confirmed AS potvrdjeno,
    pf.comment AS komentar
FROM participation_feedback pf
JOIN registrations r ON r.id = pf.registration_id
JOIN users s ON s.id = r.student_id
JOIN time_slots ts ON ts.id = r.slot_id
JOIN activities a ON a.id = ts.activity_id;
