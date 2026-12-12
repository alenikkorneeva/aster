import assert from 'node:assert/strict';
import {emptySpace,starterHabits,activeHabits,recordValue,valueFor,progressFor,targetFor,earnedDays,weekSummary,cosmosWeeks,migrateLegacy,createState,isValidState,weekStart,archiveHabit} from '../model.mjs';

const data=emptySpace();data.habits=starterHabits('2026-11-15');
const reading=data.habits[1];
assert(activeHabits(data,'2026-11-14').some(h=>h.id===reading.id),'Новая привычка доступна для записи задним числом');
recordValue(data,'2026-11-14',reading,37);
recordValue(data,'2026-11-15',reading,11);
assert.equal(valueFor(data,'2026-11-14',reading.id),37,'Сегодняшняя запись не меняет вчерашнюю');
assert.equal(valueFor(data,'2026-11-15',reading.id),11);
assert.equal(reading.startDate,'2026-11-14');
assert.equal(earnedDays(data).length,2);
recordValue(data,'2026-11-14',reading,15);
assert.equal(earnedDays(data).length,2,'Повторная запись не создаёт вторую звезду за дату');
reading.target=100;
assert.equal(targetFor(data,'2026-11-14',reading),15,'Цель прошлого дня не меняется');
recordValue(data,'2026-11-15',reading,0);
assert.equal(valueFor(data,'2026-11-14',reading.id),15,'Очистка одного дня не затрагивает другой');
assert.equal(earnedDays(data).length,1);
recordValue(data,'2026-11-11',reading,1);
const week=weekSummary(data,'2026-11-09','2026-11-15');
assert.equal(week.days.length,7);
assert.equal(week.days[2].date,'2026-11-11');
assert(week.days[2].hasAction,'Среда остаётся третьей звездой недели, без сжатия пропусков');
assert(!week.days[1].hasAction);
assert.equal(cosmosWeeks(data,'2026-11-09','2026-11-15').length,1);
assert.equal(weekStart('2027-01-01'),'2026-12-28');

const first=emptySpace(),second=emptySpace();first.habits=starterHabits('2026-11-01');second.habits=starterHabits('2026-11-01');
recordValue(first,'2026-11-14',first.habits[0],3);recordValue(second,'2026-11-13',second.habits[0],6);
const legacy={version:1,mode:'demo',spaces:{demo:first,personal:second}},snapshot=JSON.stringify(legacy);
const migrated=migrateLegacy(legacy);
assert(isValidState(migrated));assert.equal(JSON.stringify(legacy),snapshot,'Миграция не изменяет исходные данные');
assert.equal(valueFor(migrated.data,'2026-11-14','water'),3);
assert.equal(valueFor(migrated.data,'2026-11-13','personal-water'),6,'Совпадающие ID двух пространств не теряют записи');
assert.equal(createState().data.habits.length,0,'Для нового пользователя не создаётся вымышленная история');
assert.throws(()=>recordValue(data,'not-a-date',reading,1));
assert.throws(()=>recordValue(data,'2026-11-14',reading,-1));
const undo=archiveHabit(data,reading,'2026-11-15');assert.equal(valueFor(data,'2026-11-14',reading.id),15);undo();assert(!reading.archivedAt);
const unused=starterHabits('2026-11-15')[0];unused.id='unused';data.habits.push(unused);recordValue(data,'2026-11-14',unused,1);recordValue(data,'2026-11-14',unused,0);archiveHabit(data,unused,'2026-11-15');assert(!activeHabits(data,'2026-11-14').some(h=>h.id==='unused'));assert(!data.plans['2026-11-14'].daily.some(h=>h.id==='unused'));
console.log('PASS: backdated entries, independent dates, stable historical goals, daily stars, seven fixed weekday positions, migration without loss, empty initial state.');

const clean = createState();
clean.data.habits = starterHabits('2026-11-15');
for (const patch of [{id:'constructor'},{weeklyTarget:'wrong'},{color:'not-a-color'},{startDate:'2026-02-31'}]) {
  const damaged = structuredClone(clean);
  Object.assign(damaged.data.habits[0], patch);
  assert.equal(isValidState(damaged), false);
}
