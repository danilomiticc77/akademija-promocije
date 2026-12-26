# Odstupanja od Figma prototipa

Ovaj dokument beleži **stvarna odstupanja** između prvobitnog Figma prototipa (folder `figma website`) i implementirane veb aplikacije, nastala tokom razvoja funkcionalnosti i bezbednosnih zahteva (Faze 1–6).

> **Napomena:** U ovom okruženju nisu dostupni automatski screenshotovi iz Figma aplikacije ni vizuelni prikaz uživo u pregledaču, pa je poređenje zasnovano na postojećim šablonima i stilovima. Detaljno vizuelno poređenje 5 ekrana (desktop i mobilni prikaz) potrebno je ručno proveriti prema spisku slika ispod.

| Stranica | Šta je u prototipu | Šta je u implementiranoj aplikaciji | Razlog izmene |
|---|---|---|---|
| Prijava (`/`) | Statička početna forma sa vizuelnim elementima Akademije | Prava serverska forma sa `_csrf` skrivenim poljem, porukom greške/uspeha, linkom za reset zaboravljene lozinke i preusmeravanjem po ulozi | Zaštita od CSRF, brisanje razlike u porukama (sprečavanje enumeracije naloga) i stvarna autentifikacija (`bcrypt` + sesije) |
| Admin panel (`/admin`) | Osnovni pregled sa karticama i statičkom navigacijom | Dinamičke kartice iz baze (`AdminDashboardService`), aktivni linkovi ka svim modulima i prečica ka **Statistici** | Realni podaci iz SQLite baze i dodati moduli iz Faza 3–6 |
| Panel profesora (`/professor`) | Pojednostavljen pregled aktivnosti | Prikaz njegovih aktivnosti, upravljanje terminima i kapacitetom, prijavljivanje/uklanjanje studenata (uz obavezan razlog), provera učešća, poruke, obaveštenja i profil | Ispunjene sve funkcionalnosti Faze 4 i provera vlasništva (IDOR zaštita) |
| Panel studenta (`/student`) | Osnovna lista aktivnosti | Lista planiranih aktivnosti sa slobodnim mestima, prijava/otkazivanje sa razlogom, povratna informacija za završene aktivnosti, poruke, obaveštenja i profil | Ispunjene sve funkcionalnosti Faze 4 i integracija sa `RegistrationFacade` |
| Dodavanje korisnika (`/admin/users/new`) | Osnovna forma sa poljima za korisnika | Dinamičko polje prema ulozi (studijski program za studenta / katedra za profesora), status naloga, `_csrf` token, validacija na serveru i čuvanje unetih vrednosti pri grešci | Pravila bezbednosti i integriteta podataka (Faza 3) |
| Bočni meni (mobilni prikaz `<= 768px`) | Desktop bočni meni fiksne širine | Na ekranima širine do `768px` meni se sažima iza dugmeta **„Meni ☰“** (`public/js/nav.js`), uz `min-height: 44px` za dodir prstom | Upotrebljivost na telefonima širine `360px` bez pretrpanog gornjeg dela ekrana |
| Statistika (`/admin/statistics`) | Nije detaljno razrađena u početnim ekranima | Filter perioda, 7 zbirnih kartica, 4 lokalno servirana Chart.js grafikona, tabela sa horizontalnim skrolom i odeljak „Kako se računa“ | Zahtev Faze 6 (lokalni Chart.js bez CDN-a) |
| Stranice grešaka (`403`, `404`, `500`) | Nisu bile deo prototipa | Uniformne stranice grešaka sa istim stilom (`public/css/style.css`) bez internih detalja | Bezbednosni zahtev (ne otkrivati stack trace ni SQL) |
