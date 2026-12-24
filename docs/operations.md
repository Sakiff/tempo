# İstismar və müdafiə

## Docker Compose

```sh
docker compose up --build -d --wait
curl http://127.0.0.1:3000/health
docker compose logs app
```

MongoDB hazır olduqda tətbiq konteyneri miqrasiyaları və serveri işə salır. Addımlar `schema_migrations` kolleksiyasına yazılır. `/health` baza əlçatandırsa `200`, bağlantı kəsilərsə `503` qaytarır. Sorğu logları JSON formatında ID, metod, status və müddət göstərir.

## MongoDB Atlas

Atlas-da Free klaster yaradın, tətbiq kompüterinin IP-sini icazə siyahısına əlavə edin və `tempo` bazası üçün `readWrite` hüquqlu verilənlər bazası istifadəçisi yaradın. **Connect → Drivers** bölməsindəki SRV URI-nı `.env` faylında `MONGODB_URI` kimi saxlayın. URI-da baza adı `tempo` olmalıdır. `.env` Git-ə daxil edilmir. SRV DNS sorğusu işləmirsə, Atlas serverlərinin ünvanları ilə TLS-li standart `mongodb://` bağlantısı da istifadə edilə bilər.

```sh
npm ci
npm run migrate
npm start
```

Atlas və SQLite rejimləri ayrı bazalarda işləyir. Atlas-da admin yaratmaq üçün hesabı həmin rejimdə qeydiyyatdan keçirin və `npm run admin:grant -- admin@example.com` işlədin.

## Git və CI

```sh
npm ci
npm run hooks:install
npm run format:check
npm run lint
```

PR şablonunda faktiki dəyişiklikləri, yoxlamaları və AI istifadəsini qeyd edin. GitHub-da `main` üçün bir təsdiq və `checks` CI işi tələb edən qoruma qaydası tətbiq edilir. Komanda üzvləri və müəllim repozitoriyaya uyğun icazə ilə dəvət olunur.

CI format, lint, MongoDB və SQLite testləri, örtük hesabatı, Semgrep, konteyner yığımı və Trivy yoxlamasını icra edir. Örtük hesabatı CI artefaktına yazılır.

## Müdafiə

1. Compose ilə tətbiqi açın, `/health` və GitHub Actions-dakı faktiki son nəticəni göstərin.
2. 90 dəqiqəlik planda videonu bloklayan hazırlığın önə keçdiyini göstərin. Hazırlığı tamamlayıb videonun açıldığını nümayiş etdirin.
3. Hər üzv öz töhfəsindən bir qərarı, yanlış girişin davranışını və onu yoxlayan testi izah etsin.
