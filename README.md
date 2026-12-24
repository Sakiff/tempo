# Tempo

Tempo komanda tapşırıqlarını prioritet, son tarix, asılılıq və gündəlik tutuma görə planlaşdıran tətbiqdir. Express API məlumatları MongoDB-də saxlayır.

## Docker ilə işə salma

```sh
docker compose up --build
```

Brauzerdə `http://127.0.0.1:3000` açın. Compose tətbiqi və MongoDB-ni birlikdə qaldırır və başlanğıcda miqrasiyaları icra edir.

## Node.js ilə işə salma

Node.js 22.24.0 və ya yeni versiya tələb olunur. MongoDB URI-nı `.env.example` faylına uyğun olaraq `.env` faylında təyin edin. Lokal MongoDB, Atlas və GitHub Actions üçün addımlar [istismar sənədində](docs/operations.md) var.

```sh
npm ci
npm run migrate
npm start
```

## MongoDB servisi olmadan lokal rejim

```sh
npm ci
npm run start:local
```

Brauzerdə `http://127.0.0.1:3000` ünvanını açın. Bu rejim Express-i yalnız lokal ünvanda işə salır və hesabları, sessiyaları, tapşırıqları Node.js-in SQLite dəstəyi ilə `.tempo/tempo.sqlite` faylında saxlayır. Eyni fayl növbəti işə salınmada istifadə edilir. Lokal admin təyin etmək üçün əvvəl hesabı qeydiyyatdan keçirin və `npm run admin:grant -- admin@example.com --local` işlədin.

`npm start` yuxarıda göstərilən standart MongoDB rejimidir. Docker Compose standart rejimdə həm tətbiqi, həm də MongoDB servisini işə salır.

## Veb interfeys

Server işə düşəndən sonra brauzerdə `http://localhost:3000` ünvanını açın. İlk açılışda sintetik məlumatlarla nümunə plan görünür. Hesab yaratmaq və real tapşırıqlara keçmək üçün **Daxil ol** seçin.

- **Həftəlik təqvim** tapşırıqları son tarixə görə göstərir. Tarix seçəndə yan panel həmin gün üçün gündəlik planı hesablayır.
- **Günün planı** iş tutumunu dəyişməyə, planlaşdırılan və bloklanan işi açmağa imkan verir. Admin planın sahibini də seçə bilər.
- **Tapşırıqlar** siyahısında status yerində dəyişir. Təqvim və gün planında tapşırığı birbaşa tamamlamaq və yenidən açmaq olar.
- **Komanda → Üzv dəvət et** hissəsində admin qeydiyyatdan keçmiş hesabı seçir. İstifadəçi öz hesabında dəvəti qəbul edəndən sonra komandaya daxil olur və ona iş təyin etmək olur.

Frontend və API eyni Express serverindən açılır. Ayrı frontend qurma əmri tələb olunmur.

## Komanda yaratmaq və idarə etmək

**Aktiv komanda → Yeni komanda yarat** hər hesab üçün açıqdır. Qurucu həmin komandada avtomatik admin olur. Sol menyudakı **Aktiv komanda** seçimi həmin komandanın üzvlərini, planını və tapşırıqlarını açır. Əvvəlki Tempo komandasının məlumatları öz yerində qalır.

Adlı komandada admin qeydiyyatdan keçmiş hesabı e-poçtla dəvət edir. Qarşı tərəf **Komanda → Komanda dəvətləri** hissəsindən dəvəti qəbul edir. Qəbul etdikdən sonra admin onun rolunu **Üzv** və **Admin** arasında dəyişə bilər. Əlavə admin qurucunu komandadan çıxara və onun rolunu dəyişə bilmir. Rollar komandaya görə ayrıdır.

Adlı komanda üzrə tapşırıq və üzvlük API-lərinə `X-Tempo-Team` başlığında komandanın ID-si göndərilir. `GET /api/workspaces` hesabın komandalarını və dəvətlərini göstərir, `POST /api/workspaces` yeni komanda yaradır, `POST /api/workspaces/:id/accept` dəvəti qəbul edir. `PATCH /api/team/:id/role` üzvün rolunu dəyişir.

## Şəxsi taymer

Öz planında **Tutum** ilə gündəlik limiti dəyiş. Standart limit 2 saatdır. **Şəxsi taymer** hissəsində tapşırığı seçib **Vaxtı başlat** düyməsini bas. Taymer saniyə ilə işləyir, səhifə yenilənəndə davam edir və **Dayandır** düyməsi vaxtı saxlayır. Bir hesab üçün eyni anda bir taymer işləyir. Planın müddət hesablaması təxmini, taymerin hesabladığı vaxt isə faktiki sərf olunan müddətdir.

Admin komanda üzvünün planını açanda həmin üzvün tapşırıqları görünür. Şəxsi tutum və faktiki vaxt yalnız sahibin hesabında göstərilir. Tarix üzrə vaxt planlayıcının UTC günü ilə hesablanır.

## Hesab və rollar

Qeydiyyat üçün `POST /api/auth/register` endpoint-inə `name`, `email` və `password` göndərin. Şifrə 8–128 simvol olmalıdır. Hər hesab `member` rolu ilə yaradılır. Yeni hesab adminin dəvətini qəbul etdikdən sonra komandaya qoşulur.

İlk admini yaratmaq üçün həmin hesabı əvvəlcə qeydiyyatdan keçirin, sonra baza ilə eyni konfiqurasiyadan istifadə edərək terminalda bu komandanı işlədin.

```sh
npm run admin:grant -- admin@example.com
```

`POST /api/auth/login` endpoint-inə e-poçt və şifrə göndərin. Cavabdakı `token` 24 saat qüvvədədir. Qorunan sorğularda `Authorization: Bearer <token>` başlığını əlavə edin. Çıxış cari sessiyanı bitirir.

- **Admin** istifadəçiləri siyahıya ala, bütün tapşırıqları görə, yeni tapşırıq yarada, onu üzvə təyin edə, dəyişdirə və silə bilər.
- **Üzv** özünə təyin edilmiş tapşırıqları görə və onların statusunu dəyişə bilər. Komanda siyahısı üzvlərin adını və rolunu göstərir.

## API

| Metod və ünvan                      | İcazə və nəticə                                                                                           |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `GET /health`                       | Açıqdır. MongoDB əlçatandırsa `200`, əlçatan deyilsə `503` qaytarır.                                      |
| `POST /api/auth/register`           | Açıqdır. Yeni üzvü qaytarır.                                                                              |
| `POST /api/auth/login`              | Açıqdır. `token`, `expiresAt` və `user` qaytarır.                                                         |
| `GET /api/auth/me`                  | Giriş etmiş istifadəçinin profilini qaytarır.                                                             |
| `POST /api/auth/logout`             | Cari sessiyanı bağlayır və `204` qaytarır.                                                                |
| `GET /api/users`                    | Admin üçün qeydiyyatdan keçmiş hesablar və komanda üzvlüyü.                                               |
| `GET /api/team`                     | Komanda üzvlərinə qəbul edilmiş hesabların adını və rolunu göstərir.                                      |
| `POST /api/team/invitations`        | Admin adlı komandada `{"email":"..."}`, əvvəlki Tempo komandasında `{"userId":"..."}` ilə dəvət göndərir. |
| `POST /api/team/invitations/accept` | Cari hesab öz dəvətini qəbul edir.                                                                        |
| `PATCH /api/team/:id`               | Admin `{"member":false}` ilə üzvü çıxarır. Əvvəlcə onun tapşırıqları başqa üzvə verilməlidir.             |
| `GET /api/work-time`                | Cari istifadəçinin taymerini, gün üzrə vaxtını və şəxsi tutumunu qaytarır.                                |
| `PATCH /api/work-time/capacity`     | Cari istifadəçi `capacityMinutes` dəyərini saxlayır.                                                      |
| `POST /api/work-time/start`         | Sahib öz tapşırığının ID-sini `taskId` kimi göndərib taymeri başladır.                                    |
| `POST /api/work-time/stop`          | Cari istifadəçinin işləyən taymerini dayandırır.                                                          |
| `POST /api/tasks`                   | Admin üçün yeni tapşırıq.                                                                                 |
| `GET /api/tasks`                    | İstifadəçinin görə bildiyi tapşırıqlar.                                                                   |
| `GET /api/tasks/:id`                | İstifadəçinin görə bildiyi tapşırığın detalları.                                                          |
| `PATCH /api/tasks/:id`              | Admin sahələri dəyişə bilər. Üzv öz tapşırığının yalnız `status` sahəsini dəyişə bilər.                   |
| `DELETE /api/tasks/:id`             | Admin tapşırığı silə bilər.                                                                               |
| `GET /api/plan`                     | İstifadəçi üçün hesablanmış günlük plan.                                                                  |

Tapşırıq yaratmaq üçün tələb olunan sahələr `title`, `priority` və `assigneeId`-dir. `estimateMinutes` verilmədikdə standart müddət 30 dəqiqədir. Nümunə sorğudakı `assigneeId` dəyərini `GET /api/users` cavabındakı hesab ID-si ilə əvəz edin.

```json
{
  "title": "Demo məlumatlarını hazırla",
  "description": "Demo üçün üç nümunə tapşırıq daxil et",
  "priority": "high",
  "estimateMinutes": 30,
  "dueDate": "2027-03-05",
  "assigneeId": "507f1f77bcf86cd799439011"
}
```

Prioritet `low`, `medium` və ya `high` ola bilər. Müddət 1–1440 tam dəqiqədir. Son tarix `YYYY-MM-DD` və ya `null` qəbul edir. Status `todo`, `in_progress` və ya `done` ola bilər. İlkin status `todo`-dur.

Siyahı sorğuları `limit` və `offset` qəbul edir. Standart dəyərlər 50 və 0-dır. Tapşırıq siyahısını `?status=todo` ilə filtrləmək olar. Siyahı cavabı `items`, `limit` və `offset` qaytarır.

## Asılılıqlar və gün planı

Admin tapşırığı yaradanda və ya redaktə edəndə `dependsOn` sahəsinə ilkin işlərin ID-lərini yaza bilər. Məsələn, videonun çəkilişindən əvvəl demo məlumatları hazır olmalıdırsa, video tapşırığının `dependsOn` siyahısına hazırlıq tapşırığının ID-si əlavə edilir. Boş siyahı bütün asılılıqları silir. Eyni ID-ni təkrarlamaq, mövcud olmayan işi göstərmək və ya birbaşa və dolayı dövrə yaratmaq olmaz.

İlkin işlər tamamlanana qədər asılı iş `todo` statusunda qalır. Başlanmış və ya tamamlanmış asılı iş varsa, onun ilkin işini yenidən açmaq üçün əvvəlcə asılı işi `todo` statusuna qaytarmaq lazımdır. Başqa işə bağlı ilkin tapşırığı silmək üçün əvvəlcə həmin asılılığı silin.

```http
GET /api/plan?date=2027-03-05&capacityMinutes=90
Authorization: Bearer <token>
```

Üzv öz planını görür. Admin `assigneeId` parametrini əlavə edib başqa üzvün planına baxa bilər. Standart tutum 480 dəqiqədir. `date` göstərilməzsə cari UTC günü götürülür. Tarix sorğu anındakı açıq işlərə tətbiq olunur və həmin UTC günündə tamamlanan işlərin təxmini dəqiqələrini tutumdan çıxır. Bu endpoint planı hesablayır və verilənlər bazasına plan yazmır.

Planlayıcı əvvəl son tarixə, sonra prioritetə baxır. Bunlar eynidirsə, əvvəl yaradılan iş önə keçir. Təcili işin sıralamadakı üstünlüyü birbaşa və dolayı ilkin işlərinə keçir. Mövcud tutuma sığmayan böyük işdən sonra daha qısa işlər yoxlanılır.

| Cavab sahəsi       | Mənası                                                   |
| ------------------ | -------------------------------------------------------- |
| `scheduled`        | Hazır olan və tutuma sığan işlər.                        |
| `deferred`         | Hazır olan, amma qalan dəqiqələrə sığmayan işlər.        |
| `blocked`          | Bitməmiş ilkin işləri olan tapşırıqlar.                  |
| `completedMinutes` | Göstərilən gündə tamamlanmış işlərin təxmini dəqiqələri. |
| `scheduledMinutes` | Planlaşdırılan açıq işlərin təxmini dəqiqələri.          |
| `remainingMinutes` | Plan qurulduqdan sonra sərbəst qalan dəqiqələr.          |

Hər işin `reason` sahəsi sıralama, bloklanma və ya təxirəsalma səbəbini göstərir. Üzv başqa üzvə təyin edilmiş ilkin və ya asılı işin ID-sini görmür.

Asılılığın yoxlanması və yazılması eyni API prosesində ardıcıllaşdırılır. Tətbiqi bir Express prosesi ilə işə salın.

## Testlər

```sh
docker compose up -d mongo
npm test
```

Planlayıcının unit testlərini ayrıca `node --test test/plan.test.js` ilə işlədə bilərsiniz. İnteqrasiya testləri standart olaraq lokal MongoDB instansına qoşulur. Başqa instans üçün `MONGODB_TEST_URI` təyin edin. Test öz təsadüfi adlı bazasını yaradır və sonunda onu silir.

SQLite rejiminin inteqrasiya testlərini PowerShell-də işlətmək üçün:

```powershell
$env:TEMPO_TEST_STORAGE = 'local'
npm test
Remove-Item Env:TEMPO_TEST_STORAGE
```

Tələblər, C4 diaqramları, ADR-lər və müdafiə addımları [docs qovluğundadır](docs/README.md).
