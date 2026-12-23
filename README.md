# Tempo

Tempo komanda tapşırıqlarını son tarix, prioritet, asılılıq və gündəlik iş vaxtına görə planlaşdırmaq üçün nəzərdə tutulmuş layihədir. İlkin versiyada Express API və MongoDB bağlantısını yoxlayan `/health` endpoint-i var.

## Lokal işə salma

Node.js 22.24.0 və ya daha yeni versiya, həmçinin lokal MongoDB üçün Docker Compose tələb olunur. MongoDB artıq işləyirsə, `.env.example` faylını `.env` adı ilə kopyalayıb `MONGODB_URI` dəyərini uyğunlaşdırın.

```sh
docker compose up -d mongo
npm ci
npm start
```

Standart API portu `3000`-dir. Portu dəyişmək üçün `.env` faylında `PORT` dəyərini təyin edin. Dəyişikliklər zamanı serverin avtomatik yenilənməsi üçün `npm run dev` işlədin.

## Yoxlama

```sh
curl -i http://localhost:3000/health
```

MongoDB cavab verirsə, endpoint `200` və `{"status":"ok","database":"up"}` qaytarır. Baza əlçatan deyilsə, `503` və `{"status":"unavailable","database":"down"}` qaytarır.
