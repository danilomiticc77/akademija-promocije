# Veb aplikacija za organizaciju promotivnih aktivnosti Akademije

Fakultetski projekat iz predmeta **Serverske tehnologije** i **Programski alati za razvoj softvera**.
Aplikacija služi za planiranje, zakazivanje, prijavu, evidentiranje i praćenje promotivnih aktivnosti Akademije (posete školama, sajmovi, dani otvorenih vrata, hakatoni) kroz tri uloge: **Administrator**, **Profesor** i **Student**.

## Tehnologije

- **Backend:** Node.js, Express 5
- **Baza podataka:** SQLite (`better-sqlite3`, fajl `db/akademija.db`)
- **Sesije:** `express-session` + `better-sqlite3-session-store` (zaseban fajl `db/sessions.db`)
- **Frontend:** HTML, CSS, JavaScript, EJS šabloni (`views/`), lokalno serviran **Chart.js** (`public/vendor/chart.umd.min.js`, bez CDN-a)
- **Bezbednost:** `bcrypt`, `helmet` (CSP), CSRF tokeni, `express-rate-limit`, `dotenv`
- **Testovi:** ugrađeni `node --test` + `supertest` (**118 testova / 14 test paketa**)

## Struktura projekta

```text
akademija-promocije/
├── app.js                  # Konfiguracija Express aplikacije, middleware i ruta
├── server.js               # Pokretanje HTTP servera
├── db/
│   ├── schema.sql          # Šema SQLite baze (10 tabela, strani ključevi)
│   ├── database.js         # Konekcija i migracije
│   ├── setup.js            # Idempotentna inicijalizacija baze (npm run setup)
│   ├── seed.js             # Testni podaci (npm run seed)
│   ├── dump.js             # Izvoz baze u db/dump.sql (npm run dump)
│   ├── dump.sql            # Rezervna kopija šeme i testnih podataka
│   └── inspect.sql         # Primeri upita za pregled u DB Browser for SQLite
├── middleware/             # auth.js, csrf.js, flash.js
├── patterns/
│   ├── factory/            # Factory Method (7 tipova obaveštenja)
│   ├── observer/           # Observer (EventEmitter, NotificationObserver, EventLogObserver)
│   └── facade/             # Facade (RegistrationFacade)
├── services/               # Poslovna logika i parametrizovani SQL upiti
├── routes/                 # Express ruteri (auth, panels, admin, professor, student, messages)
├── views/                  # EJS šabloni i zajednički partials/
├── public/                 # css/, js/ (app-actions, nav, statistics, user-form), vendor/ (lokalni Chart.js)
├── tests/                  # 14 paketa automatskih testova (118 testova)
└── docs/                   # Materijal za izveštaj, PDF vodiči, kontrolni SQL i rezultati testiranja
```

## Instalacija i pokretanje korak po korak

> Za detaljno uputstvo za pokretanje na novom Windows računaru (sa fleš diska ili iz ZIP fajla), pogledajte **[docs/pokretanje-na-novom-racunaru.pdf](docs/pokretanje-na-novom-racunaru.pdf)**.

1. **Preuzimanje repozitorijuma:**
   ```bash
   git clone https://github.com/danilomiticc77/akademija-promocije.git
   cd akademija-promocije
   ```

2. **Instalacija zavisnosti:**
   ```bash
   npm install
   ```
   > **Napomena za Windows i novije verzije Node.js-a:** `better-sqlite3` i `bcrypt` su nativni moduli. Na čistom testu preuzimanja sa **Node.js v26.15.0** bez instaliranih *Visual Studio C++ Build Tools*, `node-gyp rebuild` za `better-sqlite3` nije uspeo. Za prenos na drugi računar preporučuje se **Node.js 20 ili 22 LTS** (ili instalacija C++ Build Tools), i obavezno probajte pokretanje dan pre odbrane.

3. **Podešavanje okruženja (`.env`):**
   ```powershell
   Copy-Item .env.example .env
   ```
   *(Na Linux/macOS: `cp .env.example .env`)*
   U `.env` upišite dug nasumičan string za `SESSION_SECRET`. *(Fajl `.env` je u `.gitignore`.)*

4. **Kreiranje i punjenje baze testnim podacima:**
   ```bash
   npm run setup
   ```
   *(Može se pokrenuti više puta bez greške. Za reset na početne testne podatke koristite `npm run seed`.)*

5. **Pokretanje aplikacije:**
   ```bash
   npm start        # standardno pokretanje
   npm run dev      # razvojno pokretanje sa automatskim restartom
   ```
   Aplikacija je dostupna na: **`http://localhost:3000`**

## Komande

| Komanda | Opis |
|---|---|
| `npm start` | Pokreće produkcioni/standardni server (`node server.js`) |
| `npm run dev` | Pokreće server u watch režimu (`node --watch server.js`) |
| `npm run setup` | Pravi bazu iz šeme i puni testnim podacima samo ako je prazna |
| `npm run seed` | Briše stare podatke i vraća početne testne podatke |
| `npm run dump` | Pravi rezervnu kopiju šeme i testnih podataka u `db/dump.sql` |
| `npm test` | Pokreće svih 118 automatskih testova |

## Testni nalozi (izmišljeni podaci)

| Uloga | Korisničko ime | Email | Lozinka | Status |
|---|---|---|---|---|
| Administrator | `admin1` (i `admin2`) | `admin1@akademija.test` | `admin123` | Aktivan |
| Profesor | `prof1` (do `prof5`) | `prof1@akademija.test` | `prof123` | Aktivan |
| Student | `student1` (do `student28`) | `student1@akademija.test` | `student123` | Aktivan |
| Student | `student29` | `student29@akademija.test` | `student123` | `inactive` (odbija prijavu) |
| Student | `student30` | `student30@akademija.test` | `student123` | `blocked` (odbija prijavu) |

> **Napomena za reset lozinke:** Pošto aplikacija radi lokalno bez SMTP servera, link za reset (`/reset-password/:token`) ispisuje se u konzolu servera i upisuje u tabelu `notifications`.

## Arhitektura i obrasci projektovanja

Aplikacija koristi slojevitu OOP arhitekturu (`routes` → `patterns` → `services` → `SQLite`), uz tri primenjena obrasca projektovanja (detalji i dijagrami u [`docs/obrasci-material.pdf`](docs/obrasci-material.pdf)):
- **Factory Method** (`patterns/factory/`): kreiranje 7 tipova obaveštenja sa različitim tekstom po primaocu.
- **Observer** (`patterns/observer/`): `AppEventBus` objavljuje 5 događaja tek posle uspešne transakcije (`commit`), a reaguju `NotificationObserver` i `EventLogObserver`.
- **Facade** (`patterns/facade/`): `RegistrationFacade` pruža jedinstven ulaz za prijavu, otkazivanje i uklanjanje studenata.

## Dokumentacija (`docs/`)

- [`docs/obrasci-material.pdf`](docs/obrasci-material.pdf) / `.md` — Obrasci projektovanja sa UML i dijagramima toka (Poglavlje 6)
- [`docs/odstupanja-od-prototipa.md`](docs/odstupanja-od-prototipa.md) — Odstupanja od Figma prototipa (Poglavlje 7.2)
- [`docs/kontrolni-upiti.sql`](docs/kontrolni-upiti.sql) — Nezavisni SQL upiti za proveru tačnosti statistike (Poglavlje 7.5)
- [`docs/test-slucajevi.md`](docs/test-slucajevi.md) — Rezultati 118 automatskih testova i matrica pokrivenosti (Poglavlje 8.1)
- [`docs/korisnicko-testiranje.md`](docs/korisnicko-testiranje.md) — Rezultati testiranja sa 3 korisnika (Poglavlje 8.2)
- [`docs/ai-testiranje.md`](docs/ai-testiranje.md) — Rezultati AI scenarija i QA provere (Poglavlje 8.3)
- [`docs/bezbednost-material.pdf`](docs/bezbednost-material.pdf) / `.md` — Pregled bezbednosnih mera i predloga (Poglavlje 9)
- [`docs/pokretanje-na-novom-racunaru.pdf`](docs/pokretanje-na-novom-racunaru.pdf) — Vodič za pokretanje sa fleša ili iz ZIP fajla
