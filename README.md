# Tempo

Tempo komanda tapşırıqlarını prioritet, son tarix, asılılıq və gündəlik tutuma görə planlaşdıran tətbiqdir. Express API məlumatları MongoDB-də saxlayır.

## Lokal işə salma

Node.js 22.24.0 və ya daha yeni versiya lazımdır. Lokal MongoDB ilə başlamaq üçün aşağıdakı komandaları işlədin.

```sh
docker compose up -d mongo
npm ci
npm start
```

API standart olaraq 3000-ci portda işləyir. Başqa baza və ya port üçün `.env.example` faylını `.env` adı ilə kopyalayıb `MONGODB_URI` və `PORT` dəyərlərini təyin edin. Dəyişikliklər zamanı serverin avtomatik yenilənməsi üçün `npm run dev` işlədin.

## Veb interfeys

Server işə düşəndən sonra brauzerdə `http://localhost:3000` ünvanını açın. İlk açılışda sintetik məlumatlarla nümunə plan görünür. Hesab yaratmaq və real tapşırıqlara keçmək üçün **Daxil ol** seçin.

- **Həftəlik təqvim** tapşırıqları son tarixə görə göstərir. Tarix seçəndə yan panel həmin gün üçün gündəlik planı hesablayır.
- **Günün planı** iş tutumunu dəyişməyə, planlaşdırılan və bloklanan işi açmağa imkan verir. Admin planın sahibini də seçə bilər.
- **Tapşırıqlar** hissəsində axtarış və status filtri var. Admin ilkin işləri seçərək yeni tapşırıq yarada və mövcud işi redaktə edə bilər. Üzv öz tapşırığının statusunu dəyişə bilər.

Frontend və API eyni Express serverindən açılır. Ayrı frontend qurma əmri tələb olunmur.

## Hesab və rollar

Qeydiyyat üçün `POST /api/auth/register` endpoint-inə `name`, `email` və `password` göndərin. Şifrə 15–128 simvol olmalıdır. Hər hesab `member` rolu ilə yaradılır.

İlk admini yaratmaq üçün həmin hesabı əvvəlcə qeydiyyatdan keçirin, sonra baza ilə eyni konfiqurasiyadan istifadə edərək terminalda bu komandanı işlədin.

```sh
npm run admin:grant -- admin@example.com
```

`POST /api/auth/login` endpoint-inə e-poçt və şifrə göndərin. Cavabdakı `token` 24 saat qüvvədədir. Qorunan sorğularda `Authorization: Bearer <token>` başlığını əlavə edin. Çıxış cari sessiyanı bitirir.

- **Admin** istifadəçiləri siyahıya ala, bütün tapşırıqları görə, yeni tapşırıq yarada, onu üzvə təyin edə, dəyişdirə və silə bilər.
- **Üzv** özünə təyin edilmiş tapşırıqları görə və onların statusunu dəyişə bilər.

## API

| Metod və ünvan | İcazə və nəticə |
| --- | --- |
| `GET /health` | Açıqdır. MongoDB əlçatandırsa `200`, əlçatan deyilsə `503` qaytarır. |
| `POST /api/auth/register` | Açıqdır. Yeni üzvü qaytarır. |
| `POST /api/auth/login` | Açıqdır. `token`, `expiresAt` və `user` qaytarır. |
| `GET /api/auth/me` | Giriş etmiş istifadəçinin profilini qaytarır. |
| `POST /api/auth/logout` | Cari sessiyanı bağlayır və `204` qaytarır. |
| `GET /api/users` | Admin üçün üzvlərin siyahısı. |
| `POST /api/tasks` | Admin üçün yeni tapşırıq. |
| `GET /api/tasks` | İstifadəçinin görə bildiyi tapşırıqlar. |
| `GET /api/tasks/:id` | İstifadəçinin görə bildiyi tapşırığın detalları. |
| `PATCH /api/tasks/:id` | Admin sahələri dəyişə bilər. Üzv öz tapşırığının yalnız `status` sahəsini dəyişə bilər. |
| `DELETE /api/tasks/:id` | Admin tapşırığı silə bilər. |
| `GET /api/plan` | İstifadəçi üçün hesablanmış günlük plan. |

Tapşırıq yaratmaq üçün tələb olunan sahələr `title`, `priority`, `estimateMinutes` və `assigneeId`-dir. Nümunə sorğudakı `assigneeId` dəyərini `GET /api/users` cavabındakı hesab ID-si ilə əvəz edin.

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

| Cavab sahəsi | Mənası |
| --- | --- |
| `scheduled` | Hazır olan və tutuma sığan işlər. |
| `deferred` | Hazır olan, amma qalan dəqiqələrə sığmayan işlər. |
| `blocked` | Bitməmiş ilkin işləri olan tapşırıqlar. |
| `completedMinutes` | Göstərilən gündə tamamlanmış işlərin təxmini dəqiqələri. |
| `scheduledMinutes` | Planlaşdırılan açıq işlərin təxmini dəqiqələri. |
| `remainingMinutes` | Plan qurulduqdan sonra sərbəst qalan dəqiqələr. |

Hər işin `reason` sahəsi sıralama, bloklanma və ya təxirəsalma səbəbini göstərir. Üzv başqa üzvə təyin edilmiş ilkin və ya asılı işin ID-sini görmür.

Asılılığın yoxlanması və yazılması eyni API prosesində ardıcıllaşdırılır. Tətbiqi bir Express prosesi ilə işə salın.


## Testlər

```sh
docker compose up -d mongo
npm test
```

Planlayıcının unit testlərini ayrıca `node --test test/plan.test.js` ilə işlədə bilərsiniz. İnteqrasiya testləri standart olaraq lokal MongoDB instansına qoşulur. Başqa instans üçün `MONGODB_TEST_URI` təyin edin. Test öz təsadüfi adlı bazasını yaradır və sonunda onu silir.
