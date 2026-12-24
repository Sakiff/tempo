# ADR 002 · Texnologiya seçimi

Status: Qəbul edilib

## Kontekst

Komanda API və brauzer kodunu eyni dildə saxlamaq və planlama qaydalarını lokal və konteyner mühitində yoxlamaq istəyir.

## Qərar

Express və JavaScript, standart saxlama üçün isə rəsmi Node.js sürücüsü ilə MongoDB seçilib. Docker Compose lokal konteyner mühitini qaldırır. Atlas eyni sürücü ilə uzaq MongoDB yerləşdirməsi kimi istifadə oluna bilər. Lokal nümayiş üçün Node.js prosesində işləyən ayrıca SQLite rejimi var.

## Alternativlər

**PostgreSQL** kursun göstərdiyi variantlardan biridir. Xarici açarlar və SQL tranzaksiyaları əlaqələri daha sərt modelləşdirməyə imkan verir. Hazırkı sənəd modelini PostgreSQL-ə daşımaq ayrıca saxlama qatı və miqrasiya tələb edir. Yalnız SQLite istifadə etmək lokal nümayişi sadələşdirir, amma Atlas məqsədini əhatə etmir.

## Nəticələr

MongoDB rejimində indeks miqrasiyaları tarixçəyə yazılır. SQLite rejimi ayrı fayl yaradır. Kurs mətnində PostgreSQL, MySQL və SQLite sadalandığı üçün MongoDB əsas rejiminin qəbulunu müəllimlə razılaşdırmaq lazımdır.
