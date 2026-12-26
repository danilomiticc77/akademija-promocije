# Korisničko testiranje — Šablon (Poglavlje 8.2)

> **Važno:** Sva polja sa rezultatima su namerno ostavljena **prazna**. Popunjavate ih tokom stvarnog testiranja sa 2 do 3 kolege koje nisu učestvovale u razvoju aplikacije.

## Priprema pre svakog testera

Za vraćanje testnih podataka na početno stanje pre sledećeg učesnika pokrenite:

```bash
npm run seed
```

### Test nalozi

| Uloga | Korisničko ime | Lozinka | Napomena |
|---|---|---|---|
| Administrator | `admin` | *(upisati iz README.md)* | Puni pristup panelu `/admin` |
| Profesor | `marko.petrovic` | *(upisati iz README.md)* | Pristup panelu `/professor` |
| Student | `ana.nikolic` | *(upisati iz README.md)* | Pristup panelu `/student` |

## Zadaci po ulozi

- **Administrator:** (1) Prijavi se na panel; (2) Dodaj novog studenta; (3) Kreiraj novu aktivnost sa jednim terminom; (4) Otvori **Statistiku** i filtriraj period; (5) Odjavi se.
- **Profesor:** (1) Prijavi se na panel; (2) Otvori **Moje aktivnosti**; (3) Prijavi jednog studenta na termin; (4) Ukloni studenta uz unos razloga; (5) Proveri poruke i obaveštenja.
- **Student:** (1) Prijavi se na panel; (2) Pronađi dostupnu aktivnost sa slobodnim mestima; (3) Prijavi se na termin; (4) Otkaži prijavu uz razlog; (5) Pošalji poruku profesoru ili adminu.

## Tabela beleženja rezultata

| Učesnik | Uloga | Zadatak | Uspešno (da/ne) | Vreme | Uočene poteškoće |
|---|---|---|---|---|---|
| Učesnik 1 | Student | | | | |
| Učesnik 1 | Profesor | | | | |
| Učesnik 2 | Administrator | | | | |
| Učesnik 2 | Student | | | | |
| Učesnik 3 | Profesor | | | | |
| Učesnik 3 | Administrator | | | | |

## Kratak upitnik (ocena 1–5)

*(1 = veoma loše, 5 = odlično)*

| Pitanje | Učesnik 1 | Učesnik 2 | Učesnik 3 |
|---|---|---|---|
| 1. Preglednost stranica i informacija | | | |
| 2. Lakoća korišćenja formi i dugmadi | | | |
| 3. Jasnoća navigacije po ulogama | | | |
| 4. Brzina odziva aplikacije | | | |
| 5. Ukupan utisak | | | |
| **Komentar / predlog** | | | |

## Komentar → sprovedena izmena

| Komentar učesnika | Da li je prihvaćeno | Izmena koju smo sproveli |
|---|---|---|
| | | |
| | | |
| | | |
