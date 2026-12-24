# C4 diaqramları

## Kontekst

```mermaid
C4Context
    title Tempo — sistem konteksti
    Person(member, "Komanda üzvü", "Öz tapşırıqlarına və günün planına baxır")
    Person(admin, "Admin", "Komandanı və tapşırıqları idarə edir")
    System(tempo, "Tempo", "Prioritet və asılılıqlara əsaslanan komanda planlayıcısı")
    Rel(member, tempo, "Gündəlik işlərini izləyir")
    Rel(admin, tempo, "İşləri təyin edir və planı yoxlayır")
```

## Konteynerlər

```mermaid
C4Container
    title Tempo — standart MongoDB rejimi
    Person(member, "Komanda üzvü")
    Person(admin, "Admin")
    System_Boundary(tempo, "Tempo") {
        Container(web, "Brauzer interfeysi", "HTML / CSS / JavaScript", "Təqvim, gün planı və hesab ekranları")
        Container(api, "Modul monolit", "Node.js / Express", "Hesablar, tapşırıqlar və planlama")
        ContainerDb(db, "Məlumat bazası", "MongoDB", "Hesablar, komandalar, sessiyalar, tapşırıqlar, şəxsi taymerlər və miqrasiyalar")
    }
    Rel(member, web, "İstifadə edir")
    Rel(admin, web, "İdarə edir")
    Rel(web, api, "HTTP / JSON")
    Rel(api, db, "MongoDB Node.js driver")
```

MongoDB Docker Compose daxilində və ya Atlas-da işləyə bilər. Lokal nümayiş rejimində eyni API ayrıca SQLite faylı ilə işləyir.

| Modul       | Açıq interfeys                                                            | Məsuliyyət                                  |
| ----------- | ------------------------------------------------------------------------- | ------------------------------------------- |
| Hesablar    | `/api/auth`, `/api/users`                                                 | Qeydiyyat, sessiyalar və rollar             |
| Tapşırıqlar | `/api/tasks`, `/api/team`, `/api/work-time`, plan üçün tapşırıq görüntüsü | Tapşırıqlar, komanda üzvlüyü və asılılıqlar |
| Planlayıcı  | `/api/plan`, `buildPlan`                                                  | Prioritet ötürülməsi, tutum və planın izahı |

Tətbiq asılılıq yoxlaması ilə yazmanı eyni Express prosesi daxilində ardıcıllaşdırır.
