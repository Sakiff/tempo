# ADR 001 · Modul monolit

Status: Qəbul edilib

## Kontekst

Komanda yeddi həftədə qaydaları test etməli və bir komanda ilə lokal demo göstərməlidir. Asılılıq yoxlaması və yazma birlikdə nəzarət tələb edir.

## Qərar

Hesablar, tapşırıqlar və planlayıcı tək Express prosesində ayrı modullardır. Modullar açıq funksiyalar və HTTP interfeysləri vasitəsilə işləyir. Plan hesablaması ayrıca təmiz funksiya kimi test edilir.

## Alternativlər

Ayrı servislər müstəqil yerləşdirmə imkanı verir, amma şəbəkə və paylanmış vəziyyətin uyğunluğu üçün əlavə iş gətirir. Modulsuz monolit ilkin işi azaldır, amma qaydaların müstəqil yoxlanmasını çətinləşdirir.

## Nəticələr

Yerləşdirmə üçün bir API konteyneri kifayətdir. Çox prosesli rejim üçün asılılıq yoxlaması ilə yazmanı verilənlər bazasında ardıcıllaşdıran ayrıca qərar lazımdır.
