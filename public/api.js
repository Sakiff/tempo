let currentTeam = null;

export function selectRequestTeam(id) {
  currentTeam = id;
}

const translations = {
  TEAM_ACCESS_DENIED: 'Bu komanda artıq hesabına açıq deyil.',
  TEAM_FOUNDER_PROTECTED: 'Komandanın qurucusunun rolunu və üzvlüyünü dəyişmək olmaz.',
  NOT_ON_TEAM: 'Komanda üzvlərini görmək üçün dəvəti qəbul et.',
  ALREADY_ON_TEAM: 'Bu hesab artıq komandadadır.',
  NO_TEAM_INVITATION: 'Qəbul etmək üçün aktiv dəvət yoxdur.',
  TIMER_RUNNING: 'Başqa işə keçməzdən əvvəl cari taymeri dayandır.',
  TASK_FINISHED: 'Bu tapşırıq artıq tamamlanıb.',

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
  INVALID_ASSIGNEE: 'Bu istifadəçiyə tapşırıq verməzdən əvvəl onu komandaya əlavə et.',
  USER_NOT_FOUND: 'İstifadəçi tapılmadı və ya komanda üzvü deyil.',
  CANNOT_REMOVE_ADMIN: 'Admin komandanın üzvü olaraq qalır.',
  MEMBER_HAS_TASKS: 'Üzvü çıxarmazdan əvvəl onun tapşırıqlarını başqa üzvə təyin et.',
  TASK_NOT_FOUND: 'Tapşırıq tapılmadı.',
  TOO_MANY_REQUESTS: 'Bir neçə dəqiqə sonra yenidən cəhd et.',
};

export async function request(path, { token, method = 'GET', body, team = currentTeam } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (token && team) headers['X-Tempo-Team'] = team;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch('/api' + path, {
      headers,
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Serverə qoşulmaq mümkün olmadı. Bağlantını yoxla.');
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(translations[data?.error?.code] ?? 'Əməliyyat alınmadı. Yenidən cəhd et.');
    error.status = response.status;
    error.code = data?.error?.code;
    error.details = data?.error?.details;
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
