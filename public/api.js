const translations = {
  INVALID_CREDENTIALS: 'E-poçt və ya şifrə yanlışdır.',
  EMAIL_EXISTS: 'Bu e-poçtla artıq hesab yaradılıb.',
  UNAUTHENTICATED: 'Sessiyanın vaxtı bitib. Yenidən daxil ol.',
  FORBIDDEN: 'Bu əməliyyat üçün icazən yoxdur.',
  VALIDATION_ERROR: 'Məlumatları yoxlayıb yenidən cəhd et.',
  DATABASE_UNAVAILABLE: 'Verilənlər bazası hazırda əlçatan deyil.',
  TASK_BLOCKED: 'Bu işə başlamaq üçün əvvəlcə ilkin işləri tamamla.',
  TASK_IS_DEPENDENCY: 'Silməzdən əvvəl bu işə olan asılılıqları çıxar.',
  DEPENDENT_ALREADY_STARTED: 'Bu işdən asılı tapşırıq artıq başlayıb.',
  DEPENDENCY_CYCLE: 'Bu asılılıq tapşırıqlar arasında dövrə yaradır.',
  DEPENDENCY_NOT_FOUND: 'Seçilmiş ilkin iş artıq mövcud deyil.',
  INVALID_ASSIGNEE: 'Seçilmiş istifadəçi artıq mövcud deyil.',
  TASK_NOT_FOUND: 'Tapşırıq tapılmadı.',
  TOO_MANY_REQUESTS: 'Bir neçə dəqiqə sonra yenidən cəhd et.',
};

export async function request(path, { token, method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch('/api' + path, {
      headers, method, body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Serverə qoşulmaq mümkün olmadı. Bağlantını yoxla.');
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(translations[data?.error?.code] ?? 'Əməliyyat alınmadı. Yenidən cəhd et.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function readAll(path, token) {
  const records = [];
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const { items } = await request(path + '?limit=' + limit + '&offset=' + offset, { token });
    records.push(...items);
    if (items.length < limit) return records;
  }
}
