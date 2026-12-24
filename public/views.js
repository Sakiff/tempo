const icons = {
  calendar: 'e7b4', tasks: 'eadc', people: 'e68e', prev: 'e138', next: 'e13a', plus: 'e3d4',
  search: 'e30c', arrow: 'e06c', exit: 'e42a', signin: 'e428', bolt: 'e2de', lock: 'e308',
  check: 'e182', close: 'e4f6', settings: 'e434', clock: 'e19a', link: 'e2e2', flag: 'e244',
  info: 'e2ce', done: 'e184', date: 'e10a',
};

export const priorityLabels = { low: 'Aşağı', medium: 'Orta', high: 'Yüksək' };
export const statusLabels = { todo: 'Gözləyir', in_progress: 'İcrada', done: 'Tamamlanıb' };
const months = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const weekdays = ['bazar', 'bazar ertəsi', 'çərşənbə axşamı', 'çərşənbə', 'cümə axşamı', 'cümə', 'şənbə'];
const fullDate = (date) => date.getUTCDate() + ' ' + months[date.getUTCMonth()];
const monthYear = (date) => months[date.getUTCMonth()] + ' ' + date.getUTCFullYear();
const fullDay = (date) => fullDate(date) + ', ' + weekdays[date.getUTCDay()];
const shortDays = ['B.e.', 'Ç.a.', 'Çər.', 'C.a.', 'Cüm.', 'Şən.', 'Baz.'];

export function escape(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

const ic = (key) => '<span class="icon" aria-hidden="true">&#x' + icons[key] + ';</span>';
const dateObject = (value) => new Date(value + 'T12:00:00Z');
const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase('az');
const nameById = (state, id) => state.people.find((item) => item.id === id)?.name ?? 'Üzv';
const taskById = (state, id) => state.tasks.find((item) => item.id === id);

export function shiftDay(date, days) {
  const result = dateObject(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function duration(value) {
  if (value < 60) return value + ' dəq';
  const minutes = value % 60;
  return Math.floor(value / 60) + ' s' + (minutes ? ' ' + minutes + ' dəq' : '');
}

const logo = () => `<span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span><span>Tempo<span class="brand-dot">.</span></span>`;
const action = (label, glyph, command, classes = 'button') =>
  `<button type="button" class="${classes}" data-action="${command}">${ic(glyph)}${label}</button>`;
const errorText = (text) => text ? `<p class="form-error" role="alert">${escape(text)}</p>` : '';
const option = (value, label, isSelected) =>
  `<option value="${escape(value)}"${isSelected ? ' selected' : ''}>${escape(label)}</option>`;

function sidebar(state) {
  const user = state.user;
  const nav = [
    ['planner', 'Həftəlik plan', 'calendar'],
    ['tasks', 'Tapşırıqlar', 'tasks'],
    ...((user?.role === 'admin' || !user) ? [['team', 'Komanda', 'people']] : []),
  ];
  return `<aside class="sidebar">
    <a class="brand" href="#planner" aria-label="Tempo ana səhifə">${logo()}</a>
    <nav aria-label="Əsas naviqasiya">${nav.map(([id, label, glyph]) => `
      <a class="nav-item" href="#${id}" ${state.view === id ? 'aria-current="page"' : ''}>${ic(glyph)}<span>${label}</span></a>`).join('')}</nav>
    <div class="sidebar-account">
      ${user ? `<div class="profile"><span class="avatar">${escape(initials(user.name))}</span><div><strong>${escape(user.name)}</strong><small>${user.role === 'admin' ? 'Admin' : 'Komanda üzvü'}</small></div></div>
        ${action('Çıxış', 'exit', 'logout', 'bare profile-action')}` : `
        <div class="demo-note"><span class="demo-dot"></span>Nümunə iş sahəsi</div>
        ${action('Daxil ol', 'signin', 'login', 'button login-action')}`}
    </div>
  </aside>`;
}

function header(state) {
  const section = { planner: 'Həftəlik plan', tasks: 'Tapşırıqlar', team: 'Komanda' }[state.view];
  return `<header class="topbar"><div class="breadcrumbs"><span>İş sahəsi</span><span aria-hidden="true">/</span><strong>${section}</strong></div>
  <div class="top-actions">
    <button type="button" class="icon-button" data-action="search" aria-label="Tapşırıq axtar" title="Tapşırıq axtar">${ic('search')}</button>
    ${state.user?.role === 'admin' ? `<button class="button primary" type="button" data-action="create" ${state.listsReady ? '' : 'disabled'}>${ic('plus')}Yeni tapşırıq</button>` :
      !state.user ? action('Daxil ol', 'signin', 'login', 'button primary') : ''}
  </div></header>`;
}

function overview(plan) {
  if (!plan) return '';
  return `<section class="overview" aria-label="Günün plan göstəriciləri">
    <div><span class="stat-icon lilac">${ic('calendar')}</span><div><small>Planlaşdırılıb</small><strong>${plan.scheduled.length} <span>tapşırıq</span></strong></div></div>
    <div><span class="stat-icon peach">${ic('lock')}</span><div><small>Bloklanıb</small><strong>${plan.blocked.length} <span>tapşırıq</span></strong></div></div>
    <div><span class="stat-icon sage">${ic('clock')}</span><div><small>Qalan vaxt</small><strong>${duration(plan.remainingMinutes)}</strong></div></div>
  </section>`;
}

const priorityMark = (level) => `<span class="priority-mark priority-${level}" aria-hidden="true"><i></i><i></i><i></i></span>`;

function calendarCard(task) {
  const priority = priorityLabels[task.priority];
  return `<button type="button" class="calendar-card tone-${task.status === 'done' ? 'done' : escape(task.priority)}" data-task="${escape(task.id)}" aria-label="${escape(task.title)}, ${priority} prioritet, ${task.estimateMinutes} dəqiqə${task.status === 'done' ? ', tamamlanıb' : ''}">
    <span class="calendar-card-top">${task.status === 'done' ? ic('check') : priorityMark(escape(task.priority))}<span>${task.estimateMinutes} dəq</span></span>
    <strong>${escape(task.title)}</strong>
  </button>`;
}

function calendar(state) {
  const thisDay = dateObject(state.date).getUTCDay();
  const monday = shiftDay(state.date, -((thisDay + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
  const sunday = days.at(-1);
  const from = dateObject(monday);
  const to = dateObject(sunday);
  const sameMonth = from.getUTCMonth() === to.getUTCMonth() && from.getUTCFullYear() === to.getUTCFullYear();
  const range = sameMonth
    ? from.getUTCDate() + '–' + to.getUTCDate() + ' ' + monthYear(to)
    : fullDate(from) + ' – ' + fullDate(to) + ' ' + to.getUTCFullYear();
  const weekTasks = state.tasks.filter((task) => task.dueDate && task.dueDate >= monday && task.dueDate <= sunday);
  return `<section class="calendar panel" aria-labelledby="calendar-title">
    <div class="calendar-header"><div><h2 id="calendar-title">Həftəlik təqvim</h2><p>${escape(range)}</p></div>
      <div class="week-controls">
        <button type="button" class="icon-button" data-action="previous" aria-label="Əvvəlki həftə">${ic('prev')}</button>
        <button type="button" class="button flat" data-action="today">Bu gün</button>
        <button type="button" class="icon-button" data-action="next" aria-label="Növbəti həftə">${ic('next')}</button>
      </div>
    </div>
    <div class="calendar-key"><span>Son tarixə görə</span><ul aria-label="Prioritet rəngləri">
      <li>${priorityMark('high')}Yüksək</li><li>${priorityMark('medium')}Orta</li><li>${priorityMark('low')}Aşağı</li>
    </ul></div>
    <div class="calendar-scroll"><div class="week-grid">${days.map((day, i) => {
      const entries = weekTasks.filter((task) => task.dueDate === day);
      return `<div class="day ${day === state.date ? 'selected-day' : ''}">
        <button type="button" data-date="${day}" class="day-select" aria-pressed="${day === state.date}" aria-label="${escape(fullDay(dateObject(day)))}">
          <span>${shortDays[i]}</span><strong>${dateObject(day).getUTCDate()}</strong>
          <span class="mobile-day-count" aria-hidden="true">${entries.length ? entries.length : '–'}</span>
        </button>
        <div class="day-entries">${entries.map(calendarCard).join('') || '<span class="day-empty" aria-hidden="true">–</span>'}</div>
      </div>`;
    }).join('')}</div></div>
    <div class="mobile-deadlines"><h3>${escape(fullDate(dateObject(state.date)))} üçün son tarixlər</h3>
      <div>${weekTasks.filter((task) => task.dueDate === state.date).map(calendarCard).join('') || '<p>Bu gün üçün son tarix yoxdur.</p>'}</div>
    </div>
    <footer class="calendar-footer"><span>${ic('date')}${weekTasks.length} tapşırıq bu həftə</span><a href="#tasks">Bütün tapşırıqlar ${ic('arrow')}</a></footer>
  </section>`;
}

export function reasonText(item, state) {
  if (item.reason === 'UNFINISHED_DEPENDENCIES') {
    const names = item.blockedBy.map((id) => taskById(state, id)?.title).filter(Boolean);
    return names.length === item.blockedByCount ? 'Gözləyir · ' + names.join(', ') : item.blockedByCount + ' ilkin iş bitməyib';
  }
  if (item.reason === 'INSUFFICIENT_CAPACITY') return 'Qalan vaxta sığmır';
  if (item.reason === 'INHERITED_URGENCY') {
    const source = taskById(state, item.inheritedFromTaskId);
    return source ? 'Önə çəkildi · «' + source.title + '» işini bloklayır' : 'Təcili bir işi blokladığı üçün önə çəkildi';
  }
  return 'Son tarix və prioritetə görə';
}

function agenda(state) {
  const plan = state.plan;
  const groups = [
    ['scheduled', 'Plana daxil', 'check'],
    ['blocked', 'Asılılıq gözləyir', 'lock'],
    ['deferred', 'Növbədə qalıb', 'clock'],
  ];
  const percentage = plan?.capacityMinutes ? Math.min(100, 100 * (plan.completedMinutes + plan.scheduledMinutes) / plan.capacityMinutes) : 0;
  return `<aside class="agenda panel" aria-labelledby="day-title">
    <div class="agenda-header"><div><h2 id="day-title">Günün planı</h2><p>${escape(fullDay(dateObject(state.date)))}</p></div>
      <button type="button" class="button capacity-button" data-action="capacity" aria-expanded="${state.capacityOpen}" aria-controls="capacity-settings" aria-label="Gündəlik tutumu dəyiş" title="Gündəlik tutumu dəyiş">${ic('settings')}Tutum</button></div>
    ${state.capacityOpen ? `<form class="capacity-editor" id="capacity-settings" data-form="capacity">
      <label>Gündəlik tutum (dəq)<input name="capacity" type="number" min="0" max="1440" required value="${state.capacity}"></label>
      <button class="button primary" type="submit">Tətbiq et</button></form>` : '<div id="capacity-settings" hidden></div>'}
    ${state.people.length > 1 ? `<div class="agenda-owner"><label for="assignee">${ic('people')}Plan sahibi</label>
      <select id="assignee" aria-label="Plan sahibi" data-select="assignee">${state.people.map((person) =>
        option(person.id, person.name, person.id === state.assigneeId)).join('')}</select></div>` : ''}
    ${plan ? `<div class="capacity-readout"><div><span>İstifadə olunan vaxt</span><span><strong>${duration(plan.scheduledMinutes + plan.completedMinutes)}</strong> / ${duration(plan.capacityMinutes)}</span></div>
      <progress max="100" value="${percentage}" aria-label="İstifadə olunan iş vaxtı"></progress>
      <p>${duration(plan.scheduledMinutes)} planda · ${duration(plan.completedMinutes)} tamamlanıb</p></div>
      <div class="agenda-groups">${groups.map(([key, label, glyph]) => {
        const tasks = plan[key];
        if (!tasks.length) return '';
        return `<section class="agenda-group"><h3>${ic(glyph)}${label}<span>${tasks.length}</span></h3>
          ${tasks.map((item, index) => `<button type="button" class="agenda-task ${item.inheritedUrgency && key === 'scheduled' ? 'boosted' : ''}" data-task="${escape(item.taskId)}">
            <span class="agenda-marker">${key === 'scheduled' ? String(index + 1).padStart(2, '0') : ic(glyph)}</span>
            <span class="agenda-task-text"><strong>${escape(item.title)}</strong><small>${escape(reasonText(item, state))}</small></span>
            <span class="agenda-time">${item.estimateMinutes} dəq</span>
          </button>`).join('')}</section>`;
      }).join('') || '<p class="empty agenda-empty">Bu plan üçün açıq tapşırıq yoxdur.</p>'}</div>` :
      `<p class="empty agenda-empty" role="status">${state.error ? 'Plan əlçatan deyil.' : 'Plan hesablanır…'}</p>`}
  </aside>`;
}

function planner(state) {
  return `<div class="page-heading"><h1>Həftəlik plan</h1><p>Son tarixlərə bax, gündəlik iş sırasını müəyyən et.</p></div>
    ${overview(state.plan)}<div class="workspace-grid">${calendar(state)}${agenda(state)}</div>`;
}

function tasksList(state) {
  const query = state.search.toLocaleLowerCase('az').trim();
  const tasks = state.tasks.filter((task) => (!state.filter || task.status === state.filter) &&
    [task.title, task.description, nameById(state, task.assigneeId)].some((word) => (word ?? '').toLocaleLowerCase('az').includes(query)));
  return `<div class="page-heading"><h1>Tapşırıqlar</h1><p>${state.tasks.length} tapşırıq</p></div>
  <section class="panel listing" aria-label="Tapşırıqlar siyahısı"><form class="list-controls" data-form="search">
    <label class="search-input">${ic('search')}<input name="q" type="search" value="${escape(state.search)}" placeholder="Tapşırıq axtar" aria-label="Tapşırıq axtar"></label>
    <select name="status" data-select="status" aria-label="Status filtri">${option('', 'Bütün statuslar', !state.filter)}${Object.entries(statusLabels).map(([id, label]) => option(id, label, id === state.filter)).join('')}</select>
    <button class="button flat" type="submit">Axtar</button>
  </form>
  <div class="task-table">${tasks.length ? tasks.map((task) => `<button type="button" class="task-table-row" data-task="${escape(task.id)}">
    <span class="table-title"><i class="key-${escape(task.priority)}"></i><strong>${escape(task.title)}</strong></span>
    <span>${escape(nameById(state, task.assigneeId))}</span>
    <span class="status-tag status-${escape(task.status)}">${statusLabels[task.status]}</span>
    <span>${task.dueDate ? escape(fullDate(dateObject(task.dueDate))) : '—'}</span>
    <span>${task.estimateMinutes} dəq</span>${ic('next')}
  </button>`).join('') : '<p class="empty">Uyğun tapşırıq tapılmadı.</p>'}</div></section>`;
}

function team(state) {
  return `<div class="page-heading"><h1>Komanda</h1><p>Üzvün planına buradan keç.</p></div>
  <section class="panel listing" aria-label="Komanda üzvləri">${state.people.map((person) => `
    <button type="button" class="team-row" data-person="${escape(person.id)}">
      <span class="avatar">${escape(initials(person.name))}</span><span><strong>${escape(person.name)}</strong><small>${person.role === 'admin' ? 'Admin' : 'Üzv'}</small></span>
      <span class="team-cta">Planı aç ${ic('arrow')}</span>
    </button>`).join('') || '<p class="empty">Komanda üzvləri görünmür.</p>'}</section>`;
}

export function shell(state) {
  return `<div class="app-shell">${sidebar(state)}<div class="work-area">${header(state)}
  <main id="content" tabindex="-1" class="content">${state.error ? `<div class="notice" role="alert"><span>${escape(state.error)}</span>${action('Yenilə', 'arrow', 'retry', 'button flat')}</div>` : ''}
    ${({ planner, tasks: tasksList, team })[state.view](state)}</main></div></div>`;
}

export function authView(mode, error, message) {
  const register = mode === 'register';
  return `<main id="content" class="auth-layout">
    <section class="auth-side"><a href="#planner" class="brand">${logo()}</a>
      <form data-form="${mode}" class="auth-form">
        <h1>${register ? 'Hesab yarat' : 'Tempo-ya daxil ol'}</h1>
        <p>${register ? 'Komanda planına qoşulmaq üçün qeydiyyatdan keç.' : 'Tapşırıqlarına və gündəlik planına bax.'}</p>
        ${message ? `<p class="success-message" role="status">${escape(message)}</p>` : ''}${errorText(error)}
        ${register ? '<label>Ad və soyad<input name="name" autocomplete="name" required maxlength="80"></label>' : ''}
        <label>E-poçt<input name="email" type="email" autocomplete="email" required maxlength="254"></label>
        <label>Şifrə<input name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" required maxlength="128"${register ? ' minlength="15" aria-describedby="password-help"' : ''}></label>
        ${register ? '<small id="password-help">Ən azı 15 simvol.</small>' : ''}
        <button class="button primary auth-submit" type="submit">${register ? 'Qeydiyyatdan keç' : 'Daxil ol'} ${ic('arrow')}</button>
        <div class="auth-links"><a href="#${register ? 'login' : 'register'}">${register ? 'Hesabım var' : 'Hesab yarat'}</a><a href="#planner">Nümunə plana bax</a></div>
      </form>
    </section>
    <aside class="auth-illustration" aria-label="Tapşırıq asılılığı nümunəsi">
      <div class="auth-illustration-inner"><h2>İşlərin sırası</h2>
      <div class="example-task tone-low">${ic('bolt')}<div><strong>Demo məlumatlarını hazırla</strong><small>Videonu blokladığı üçün önə çəkildi</small></div><span>30 dəq</span></div>
      <div class="example-link"></div>
      <div class="example-task tone-high">${ic('lock')}<div><strong>Demo videosunu çək</strong><small>İlkin işin tamamlanmasını gözləyir</small></div><span>60 dəq</span></div>
      </div>
    </aside>
  </main>`;
}

function selectField(label, name, options) {
  return `<label>${label}<select name="${name}" required>${options}</select></label>`;
}

export function dialogView(task, state) {
  const admin = state.user?.role === 'admin';
  const editor = Boolean(state.user);
  const status = task?.status ?? 'todo';
  const planItem = task && [state.plan?.scheduled, state.plan?.deferred, state.plan?.blocked].flatMap((items) => items ?? [])
    .find((item) => item.taskId === task.id);
  const dependencies = state.tasks.filter((item) => item.id !== task?.id);
  return `<div class="dialog-heading"><div><h2 id="dialog-title">${task ? escape(task.title) : 'Yeni tapşırıq'}</h2>
      ${task ? `<p>${escape(nameById(state, task.assigneeId))} · ${task.estimateMinutes} dəq · ${priorityLabels[task.priority]}</p>` : ''}
      </div><button type="button" class="icon-button" data-action="close" aria-label="Bağla">${ic('close')}</button></div>
    ${planItem ? `<p class="dialog-reason">${ic(planItem.inheritedUrgency ? 'bolt' : 'info')}${escape(reasonText(planItem, state))}</p>` : ''}
    <form class="task-form" data-form="task" data-id="${escape(task?.id ?? '')}">
      <div class="inline-error"></div>
      ${admin ? `
        <label>Tapşırığın adı<input name="title" required maxlength="120" value="${escape(task?.title ?? '')}"></label>
        <label>Təsvir<textarea name="description" rows="2" maxlength="2000">${escape(task?.description ?? '')}</textarea></label>
        <div class="field-pair">${selectField('Tapşırılan üzv', 'assigneeId', state.people.map((person) => option(person.id, person.name, person.id === (task?.assigneeId ?? state.assigneeId))).join(''))}
          ${selectField('Prioritet', 'priority', Object.entries(priorityLabels).map(([id, label]) => option(id, label, id === (task?.priority ?? 'medium'))).join(''))}</div>
        <div class="field-pair"><label>Son tarix<input name="dueDate" type="date" value="${escape(task ? (task.dueDate ?? '') : state.date)}"></label>
        <label>Müddət (dəq)<input name="estimateMinutes" type="number" required min="1" max="1440" value="${task?.estimateMinutes ?? 30}"></label></div>
        <fieldset class="dependency-controls"><legend>İlkin tapşırıqlar</legend>
          <div>${dependencies.map((item) => `<label><input type="checkbox" name="dependsOn" value="${escape(item.id)}" ${task?.dependsOn?.includes(item.id) ? 'checked' : ''}> ${escape(item.title)}</label>`).join('') || '<p>Əlavə edilə bilən ilkin iş yoxdur.</p>'}</div></fieldset>` :
          task?.description ? `<p class="task-description">${escape(task.description)}</p>` : ''}
      ${editor ? selectField('Status', 'status', Object.entries(statusLabels).map(([id, label]) => option(id, label, id === status)).join('')) : `<p class="status-tag status-${escape(status)}">${statusLabels[status]}</p>`}
      <div class="dialog-buttons">
        ${admin && task ? '<button class="button danger" type="button" data-action="delete">Sil</button>' : ''}
        <button class="button flat" type="button" data-action="close">Bağla</button>
        ${editor ? '<button class="button primary" type="submit">Yadda saxla</button>' : ''}
      </div>
    </form>`;
}
