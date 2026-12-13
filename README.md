# Veb aplikacija za organizaciju promotivnih aktivnosti Akademije

Fakultetski projekat iz predmeta **Serverske tehnologije** i **Programski alati za razvoj softvera**.

## Tehnologije

- **Backend:** Node.js, Express
- **Baza podataka:** SQLite (`better-sqlite3`, fajl `db/akademija.db`)
- **Sesije:** `express-session` + `better-sqlite3-session-store` (fajl `db/sessions.db`)
- **Šabloni:** EJS (`views/`), statički resursi (`public/`)
- **Bezbednost:** `bcrypt`, `express-rate-limit`, `dotenv`
- **Testovi:** ugrađeni `node --test` i `supertest`

## Podešavanje i pokretanje

1. **Instalacija paketa:**
   ```bash
   npm install
   ```

2. **Podešavanje okruženja (`.env`):**
   Napravi kopiju fajla `.env.example` pod nazivom `.env` i upiši dug nasumičan string za `SESSION_SECRET`:
   ```bash
   # Windows PowerShell
   Copy-Item .env.example .env
   ```
   *(Fajl `.env` je u `.gitignore` i ne šalje se na GitHub.)*

3. **Punjenje baze testnim podacima:**
   ```bash
   npm run seed
   ```
   *(Briše stare podatke i ubacuje 37 izmišljenih korisnika, lokacije, 10 aktivnosti, termine i prijave.)*

4. **Pokretanje aplikacije:**
   ```bash
   npm start
   ```
   Aplikacija je dostupna na adresi: `http://localhost:3000`

5. **Pokretanje automatskih testova:**
   ```bash
   npm test
   ```

## Testni nalozi (izmišljeni podaci)

| Uloga | Korisničko ime | Email | Lozinka | Napomena |
| :--- | :--- | :--- | :--- | :--- |
| Administrator | `admin1` (takođe `admin2`) | `admin1@akademija.test` | `admin123` | Aktivan nalog |
| Profesor | `prof1` (do `prof5`) | `prof1@akademija.test` | `prof123` | Aktivni nalozi |
| Student | `student1` (do `student28`) | `student1@akademija.test` | `student123` | Aktivni nalozi |
| Student (neaktivan) | `student29` | `student29@akademija.test` | `student123` | Odbija prijavu (`inactive`) |
| Student (blokiran) | `student30` | `student30@akademija.test` | `student123` | Odbija prijavu (`blocked`) |

> **Napomena za reset lozinke:** Pošto aplikacija radi lokalno bez SMTP servera, link za reset zaboravljene lozinke (`/reset-password/:token`) ispisuje se u konzolu servera i upisuje u tabelu `notifications`.
