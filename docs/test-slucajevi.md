# Automatski testovi — Materijal za Poglavlje 8.1

> **Stvarno izvršavanje:** `node --test tests/*.test.js` (Node.js ugrađeni test runner + `supertest`)
> **Ukupan rezultat:** **118 testova, 14 test paketa — 118 prošlo, 0 palo**

## 1. Matrica pokrivenosti obaveznih scenarija

| Obavezni scenario | Test fajl i konkretan test | Status |
|---|---|---|
| Uspešna prijava | `tests/auth.test.js` — test 1 (`admin`, `professor`, `student` preusmerenje) | Pokriveno (`✔`) |
| Neuspešna prijava | `tests/auth.test.js` — testovi 2, 3, 4, 5, 13 (pogrešna lozinka, nepostojeći korisnik, blokiran/neaktivan, prazna polja, rate limit) | Pokriveno (`✔`) |
| Unos neispravnih podataka (forme) | `tests/admin.test.js` (testovi 2–4), `tests/activities.test.js` (test 15), `tests/statistics-routes.test.js` (test 3) | Pokriveno (`✔`) |
| Promena uloge korisnika | `tests/student.test.js` — test 5 (student ne može sam da promeni ulogu/status preko profila) | Pokriveno (`✔`) |
| Dupla prijava na aktivnost | `tests/registration.test.js` (test 2), `tests/facade.test.js` (test 2) | Pokriveno (`✔`) |
| Prekoračenje kapaciteta | `tests/registration.test.js` (testovi 3 i 9 — uključujući istovremene prijave), `tests/facade.test.js` (testovi 2 i 6) | Pokriveno (`✔`) |
| Otkazivanje učešća | `tests/registration.test.js` (test 6), `tests/student.test.js` (test 2), `tests/facade.test.js` (test 3) | Pokriveno (`✔`) |

## 2. Pregled svih test paketa (14 paketa / 118 testova)

| Paket (oblast) | Fajl | Broj testova | Prošlo | Palo |
|---|---|---:|---:|---:|
| Baza i korisnici (`UserService`) | `tests/user.test.js` | 7 | 7 | 0 |
| Prijava, sesije, uloge i reset lozinke | `tests/auth.test.js` | 13 | 13 | 0 |
| Admin korisnici i zaštita | `tests/admin.test.js` | 14 | 14 | 0 |
| Admin aktivnosti, termini i lokacije | `tests/activities.test.js` | 6 | 6 | 0 |
| Jezgro prijavljivanja i obaveštenja | `tests/registration.test.js` | 10 | 10 | 0 |
| Student panel i poruke | `tests/student.test.js` | 8 | 8 | 0 |
| Profesor panel, termini i provera učešća | `tests/professor.test.js` | 12 | 12 | 0 |
| Factory Method (7 tipova obaveštenja) | `tests/factory.test.js` | 7 | 7 | 0 |
| Observer (događaji i posmatrači) | `tests/observer.test.js` | 9 | 9 | 0 |
| Facade (`RegistrationFacade`) | `tests/facade.test.js` | 6 | 6 | 0 |
| Obrasci — E2E HTTP+CSRF scenariji | `tests/patterns-e2e.test.js` | 3 | 3 | 0 |
| Statistika — tačnost proračuna i fan-out | `tests/stats.test.js` | 12 | 12 | 0 |
| Statistika — stranica i JSON ruta | `tests/statistics-routes.test.js` | 6 | 6 | 0 |
| Bezbednost, zaglavlja i greške | `tests/security.test.js` | 5 | 5 | 0 |
| **UKUPNO** | **14 test fajlova** | **118** | **118** | **0** |

## 3. Stvarno pronađene greške i ispravke tokom rada

1. **Upozorenje za `express-rate-limit` (Korak 2.3):** zamenjen podrazumevani uvoz sa imenovanim `{ rateLimit }`.
2. **Test 12 u `tests/auth.test.js` (Korak 2.8):** inline `style="margin-top: 14px;"` na alert elementu u `views/auth/reset-password.ejs` pokvario je regex proveru u testu; stil je premešten u `public/css/style.css`.
3. **Očekivani broj obaveštenja pri otkazivanju aktivnosti (Korak 5.2):** u `tests/activities.test.js` ažurirano očekivanje sa 2 na 3 jer Faza 5 obaveštava i odgovornog profesora pored prijavljenih studenata.
4. **Dupla registracija posmatrača u testu (Korak 5.2):** `tests/registration.test.js` je pozivao `registerObservers(bus, ...)` pored `createApp({ eventBus: bus })`, što je izazivalo 2 obaveštenja umesto 1; uklonjena dupla registracija.
5. **Test 2 u `tests/facade.test.js` (Korak 5.3):** kreiranje „prošle aktivnosti“ kroz `activityService.createActivity` je opravdano odbijeno validacijom datuma; test je ispravljen da prvo kreira buduću aktivnost, pa joj u bazi postavi prošli datum.
6. **Pogrešan naziv funkcije za validaciju datuma (Korak 6.1):** `services/statsService.js` je pozivao `isValidDate` umesto postojeće funkcije `isValidDateString` iz `utils/validation.js`; ispravljeno u `services/statsService.js`.
