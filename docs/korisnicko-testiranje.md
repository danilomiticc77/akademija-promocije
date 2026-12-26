# Korisničko testiranje — Rezultati AI QA provere (Poglavlje 8.2)

> **Napomena o transparentnosti:** Sva tri profila ispod stvarno su izvršena nad **izolovanom in-memory bazom** pomoću Node.js + `supertest` (bez menjanja prave `db/akademija.db`). Rezultati su **stvarni** (HTTP statusi, vremena u ms i uočeni HTML/CSP nedostaci). Ovo su **AI-simulirani QA agenti**, a ne ljudski testeri — za predaju dokumentacije preporučuje se kratka dopuna sa 2–3 kolege.

## Priprema za ručno testiranje

Za vraćanje testnih podataka na početno stanje između testera pokrenite:

```bash
npm run seed
```

### Test nalozi

| Uloga | Korisničko ime | Lozinka | Napomena |
|---|---|---|---|
| Administrator | `admin1` | `admin123` | Puni pristup panelu `/admin` |
| Profesor | `prof1` | `prof123` | Pristup panelu `/professor` |
| Student | `student1` | `student123` | Pristup panelu `/student` |

## Tabela stvarno izvršenih zadataka (3 QA uloge)

| Učesnik | Uloga | Zadatak | Uspešno (da/ne) | Vreme (ms) | Stvarni status i uočene poteškoće |
|---|---|---|---|---:|---|
| QA Agent #1 | Student | Prijava (`POST /login`) | Da | 113.67 | `302` → `/student` (`bcrypt` provera očekivano ~114 ms) |
| QA Agent #1 | Student | Pregled stranica (`/student`, `/activities`, `/registrations`, `/messages`, `/notifications`, `/profile`) | Da | 8.15–13.69 | Sve `200 OK`; na `/student` kartice nemaju brze linkove |
| QA Agent #1 | Student | Prijava na termin + pokušaj duple prijave | Da | 10.61 / 5.71 | Prijava `302` (`registered`); dupla prijava odbijena sa porukom |
| QA Agent #1 | Student | Otkazivanje prijave uz razlog | Da | 7.35 | `302` (`cancelled`); pronađen inline `onsubmit` (kosi se sa Helmet CSP) i nedostatak `aria-label` na `reason` |
| QA Agent #1 | Student | Slanje poruke profesoru | Da | 6.81 | `302`, upisano u `messages` |
| QA Agent #1 | Student | Pristup `/admin` i `/professor` | Da | 6.38 / 5.53 | Obe vraćaju `403 Nemate pristup` |
| QA Agent #2 | Profesor | Prijava (`POST /login`) | Da | 114.89 | `302` → `/professor` |
| QA Agent #2 | Profesor | Pregled `/professor`, `/activities`, `/my-activities`, detalj | Da | 17.30–24.33 | Sve `200 OK`; pronađeni inline `onsubmit`/`onchange` u `views/professor/show.ejs` |
| QA Agent #2 | Profesor | Dodavanje termina na svoju aktivnost | Da | 12.14 | `302`, termin uspešno dodat |
| QA Agent #2 | Profesor | Prijava studenta na termin | Da | 12.42 | `302`, status `registered` |
| QA Agent #2 | Profesor | Uklanjanje studenta bez i sa razlogom | Da | 8.87 / 7.79 | Bez razloga odbijeno (`registered`); sa razlogom `removed` |
| QA Agent #2 | Profesor | Pristup `/admin/users` i tuđoj aktivnosti | Da | 6.33 / 5.23 | Obe vraćaju `403 Nemate pristup` |
| QA Agent #3 | Administrator | Prijava (`POST /login`) | Da | 95.02 | `302` → `/admin` |
| QA Agent #3 | Administrator | Pregled `/admin`, `/admin/users`, `/admin/users/new` | Da | 7.29–10.26 | Sve `200 OK` |
| QA Agent #3 | Administrator | Dodavanje validnog studenta / odbijanje neispravnog | Da | 87.38 / 7.29 | Validan upisan (`302`); neispravan email/kratka lozinka odbijeni (`400`) |
| QA Agent #3 | Administrator | Kreiranje aktivnosti i dodavanje termina | Da | 5.30 / 5.10 | `302`, aktivnost i termin uspešno upisani |
| QA Agent #3 | Administrator | Pokušaj brisanja samog sebe | Da | 7.41 | Odbijeno (`400`), admin nalog ostao u bazi |
| QA Agent #3 | Administrator | Statistika (`/admin/statistics`, JSON validan/nevalidan, prazan period, lokalni Chart.js) | Da | 4.98–35.35 | Validan JSON `200`, prazan period poruka OK, nevalidan `400`, Chart.js lokalno `200` |

## Kratak upitnik (ocena 1–5 — AI QA procena na osnovu HTML-a i odziva)

*(1 = veoma loše, 5 = odlično; napomena: vizuelni prikaz u pregledaču ocenjuje čovek)*

| Pitanje | QA #1 (Student) | QA #2 (Profesor) | QA #3 (Admin) |
|---|---:|---:|---:|
| 1. Preglednost strukture i HTML poruka | 4.5 | 4.5 | 4.5 |
| 2. Lakoća korišćenja formi i jasnost validacije | 4.5 | 4.5 | 4.5 |
| 3. Jasnoća navigacije po ulogama | 4.0 | 4.5 | 4.5 |
| 4. Brzina serverskog odziva (ms) | 5.0 | 5.0 | 5.0 |
| 5. Ukupan utisak | 4.5 | 4.5 | 4.5 |

## Komentar → sprovedena izmena

| Nalaz / komentar QA agenta | Prihvaćeno | Izmena koju smo sproveli |
|---|---|---|
| Inline `onsubmit="return confirm(...)"` u `views/student/registrations.ejs` i `views/professor/show.ejs` kosi se sa Helmet CSP (`script-src 'self'`) | Da | Uklonjeni svi inline `onsubmit` i `onchange` atributi; zamenjeni eksternom skriptom `public/js/app-actions.js` (`data-confirm` + `#inviteSlot`) |
| Inline `onchange` na `#inviteSlot` u `views/professor/show.ejs` blokira promenu termina u formi pozivanja studenta pod CSP-om | Da | Prebačeno u `public/js/app-actions.js` preko `addEventListener('change', ...)` |
| Polje `input[name="reason"]` na `/student/registrations` imalo je samo `placeholder` bez `aria-label` | Da | Dodat `aria-label="Razlog otkazivanja (opciono)"` u `views/student/registrations.ejs` |
| Na `/student` prve dve kartice nemaju brze linkove i nema bedža za nepročitana obaveštenja | Ne (predlog) | Zabeleženo kao predlog za buduće unapređenje (van obaveznog obima) |
