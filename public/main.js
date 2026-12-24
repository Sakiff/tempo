import { readAll, request, selectRequestTeam } from './api.js';
import { authView, dialogView, shell, shiftDay } from './views.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#task-dialog');
const confirmation = document.querySelector('#confirmation-dialog');
const announcement = document.querySelector('#announcement');
const sessionKey = 'tempo.session';
const workspaceKey = 'tempo.workspace';
const today = () => new Date().toISOString().slice(0, 10);

const suggestedTeamNames = [
  'Xəzər Dalğası',
  'Səma Komandası',
  'Qütb Ulduzu',
  'Mavi Orbit',
  'Aydın Üfüq',
  'Şimal Küləyi',
  'İpək Yolu',
  'Günəş Dairəsi',
  'Birlik Nöqtəsi',
  'Yaşıl Zirvə',
  'Sakit Liman',
  'Ulduz Körpüsü',
];

const state = {
  user: null,
  workspaceId: null,
  workspaces: [],
  token: sessionStorage.getItem(sessionKey),
  date: today(),
  capacity: 120,
  capacityOpen: false,
  view: 'planner',
  tasks: [],
  listsReady: false,
  people: [],
  plan: null,
  workTime: null,
  assigneeId: null,
  search: '',
  filter: '',
  error: '',
  actionNotice: null,
};
let revision = 0;
let focusBeforeDialog;
let authMessage = '';
let searchPending = false;
let timerObservedAt = 0;
let clockInterval;

function destination() {
  const hash = location.hash.slice(1);
  if (['planner', 'tasks', 'team', 'team-create', 'login', 'register'].includes(hash)) return hash;
  return 'planner';
}

function isAuthPage(target = destination()) {
  return !state.user && ['login', 'register', 'team-create'].includes(target);
}

function render() {
  const teamNameDraft = app.querySelector('#workspace-name')?.value;
  const target = destination();
  const active = document.activeElement;
  const focusAttributes = ['action', 'date', 'select', 'task', 'person'];
  const focusKey = active && app.contains(active) && focusAttributes.find((name) => active.dataset[name]);
  const focusValue = focusKey && active.dataset[focusKey];
  const onNav = active?.classList.contains('nav-item') ? active.getAttribute('href') : null;

  state.view = ['planner', 'tasks', 'team', 'team-create'].includes(target) ? target : 'planner';
  app.innerHTML = isAuthPage(target)
    ? authView(target === 'register' ? 'register' : 'login', '', authMessage)
    : shell(state);
  const nameField = app.querySelector('#workspace-name');
  if (nameField && teamNameDraft !== undefined) nameField.value = teamNameDraft;
  syncClock();
  if (focusKey) {
    app.querySelector(`[data-${focusKey}="${CSS.escape(focusValue)}"]`)?.focus({ preventScroll: true });
  } else if (onNav) {
    [...app.querySelectorAll('.nav-item')]
      .find((link) => link.getAttribute('href') === onNav)
      ?.focus({ preventScroll: true });
  }
  if (searchPending && state.view === 'tasks') {
    searchPending = false;
    app.querySelector('[name="q"]')?.focus();
  }
}

function announce(message) {
  announcement.textContent = message;
}

function clockText(ms) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
}

function paintClock() {
  const tracked = app.querySelector('[data-clock="tracked"]');
  const remaining = app.querySelector('[data-clock="remaining"]');
  if (!tracked || !remaining || !state.workTime) return;
  const data = state.workTime;
  const end = Date.parse(data.date + 'T00:00:00Z') + 24 * 60 * 60 * 1000;
  const extra = data.ticking ? Math.min(performance.now() - timerObservedAt, end - data.sampledAt) : 0;
  const elapsed = data.trackedMs + extra;
  tracked.textContent = clockText(elapsed);
  remaining.textContent = clockText(data.capacityMinutes * 60000 - Math.floor(elapsed / 1000) * 1000);
}

function syncClock() {
  window.clearInterval(clockInterval);
  paintClock();
  if (state.workTime?.ticking && app.querySelector('[data-clock="tracked"]')) {
    clockInterval = window.setInterval(paintClock, 250);
  }
}

function setSession(user, token) {
  state.user = user;
  state.workspaceId = null;
  state.workspaces = [];
  selectRequestTeam(null);
  state.token = token;
  state.assigneeId = user?.id ?? null;
  state.plan = null;
  state.workTime = null;
  state.tasks = [];
  state.listsReady = false;
  state.people = user ? [user] : [];
  state.capacity = 120;
  state.capacityOpen = false;
  state.search = '';
  state.filter = '';
  state.actionNotice = null;
  revision += 1;
  if (token) sessionStorage.setItem(sessionKey, token);
  else {
    sessionStorage.removeItem(sessionKey);
    sessionStorage.removeItem(workspaceKey);
  }
}

function setWorkspace(id) {
  state.workspaceId = id;
  selectRequestTeam(id);
  if (id) sessionStorage.setItem(workspaceKey, id);
  else sessionStorage.removeItem(workspaceKey);
  const selected = state.workspaces.find((team) => team.id === id && !team.pending);
  state.user = {
    ...state.user,
    teamId: id,
    role: selected?.role ?? 'member',
    teamMember: Boolean(selected),
    teamInvitePending: false,
  };
  state.assigneeId = state.user.id;
  state.tasks = [];
  state.people = [];
  state.plan = null;
  state.workTime = null;
  state.listsReady = false;
  state.capacityOpen = false;
  state.error = '';
}

async function loadWorkspacePreference(preferred) {
  const { items } = await request('/workspaces', { token: state.token });
  state.workspaces = items;
  const available = items.filter((team) => !team.pending);
  const selected = available.find((team) => team.id === preferred) ?? available[0];
  setWorkspace(selected?.id ?? null);
}

async function refresh({ lists = false } = {}) {
  lists = lists || (Boolean(state.user) && !state.listsReady);
  const check = ++revision;
  const query = new URLSearchParams({ date: state.date });
  if (!state.user) query.set('capacityMinutes', state.capacity);
  if (state.assigneeId) query.set('assigneeId', state.assigneeId);

  try {
    if (!state.user) {
      const data = await request('/demo?' + query);
      if (check !== revision) return;
      state.plan = data.plan;
      state.tasks = data.tasks;
      state.people = data.people;
      state.assigneeId = data.plan.assigneeId;
    } else {
      const session = state.token;
      const profile = lists
        ? request('/auth/me', { token: session }).then(({ user }) => user)
        : Promise.resolve(state.user);
      const roster = lists
        ? profile.then(async (user) => {
            if (user.role === 'admin') return readAll('/users', session);
            if (!user.teamMember) return [user];
            return (await request('/team', { token: session })).items;
          })
        : state.people;
      const plannedAssignee = profile.then((user) =>
        user.role === 'admin' ? (query.get('assigneeId') ?? user.id) : user.id,
      );
      const [plan, tasks, people, user, workTime, workspaces] = await Promise.all([
        plannedAssignee.then((id) => {
          query.set('assigneeId', id);
          return request('/plan?' + query, { token: session });
        }),
        lists ? readAll('/tasks', session) : state.tasks,
        roster,
        profile,
        plannedAssignee.then((id) =>
          id === state.user.id ? request('/work-time?date=' + query.get('date'), { token: session }) : null,
        ),
        lists ? request('/workspaces', { token: session }).then((result) => result.items) : state.workspaces,
      ]);
      if (check !== revision) return;
      Object.assign(state, {
        plan,
        tasks,
        people,
        user,
        workTime,
        workspaces,
        assigneeId: plan.assigneeId,
        listsReady: true,
      });
      timerObservedAt = performance.now();
    }
    state.error = '';
  } catch (error) {
    if (check !== revision) return;
    if (error.code === 'TEAM_ACCESS_DENIED' && state.workspaceId && state.user) {
      await loadWorkspacePreference(null);
      render();
      return refresh({ lists: true });
    }
    if (error.status === 401 && state.user) {
      setSession(null, null);
      authMessage = error.message;
      location.hash = 'login';
    } else {
      state.plan = null;
      state.workTime = null;
      state.error = error.message;
    }
  }
  if (!app.querySelector('.auth-form')) render();
}

function confirmAction({ title, description, label }) {
  if (confirmation.open) return Promise.resolve(false);
  const opener = document.activeElement;
  confirmation.querySelector('#confirmation-title').textContent = title;
  confirmation.querySelector('#confirmation-description').textContent = description;
  confirmation.querySelector('[value="accept"]').textContent = label;
  confirmation.returnValue = '';
  return new Promise((resolve) => {
    confirmation.addEventListener(
      'close',
      () => {
        if (opener?.isConnected) opener.focus({ preventScroll: true });
        resolve(confirmation.returnValue === 'accept');
      },
      { once: true },
    );
    confirmation.showModal();
  });
}

function openTask(id) {
  const task = state.tasks.find((item) => item.id === id);
  if (id && !task) return;
  focusBeforeDialog = document.activeElement;
  dialog.innerHTML = dialogView(task, state);
  dialog.showModal();
}

dialog.addEventListener('close', () => {
  if (focusBeforeDialog?.isConnected) focusBeforeDialog.focus();
});

function formError(form, message) {
  let node = form.querySelector('.form-error');
  if (!node) {
    node = document.createElement('p');
    node.className = 'form-error';
    node.setAttribute('role', 'alert');
    const container = form.querySelector('.inline-error');
    if (container) container.append(node);
    else form.querySelector('h1')?.after(node);
  }
  node.textContent = message;
}

function updatePlan() {
  state.plan = null;
  state.workTime = null;
  render();
  void refresh();
}

async function mutateTask(form, verb, button) {
  const id = form.dataset.id;
  const fields = new FormData(form);
  const body = { status: fields.get('status') };
  if (state.user.role === 'admin') {
    Object.assign(body, {
      title: fields.get('title'),
      description: fields.get('description'),
      priority: fields.get('priority'),
      dueDate: fields.get('dueDate') || null,
      assigneeId: fields.get('assigneeId'),
      dependsOn: fields.getAll('dependsOn'),
    });
    if (fields.has('estimateMinutes')) body.estimateMinutes = Number(fields.get('estimateMinutes'));
  }
  if (button) button.disabled = true;
  try {
    await request(id ? '/tasks/' + encodeURIComponent(id) : '/tasks', {
      token: state.token,
      method: verb,
      body: verb === 'DELETE' ? undefined : body,
    });
    dialog.close();
    announce(verb === 'DELETE' ? 'Tapşırıq silindi.' : 'Tapşırıq yadda saxlandı.');
    await refresh({ lists: true });
  } catch (error) {
    formError(form, error.message);
  } finally {
    if (button) button.disabled = false;
  }
}

const changingTasks = new Set();

async function changeStatus(control, id, status) {
  const task = state.tasks.find((item) => item.id === id);
  if (!task || task.status === status || changingTasks.has(id)) return;
  changingTasks.add(id);
  control.disabled = true;
  try {
    const result = await request('/tasks/' + encodeURIComponent(id), {
      token: state.token,
      method: 'PATCH',
      body: { status },
    });
    state.tasks = state.tasks.map((item) => (item.id === id ? result.task : item));
    state.actionNotice = {
      text:
        status === 'done'
          ? 'Tapşırıq tamamlandı.'
          : status === 'in_progress'
            ? 'Tapşırıq icraya başladı.'
            : 'Tapşırıq yenidən açıldı.',
    };
    await refresh({ lists: true });
  } catch (error) {
    state.actionNotice = { text: error.message, error: true };
    render();
  } finally {
    changingTasks.delete(id);
    control.disabled = false;
    if (control.isConnected) control.focus({ preventScroll: true });
    else {
      const replacements = [...app.querySelectorAll('[data-status-task]')];
      (
        replacements.find(
          (item) =>
            item.dataset.statusTask === id &&
            item.tagName === control.tagName &&
            item.getClientRects().length,
        ) ?? app.querySelector('#day-title, #content')
      )?.focus({ preventScroll: true });
    }
  }
}

async function updateAccountOrTime({ path, method = 'POST', body, message, control, form }) {
  if (control) control.disabled = true;
  try {
    await request(path, { token: state.token, method, body });
    if (path === '/team/' + state.assigneeId) state.assigneeId = state.user.id;
    if (path === '/work-time/capacity') state.capacityOpen = false;
    state.actionNotice = { text: message };
    await refresh({ lists: path.startsWith('/team/') });
  } catch (error) {
    if (form) formError(form, error.message);
    else {
      state.actionNotice = { text: error.message, error: true };
      render();
    }
  } finally {
    if (control) control.disabled = false;
  }
}

document.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.workspaceInvite) {
    const id = button.dataset.workspaceInvite;
    button.disabled = true;
    try {
      await request(
        id === 'legacy' ? '/team/invitations/accept' : '/workspaces/' + encodeURIComponent(id) + '/accept',
        { token: state.token, method: 'POST', team: null },
      );
      await loadWorkspacePreference(id === 'legacy' ? null : id);
      await refresh({ lists: true });
    } catch (error) {
      state.actionNotice = { text: error.message, error: true };
      render();
    } finally {
      button.disabled = false;
    }
    return;
  }
  if (button.dataset.statusTask) {
    await changeStatus(button, button.dataset.statusTask, button.dataset.nextStatus);
    return;
  }
  if (button.dataset.removePerson) {
    const person = state.people.find((item) => item.id === button.dataset.removePerson);
    const accepted = await confirmAction({
      title: 'Üzvü komandadan çıxar?',
      description: person
        ? person.name + ' bu komandanın planına və tapşırıqlarına girişini itirəcək.'
        : 'Üzv bu komandanın planına və tapşırıqlarına girişini itirəcək.',
      label: 'Komandadan çıxar',
    });
    if (accepted) {
      await updateAccountOrTime({
        path: '/team/' + encodeURIComponent(button.dataset.removePerson),
        method: 'PATCH',
        body: { member: false },
        message: 'Üzv komandadan çıxarıldı.',
        control: button,
      });
    }
    return;
  }
  if (button.dataset.date) {
    state.date = button.dataset.date;
    updatePlan();
  }
  if (button.dataset.task) openTask(button.dataset.task);
  if (button.dataset.person) {
    state.assigneeId = button.dataset.person;
    location.hash = 'planner';
    updatePlan();
  }

  switch (button.dataset.action) {
    case 'random-team-name': {
      const input = button.form?.elements.namedItem('name');
      if (!input) break;
      const current = input.value.trim().toLocaleLowerCase('az');
      const unused = suggestedTeamNames.filter(
        (name) =>
          name.toLocaleLowerCase('az') !== current &&
          !state.workspaces.some(
            (team) => team.name.toLocaleLowerCase('az') === name.toLocaleLowerCase('az'),
          ),
      );
      const names = unused.length
        ? unused
        : suggestedTeamNames.filter((name) => name.toLocaleLowerCase('az') !== current);
      input.value = names[Math.floor(Math.random() * names.length)];
      announce('Təklif olunan komanda adı: ' + input.value);
      break;
    }
    case 'password-toggle': {
      const input = document.getElementById(button.getAttribute('aria-controls'));
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.lastElementChild.textContent = show ? 'Gizlət' : 'Göstər';
      button.firstElementChild.textContent = String.fromCodePoint(show ? 0xe224 : 0xe220);
      button.setAttribute('aria-label', show ? 'Şifrəni gizlət' : 'Şifrəni göstər');
      break;
    }
    case 'accept-team-invitation':
      await updateAccountOrTime({
        path: '/team/invitations/accept',
        message: 'Dəvəti qəbul etdin.',
        control: button,
      });
      break;
    case 'timer-stop':
      await updateAccountOrTime({
        path: '/work-time/stop',
        message: 'Taymer dayandırıldı.',
        control: button,
      });
      break;
    case 'dismiss-notice':
      state.actionNotice = null;
      render();
      break;
    case 'jump-agenda':
      document.getElementById('day-title')?.focus();
      break;
    case 'login':
      location.hash = 'login';
      break;
    case 'create':
      openTask();
      break;
    case 'close':
      dialog.close();
      break;
    case 'delete': {
      const form = dialog.querySelector('form');
      const task = state.tasks.find((item) => item.id === form.dataset.id);
      const accepted = await confirmAction({
        title: 'Tapşırığı sil?',
        description: task
          ? '«' + task.title + '» silinəcək. Bu əməliyyatı geri qaytarmaq mümkün deyil.'
          : 'Tapşırıq silinəcək. Bu əməliyyatı geri qaytarmaq mümkün deyil.',
        label: 'Tapşırığı sil',
      });
      if (accepted) await mutateTask(form, 'DELETE', button);
      break;
    }
    case 'search':
      searchPending = true;
      if (destination() === 'tasks') render();
      else location.hash = 'tasks';
      break;
    case 'previous':
    case 'next':
    case 'today':
      state.date =
        button.dataset.action === 'today'
          ? today()
          : shiftDay(state.date, button.dataset.action === 'next' ? 7 : -7);
      updatePlan();
      break;
    case 'capacity':
      state.capacityOpen = !state.capacityOpen;
      render();
      if (state.capacityOpen) app.querySelector('[name="capacity"]').focus();
      break;
    case 'retry':
      await refresh({ lists: true });
      break;
    case 'logout':
      button.disabled = true;
      try {
        await request('/auth/logout', { token: state.token, method: 'POST' });
      } catch (error) {
        if (error.status !== 401) {
          state.error = error.message;
          render();
          break;
        }
      }
      setSession(null, null);
      state.error = '';
      location.hash = 'planner';
      render();
      await refresh();
      break;
    default:
      break;
  }
});

document.addEventListener('change', async (event) => {
  const input = event.target;
  if (input.dataset.select === 'workspace') {
    if (input.value === '__create__') {
      if (destination() === 'team-create') {
        render();
        app.querySelector('#workspace-name')?.focus();
      } else location.hash = 'team-create';
      return;
    }
    if (destination() === 'team-create') history.replaceState(null, '', '#team');
    setWorkspace(input.value || null);
    render();
    await refresh({ lists: true });
    return;
  }
  if (input.dataset.rolePerson) {
    await updateAccountOrTime({
      path: '/team/' + encodeURIComponent(input.dataset.rolePerson) + '/role',
      method: 'PATCH',
      body: { role: input.value },
      message: 'Komanda rolu dəyişdirildi.',
      control: input,
    });
    return;
  }
  if (input.dataset.statusTask) {
    await changeStatus(input, input.dataset.statusTask, input.value);
    return;
  }
  if (input.dataset.select === 'assignee') {
    state.assigneeId = input.value;
    updatePlan();
  }
  if (input.dataset.select === 'status') {
    state.filter = input.value;
    state.search = input.form.elements.q.value;
    render();
  }
});

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!form.dataset.form) return;
  event.preventDefault();
  const fields = new FormData(form);

  switch (form.dataset.form) {
    case 'capacity':
      if (state.user) {
        await updateAccountOrTime({
          path: '/work-time/capacity',
          method: 'PATCH',
          body: { capacityMinutes: Number(fields.get('capacity')) },
          message: 'Şəxsi tutum saxlandı.',
          control: event.submitter,
          form,
        });
      } else {
        state.capacity = Number(fields.get('capacity'));
        state.capacityOpen = false;
        updatePlan();
      }
      app.querySelector('[data-action="capacity"]')?.focus();
      return;
    case 'timer-start':
      await updateAccountOrTime({
        path: '/work-time/start',
        body: { taskId: fields.get('taskId') },
        message: 'Taymer başladı.',
        control: event.submitter,
        form,
      });
      return;
    case 'search':
      state.search = fields.get('q');
      state.filter = fields.get('status');
      searchPending = true;
      render();
      return;
    case 'team-create':
      event.submitter.disabled = true;
      try {
        const { team } = await request('/workspaces', {
          token: state.token,
          method: 'POST',
          body: { name: fields.get('name') },
        });
        form.reset();
        state.workspaces.push(team);
        setWorkspace(team.id);
        history.replaceState(null, '', '#team');
        render();
        state.actionNotice = { text: 'Komanda yaradıldı.' };
        await refresh({ lists: true });
      } catch (error) {
        formError(form, error.message);
      } finally {
        event.submitter.disabled = false;
      }
      return;
    case 'team-add':
      await updateAccountOrTime({
        path: '/team/invitations',
        body: state.workspaceId ? { email: fields.get('email') } : { userId: fields.get('userId') },
        message: 'Dəvət göndərildi.',
        control: event.submitter,
        form,
      });
      return;
    case 'task':
      await mutateTask(form, form.dataset.id ? 'PATCH' : 'POST', event.submitter);
      return;
    default:
      break;
  }

  const register = form.dataset.form === 'register';
  const body = { email: fields.get('email'), password: fields.get('password') };
  if (register) {
    body.name = fields.get('name').trim();
    if (!body.name) {
      formError(form, 'Ad və soyadını daxil et.');
      return;
    }
    if (body.password.length < 8) {
      formError(form, 'Qeydiyyat üçün şifrə ən azı 8 simvol olmalıdır.');
      return;
    }
  }
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  try {
    const result = await request('/auth/' + form.dataset.form, { method: 'POST', body });
    authMessage = register ? 'Hesabın yaradıldı. İndi daxil ola bilərsən.' : '';
    if (register) {
      location.hash = 'login';
    } else {
      setSession(result.user, result.token);
      await loadWorkspacePreference(null);
      state.error = '';
      if (destination() !== 'team-create') location.hash = 'planner';
      render();
      await refresh({ lists: true });
    }
  } catch (error) {
    const labels = {
      email: 'Düzgün e-poçt ünvanı daxil et.',
      name: 'Ad və soyad 1–80 simvol olmalıdır.',
      password: register ? 'Şifrə 8–128 simvol olmalıdır.' : 'Şifrəni yoxlayıb yenidən cəhd et.',
    };
    const field = error.details?.[0]?.field;
    formError(form, labels[field] ?? error.message);
    if (Object.hasOwn(labels, field)) form.elements[field].focus();
  } finally {
    submit.disabled = false;
  }
});

window.addEventListener('hashchange', () => {
  state.actionNotice = null;
  render();
  if (state.view === 'team-create' && state.user) app.querySelector('#workspace-name')?.focus();
  else if (state.view === 'team' && state.user) void refresh({ lists: true });
  else if (!state.plan && !state.user && !app.querySelector('.auth-form')) void refresh();
});

if (state.token) {
  try {
    const { user } = await request('/auth/me', { token: state.token });
    const preferred = sessionStorage.getItem(workspaceKey);
    setSession(user, state.token);
    await loadWorkspacePreference(preferred);
  } catch (error) {
    if (error.status === 401) setSession(null, null);
    else state.error = error.message;
  }
}
if (isAuthPage()) render();
else await refresh({ lists: true });
