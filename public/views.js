const icons = {
  dice: 'e1f4',
  calendar: 'e7b4',
  tasks: 'eadc',
  people: 'e68e',
  prev: 'e138',
  next: 'e13a',
  plus: 'e3d4',
  search: 'e30c',
  arrow: 'e06c',
  exit: 'e42a',
  signin: 'e428',
  bolt: 'e2de',
  lock: 'e308',
  check: 'e182',
  close: 'e4f6',
  settings: 'e434',
  clock: 'e19a',
  link: 'e2e2',
  flag: 'e244',
  info: 'e2ce',
  done: 'e184',
  date: 'e10a',
  eye: 'e220',
  undo: 'e08a',
  play: 'e3d0',
  pause: 'e39e',
};

export const priorityLabels = { low: 'Aşağı', medium: 'Orta', high: 'Yüksək' };
export const statusLabels = { todo: 'Gözləyir', in_progress: 'İcrada', done: 'Tamamlanıb' };
const months = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avqust',
  'sentyabr',
  'oktyabr',
  'noyabr',
  'dekabr',
];
const weekdays = ['bazar', 'bazar ertəsi', 'çərşənbə axşamı', 'çərşənbə', 'cümə axşamı', 'cümə', 'şənbə'];
const fullDate = (date) => date.getUTCDate() + ' ' + months[date.getUTCMonth()];
const monthYear = (date) => months[date.getUTCMonth()] + ' ' + date.getUTCFullYear();
const fullDay = (date) => fullDate(date) + ', ' + weekdays[date.getUTCDay()];
const shortDays = ['B.e.', 'Ç.a.', 'Çər.', 'C.a.', 'Cüm.', 'Şən.', 'Baz.'];

export function escape(value = '') {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char],
  );
}

const ic = (key) => '<span class="icon" aria-hidden="true">&#x' + icons[key] + ';</span>';
const dateObject = (value) => new Date(value + 'T12:00:00Z');
const initials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toLocaleUpperCase('az');
const nameById = (state, id) => state.people.find((item) => item.id === id)?.name ?? 'Üzv';
const teamMembers = (state) => state.people.filter((person) => person.teamMember !== false);
const statusOptions = (current) =>
  Object.entries(statusLabels)
    .map(([id, label]) => option(id, label, id === current))
    .join('');
const taskById = (state, id) => state.tasks.find((item) => item.id === id);

export function shiftDay(date, days) {
  const result = dateObject(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function duration(value) {
  if (value < 60) return value + ' dəqiqə';
  const minutes = value % 60;
  return Math.floor(value / 60) + ' saat' + (minutes ? ' ' + minutes + ' dəqiqə' : '');
}

const logo = () =>
  `<span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span><span>Tempo<span class="brand-dot">.</span></span>`;
const action = (label, glyph, command, classes = 'button') =>
  `<button type="button" class="${classes}" data-action="${command}">${ic(glyph)}${label}</button>`;
const errorText = (text) => (text ? `<p class="form-error" role="alert">${escape(text)}</p>` : '');
const option = (value, label, isSelected) =>
  `<option value="${escape(value)}"${isSelected ? ' selected' : ''}>${escape(label)}</option>`;

function sidebar(state) {
  const user = state.user;
  const nav = [
    ['planner', 'Həftəlik plan', 'calendar'],
    ['tasks', 'Tapşırıqlar', 'tasks'],
    ['team', 'Komanda', 'people'],
  ];
  return `<aside class="sidebar">
    <a class="brand" href="#planner" aria-label="Tempo ana səhifə">${logo()}</a>
    ${
      user
        ? `<label class="workspace-picker">Aktiv komanda<select data-select="workspace" aria-label="Aktiv komanda">${state.workspaces.some((team) => !team.pending) ? '' : '<option value="" selected disabled>Komanda seçilməyib</option>'}${state.workspaces
            .filter((team) => !team.pending)
            .map((team) => option(team.id ?? '', team.name, team.id === state.workspaceId))
            .join(
              '',
            )}<option class="workspace-create-option" value="__create__">Yeni komanda yarat</option></select></label>`
        : ''
    }
    <nav aria-label="Əsas naviqasiya">${nav
      .map(
        ([id, label, glyph]) => `
      <a class="nav-item" href="#${id}" ${state.view === id || (id === 'team' && state.view === 'team-create') ? 'aria-current="page"' : ''}>${ic(glyph)}<span>${label}</span></a>`,
      )
      .join('')}</nav>
    <div class="sidebar-account">
      ${
        user
          ? `<div class="profile"><span class="avatar">${escape(initials(user.name))}</span><div><strong>${escape(user.name)}</strong><small>${user.role === 'admin' ? 'Admin' : user.teamMember === false ? 'Komandaya qoşulmayıb' : 'Komanda üzvü'}</small></div></div>
        ${action('Çıxış', 'exit', 'logout', 'bare profile-action')}`
          : `
        <div class="demo-note"><span class="demo-dot"></span>Nümunə iş sahəsi</div>
        ${action('Daxil ol', 'signin', 'login', 'button login-action')}`
      }
    </div>
  </aside>`;
}

function header(state) {
  const section = {
    planner: 'Həftəlik plan',
    tasks: 'Tapşırıqlar',
    team: 'Komanda',
    'team-create': 'Yeni komanda',
  }[state.view];
  return `<header class="topbar"><div class="breadcrumbs"><span>İş sahəsi</span><span aria-hidden="true">/</span><strong>${section}</strong></div>
  <div class="top-actions">
    <button type="button" class="icon-button" data-action="search" aria-label="Tapşırıq axtar" title="Tapşırıq axtar">${ic('search')}</button>
    ${
      state.user?.role === 'admin' && state.view !== 'team-create'
        ? `<button class="button primary" type="button" data-action="create" ${state.listsReady ? '' : 'disabled'}>${ic('plus')}Yeni tapşırıq</button>`
        : !state.user
          ? action('Daxil ol', 'signin', 'login', 'button primary')
          : ''
    }
  </div></header>`;
}

function overview(plan) {
  if (!plan) return '';
  return `<section class="overview ${plan.shared ? 'shared-overview' : ''}" aria-label="Günün plan göstəriciləri">
    <div><span class="stat-icon lilac">${ic('calendar')}</span><div><small>${plan.shared ? 'Açıq işlər' : 'Planlaşdırılıb'}</small><strong>${plan.scheduled.length} <span>tapşırıq</span></strong></div></div>
    <div><span class="stat-icon peach">${ic('lock')}</span><div><small>Bloklanıb</small><strong>${plan.blocked.length} <span>tapşırıq</span></strong></div></div>
    ${plan.shared ? '' : `<div><span class="stat-icon sage">${ic('clock')}</span><div><small>Plan üzrə qalan vaxt</small><strong>${duration(plan.remainingMinutes)}</strong></div></div>`}
  </section>`;
}

const priorityMark = (level) =>
  `<span class="priority-mark priority-${level}" aria-hidden="true"><i></i><i></i><i></i></span>`;

const canChange = (state, task) =>
  Boolean(state.user && task && (state.user.role === 'admin' || task.assigneeId === state.user.id));

function isBlocked(state, task) {
  return (
    state.plan?.blocked.some((item) => item.taskId === task.id) ||
    task.dependsOn?.some((id) => taskById(state, id)?.status !== 'done')
  );
}

function statusAction(task, status, label, glyph, classes = 'quick-status') {
  return `<button type="button" class="${classes}" data-status-task="${escape(task.id)}" data-next-status="${status}" aria-label="${escape(label + ': ' + task.title)}" title="${label}">${ic(glyph)}<span>${label}</span></button>`;
}

function calendarCard(task, state) {
  const done = task.status === 'done';
  return `<div class="calendar-entry tone-${done ? 'done' : escape(task.priority)}">
    <button type="button" class="calendar-card" data-task="${escape(task.id)}" aria-label="${escape(task.title)}, ${priorityLabels[task.priority]} prioritet, ${duration(task.estimateMinutes)}${done ? ', tamamlanıb' : ''}">
      <span class="calendar-card-top">${done ? ic('check') : priorityMark(escape(task.priority))}<span>${duration(task.estimateMinutes)}</span></span>
      <strong>${escape(task.title)}</strong>
    </button>
    ${canChange(state, task) && (done || !isBlocked(state, task)) ? statusAction(task, done ? 'todo' : 'done', done ? 'Geri aç' : 'Tamamla', done ? 'undo' : 'check', 'quick-status calendar-action') : ''}
  </div>`;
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
  const weekTasks = state.tasks.filter(
    (task) =>
      task.dueDate &&
      task.dueDate >= monday &&
      task.dueDate <= sunday &&
      (state.user?.role !== 'admin' || task.assigneeId === state.assigneeId),
  );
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
    <div class="calendar-scroll"><div class="week-grid">${days
      .map((day, i) => {
        const entries = weekTasks.filter((task) => task.dueDate === day);
        return `<div class="day ${day === state.date ? 'selected-day' : ''}">
        <button type="button" data-date="${day}" class="day-select" aria-pressed="${day === state.date}" aria-label="${escape(fullDay(dateObject(day)))}">
          <span class="weekday-short">${shortDays[i]}</span><span class="weekday-full">${weekdays[(i + 1) % 7]}</span><strong>${dateObject(day).getUTCDate()}</strong>
          <span class="mobile-day-count" aria-hidden="true">${entries.length ? entries.length : '–'}</span>
        </button>
        <div class="day-entries">${entries.map((task) => calendarCard(task, state)).join('') || '<span class="day-empty" aria-hidden="true">–</span>'}</div>
      </div>`;
      })
      .join('')}</div></div>
    <div class="mobile-deadlines"><h3>${escape(fullDate(dateObject(state.date)))} üçün son tarixlər</h3>
      <div>${
        weekTasks
          .filter((task) => task.dueDate === state.date)
          .map((task) => calendarCard(task, state))
          .join('') || '<p>Bu gün üçün son tarix yoxdur.</p>'
      }</div>
    </div>
    <footer class="calendar-footer"><span>${ic('date')}${weekTasks.length} tapşırıq bu həftə</span><a href="#tasks">Bütün tapşırıqlar ${ic('arrow')}</a></footer>
  </section>`;
}

export function reasonText(item, state) {
  if (item.reason === 'UNFINISHED_DEPENDENCIES') {
    const names = item.blockedBy.map((id) => taskById(state, id)?.title).filter(Boolean);
    return names.length === item.blockedByCount
      ? 'Gözləyir · ' + names.join(', ')
      : item.blockedByCount + ' ilkin iş bitməyib';
  }
  if (item.reason === 'INSUFFICIENT_CAPACITY') return 'Qalan vaxta sığmır';
  if (item.reason === 'INHERITED_URGENCY') {
    const source = taskById(state, item.inheritedFromTaskId);
    return source
      ? 'Önə çəkildi · «' + source.title + '» işini bloklayır'
      : 'Təcili bir işi blokladığı üçün önə çəkildi';
  }
  return 'Son tarix və prioritetə görə';
}

function agendaRow(item, index, key, glyph, state) {
  const task = taskById(state, item.taskId);
  const completed = key === 'completed';
  return `<div class="agenda-task ${item.inheritedUrgency && key === 'scheduled' ? 'boosted' : ''}">
    <button type="button" class="agenda-detail" data-task="${escape(item.taskId)}">
      <span class="agenda-marker">${key === 'scheduled' ? index + 1 : ic(glyph)}</span>
      <span class="agenda-task-text"><strong>${escape(item.title)}</strong><small>${completed ? 'Tamamlanıb' : escape(reasonText(item, state))}</small></span>
      <span class="agenda-time">${duration(item.estimateMinutes)}</span>
    </button>
    ${
      canChange(state, task) && key !== 'blocked'
        ? `<div class="agenda-actions">
      ${task.status === 'todo' && key === 'scheduled' ? statusAction(task, 'in_progress', 'Başla', 'play') : ''}
      ${completed ? statusAction(task, 'todo', 'Geri aç', 'undo') : statusAction(task, 'done', 'Tamamla', 'check', 'quick-status complete-action')}
      ${task.status === 'in_progress' ? '<span class="agenda-status">İcrada</span>' : ''}
    </div>`
        : ''
    }
  </div>`;
}

function privateClock(state) {
  const work = state.workTime;
  if (!work || state.user?.id !== state.assigneeId) return '';
  const today = new Date().toISOString().slice(0, 10);
  const active = work.active;
  const available = state.tasks.filter(
    (task) => task.assigneeId === state.user.id && task.status !== 'done' && !isBlocked(state, task),
  );
  return `<section class="personal-clock" aria-labelledby="personal-clock-title">
    <div class="personal-clock-heading"><h3 id="personal-clock-title">${ic('clock')} Şəxsi taymer</h3><span>${ic('lock')} Yalnız sən görürsən</span></div>
    <div class="personal-clock-numbers"><div><span>Sərf olunan vaxt</span><strong data-clock="tracked">00:00:00</strong></div>
      <div><span>Qalan vaxt</span><strong data-clock="remaining">00:00:00</strong></div></div>
    <p class="personal-clock-budget">Gündəlik tutum: ${duration(work.capacityMinutes)}</p>
    ${
      active
        ? `<div class="personal-clock-running"><strong>${escape(taskById(state, active.taskId)?.title ?? 'Cari tapşırıq')}</strong>
      ${action('Dayandır', 'pause', 'timer-stop', 'button flat')}</div>`
        : state.date === today && available.length
          ? `<form class="timer-form" data-form="timer-start">
        <div class="inline-error"></div>
        <label>Vaxt ayırdığın tapşırıq<select name="taskId" required>${available.map((task) => option(task.id, task.title, false)).join('')}</select></label>
        <button class="button primary" type="submit">${ic('play')} Vaxtı başlat</button></form>`
          : `<p class="personal-clock-help">${state.date === today ? 'Taymerə başlamaq üçün istifadəyə hazır tapşırıq olmalıdır.' : 'Yeni taymerə başlamaq üçün bu günü seç.'}</p>`
    }
  </section>`;
}

function agenda(state) {
  const plan = state.plan;
  const assignees = state.user && state.user.role !== 'admin' ? [] : teamMembers(state);
  const showCapacity = !state.user || state.assigneeId === state.user.id;
  const completed = state.tasks
    .filter(
      (task) =>
        task.assigneeId === state.assigneeId &&
        task.status === 'done' &&
        task.completedAt?.slice(0, 10) === state.date,
    )
    .map((task) => ({ ...task, taskId: task.id }));
  const groups = [
    ['scheduled', plan?.shared ? 'Açıq işlər' : 'Plana daxil', 'check'],
    ['blocked', 'Asılılıq gözləyir', 'lock'],
    ['deferred', 'Növbədə qalıb', 'clock'],
    ['completed', 'Tamamlananlar', 'done'],
  ];
  const percentage = plan?.capacityMinutes
    ? Math.min(100, (100 * (plan.completedMinutes + plan.scheduledMinutes)) / plan.capacityMinutes)
    : 0;
  return `<aside class="agenda panel" aria-labelledby="day-title">
    <div class="agenda-header"><div><h2 id="day-title" tabindex="-1">Günün planı</h2><p>${escape(fullDay(dateObject(state.date)))}</p></div>
${showCapacity ? `<button type="button" class="button capacity-button" data-action="capacity" aria-expanded="${state.capacityOpen}" aria-controls="capacity-settings" aria-label="Gündəlik tutumu dəyiş">${ic('settings')}Tutum</button>` : ''}</div>
    ${
      showCapacity && state.capacityOpen
        ? `<form class="capacity-editor" id="capacity-settings" data-form="capacity">
      <label>Gündəlik tutum (dəqiqə)<input name="capacity" type="number" min="0" max="1440" required value="${state.workTime?.capacityMinutes ?? state.capacity}"></label>
      <button class="button primary" type="submit">Tətbiq et</button></form>`
        : '<div id="capacity-settings" hidden></div>'
    }
    ${
      assignees.length > 1
        ? `<div class="agenda-owner"><label for="assignee">${ic('people')}Plan sahibi</label>
      <select id="assignee" data-select="assignee">${assignees
        .map((person) => option(person.id, person.name, person.id === state.assigneeId))
        .join('')}</select></div>`
        : ''
    }
    ${privateClock(state)}
    ${
      plan
        ? `${
            showCapacity
              ? `<div class="capacity-readout"><div><span>Plan üzrə təxmini vaxt</span><span><strong>${duration(plan.scheduledMinutes + plan.completedMinutes)}</strong> / ${duration(plan.capacityMinutes)}</span></div>
      <progress max="100" value="${percentage}" aria-label="Plan üzrə təxmini vaxt"></progress>
      <p>${duration(plan.scheduledMinutes)} planda · ${duration(plan.completedMinutes)} tamamlanıb</p></div>`
              : ''
          }
      <div class="agenda-groups">${
        groups
          .map(([key, label, glyph]) => {
            const tasks = key === 'completed' ? completed : plan[key];
            if (!tasks.length) return '';
            return `<section class="agenda-group"><h3>${ic(glyph)}${label}<span>${tasks.length}</span></h3>
          ${tasks.map((item, index) => agendaRow(item, index, key, glyph, state)).join('')}</section>`;
          })
          .join('') || '<p class="empty agenda-empty">Bu plan üçün açıq tapşırıq yoxdur.</p>'
      }</div>`
        : `<p class="empty agenda-empty" role="status">${state.error ? 'Plan əlçatan deyil.' : 'Plan hesablanır…'}</p>`
    }
  </aside>`;
}

function planner(state) {
  return `<div class="page-heading planner-heading"><div><h1>Həftəlik plan</h1><p>${state.user?.role === 'admin' ? escape(nameById(state, state.assigneeId)) + ' üzrə tapşırıqlar' : 'Təqvimdə bir gün seç və həmin günün işlərinə bax.'}</p></div><button type="button" data-action="jump-agenda" class="button flat">${ic('arrow')} Günün planına keç</button></div>
    ${overview(state.plan)}<div class="workspace-grid">${calendar(state)}${agenda(state)}</div>`;
}

function tasksList(state) {
  const query = state.search.toLocaleLowerCase('az').trim();
  const tasks = state.tasks.filter(
    (task) =>
      (!state.filter || task.status === state.filter) &&
      [task.title, task.description, nameById(state, task.assigneeId)].some((word) =>
        (word ?? '').toLocaleLowerCase('az').includes(query),
      ),
  );
  return `<div class="page-heading"><h1>Tapşırıqlar</h1><p>${state.tasks.length} tapşırıq</p></div>
  <section class="panel listing" aria-label="Tapşırıqlar siyahısı"><form class="list-controls" data-form="search">
    <label class="search-input">${ic('search')}<input name="q" type="search" value="${escape(state.search)}" placeholder="Tapşırıq axtar" aria-label="Tapşırıq axtar"></label>
    <select name="status" data-select="status" aria-label="Status filtri">${option('', 'Bütün statuslar', !state.filter)}${statusOptions(state.filter)}</select>
    <button class="button flat" type="submit">Axtar</button>
  </form>
  <div class="task-table">${
    tasks.length
      ? `<div class="task-table-row table-heading" aria-hidden="true">
    <span>Tapşırıq</span><span>Üzv</span><span>Status</span><span>Son tarix</span><span>Müddət</span><span></span>
  </div>${tasks
    .map((task) => {
      const editable = canChange(state, task);
      const blocked = isBlocked(state, task);
      return `<div class="task-table-row">
      <button type="button" class="table-title" data-task="${escape(task.id)}">${priorityMark(escape(task.priority))}<strong>${escape(task.title)}</strong></button>
      <span class="table-assignee">${escape(nameById(state, task.assigneeId))}</span>
      ${
        editable && !blocked
          ? `<select class="row-status status-${escape(task.status)}" data-status-task="${escape(task.id)}" aria-label="${escape('Status: ' + task.title)}">${statusOptions(task.status)}</select>`
          : `<span class="status-tag status-${escape(task.status)}">${blocked ? 'Bloklanıb' : statusLabels[task.status]}</span>`
      }
      <span class="table-date">${task.dueDate ? escape(fullDate(dateObject(task.dueDate))) : '—'}</span>
      <span class="table-duration">${duration(task.estimateMinutes)}</span>
      ${
        editable && !blocked
          ? statusAction(
              task,
              task.status === 'done' ? 'todo' : 'done',
              task.status === 'done' ? 'Geri aç' : 'Tamamla',
              task.status === 'done' ? 'undo' : 'check',
              'quick-status table-action',
            )
          : ''
      }
    </div>`;
    })
    .join('')}`
      : `<p class="empty">${state.user?.teamMember === false ? 'Adminin dəvətini qəbul etdikdən sonra sənə iş təyin oluna bilər.' : 'Uyğun tapşırıq tapılmadı.'}</p>`
  }</div></section>`;
}

function teamCreate() {
  return `<div class="page-heading"><h1>Yeni komanda</h1><p>Komandanın adını seç. Komandanı qurduqda avtomatik admin olacaqsan.</p></div>
  <section class="panel workspace-create-panel" aria-label="Komanda yarat">
    <form class="workspace-create" data-form="team-create">
      <div class="inline-error"></div>
      <div class="workspace-name-field">
        <label for="workspace-name">Yeni komandanın adı</label>
        <div class="workspace-name-input">
          <input id="workspace-name" name="name" maxlength="80" required placeholder="Komandanın adı">
          <button type="button" class="name-dice" data-action="random-team-name" aria-label="Təsadüfi komanda adı seç" title="Təsadüfi komanda adı seç">${ic('dice')}</button>
        </div>
      </div>
      <div class="workspace-create-actions"><a class="button flat" href="#team">Ləğv et</a>
      <button class="button primary" type="submit">${ic('plus')} Komanda yarat</button></div>
    </form>
  </section>`;
}

function team(state) {
  const members = teamMembers(state);
  const candidates = state.people.filter(
    (person) => person.teamMember === false && !person.teamInvitePending,
  );
  const pending = state.people.filter((person) => person.teamInvitePending);
  const incoming = state.workspaces.filter(
    (team) => team.pending && (team.id || !state.user?.teamInvitePending),
  );
  const admin = state.user?.role === 'admin';
  const showPlans = admin || !state.user;
  const activeTeam = state.workspaces.find((team) => team.id === state.workspaceId && !team.pending);
  return `<div class="page-heading"><h1>Komanda</h1><p>${activeTeam ? escape(activeTeam.name) + ' · ' : ''}${members.length} üzv</p></div>
  ${
    incoming.length
      ? `<section class="panel workspace-controls"><div class="workspace-invitations"><h2>Komanda dəvətləri</h2>${incoming
          .map(
            (item) =>
              `<div><strong>${escape(item.name)}</strong><button type="button" class="button flat" data-workspace-invite="${escape(item.id ?? 'legacy')}">Dəvəti qəbul et</button></div>`,
          )
          .join('')}</div></section>`
      : ''
  }
  <div class="team-layout">
    <section class="panel listing team-list" aria-labelledby="team-members-title">
      <div class="team-panel-heading"><h2 id="team-members-title">Komanda üzvləri</h2>
        ${state.user && !admin ? action('Yenilə', 'arrow', 'retry', 'button flat') : ''}</div>
      ${
        members
          .map(
            (person) => `<div class="team-row">
        <span class="avatar">${escape(initials(person.name))}</span>
        <div class="team-person"><strong>${escape(person.name)}</strong><small>${person.founder ? 'Qurucu · ' : ''}${person.role === 'admin' ? 'Admin' : 'Üzv'}${admin && person.email ? ' · ' + escape(person.email) : ''}</small></div>
        <div class="team-actions">${showPlans ? `<button type="button" class="button flat" data-person="${escape(person.id)}">Planı aç ${ic('arrow')}</button>` : ''}
          ${admin && state.workspaceId && !person.founder ? `<select class="team-role-select" data-role-person="${escape(person.id)}" aria-label="${escape('Rol: ' + person.name)}">${option('member', 'Üzv', person.role === 'member')}${option('admin', 'Admin', person.role === 'admin')}</select>` : ''}
          ${admin && !person.founder && (state.workspaceId || person.role !== 'admin') ? `<button type="button" class="button flat" data-remove-person="${escape(person.id)}" aria-label="${escape('Komandadan çıxar: ' + person.name)}">Çıxar</button>` : ''}
        </div>
      </div>`,
          )
          .join('') || '<p class="empty">Komanda yarat və ya hesabına gələn dəvəti qəbul et.</p>'
      }
    </section>
    ${
      admin
        ? `<section class="panel team-add" aria-labelledby="team-add-title">
      <div class="team-add-heading"><h2 id="team-add-title">Üzv dəvət et</h2>${action('Yenilə', 'arrow', 'retry', 'button flat')}</div>
      ${
        state.workspaceId || candidates.length
          ? `<form data-form="team-add">
        <div class="inline-error"></div>
        ${
          state.workspaceId
            ? '<label>Qeydiyyat e-poçtu<input name="email" type="email" required maxlength="254" placeholder="uzv@example.com"></label>'
            : `<label>Qeydiyyatdan keçmiş hesab<select name="userId" required>${option('', 'Hesab seç', true)}${candidates.map((person) => option(person.id, person.name + ' · ' + person.email, false)).join('')}</select></label>`
        }
        <button class="button primary" type="submit">${ic('plus')}Dəvət göndər</button>
      </form>`
          : '<p>Dəvət üçün yeni hesab görünmür.</p>'
      }
      ${pending.length ? `<div class="team-pending"><h3>Cavab gözləyən dəvətlər</h3><ul>${pending.map((person) => `<li><strong>${escape(person.name)}</strong><small>${escape(person.email)}</small></li>`).join('')}</ul></div>` : ''}
    </section>`
        : ''
    }
  </div>`;
}

export function shell(state) {
  return `<div class="app-shell">${sidebar(state)}<div class="work-area">${header(state)}
  <main id="content" tabindex="-1" class="content">
  ${state.view !== 'team' && state.workspaces.some((team) => team.pending && team.id) ? '<section class="panel invitation-banner" aria-label="Komanda dəvətləri"><div><h2>Yeni komanda dəvətin var</h2><p>Dəvəti Komanda bölməsində qəbul edə bilərsən.</p></div><a class="button primary" href="#team">Dəvətlərə bax</a></section>' : ''}
  ${state.user?.teamInvitePending ? `<section class="panel invitation-banner" aria-label="Komanda dəvəti"><div><h2>Komanda dəvəti</h2><p>Admin səni Tempo komandasına dəvət edib.</p></div>${action('Dəvəti qəbul et', 'check', 'accept-team-invitation', 'button primary')}</section>` : ''}${state.error ? `<div class="notice" role="alert"><span>${escape(state.error)}</span>${action('Yenilə', 'arrow', 'retry', 'button flat')}</div>` : ''}
    ${state.actionNotice ? `<div class="notice action-notice ${state.actionNotice.error ? '' : 'positive-notice'}" role="${state.actionNotice.error ? 'alert' : 'status'}"><span>${escape(state.actionNotice.text)}</span><button type="button" class="icon-button" data-action="dismiss-notice" aria-label="Bildirişi bağla">${ic('close')}</button></div>` : ''}
    ${{ planner, tasks: tasksList, team, 'team-create': teamCreate }[state.view](state)}</main></div></div>`;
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
        <div class="password-field"><label for="auth-password">Şifrə</label>
          <div class="password-control"><input id="auth-password" name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" required maxlength="128"${register ? ' minlength="8" aria-describedby="password-help"' : ''}>
          <button class="password-toggle" type="button" data-action="password-toggle" aria-controls="auth-password" aria-label="Şifrəni göstər">${ic('eye')}<span>Göstər</span></button></div>
        </div>
        ${register ? '<small id="password-help">Ən azı 8 simvol.</small>' : ''}
        <button class="button primary auth-submit" type="submit">${register ? 'Qeydiyyatdan keç' : 'Daxil ol'} ${ic('arrow')}</button>
        <div class="auth-links"><a href="#${register ? 'login' : 'register'}">${register ? 'Hesabım var' : 'Hesab yarat'}</a><a href="#planner">Nümunə plana bax</a></div>
      </form>
    </section>
    <aside class="auth-illustration" aria-label="Tapşırıq asılılığı nümunəsi">
      <div class="auth-illustration-inner"><h2>İşlərin sırası</h2>
      <div class="example-task tone-low">${ic('bolt')}<div><strong>Demo məlumatlarını hazırla</strong><small>Videonu blokladığı üçün önə çəkildi</small></div><span>30 dəqiqə</span></div>
      <div class="example-link"></div>
      <div class="example-task tone-high">${ic('lock')}<div><strong>Demo videosunu çək</strong><small>İlkin işin tamamlanmasını gözləyir</small></div><span>60 dəqiqə</span></div>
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
  const planItem =
    task &&
    [state.plan?.scheduled, state.plan?.deferred, state.plan?.blocked]
      .flatMap((items) => items ?? [])
      .find((item) => item.taskId === task.id);
  const dependencies = state.tasks.filter((item) => item.id !== task?.id);
  return `<div class="dialog-heading"><div><h2 id="dialog-title">${task ? escape(task.title) : 'Yeni tapşırıq'}</h2>
      ${task ? `<p>${escape(nameById(state, task.assigneeId))} · ${duration(task.estimateMinutes)} · ${priorityLabels[task.priority]}</p>` : ''}
      </div><button type="button" class="icon-button" data-action="close" aria-label="Bağla">${ic('close')}</button></div>
    ${planItem ? `<p class="dialog-reason">${ic(planItem.inheritedUrgency ? 'bolt' : 'info')}${escape(reasonText(planItem, state))}</p>` : ''}
    <form class="task-form" data-form="task" data-id="${escape(task?.id ?? '')}">
      <div class="inline-error"></div>
      ${
        admin
          ? `
        <label>Tapşırığın adı<input name="title" required maxlength="120" value="${escape(task?.title ?? '')}"></label>
        <label>Təsvir<textarea name="description" rows="2" maxlength="2000">${escape(task?.description ?? '')}</textarea></label>
        <div class="field-pair">${selectField(
          'Tapşırılan üzv',
          'assigneeId',
          teamMembers(state)
            .map((person) =>
              option(person.id, person.name, person.id === (task?.assigneeId ?? state.assigneeId)),
            )
            .join(''),
        )}
          ${selectField(
            'Prioritet',
            'priority',
            Object.entries(priorityLabels)
              .map(([id, label]) => option(id, label, id === (task?.priority ?? 'medium')))
              .join(''),
          )}</div>
        <div${task ? ' class="field-pair"' : ''}><label>Son tarix<input name="dueDate" type="date" value="${escape(task ? (task.dueDate ?? '') : state.date)}"></label>
        ${task ? `<label>Müddət (dəqiqə)<input name="estimateMinutes" type="number" required min="1" max="1440" value="${task.estimateMinutes}"></label>` : ''}</div>
        <fieldset class="dependency-controls"><legend>İlkin tapşırıqlar</legend>
          <div>${dependencies.map((item) => `<label><input type="checkbox" name="dependsOn" value="${escape(item.id)}" ${task?.dependsOn?.includes(item.id) ? 'checked' : ''}> ${escape(item.title)}</label>`).join('') || '<p>Əlavə edilə bilən ilkin iş yoxdur.</p>'}</div></fieldset>`
          : task?.description
            ? `<p class="task-description">${escape(task.description)}</p>`
            : ''
      }
      ${
        editor
          ? selectField(
              'Status',
              'status',
              Object.entries(statusLabels)
                .map(([id, label]) => option(id, label, id === status))
                .join(''),
            )
          : `<p class="status-tag status-${escape(status)}">${statusLabels[status]}</p>`
      }
      <div class="dialog-buttons">
        ${admin && task ? '<button class="button danger" type="button" data-action="delete">Sil</button>' : ''}
        <button class="button flat" type="button" data-action="close">Bağla</button>
        ${editor ? '<button class="button primary" type="submit">Yadda saxla</button>' : ''}
      </div>
    </form>`;
}
