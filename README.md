# Tempo

Tempo komanda tapşırıqlarını prioritet, son tarix və təxmini müddət üzrə idarə edən tətbiqdir. Express API məlumatları MongoDB-də saxlayır.

## Lokal işə salma

Node.js 22.24.0 və ya daha yeni versiya lazımdır. Lokal MongoDB ilə başlamaq üçün aşağıdakı komandaları işlədin.

```sh
docker compose up -d mongo
npm ci
npm start
```

API standart olaraq 3000-ci portda işləyir. Başqa baza və ya port üçün `.env.example` faylını `.env` adı ilə kopyalayıb `MONGODB_URI` və `PORT` dəyərlərini təyin edin. Dəyişikliklər zamanı serverin avtomatik yenilənməsi üçün `npm run dev` işlədin.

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

## İnteqrasiya testləri

```sh
docker compose up -d mongo
npm test
```

Testlər standart olaraq lokal MongoDB instansına qoşulur. Başqa instans üçün `MONGODB_TEST_URI` təyin edin. Test öz təsadüfi adlı bazasını yaradır və sonunda onu silir.
