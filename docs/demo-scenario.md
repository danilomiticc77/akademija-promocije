# Scenario odbrane (oko 8 minuta)

Ovaj scenario vodi kroz najvažnije delove aplikacije redom koji pokriva sve zahteve predmeta.

| Vreme | Korak / Nalog | Šta kliknuti / uraditi | Šta se vidi i šta to dokazuje |
|---|---|---|---|
| **0:00 – 0:45** | Početna (`/`) | Otvoriti `http://localhost:3000`, pokazati prijavu sa pogrešnom lozinkom, pa sa `student30` (`blocked`). | Ista opšta poruka greške (ne otkriva da li nalog postoji); blokiran nalog ne može da se prijavi. |
| **0:45 – 2:00** | Admin (`admin1` / `admin123`) | Otvoriti **Korisnici** → **Dodaj novog korisnika**, kreirati test studenta. Pokušati brisanje sopstvenog naloga (`admin1`). | `bcrypt` heširanje lozinke, dinamičko polje prema ulozi, zaštita od brisanja samog sebe i poslednjeg admina. |
| **2:00 – 3:15** | Admin (`admin1`) | Otvoriti **Aktivnosti** → kreirati novu buduću aktivnost sa 1 terminom i kapacitetom `2`. | Validacija na serveru (CSRF token, datum u budućnosti, pozitivan kapacitet). |
| **3:15 – 4:30** | Student (`student1` / `student123`) | Prijaviti se na kreirani termin. Pokušati **duplu prijavu** na isti termin. Otvoriti `/admin` ručno u adresnoj traci. | Prijava prolazi kroz `RegistrationFacade` + transakciju; dupla prijava odbijena; `/admin` vraća **403**. |
| **4:30 – 5:30** | Profesor (`prof1` / `prof123`) | Otvoriti **Moje aktivnosti**, pokušati uklanjanje studenta bez razloga, pa sa razlogom. | Bez razloga odbijeno; sa razlogom student je uklonjen i dobija obaveštenje (**Observer + Factory Method**). |
| **5:30 – 6:30** | Obaveštenja i dnevnik | Pokazati `/notifications` kod studenta i profesora, i poslednji red u `logs/events.log`. | Dva nezavisna posmatrača reaguju na isti događaj objavljen tek posle `commit`-a transakcije. |
| **6:30 – 7:30** | Admin (`admin1`) | Otvoriti **Statistika** (`/admin/statistics`), promeniti filter perioda (`od`–`do`), pokazati sva 4 grafikona i tabelu. | Lokalni Chart.js bez CDN-a, JSON ruta sa `no-store`, brojevi bez fan-out greške (podudaranje sa `docs/kontrolni-upiti.sql`). |
| **7:30 – 8:00** | Terminal | Pokazati rezultat `npm test` (`118/118`) i `docs/bezbednost-material.pdf`. | Dokaz automatizovanog testiranja i pregled implementiranih zaštita. |
