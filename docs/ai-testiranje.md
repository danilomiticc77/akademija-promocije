# AI testiranje — Šablon i gotovi promptovi (Poglavlje 8.3)

> **Upozorenje:** AI predlog testa se **ne sme** predstaviti kao izvršen test dok izvršavanje i stvarni rezultat nisu ručno ili automatski provereni. Sva testiranja raditi isključivo na lokalnoj bazi sa izmišljenim testnim podacima.

## Gotovi promptovi za AI alat / agenta u pregledaču

### Prompt 1 — Testiranje uloge Student
> Otvori `http://localhost:3000`, prijavi se kao student (`ana.nikolic`). Prođi kroz sve stavke menija: Aktivnosti, Moje prijave, Poruke, Obaveštenja, Profil. Pokušaj da se prijaviš na aktivnost sa slobodnim mestima, zatim pokušaj duplu prijavu na isti termin i otkazivanje prijave. Pokušaj da ručno otvoriš `/admin` i `/professor` u adresnoj traci. Zabeleži svaki korak, očekivani i stvarni rezultat i eventualne greške.

### Prompt 2 — Testiranje uloge Profesor
> Prijavi se kao profesor na `http://localhost:3000`. Otvori **Moje aktivnosti**, dodaj novi termin na svoju planiranu aktivnost, prijavi jednog aktivnog studenta, zatim ga ukloni sa razlogom i bez razloga (proveri da je bez razloga odbijeno). Pokušaj da otvoriš `/admin/users` i izmeniš ID aktivnosti u adresi ka tuđoj aktivnosti. Zabeleži sve stvarno viđene rezultate.

### Prompt 3 — Testiranje uloge Administrator i graničnih slučajeva
> Prijavi se kao administrator na `http://localhost:3000`. Testiraj kreiranje korisnika sa neispravnim emailom i kratkom lozinkom, pokušaj da obrišeš samog sebe, otvori **Statistiku** (`/admin/statistics`) sa praznim i neispravnim filterom perioda (`od > do`), proveri da li se grafikoni učitavaju lokalno bez grešaka u konzoli. Za svaku akciju zabeleži tačan odgovor servera.

### Prompt 4 — Generisanje graničnih slučajeva iz koda
> Analiziraj fajlove `services/registrationService.js`, `services/activityService.js` i `services/statsService.js`. Predloži listu graničnih slučajeva (rubni datumi, kapacitet 0/1, dupla prijava, promena uloge, fan-out agregacija) koje vredi proveriti u automatskim testovima. Označi koje već pokriva `tests/`, a koje ne.

## Tabela praćenja AI testiranja

| Alat | Ulazna instrukcija | Šta je AI predložio | Stvarno izvršeno (da/ne) | Stvarni rezultat | Potvrđeno ručno / otklonjeno | Ograničenja |
|---|---|---|---|---|---|---|
| | Prompt 1 (Student) | | | | | |
| | Prompt 2 (Profesor) | | | | | |
| | Prompt 3 (Admin) | | | | | |
| | Prompt 4 (Granični slučajevi) | | | | | |
