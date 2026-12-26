# Kako pokrenuti veb aplikaciju na novom računaru (Windows)

Ovo je detaljno uputstvo korak po korak za pokretanje projekta **Akademija — Promocije** na potpuno novom Windows laptopu ili računaru (npr. za odbranu na fakultetu).

---

## Korak 1: Šta treba da skineš i instaliraš

1. **Node.js 22 LTS (obavezno ova verzija)**
   - Otvori: https://nodejs.org
   - Preuzmi **LTS** verziju (**20.x** ili **22.x LTS** — **nemoj** Node.js 26, jer nativni modul `better-sqlite3` na njemu zahteva instalaciju Visual Studio C++ Build Tools).
   - Pokreni instalaciju i klikaj **Next → Next → Install** (ostavi sve podrazumevane opcije).

2. **Git for Windows** *(potreban ako preuzimaš projekat sa GitHub-a)*
   - Otvori: https://git-scm.com/download/win
   - Pokreni instalaciju i ostavi podrazumevane opcije (**Next → Finish**).

3. **DB Browser for SQLite** *(opciono, samo ako želiš da vizuelno otvaraš `.db` fajl)*
   - Otvori: https://sqlitebrowser.org/dl/
   - Skini **Standard installer for 64-bit Windows**.

---

## Korak 2: Preuzmi projekat

Izaberi **jedan** od dva načina:

### Način A — Preko GitHub-a (preporučeno)
1. Otvori **File Explorer** i idi na npr. `Desktop`.
2. Klikni u adresnu traku na vrhu File Explorer-a, ukucaj `powershell` i pritisni **Enter**.
3. U otvorenom PowerShell prozoru ukucaj:
   ```powershell
   git clone https://github.com/danilomiticc77/akademija-promocije.git
   ```
4. Zatim uđi u folder projekta:
   ```powershell
   cd akademija-promocije
   ```

### Način B — Preko fleš diska (rezervna opcija bez interneta)
1. Kopiraj folder `akademija-promocije` sa fleš diska na `Desktop`.
   *(Ako si na fleš kopirao i gotove `node_modules/`, `.env` i `db/akademija.db`, aplikacija će raditi čak i bez interneta!)*
2. Otvori taj folder u File Explorer-u, klikni u adresnu traku, ukucaj `powershell` i pritisni **Enter**.

---

## Korak 3: Proveri da li su Node i npm instalirani

U PowerShell prozoru (unutar foldera `akademija-promocije`) ukucaj:

```powershell
node -v
npm -v
```

- Očekuješ da ispiše verzije (npr. `v22.x.x` i `10.x.x`).
- Ako piše *„is not recognized“*, zatvori PowerShell i otvori ga ponovo (ili restartuj računar).

---

## Korak 4: Instaliraj pakete

```powershell
npm install
```

- Sačekaj da se preuzmu i instaliraju svi paketi (obično 15–60 sekundi).
- Na kraju treba da piše nešto poput `added ... packages` bez crvenih `npm error` linija.

---

## Korak 5: Napravi `.env` fajl

Kopiraj šablon `.env.example` u pravi `.env` fajl:

```powershell
Copy-Item .env.example .env
```

Otvori `.env` u Notepad-u:

```powershell
notepad .env
```

Proveri da unutra stoji (za `SESSION_SECRET` upiši bilo koji dug nasumičan tekst od bar 20–30 znakova):

```env
PORT=3000
SESSION_SECRET=moj_dugacak_nasumican_kljuc_za_odbranu_2026_akademija
NODE_ENV=development
EVENT_LOG_PATH=logs/events.log
```

Sačuvaj fajl (`Ctrl + S`) i zatvori Notepad.

---

## Korak 6: Napravi bazu i ubaci testne podatke

```powershell
npm run setup
```

- Ova komanda kreira `db/akademija.db` iz šeme i puni je izmišljenim testnim podacima (37 korisnika, 6 lokacija, 10 aktivnosti, 13 termina, 70 prijava).
- Ako kasnije želiš da **obrišeš izmene i vratiš bazu na početak**, ukucaj:
  ```powershell
  npm run seed
  ```

---

## Korak 7: Pokreni sajt

```powershell
npm start
```

Treba da vidiš poruku da server sluša na portu `3000`.
Sada otvori pregledač (Chrome / Edge) i idi na adresu:

```text
http://localhost:3000
```

> **Važno:** Ne zatvaraj PowerShell prozor dok koristiš sajt! Za zaustavljanje servera pritisni **`Ctrl + C`** u PowerShell-u.

*(Ako menjaš kod tokom razvoja, možeš da koristiš `npm run dev` umesto `npm start` — automatski restartuje server pri izmeni.)*

---

## Testni nalozi za prijavu

| Uloga | Korisničko ime | Lozinka | Status |
|---|---|---|---|
| **Administrator** | `admin1` (i `admin2`) | `admin123` | Aktivan |
| **Profesor** | `prof1` (do `prof5`) | `prof123` | Aktivan |
| **Student** | `student1` (do `student28`) | `student123` | Aktivan |
| Student (neaktivan) | `student29` | `student123` | Odbija prijavu |
| Student (blokiran) | `student30` | `student123` | Odbija prijavu |

---

## Pokretanje automatskih testova (opciono, za demonstraciju)

Otvori **novi** PowerShell u istom folderu (ili zaustavi server sa `Ctrl + C`) i ukucaj:

```powershell
npm test
```

Očekivani rezultat na kraju:
`tests 118 | pass 118 | fail 0`

---

## Rešavanje čestih problema

| Problem | Rešenje |
|---|---|
| `npm install` puca na `better-sqlite3` / `node-gyp` / `Visual Studio` | Instaliraj **Node.js 22 LTS** (umesto Node.js 26), zatvori i ponovo otvori PowerShell, pa pokreni `npm install` ponovo. |
| `EADDRINUSE: address already in use :::3000` | Port `3000` je već zauzet (možda je stari server još upaljen). Promeni `PORT=3001` u `.env` ili zatvori stari PowerShell prozor. |
| `Cannot find module '...'` | Nisi pokrenuo `npm install` unutar foldera `akademija-promocije` (proveri da li vidiš `package.json` komandom `ls`). |
| `SESSION_SECRET mora biti podešen u produkciji` | U `.env` postavi `NODE_ENV=development` i upiši dug string za `SESSION_SECRET`. |
| Greška `enoent Could not read package.json` | Nisi u dobrom folderu — ukucaj `cd akademija-promocije` pa probaj ponovo. |

---

## Brza lista za dan pre odbrane
- [ ] Instaliran Node.js 22 LTS na laptopu.
- [ ] Projekat kloniran na `Desktop` (i jedna kopija sa `.env` i `db/akademija.db` na fleš disku).
- [ ] Pokrenuto `npm install` → `Copy-Item .env.example .env` → `npm run setup` → `npm start`.
- [ ] Provereno u pregledaču: prijava kao `admin1`, `prof1`, `student1` i stranica `/admin/statistics`.
- [ ] Provereno `npm test` (`118/118`).
