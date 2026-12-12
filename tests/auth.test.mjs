import test from 'node:test';
import assert from 'node:assert/strict';
import {register, signIn, remember, restore, forget, persist, SESSION_KEY} from '../auth-model.mjs';
import {createState, starterHabits, recordValue, valueFor} from '../model.mjs';

function storage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}
const examplePassword = 'test-fixture-aster';
test('Two profiles, encrypted persistence, independent sessions and logout', async () => {
  const db = storage(), tab = storage();
  const first = await register(db, ' DEMO-A ', examplePassword);
  const second = await register(db, 'Demo-B', examplePassword);
  const state = createState();
  const habit = starterHabits('2026-11-15')[0];
  habit.title = 'Прогулка у озера';
  state.data.habits.push(habit);
  recordValue(state.data, '2026-11-15', habit, 4);
  await persist(first, state);
  assert(!db.getItem(first.item).includes(habit.title));
  assert(!db.getItem(first.item).includes(examplePassword));
  assert.notEqual(db.getItem(first.item), db.getItem(second.item));
  await remember(tab, first);
  const restored = await restore(tab, db);
  assert.equal(valueFor(restored.state.data, '2026-11-15', habit.id), 4);
  forget(tab);
  assert.equal(await restore(tab, db), null);
  const other = await signIn(db, 'demo-b', examplePassword);
  assert.deepEqual(other.state, createState());
  assert.equal((await signIn(db, 'demo-a', examplePassword)).state.data.habits[0].title, habit.title);
});
test('Reject duplicate names, bad passwords, damaged ciphertext and invalid sessions', async () => {
  const db = storage(), tab = storage();
  const first = await register(db, 'Sirius', examplePassword);
  await assert.rejects(register(db, 'sirius', examplePassword), /занято/);
  await assert.rejects(register(db, 'ab', 'short'), /10/);
  await assert.rejects(register(db, '<>', examplePassword), /имя/);
  await assert.rejects(signIn(db, 'sirius', 'wrong'), /пароль/);
  await assert.rejects(signIn(db, 'unknown', examplePassword), /пароль/);
  tab.setItem(SESSION_KEY, '{broken');
  assert.equal(await restore(tab, db), null);
  assert.equal(tab.getItem(SESSION_KEY), null);
  const record = JSON.parse(db.getItem(first.item));
  record.data = record.data.replace(/^./, c => c === 'A' ? 'B' : 'A');
  db.setItem(first.item, JSON.stringify(record));
  await assert.rejects(signIn(db, 'sirius', examplePassword), /пароль/);
});
test('A stale tab or failed storage write cannot overwrite the saved profile', async () => {
  const db = storage();
  const first = await register(db, 'Altair', examplePassword);
  const stale = await signIn(db, 'altair', examplePassword);
  await persist(first, first.state);
  const saved = db.getItem(first.item);
  await assert.rejects(persist(stale, stale.state), /вкладке/);
  assert.equal(db.getItem(first.item), saved);
  db.setItem = () => { throw Error('quota'); };
  await assert.rejects(persist(first, createState()), /quota/);
  assert.equal(first.raw, saved);
});
