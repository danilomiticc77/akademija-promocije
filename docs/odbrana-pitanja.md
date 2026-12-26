# 25 pitanja za odbranu (sa kratkim odgovorima vezanim za kod)

## Arhitektura i baza podataka
1. **Koja je arhitektura aplikacije?** Slojevita OOP arhitektura: `routes/` (HTTP zahtevi) → `patterns/` (obrasci) → `services/` (poslovna logika i SQL) → `SQLite` (`db/akademija.db`), sa EJS prikazom (`views/`).
2. **Zašto ste izabrali SQLite (`better-sqlite3`)?** Jedan `.db` fajl bez potrebe za odvojenim serverom baze, brza sinhrona API podrška i laka demonstracija na drugom računaru. *(Ograničenje trenutne verzije: nije namenjen velikom broju paralelnih upisa kao PostgreSQL.)*
3. **Kako su zaštićeni strani ključevi u SQLite-u?** Uključeni su sa `PRAGMA foreign_keys = ON` u `db/database.js`.
4. **Šta se desi kad se obriše student, a šta kad se obriše profesor?** Brisanjem studenta brišu se njegove prijave (`ON DELETE CASCADE`); brisanjem profesora aktivnosti ostaju sa `professor_id = NULL` (`ON DELETE SET NULL`), pa se u UI prikazuje „Obrisan korisnik“.
5. **Kako sprečavate brisanje poslednjeg admina i samog sebe?** Provere su u `services/userService.js` pre samog `DELETE` / promene statusa.
6. **Gde se čuvaju sesije i zašto u posebnom fajlu?** U `db/sessions.db` preko `better-sqlite3-session-store` (`app.js`), da sesije prežive restart servera i ostanu odvojene od poslovnih podataka.

## Bezbednost
7. **Kako se čuvaju lozinke?** Nikad kao čist tekst — isključivo kao `bcrypt` heš (`services/userService.js`, provera preko `bcrypt.compare` u `services/authService.js`).
8. **Šta je session fixation i kako ste ga sprečili?** Napadač podmeće svoj session ID pre prijave. Posle uspešne prijave pozivamo `req.session.regenerate` (`routes/auth.js`), što izdaje novi ID sesije.
9. **Kako se štitite od SQL injection-a?** Svi SQL upiti u `services/*.js` su parametrizovani (`?` placeholderi u `better-sqlite3`), nikad spajanjem teksta.
10. **Kako se štitite od XSS-a?** Svaki ispis u EJS šablonima koristi `<%= %>` (automatski HTML escape), nema inline `<script>` tagova, podaci grafikona idu preko JSON-a, a `helmet` postavlja CSP (`script-src 'self'`).
11. **Šta je CSRF i kako ga sprečavate?** Lažni zahtev sa drugog sajta u ime prijavljenog korisnika. Svaka sesija ima nasumičan token, svaka POST forma skriveno polje `_csrf`, a `middleware/csrf.js` odbija neispravne zahteve sa `403`.
12. **Zašto nije dovoljno sakriti dugme za admin funkcije u HTML-u?** Korisnik može ručno da ukuca URL ili pošalje POST. Zato svaki ruter (`/admin`, `/professor`, `/student`) ima server-side `requireLogin` i `requireRole` middleware (`middleware/auth.js`).
13. **Šta je IDOR i gde ste ga sprečili?** Pristup tuđim podacima promenom ID-a u adresi. Student otkazuje samo svoju prijavu, profesor menja samo svoje aktivnosti (`ensureOwnActivity`), poruke vide samo učesnici.
14. **Zašto se pri neuspešnoj prijavi vraća ista opšta poruka?** Da napadač ne može da otkrije koje korisničko ime postoji u bazi (user enumeration).
15. **Kako je zaštićen reset zaboravljene lozinke?** Token se generiše preko `crypto.randomBytes`, u bazi se čuva samo njegov heš, rok je 30 min i jednokratan je. *(Ograničenje trenutne verzije: slanje mejla je simulirano ispisom u konzolu i tabelu `notifications`.)*
16. **Zašto `Cache-Control: no-store` na zaštićenim stranicama?** Da posle odjave klik na dugme „Nazad“ u pregledaču ne prikaže keširane privatne podatke.

## Obrasci projektovanja i transakcije
17. **Zašto prijava na termin ide u jednoj SQLite transakciji?** Da dva skoro istovremena zahteva na poslednje mesto ne bi oba prošla proveru kapaciteta i prekoračila broj mesta (`services/registrationService.js`).
18. **Koja su tri obrasca projektovanja primenjena u projektu?** **Factory Method** (kreacioni — 7 tipova obaveštenja), **Observer** (ponašajni — 5 događaja), **Facade** (strukturni — `RegistrationFacade`).
19. **Koja je razlika između Factory Method i Simple Factory?** Simple Factory koristi jednu klasu sa `if/switch` blokom; Factory Method ima hijerarhiju `NotificationCreator` → `ConcreteCreator` (`patterns/factory/`), dok je `CREATOR_REGISTRY` samo mapa izbora.
20. **Zašto se događaji u Observer obrascu objavljuju tek posle `commit`-a?** Ako transakcija ne uspe ili se poništi, ne sme da nastane lažno obaveštenje ni zapis u `logs/events.log`.
21. **Šta se desi ako posmatrač u Observer obrascu baci grešku?** Svaki posmatrač hvata sopstvene greške (`try/catch` u `_handleSafely` i `writeEntry`), pa glavna akcija i drugi posmatrač nastavljaju normalno.
22. **Zašto je `RegistrationFacade` uveden ako već postoji `RegistrationService`?** Da rute studenta i profesora ne znaju za detalje transakcija, izuzetaka i događaja; fasada daje jedinstven ulaz i ujednačen odgovor `{ ok, ... }`.

## Statistika, testiranje i ograničenja
23. **Šta je fan-out greška u statistici i kako ste je izbegli?** Direktno spajanje (`JOIN`) aktivnosti, termina, prijava i troškova množi iznose troškova brojem prijava. U `services/statsService.js` svaki agregat je u zasebnom podupitu po `activity_id`.
24. **Kako ste testirali aplikaciju?** Ugrađenim Node.js test runner-om (`node --test`) i bibliotekom `supertest` — ukupno **118 automatskih testova u 14 paketa** (detalji u `docs/test-slucajevi.md`).
25. **Šta biste uradili drugačije u produkciji?** HTTPS/TLS, pravi SMTP mejl servis, 2FA za admine, trajni red poruka (umesto memorijskog `EventEmitter`-a), audit log i automatski backup baze. *(Ograničenje trenutne verzije.)*
