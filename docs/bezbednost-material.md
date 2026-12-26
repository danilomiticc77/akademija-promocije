# Bezbednosni pregled — Materijal za Poglavlje 9

Ovaj dokument razlikuje **stvarno implementirane** bezbednosne mere (sa konkretnim mestom u kodu i dokazom kroz test) od **predloga za budući razvoj**.

## Tabela pretnji i implementiranih mera

| Pretnja | Implementirana mera | Gde je u kodu | Kako je testirano | Status |
|---|---|---|---|---|
| **SQL injection** | Svi SQL upiti su parametrizovani (`?` preko `better-sqlite3`), bez spajanja korisničkog unosa u SQL string | `services/*.js`, `db/database.js` | `tests/admin.test.js`, `tests/stats.test.js`, `tests/user.test.js` | Implementirano |
| **XSS (Cross-Site Scripting)** | Svi dinamički izlazi u EJS šablonima su escape-ovani (`<%= %>`); Chart.js podaci idu preko JSON rute bez inline `<script>`; CSP preko `helmet` | `views/**/*.ejs`, `app.js:53-66`, `public/js/statistics.js` | `tests/admin.test.js` (test 14), `tests/student.test.js` (test 8), `tests/statistics-routes.test.js` (test 5) | Implementirano |
| **CSRF (Cross-Site Request Forgery)** | Nasumičan token u sesiji, skriveno polje `_csrf` u svakoj POST formi, globalna provera u `csrfProtection` middleware-u (odbija bez tokena sa `403`) | `middleware/csrf.js`, `app.js:110` | `tests/admin.test.js` (test 13), `tests/student.test.js` (test 2), `tests/professor.test.js` (test 10) | Implementirano |
| **Krađa i fiksacija sesije** | Kolačić `httpOnly: true`, `sameSite: 'lax'`, `secure` u produkciji, trajanje 2h; `req.session.regenerate` posle uspešne prijave; čuvanje sesija u zasebnom `db/sessions.db`; zabrana pokretanja u produkciji bez `SESSION_SECRET` | `app.js:46-95`, `services/authService.js`, `routes/auth.js` | `tests/auth.test.js` (test 9), `tests/security.test.js` (test 5) | Implementirano |
| **Neovlašćen pristup i IDOR** | `requireLogin`, `requireRole` na nivou svakog rutera (`/admin`, `/professor`, `/student`); `loadUser` proverava status naloga iz baze pri svakom zahtevu; provera vlasništva (student otkazuje samo svoju prijavu, profesor menja samo svoje aktivnosti, poruke vide samo učesnici) | `middleware/auth.js`, `routes/admin.js:13`, `routes/professor.js:12`, `routes/student.js:12`, `services/registrationService.js` | `tests/auth.test.js` (testovi 6–10), `tests/registration.test.js` (test 8), `tests/professor.test.js` (testovi 1, 6, 8, 9), `tests/statistics-routes.test.js` (test 1), `tests/security.test.js` (test 4) | Implementirano |
| **Brute-force prijave** | `express-rate-limit` ograničava broj pokušaja prijave (10 na 15 min po IP adresi); ista opšta poruka za pogrešan username i lozinku | `routes/auth.js` | `tests/auth.test.js` (testovi 2, 3, 13) | Implementirano |
| **Čuvanje i reset lozinki** | Lozinke se čuvaju isključivo kao `bcrypt` heš; reset token se generiše preko `crypto.randomBytes`, u bazi se čuva samo njegov heš, rok 30 min, jednokratan | `services/userService.js`, `services/authService.js` | `tests/user.test.js`, `tests/auth.test.js` (testovi 11–12), `tests/factory.test.js` | Implementirano |
| **Curenje informacija kroz greške** | Globalni 404/500 handler nikada ne prikazuje stack trace ni SQL poruku; JSON rute vraćaju JSON grešku; interni detalji idu samo u log servera | `app.js:130-156` | `tests/security.test.js` (testovi 1–2) | Implementirano |
| **Sigurnosna HTTP zaglavlja** | `helmet` postavlja `X-Content-Type-Options: nosniff`, `Content-Security-Policy` (`script-src 'self'`, `frame-ancestors 'none'`) i uklanja `X-Powered-By` | `app.js:53-66` | `tests/security.test.js` (test 3) | Implementirano |
| **Zavisnosti sa ranjivostima** | Redovna provera preko `npm audit` (trenutni rezultat: `found 0 vulnerabilities`) | `package.json`, `package-lock.json` | `npm audit` (Korak 7.2) | Provereno (0 ranjivosti) |

## 1. STVARNO implementirano u kodu
- Parametrizovani SQL upiti u svim servisima (`better-sqlite3`).
- `bcrypt` heširanje lozinki i jednokratni hešovani tokeni za reset lozinke (30 min).
- `express-session` sa `httpOnly`, `sameSite: 'lax'`, `secure` u produkciji, `req.session.regenerate` pri prijavi i `req.session.destroy` pri odjavi.
- Obavezan `SESSION_SECRET` u produkciji (`NODE_ENV=production`).
- `helmet` sigurnosna HTTP zaglavlja i CSP bez eksternih CDN izvora.
- `csrfProtection` za sve POST forme.
- `express-rate-limit` na ruti prijave i ista opšta poruka greške.
- `loadUser` provera aktivnog statusa iz baze pri svakom zahtevu + `requireRole` + IDOR provera vlasništva.
- Escape izlaza u EJS (`<%= %>`) i odvojeni eksterni JS fajlovi (`public/js/*.js`).
- Globalni 404/500 handler bez stack trace-a i JSON greške za JSON rute.
- `Cache-Control: no-store` na zaštićenim stranicama i `/admin/statistics/data`.
- `.env`, `*.db` i `logs/` u `.gitignore` (bez tajni u repozitorijumu).

## 2. Predlog za budući razvoj (nije implementirano u ovoj verziji)
- **HTTPS / TLS sertifikat** na produkcionom serveru (obavezno uz `cookie.secure: true`).
- **Dvofaktorska autentifikacija (2FA)** za administratorske naloge.
- **Trajna evidencija promena (audit log)** u bazi za osetljive admin akcije (brisanje korisnika, promena uloga).
- **Stroža politika lozinki** (velika/mala slova, broj, specijalni znak, provera uobičajenih lozinki).
- **Pravi SMTP mejl servis** umesto simuliranog ispisa linka za reset lozinke u konzolu i obaveštenja.
- **Trajni red poruka** (npr. RabbitMQ / Redis Streams) umesto memorijskog `EventEmitter`-a za pouzdaniju obradu događaja.
- **Automatski periodični backup** SQLite baze.
