# Materijal za Poglavlje 6 — Obrasci projektovanja

Ovaj dokument je pripremljen za pisanje **Poglavlja 6** izveštaja. Svi nazivi klasa, metoda, putanja i testova odgovaraju stvarnom kodu u repozitorijumu.

---

## 1. Factory Method (kreacioni obrazac) — Obaveštenja

### 1.1 Šta je obrazac i kategorija
**Factory Method** je kreacioni obrazac projektovanja koji definiše interfejs (apstraktnu klasu) za kreiranje objekta, ali odluku o tome koja konkretna klasa će biti instancirana prepušta potklasama (`ConcreteCreator`). Time se klijentski kod oslobađa direktnog pozivanja `new` nad konkretnim klasama.

### 1.2 Problem koji rešava u ovom projektu
Pre Faze 5, tekstovi obaveštenja su bili ručno sklapani šablonskim stringovima direktno u `registrationService.js`, `activityService.js` i `authService.js`, uz duplirane `INSERT INTO notifications` upite. To je otežavalo održavanje, proveru obaveznih polja i dosledno formatiranje poruka za različite uloge (student naspram profesora).

### 1.3 Zašto je izabran
Aplikacija ima **7 različitih tipova obaveštenja** (`registration`, `cancellation`, `removed`, `activity_cancelled`, `activity_rescheduled`, `professor_registration_update`, `password_reset`), gde isti događaj proizvodi različit tekst u zavisnosti od primaoca i konteksta. Factory Method omogućava da svaki tip ima sopstvenu validaciju i formatiranje, dok zajednička metoda `notify()` čuva obaveštenje preko jednog servisa.

### 1.4 Struktura (Mermaid dijagram klasa i toka)

```mermaid
classDiagram
    class Notification {
        <<abstract>>
        +getType()
        +getTitle()
        +getMessage()
    }
    class NotificationCreator {
        <<abstract>>
        #notificationService
        +createNotification(data)*
        +notify(recipientId, data)
    }
    class RegistrationConfirmedNotification
    class RegistrationCancelledNotification
    class RemovedFromActivityNotification
    class ActivityCancelledNotification
    class ActivityRescheduledNotification
    class NewRegistrationForProfessorNotification
    class PasswordResetNotification

    class RegistrationConfirmedNotificationCreator
    class RegistrationCancelledNotificationCreator
    class RemovedFromActivityNotificationCreator
    class ActivityCancelledNotificationCreator
    class ActivityRescheduledNotificationCreator
    class NewRegistrationForProfessorNotificationCreator
    class PasswordResetNotificationCreator

    Notification <|-- RegistrationConfirmedNotification
    Notification <|-- RegistrationCancelledNotification
    Notification <|-- RemovedFromActivityNotification
    Notification <|-- ActivityCancelledNotification
    Notification <|-- ActivityRescheduledNotification
    Notification <|-- NewRegistrationForProfessorNotification
    Notification <|-- PasswordResetNotification

    NotificationCreator <|-- RegistrationConfirmedNotificationCreator
    NotificationCreator <|-- RegistrationCancelledNotificationCreator
    NotificationCreator <|-- RemovedFromActivityNotificationCreator
    NotificationCreator <|-- ActivityCancelledNotificationCreator
    NotificationCreator <|-- ActivityRescheduledNotificationCreator
    NotificationCreator <|-- NewRegistrationForProfessorNotificationCreator
    NotificationCreator <|-- PasswordResetNotificationCreator

    NotificationCreator ..> Notification : creates
```

```mermaid
flowchart LR
    Caller["NotificationObserver / AuthService"] --> Registry["getNotificationCreator(type)"]
    Registry --> Creator["ConcreteCreator"]
    Creator -->|"createNotification(data)"| Product["ConcreteProduct (Notification)"]
    Creator -->|"notify(recipientId, data)"| Service["NotificationService.create()"]
    Service --> DB[("SQLite: notifications")]
```

### 1.5 Primer koda (putanje i linije)
- `patterns/factory/Notification.js` — apstraktni `Product`.
- `patterns/factory/NotificationCreator.js` — apstraktni `Creator` sa metodama `createNotification(data)` i `notify()`.
- `patterns/factory/notifications.js` — 7 konkretnih proizvoda (`RegistrationConfirmedNotification`, ..., `PasswordResetNotification`).
- `patterns/factory/creators.js` (linije 1–62) — 7 konkretnih kreatora (`RegistrationConfirmedNotificationCreator`, ..., `PasswordResetNotificationCreator`).
- `patterns/factory/index.js` (linije 15–34) — `CREATOR_REGISTRY` (`Map`) i `getNotificationCreator(type)`.

### 1.6 Integracija u aplikaciju
- `patterns/observer/NotificationObserver.js` poziva `getNotificationCreator(type, this.notificationService)` za 6 tipova obaveštenja vezanih za prijave i aktivnosti.
- `services/authService.js` poziva `PasswordResetNotificationCreator.notify(...)` direktno (bez Observer događaja) za 7. tip (`password_reset`).
- `services/notificationService.js` (linija 27) je jedino mesto u celoj aplikaciji koje izvršava `INSERT INTO notifications`.

### 1.7 Testiranje i demonstracija
- Test fajl: `tests/factory.test.js` (7 testova: svih 7 tipova, različit tekst za studenta i profesora, nepoznat tip baca grešku, nedostajući podaci bacaju grešku, `notify()` upis u bazu, čuvanje specijalnih znakova uz kasniji XSS escape, reset lozinke).
- Ručna demonstracija: prijava studenta na aktivnost u pregledaču i pregled stranice `/notifications` kod studenta i profesora.

### 1.8 Prednosti, ograničenja i alternative
- **Prednosti:** lako dodavanje novog tipa obaveštenja (nova klasa proizvoda i kreatora + unos u `CREATOR_REGISTRY`), bez izmene postojećih servisa; obavezna validacija podataka pre upisa.
- **Ograničenja:** više malih fajlova/klasa u odnosu na jednostavnu funkciju.
- **Razlika u odnosu na Simple Factory:** Simple Factory koristi jednu klasu sa velikim `if/switch` blokom koji direktno vraća objekte; Factory Method koristi hijerarhiju `NotificationCreator` → `ConcreteCreator`, dok je `CREATOR_REGISTRY` samo mesto izbora kreatora.

---

## 2. Observer (ponašajni obrazac) — Događaji

### 2.1 Šta je obrazac i kategorija
**Observer** je ponašajni obrazac koji definiše zavisnost jedan-prema-više između objekata: kada subjekt (`Subject`) objavi događaj, svi registrovani posmatrači (`Observer`) bivaju automatski obavešteni i reaguju nezavisno.

### 2.2 Problem koji rešava u ovom projektu
Pre Faze 5, `RegistrationService` i `ActivityService` su direktno pozivali upis u tabelu `notifications` unutar poslovnih metoda. Svaka nova reakcija na događaj (npr. upis u dnevnik događaja) zahtevala bi izmenu poslovne logike servisa.

### 2.3 Zašto je izabran
Sistem ima **5 poslovnih događaja** (`registration.created`, `registration.cancelled`, `registration.removed`, `activity.cancelled`, `activity.rescheduled`) na koje treba da reaguje više nezavisnih komponenti (slanje obaveštenja i logovanje u fajl), bez čvrstog povezivanja servisa i tih reakcija.

### 2.4 Struktura (Mermaid dijagram klasa i toka)

```mermaid
classDiagram
    class EventEmitter {
        +on(eventName, listener)
        +off(eventName, listener)
        +emit(eventName, payload)
    }
    class AppEventBus {
        +publish(eventName, payload)
    }
    class NotificationObserver {
        -notificationService
        -logger
        +_handleSafely(eventName, fn)
        +onRegistrationCreated(payload)
        +onRegistrationCancelled(payload)
        +onRegistrationRemoved(payload)
        +onActivityCancelled(payload)
        +onActivityRescheduled(payload)
        +attach(bus)
        +detach(bus)
    }
    class EventLogObserver {
        -logPath
        -logger
        +writeEntry(eventName, payload)
        +attach(bus)
        +detach(bus)
    }

    EventEmitter <|-- AppEventBus
    AppEventBus --> NotificationObserver : emits to
    AppEventBus --> EventLogObserver : emits to
```

```mermaid
flowchart LR
    Svc["RegistrationService / ActivityService"] -->|"posle commit-a: emit(event, payload)"| Bus["AppEventBus (Subject)"]
    Bus --> Obs1["NotificationObserver (try/catch)"]
    Bus --> Obs2["EventLogObserver (try/catch)"]
    Obs1 --> Fac["Factory Method -> NotificationService"]
    Obs2 --> Log["logs/events.log (JSON redovi)"]
```

### 2.5 Primer koda (putanje i linije)
- `patterns/observer/events.js` (linije 1–12) — konstante `EVENTS`.
- `patterns/observer/eventBus.js` (linije 1–18) — klasa `AppEventBus`.
- `patterns/observer/registerObservers.js` (linije 9–30) — centralna registracija i `unregister()`.
- `patterns/observer/NotificationObserver.js` (linije 25–57) — `_handleSafely` i `onRegistrationCreated`.
- `patterns/observer/EventLogObserver.js` (linije 20–37) — `writeEntry`.
- `services/registrationService.js` (linije 188–198) — objava događaja tek posle `commit`-a.

### 2.6 Integracija u aplikaciju
- `app.js` kreira `eventBus`, prosleđuje ga `ActivityService`-u i `RegistrationService`-u i poziva `registerObservers(eventBus, { notificationService, logPath })`.
- `ActivityService` objavljuje `activity.cancelled` pri otkazivanju i `activity.rescheduled` samo kada se datum ili početak/kraj termina zaista promene (ne pri izmeni opisa).
- Akter (`actorId`) se prosleđuje iz `routes/admin.js` i `routes/professor.js` kako ne bi dobijao obaveštenje o sopstvenoj akciji.

### 2.7 Testiranje i demonstracija
- Test fajl: `tests/observer.test.js` (9 testova: tačan broj objava, neuspela prijava ne emituje, oba posmatrača reaguju, greška u jednom posmatraču ne ruši glavnu akciju ni drugi posmatrač, otkazivanje/uklanjanje sa razlogom, otkazivanje aktivnosti bez obaveštavanja otkazanih, `activity.rescheduled` samo pri stvarnoj promeni termina, `off`/`unregister`, pravila za aktera).
- Završni E2E testovi: `tests/patterns-e2e.test.js` (3 HTTP+CSRF scenarija).
- Ručna demonstracija: posle prijave studenta proveriti obaveštenja i poslednji JSON red u `logs/events.log`.

### 2.8 Prednosti, ograničenja i alternative
- **Prednosti:** slabo sprezanje (`loose coupling`), izolacija grešaka (`try/catch`), objava tek posle uspešne transakcije, lako dodavanje novih posmatrača.
- **Ograničenja:** događaji su u memoriji jednog Node.js procesa — ako se server ugasi tačno između `commit`-a i završetka obrade, događaj se gubi (nije trajni red poruka).
- **Alternativa:** u distribuiranom sistemu koristio bi se red poruka (npr. RabbitMQ ili Redis Streams) sa potvrdom obrade (`ack`) i ponovnim pokušajima (`retry`).

---

## 3. Facade (strukturni obrazac) — Prijava na aktivnost

### 3.1 Šta je obrazac i kategorija
**Facade** je strukturni obrazac koji obezbeđuje jedinstven, pojednostavljen interfejs ka složenijem podsistemu klasa i servisa.

### 3.2 Problem koji rešava u ovom projektu
Rute studenta (`routes/student.js`) i profesora (`routes/professor.js`) ranije su direktno pozivale `RegistrationService`, hvatale specifične izuzetke i upravljale detaljima povezivanja prijave sa ostatkom sistema.

### 3.3 Zašto je izabran
Prijavljivanje na aktivnost obuhvata više koraka u pozadini (provera ulaza, SQLite transakcija za kapacitet/duplikat/vlasništvo, objava događaja kroz Observer i generisanje obaveštenja kroz Factory). `RegistrationFacade` skriva taj lanac iza tri jasne metode (`registerStudent`, `cancelRegistration`, `removeStudent`) sa ujednačenim povratnim objektom `{ ok, registration }` ili `{ ok: false, code, statusCode, message }`.

### 3.4 Struktura (Mermaid dijagram klasa i toka)

```mermaid
classDiagram
    class StudentRouter
    class ProfessorRouter
    class RegistrationFacade {
        -registrationService
        +registerStudent(studentId, slotId, actor)
        +cancelRegistration(registrationId, actor, reason)
        +removeStudent(registrationId, actor, reason)
        +listPlannedActivitiesForStudent(studentId, filters)
        +getActivityDetailForStudent(activityId, studentId)
        +listStudentRegistrations(studentId)
    }
    class RegistrationService {
        +register(studentId, slotId, byUserId)
        +cancel(registrationId, byUserId, reason)
        +remove(registrationId, byUserId, reason)
    }
    class AppEventBus

    StudentRouter --> RegistrationFacade
    ProfessorRouter --> RegistrationFacade
    RegistrationFacade --> RegistrationService
    RegistrationService --> AppEventBus : emits after commit
```

```mermaid
flowchart LR
    Route["routes/student.js ili routes/professor.js"] --> Facade["RegistrationFacade.registerStudent()"]
    Facade -->|"1. provera ulaza"| Valid["isPositiveInt / resolveActorId"]
    Facade -->|"2. transakcija"| Service["RegistrationService.register()"]
    Service -->|"3. posle commit-a"| Bus["AppEventBus -> Observers -> Factory"]
    Facade -->|"ujednačen rezultat"| Route
```

### 3.5 Primer koda (putanje i linije)
- `patterns/facade/RegistrationFacade.js` (linije 57–91) — `registerStudent`.
- `patterns/facade/RegistrationFacade.js` (linije 96–155) — `cancelRegistration` i `removeStudent`.
- `routes/student.js` (linije 49–65) — ruta poziva isključivo `registrationFacade`.

### 3.6 Integracija u aplikaciju
- `app.js` kreira `registrationFacade` i prosleđuje ga u `createStudentRouter` i `createProfessorRouter`.
- Nijedna ruta u `routes/student.js` i `routes/professor.js` više ne uvozi niti koristi `registrationService` direktno.
- Poslovna pravila (kapacitet, duplikat, IDOR vlasništvo, transakcija) nisu duplirana — ostaju autoritativno u `RegistrationService`.

### 3.7 Testiranje i demonstracija
- Test fajl: `tests/facade.test.js` (6 testova: ceo lanac kroz fasadu, odbijanje neispravnih slučajeva bez upisa i bez obaveštenja, otkazivanje/uklanjanje sa razlogom, IDOR zabrana za drugog profesora, provera da rute ne koriste `registrationService`, istovremene prijave na poslednje mesto).
- Ručna demonstracija: prijava, otkazivanje i uklanjanje studenta kroz studentski i profesorski panel u pregledaču.

### 3.8 Prednosti, ograničenja i alternative
- **Prednosti:** čistije i kraće rute, ujednačen ugovor grešaka (`code`, `statusCode`, `message`), bez dupliranja poslovne logike.
- **Ograničenja:** dodatni tanak sloj u pozivu (prihvatljivo radi čitljivosti i razdvajanja odgovornosti).
- **Alternativa:** direktno pozivanje servisa iz ruta (manje fajlova, ali veća spregnutost ruta sa detaljima transakcija i izuzetaka).

---

## Odstupanja od prvobitnog plana

1. **Sedmi tip u Factory Method obrascu (`PasswordResetNotification` — Opcija B):** U prvobitnom planu nabrojano je 6 tipova obaveštenja za aktivnosti i prijave, ali je `services/authService.js` imao ručno sklapanje poruke i direktan `INSERT INTO notifications` za reset lozinke. Po odluci korisnika, dodati su `PasswordResetNotification` i `PasswordResetNotificationCreator` kao 7. tip u fabrici. `authService.js` poziva kreator direktno (ne ide kroz Observer, kako bezbednosni tok reseta lozinke ne bi bio u dnevniku događaja), uz zadržan `console.log` ispis linka kao simulaciju mejla.
2. **Ažuriranje broja obaveštenja pri otkazivanju aktivnosti:** Pošto novo pravilo obaveštava i odgovornog profesora pored aktivno prijavljenih studenata, ažurirano je očekivanje u `tests/activities.test.js` (sa 2 na 3 obaveštenja).
3. **Delegiranje metoda za čitanje u `RegistrationFacade`:** Da `routes/student.js` uopšte ne bi referencirao `registrationService`, fasada tanko delegira i 3 metode za čitanje (`listPlannedActivitiesForStudent`, `getActivityDetailForStudent`, `listStudentRegistrations`).
