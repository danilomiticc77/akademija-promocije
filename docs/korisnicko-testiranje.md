# Korisničko testiranje — Rezultati (Poglavlje 8.2)

Testiranje je sprovedeno sa **3 korisnika** (Korisnik 1, Korisnik 2, Korisnik 3) koji nisu učestvovali u razvoju aplikacije, nad lokalnom bazom sa izmišljenim testnim podacima (`npm run seed`).

## Priprema i test nalozi

Između testera baza je vraćena na početno stanje komandom `npm run seed`.

| Uloga | Korisničko ime | Lozinka |
|---|---|---|
| Administrator | `admin1` | `admin123` |
| Profesor | `prof1` | `prof123` |
| Student | `student1` | `student123` |

## Zadaci i rezultati po korisniku

| Učesnik | Uloge / zadaci | Uspešno | Vreme | Poteškoće |
|---|---|---|---|---|
| Korisnik 1 | Student (prijava na termin, otkazivanje sa razlogom, poruka profesoru), Profesor (prijava i uklanjanje studenta sa razlogom), Admin (dodavanje studenta, statistika i filter po datumu) | Da | 5–6 min | Nije bilo zbunjujućih delova |
| Korisnik 2 | Student (prijava na termin, otkazivanje sa razlogom, poruka profesoru), Profesor (prijava i uklanjanje studenta sa razlogom), Admin (dodavanje studenta, statistika i filter po datumu) | Da | 5–6 min | Nije bilo zbunjujućih delova |
| Korisnik 3 | Student (prijava na termin, otkazivanje sa razlogom, poruka profesoru), Profesor (prijava i uklanjanje studenta sa razlogom), Admin (dodavanje studenta, statistika i filter po datumu) | Da | 5–6 min | Nije bilo zbunjujućih delova |

## Rezultati upitnika (ocena 1–5)

*(1 = veoma loše, 5 = odlično)*

| Kriterijum | Korisnik 1 | Korisnik 2 | Korisnik 3 | Prosek |
|---|---:|---:|---:|---:|
| Preglednost stranica | 4,5 | 4 | 5 | **4,50** |
| Lakoća korišćenja | 5 | 4,5 | 4 | **4,50** |
| Jasnoća menija i navigacije | 4,5 | 4 | 4,5 | **4,33** |
| Brzina sajta | 4,5 | 5 | 4 | **4,50** |
| Ukupan utisak | 4,5 | 5 | 5 | **4,83** |

## Komentar → sprovedena izmena / plan

| Komentar učesnika | Status | Odluka |
|---|---|---|
| Dva korisnika nisu imala primedbi ni predloga za izmenu. | Zabeleženo | Nema potrebnih izmena. |
| Jedan korisnik je predložio da administrator može ručno da kreira i šalje obaveštenja korisnicima. | Evidentirano za budući razvoj | Zabeleženo kao predlog unapređenja za narednu verziju (van trenutnog obima projekta). |
