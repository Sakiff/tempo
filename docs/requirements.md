# Tələblər və qəbul meyarları

| №   | User story                                                                                     | Qəbul meyarları                                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Tələbə kimi hesab yaratmaq və daxil olmaq istəyirəm ki, öz işlərimə baxım.                     | Unikal e-poçt və 8–128 simvolluq şifrə ilə üzv hesabı yaranır. Düzgün məlumat 24 saatlıq sessiya açır. Çıxış onu ləğv edir.                                 |
| 2   | Admin kimi qeydiyyatdan keçmiş istifadəçini komandaya dəvət etmək istəyirəm.                   | Yalnız admin dəvət göndərə bilər. İstifadəçi öz hesabında dəvəti qəbul etdikdən sonra üzv olur və ona iş təyin etmək mümkün olur.                           |
| 3   | Admin kimi iş yaratmaq, redaktə etmək və üzvə təyin etmək istəyirəm.                           | Başlıq, prioritet və məsul üzv yoxlanılır. Yeni tapşırığın standart müddəti 30 dəqiqədir. Son tarix könüllüdür və daxil ediləndə iş təqvimdə görünür.       |
| 4   | Üzv kimi tapşırığımın statusunu birbaşa dəyişmək istəyirəm.                                    | Üzv yalnız ona təyin olunmuş işi görə və statusunu dəyişə bilir. Siyahı yeni statusu göstərir.                                                              |
| 5   | Admin kimi işlər arasında asılılıq yaratmaq istəyirəm ki, komanda düzgün ardıcıllıqla işləsin. | Mövcud olmayan, təkrarlanan və dövrə yaradan əlaqə qəbul edilmir. İlkin işi bitməmiş tapşırığa başlamaq mümkün deyil.                                       |
| 6   | Üzv kimi günün planını görmək istəyirəm ki, qalan vaxtımı düzgün bölüşdürüm.                   | Seçilmiş günün tutumu hesablanır. Planlaşdırılan, bloklanan və sonraya qalan işlər ayrıca göstərilir.                                                       |
| 7   | Üzv kimi tapşırığın niyə önə çəkildiyini bilmək istəyirəm ki, planı izah edə bilim.            | Təcili işin üstünlüyü tamamlanmamış ilkin işlərinə ötürülür. Plan səbəbi və istifadəçinin görməyə icazəsi olan işin adını göstərir.                         |
| 8   | Admin kimi təqvim və komanda planına baxmaq istəyirəm ki, son tarixləri izləyim.               | Təqvim həftəlik son tarixləri göstərir. Admin plan sahibini seçir. Üzv yalnız öz planını açır.                                                              |
| 9   | Üzv kimi tapşırığıma ayırdığım vaxtı ölçmək istəyirəm.                                         | Şəxsi tutumu seçir, yalnız öz tapşırığının taymerini başladıb dayandıra bilir. Saniyələr görünür və admin digər hesabın faktiki vaxtını və tutumunu görmür. |
| 10  | İstifadəçi kimi öz komandamı qurmaq və rolları idarə etmək istəyirəm.                          | Qurucu avtomatik admin olur. Rollar hər komanda üçün ayrıdır. Əlavə admin qurucunu çıxara və rolunu dəyişə bilmir.                                          |

Komanda üzvləri qəbul edilmiş üzvlərin adlarını və rollarını görə bilirlər. Adminin seçdiyi planın təqvimində həmin üzvün tapşırıqları göstərilir.

## Çətin hissə üçün Given–When–Then

| Ssenari              | Given                                                                            | When                                 | Then                                                                                    |
| -------------------- | -------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------- |
| Prioritet ötürülməsi | Video bu gün təhvil verilməlidir və aşağı prioritetli hazırlıq işindən asılıdır. | Üzv planı açır.                      | Hazırlıq işi önə çəkilir, video bloklanan işlərdə görünür.                              |
| Dolayı asılılıq      | A işi B-dən, B işi C-dən asılıdır. A daha təcilidir.                             | Plan hesablanır.                     | C həmin üstünlüyü alır, A və B gözləyir.                                                |
| Dövrə                | A işi B-dən asılıdır.                                                            | B-yə A asılılığı əlavə olunur.       | API `409 DEPENDENCY_CYCLE` qaytarır və dəyişiklik saxlanmır.                            |
| Paralel dəyişiklik   | İki dəyişiklik birlikdə dövrə yaradır.                                           | Sorğular eyni anda gəlir.            | Bir proses daxilində sorğular ardıcıl yoxlanır və dövrə yaradan dəyişiklik rədd olunur. |
| Tutum                | Bir iş 90 dəqiqədir, 50 dəqiqə vaxt qalıb, növbəti iş 20 dəqiqədir.              | Plan hesablanır.                     | Böyük iş sonraya qalır, qısa iş plana daxil olur.                                       |
| Asılılığın açılması  | Video hazırlıq işini gözləyir.                                                   | Üzv hazırlığı tamamlayır.            | Video plan üçün əlçatan olur və həmin gün tamamlanan hazırlıq tutumdan çıxılır.         |
| Status qaydası       | Başlanmış işin ilkin işi tamamlanıb.                                             | İlkin iş yenidən açılmağa çalışılır. | API `409 DEPENDENT_ALREADY_STARTED` qaytarır.                                           |
