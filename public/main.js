import { readAll, request } from './api.js';
import { authView, dialogView, shell, shiftDay } from './views.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#task-dialog');
const announcement = document.querySelector('#announcement');
const sessionKey = 'tempo.session';
const today = () => new Date().toISOString().slice(0, 10);

const state = {
  user: null,
  token: sessionStorage.getItem(sessionKey),
  date: today(),
  capacity: 120,
  capacityOpen: false,
  view: 'planner',
  tasks: [],
  listsReady: false,
  people: [],
  plan: null,
  assigneeId: null,
  search: '',
  filter: '',
  error: '',
};
let revision = 0;
let focusBeforeDialog;
let authMessage = '';
let searchPending = false;

function destination() {
  const hash = location.hash.slice(1);
  if (['planner', 'tasks', 'team', 'login', 'register'].includes(hash)) return hash;
  return 'planner';
}

function render() {
  const target = destination();
  const authPage = !state.user && (target === 'login' || target === 'register');
  const active = document.activeElement;
  const focusAttributes = ['action', 'date', 'select', 'task', 'person'];
  const focusKey = active && app.contains(active) && focusAttributes.find((name) => active.dataset[name]);
  const focusValue = focusKey && active.dataset[focusKey];
  const onNav = active?.classList.contains('nav-item') ? active.getAttribute('href') : null;

  state.view = ['planner', 'tasks', 'team'].includes(target) ? target : 'planner';
  if (state.view === 'team' && state.user?.role === 'member') state.view = 'planner';
  app.innerHTML = authPage ? authView(target, '', authMessage) : shell(state);
  if (focusKey) {
    app.querySelector(`[data-${focusKey}="${CSS.escape(focusValue)}"]`)?.focus({ preventScroll: true });
  } else if (onNav) {
    [...app.querySelectorAll('.nav-item')].find((link) => link.getAttribute('href') === onNav)?.focus({ preventScroll: true });
  }
  if (searchPending && state.view === 'tasks') {
    searchPending = false;
    app.querySelector('[name="q"]')?.focus();
  }
}

function announce(message) {
  announcement.textContent = message;
}

function setSession(user, token) {
  state.user = user;
  state.token = token;
  state.assigneeId = user?.id ?? null;
  state.plan = null;
  state.tasks = [];
  state.listsReady = false;
  state.people = user ? [user] : [];
  state.capacity = user ? 480 : 120;
  state.capacityOpen = false;
  state.search = '';
  state.filter = '';
  revision += 1;
  if (token) sessionStorage.setItem(sessionKey, token);
  else sessionStorage.removeItem(sessionKey);
}

async function refresh({ lists = false } = {}) {
  lists = lists || (Boolean(state.user) && !state.listsReady);
  const check = ++revision;
  const query = new URLSearchParams({ date: state.date, capacityMinutes: state.capacity });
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
      const [plan, tasks, people] = await Promise.all([
        request('/plan?' + query, { token: session }),
        lists ? readAll('/tasks', session) : state.tasks,
        lists && state.user.role === 'admin' ? readAll('/users', session) : state.people,
      ]);
      if (check !== revision) return;
      Object.assign(state, { plan, tasks, people, listsReady: true });
    }
    state.error = '';
  } catch (error) {
    if (check !== revision) return;
    if (error.status === 401 && state.user) {
      setSession(null, null);
      authMessage = error.message;
      location.hash = 'login';
    } else {
      state.plan = null;
      state.error = error.message;
    }
  }
  if (!app.querySelector('.auth-form')) render();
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
      estimateMinutes: Number(fields.get('estimateMinutes')),
      dueDate: fields.get('dueDate') || null,
      assigneeId: fields.get('assigneeId'),
      dependsOn: fields.getAll('dependsOn'),
    });
  }
  if (button) button.disabled = true;
  try {
    await request(id ? '/tasks/' + encodeURIComponent(id) : '/tasks', {
      token: state.token, method: verb, body: verb === 'DELETE' ? undefined : body,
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

document.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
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
    case 'login':
      location.hash = 'login';
      break;
    case 'create':
      openTask();
      break;
    case 'close':
      dialog.close();
      break;
    case 'delete':
      if (window.confirm('Tapşırığı silmək istəyirsən?')) await mutateTask(dialog.querySelector('form'), 'DELETE', button);
      break;
    case 'search':
      searchPending = true;
      if (destination() === 'tasks') render();
      else location.hash = 'tasks';
      break;
    case 'previous':
    case 'next':
    case 'today':
      state.date = button.dataset.action === 'today' ? today() : shiftDay(state.date, button.dataset.action === 'next' ? 7 : -7);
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

document.addEventListener('change', (event) => {
  const input = event.target;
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
      state.capacity = Number(fields.get('capacity'));
      state.capacityOpen = false;
      updatePlan();
      app.querySelector('[data-action="capacity"]')?.focus();
      return;
    case 'search':
      state.search = fields.get('q');
      state.filter = fields.get('status');
      searchPending = true;
      render();
      return;
    case 'task':
      await mutateTask(form, form.dataset.id ? 'PATCH' : 'POST', event.submitter);
      return;
    default:
      break;
  }

  const register = form.dataset.form === 'register';
  const body = { email: fields.get('email'), password: fields.get('password') };
  if (register) body.name = fields.get('name');
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  try {
    const result = await request('/auth/' + form.dataset.form, { method: 'POST', body });
    authMessage = register ? 'Hesabın yaradıldı. İndi daxil ola bilərsən.' : '';
    if (register) {
      location.hash = 'login';
    } else {
      setSession(result.user, result.token);
      state.error = '';
      location.hash = 'planner';
      render();
      await refresh({ lists: true });
    }
  } catch (error) {
    formError(form, error.message);
  } finally {
    submit.disabled = false;
  }
});

window.addEventListener('hashchange', () => {
  render();
  if (!state.plan && !state.user && !app.querySelector('.auth-form')) void refresh();
});

if (state.token) {
  try {
    const { user } = await request('/auth/me', { token: state.token });
    setSession(user, state.token);
  } catch (error) {
    if (error.status === 401) setSession(null, null);
    else state.error = error.message;
  }
}
render();
if (state.user || !app.querySelector('.auth-form')) await refresh({ lists: true });
