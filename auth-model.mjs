import { createState, isValidState } from './model.mjs';

export const SESSION_KEY = 'aster.tab.v3';
const prefix = 'aster.profile.v3.';
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const mismatch = 'Проверь имя профиля и пароль.';

function normalize(name) {
  const value = String(name).normalize('NFKC').trim().toLowerCase();
  if (!/^[\p{L}\p{N}_-]{2,32}$/u.test(value)) {
    throw new Error('Введи имя от 2 до 32 символов. Подойдут буквы, цифры, дефис и подчёркивание.');
  }
  return value;
}

function encode(bytes) {
  return Array.from(new Uint8Array(bytes), byte => String.fromCharCode(byte)).join('');
}
const pack = bytes => btoa(encode(bytes));
const unpack = text => Uint8Array.from(atob(text), ch => ch.charCodeAt(0));

async function derive(password, salt) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, material,
    { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']
  );
}

async function seal(name, key, salt, state) {
  if (!isValidState(state)) throw new Error('Не удалось проверить формат записей.');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const result = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(name) }, key, encoder.encode(JSON.stringify(state))
  );
  return JSON.stringify({ salt: pack(salt), iv: pack(iv), data: pack(result) });
}

async function unlock(storage, name, key, raw) {
  const record = JSON.parse(raw);
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: unpack(record.iv), additionalData: encoder.encode(name) }, key, unpack(record.data)
  );
  const state = JSON.parse(decoder.decode(bytes));
  if (!isValidState(state)) throw new Error('Повреждены данные профиля.');
  return { name, key, storage, item: prefix + name, salt: unpack(record.salt), raw, state };
}

export async function register(storage, input, password, state = createState()) {
  const name = normalize(input);
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
    throw new Error('Выбери пароль длиной от 10 до 128 символов.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(password, salt);
  const raw = await seal(name, key, salt, state);
  if (storage.getItem(prefix + name) !== null) throw new Error('Это имя уже занято в этом браузере.');
  storage.setItem(prefix + name, raw);
  return { name, key, salt, storage, item: prefix + name, raw, state };
}

export async function signIn(storage, input, password) {
  const name = normalize(input);
  const raw = storage.getItem(prefix + name);
  if (!raw) throw new Error(mismatch);
  try {
    const key = await derive(password, unpack(JSON.parse(raw).salt));
    return await unlock(storage, name, key, raw);
  } catch {
    throw new Error(mismatch);
  }
}

export async function remember(tab, profile) {
  const key = pack(await crypto.subtle.exportKey('raw', profile.key));
  tab.setItem(SESSION_KEY, JSON.stringify({ name: profile.name, key }));
}

export async function restore(tab, storage) {
  const saved = tab.getItem(SESSION_KEY);
  if (!saved) return null;
  try {
    const session = JSON.parse(saved);
    const name = normalize(session.name);
    const key = await crypto.subtle.importKey('raw', unpack(session.key), 'AES-GCM', true, ['decrypt', 'encrypt']);
    return await unlock(storage, name, key, storage.getItem(prefix + name));
  } catch {
    tab.removeItem(SESSION_KEY);
    return null;
  }
}

export async function persist(profile, state) {
  const raw = await seal(profile.name, profile.key, profile.salt, state);
  if (profile.storage.getItem(profile.item) !== profile.raw) {
    throw new Error('Профиль изменён в другой вкладке. Обнови страницу перед повторной записью.');
  }
  profile.storage.setItem(profile.item, raw);
  profile.raw = raw;
}

export function forget(tab) {
  tab.removeItem(SESSION_KEY);
}
