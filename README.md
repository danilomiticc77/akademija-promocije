# Veb aplikacija za organizaciju promotivnih aktivnosti Akademije

Fakultetski projekat iz predmeta **Serverske tehnologije** i **Programski alati za razvoj softvera**.

## Osnovne komande (trenutna faza)

```bash
# Instalacija zavisnosti
npm install

# Punjenje baze testnim podacima (briše stare podatke i puni iznova)
npm run seed

# Pokretanje testova
npm test
```

*(Komanda `npm start` za pokretanje servera biće dopunjena nakon implementacije servera u Fazi 2.)*

## Testni nalozi (izmišljeni podaci)

| Uloga | Korisničko ime | Lozinka | Napomena |
| :--- | :--- | :--- | :--- |
| Administrator | `admin1` (takođe `admin2`) | `admin123` | Aktivan nalog |
| Profesor | `prof1` (do `prof5`) | `prof123` | Aktivni nalozi |
| Student | `student1` (do `student28`) | `student123` | Aktivni nalozi (`student29` je neaktivan, `student30` je blokiran) |
