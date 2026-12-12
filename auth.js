import { forget, register, remember, restore, signIn } from './auth-model.mjs';
import { createState, isValidState, LEGACY_KEY, migrateLegacy, STORAGE_KEY } from './model.mjs';

const $ = id => document.getElementById(id);
const form = $('login-form');
const submit = $('login-submit');
const toggle = $('switch-login');
let registering = true;
let flush = async () => {};
let busy = false;

function showError(message) {
  $('login-error').textContent = message;
  $('login-error').hidden = false;
}

function setMode(create) {
  registering = create;
  $('login-intro').textContent = create ? 'Создай профиль, чтобы отмечать привычки и видеть свой прогресс.' : 'Войди в профиль на этом устройстве, чтобы открыть свои привычки.';
  submit.textContent = create ? 'Создать профиль' : 'Войти';
  toggle.textContent = create ? 'У меня уже есть профиль' : 'Создать новый профиль';
  $('login-password').autocomplete = create ? 'new-password' : 'current-password';
  $('login-password').minLength = create ? 10 : 1;
  $('login-password').value = '';
  $('legacy-choice').hidden = !(create && (localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY)));
  $('login-error').hidden = true;
}

async function openTracker(profile) {
  const { startTracker } = await import('./app.js');
  flush = startTracker(profile);
  $('account-name').textContent = profile.name;
  $('login-screen').hidden = true;
  document.documentElement.dataset.auth = 'ready';
  $('main').focus();
}

async function createProfile(name, password) {
  return navigator.locks.request('aster-register', async () => {
    let state = createState();
    const importing = !$('legacy-choice').hidden && $('import-legacy').checked;
    if (importing) {
      const current = localStorage.getItem(STORAGE_KEY);
      const older = localStorage.getItem(LEGACY_KEY);
      if (!current && !older) throw new Error('Прежние записи уже перенесены.');
      state = current ? JSON.parse(current) : migrateLegacy(JSON.parse(older));
      if (!isValidState(state)) throw new Error('Прежние данные повреждены. Исходная копия сохранена.');
    }
    const profile = await register(localStorage, name, password, state);
    if (importing) {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_KEY);
      localStorage.removeItem('aster.session.v1');
    }
    return profile;
  });
}

toggle.addEventListener('click', () => setMode(!registering));
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  busy = true;
  toggle.disabled = submit.disabled = true;
  $('login-error').hidden = true;
  try {
    const name = $('login-name').value;
    const password = $('login-password').value;
    const profile = registering ? await createProfile(name, password) : await signIn(localStorage, name, password);
    await remember(sessionStorage, profile);
    $('login-password').value = '';
    await openTracker(profile);
  } catch (error) {
    showError(error.name === 'QuotaExceededError' ? 'Память браузера заполнена. Освободи место и повтори вход.' : error.message);
  } finally {
    busy = false;
    toggle.disabled = submit.disabled = false;
  }
});

$('logout-button').addEventListener('click', async () => {
  $('shell').inert = true;
  try {
    await flush();
    forget(sessionStorage);
    location.reload();
  } catch {
    $('shell').inert = false;
    $('storage-warning').hidden = false;
  }
});

window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
try {
  if (!crypto.subtle || !navigator.locks) throw new Error('Открой приложение по HTTPS в актуальном браузере.');
  setMode(!Object.keys(localStorage).some(key => key.startsWith('aster.profile.v3.')));
  const profile = await restore(sessionStorage, localStorage);
  if (profile) await openTracker(profile);
} catch (error) {
  showError(error.message);
}
