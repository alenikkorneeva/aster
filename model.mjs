export const STORAGE_KEY = 'aster.app.v2';
export const LEGACY_KEY = 'aster.app.v1';
export const COLORS = ['#B7A6F7','#8CC8EE','#8DD6BA','#E8A8C6','#E5BA91','#B6C5EC'];
export const SYMBOLS = ['drop','book','moon','dumbbell','leaf','sun','heart','sparkles'];
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export function parseDay(key) { return new Date(`${key}T12:00:00`); }
export function offsetDay(key, offset) { const d = parseDay(key); d.setDate(d.getDate()+offset); return dayKey(d); }
export function weekStart(key) { const d = parseDay(key); return offsetDay(key,-((d.getDay()+6)%7)); }
export function lastDays(end, count=28) { return Array.from({length:count},(_,i)=>offsetDay(end,i-count+1)); }
export function isDay(key) { return typeof key==='string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && !Number.isNaN(parseDay(key).getTime()) && dayKey(parseDay(key))===key; }
export function monthStart(key) { return key.slice(0,7)+'-01'; }
export function shiftMonth(key,offset) { const d=parseDay(monthStart(key));d.setMonth(d.getMonth()+offset);return dayKey(d); }
export function monthDays(key) { const start=monthStart(key),end=shiftMonth(key,1),out=[];for(let d=start;d<end;d=offsetDay(d,1))out.push(d);return out; }
export function emptySpace() { return {habits:[],logs:{},plans:{}}; }
export function starterHabits(createdAt = dayKey()) {
  return [
    {id:'water',title:'Пить воду',type:'quantity',target:8,unit:'стак.',step:1,color:COLORS[1],icon:'drop',schedule:'daily',weeklyTarget:3},
    {id:'read',title:'Читать книгу',type:'minutes',target:15,unit:'мин',step:5,color:COLORS[0],icon:'book',schedule:'daily',weeklyTarget:3},
    {id:'meditate',title:'Медитировать',type:'minutes',target:10,unit:'мин',step:2,color:COLORS[2],icon:'moon',schedule:'daily',weeklyTarget:3},
    {id:'workout',title:'Ходить в зал',type:'boolean',target:1,unit:'',step:1,color:COLORS[3],icon:'dumbbell',schedule:'weekly',weeklyTarget:3},
  ].map(h=>({...h,createdAt,archivedAt:null}));
}
export function activeHabits(space, key) {
  // Дата создания приложения не ограничивает ввод прошлых результатов.
  return space.habits.filter(h=>!h.archivedAt || ((h.startDate||h.createdAt)<=key && h.archivedAt>key && Object.values(space.logs).some(day=>Number(day[h.id])>0)));
}
export function getPlan(space, key) {
  const planned=activeHabits(space,key).filter(h=>(h.startDate||h.createdAt)<=key || valueFor(space,key,h.id)>0);
  return space.plans[key] || {
    daily:planned.filter(h=>h.schedule==='daily').map(h=>({id:h.id,target:h.target})),
    weekly:planned.filter(h=>h.schedule==='weekly').map(h=>({id:h.id,target:h.target})),
  };
}
export function valueFor(space, key, id) { return Number(space.logs[key]?.[id]) || 0; }
export function targetFor(space,key,habit) {
  const p = getPlan(space,key); return [...p.daily,...p.weekly].find(h=>h.id===habit.id)?.target || habit.target;
}
export function progressFor(space,key) {
  const plan = getPlan(space,key);
  const ratio = h=>Math.min(1,Math.max(0,valueFor(space,key,h.id)/h.target));
  const dailyRatio = plan.daily.length ? plan.daily.reduce((sum,h)=>sum+ratio(h),0)/plan.daily.length : 0;
  const weeklySum = plan.weekly.reduce((sum,h)=>sum+ratio(h),0);
  const hasAction = Object.values(space.logs[key] || {}).some(v=>Number(v)>0);
  // Недельные привычки усиливают свет, не требуют ежедневного выполнения.
  const starIntensity = plan.daily.length ? dailyRatio+(1-dailyRatio)*Math.min(.15,weeklySum*.1) : Math.min(1,weeklySum);
  return {hasAction,dailyRatio,starIntensity,completed:plan.daily.filter(h=>ratio(h)>=1).length,total:plan.daily.length,
    actions:Object.values(space.logs[key] || {}).filter(v=>Number(v)>0).length};
}
export function recordValue(space,key,habit,value) {
  if (!isDay(key)) throw new Error('Недопустимая дата');
  if (!Number.isFinite(value) || value<0 || value>1000000) throw new Error('Недопустимое значение');
  if(value>0 && key<(habit.startDate||habit.createdAt))habit.startDate=key;
  if (!space.plans[key]) space.plans[key] = structuredClone(getPlan(space,key));
  const list = habit.schedule==='weekly' ? space.plans[key].weekly : space.plans[key].daily;
  if (![...space.plans[key].daily,...space.plans[key].weekly].some(h=>h.id===habit.id)) list.push({id:habit.id,target:habit.target});
  if (!space.logs[key]) space.logs[key] = {};
  if (value===0) delete space.logs[key][habit.id]; else space.logs[key][habit.id] = value;
}
export function earnedDays(space) {
  return Object.keys(space.logs).filter(key=>progressFor(space,key).hasAction).sort().map(key=>({date:key,...progressFor(space,key)}));
}
export function weeklyDone(space,key,habit) {
  const start=weekStart(key); let count=0;
  for(let i=0;i<7;i++){const day=offsetDay(start,i);if(valueFor(space,day,habit.id)>=targetFor(space,day,habit))count++;}
  return count;
}
export function archiveHabit(space,habit,key=dayKey()) {
  const previous=habit.archivedAt,removed=[];
  const hasHistory=Object.values(space.logs).some(day=>Number(day[habit.id])>0);
  habit.archivedAt=key;
  for(const [date,plan]of Object.entries(space.plans)){
    if(hasHistory && date!==key)continue;
    for(const type of ['daily','weekly']){
      for(const goal of plan[type])if(goal.id===habit.id)removed.push({date,type,goal:structuredClone(goal)});
      plan[type]=plan[type].filter(goal=>goal.id!==habit.id);
    }
  }
  return()=>{habit.archivedAt=previous;for(const {date,type,goal}of removed){space.plans[date] ||= {daily:[],weekly:[]};if(!space.plans[date][type].some(g=>g.id===goal.id))space.plans[date][type].push(goal);}};
}
export function createState() { return {version:2,data:emptySpace()}; }
export function isValidState(s) {
  const p=s?.data;
  if(s?.version!==2 || !p || !Array.isArray(p.habits) || !p.logs || !p.plans)return false;
  const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(id) && !Object.hasOwn(Object.prototype,id) && id !== 'prototype';
  const dateOrEmpty = value => value == null || isDay(value);
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!object(p.logs) || !object(p.plans)) return false;
  const ids = new Set();
  for (const h of p.habits) {
    if (!object(h) || !validId(h.id) || ids.has(h.id) || typeof h.title !== 'string' || h.title.length > 50
      || !COLORS.includes(h.color) || !SYMBOLS.includes(h.icon)
      || !['boolean','quantity','minutes'].includes(h.type) || !['daily','weekly'].includes(h.schedule)
      || !Number.isFinite(h.target) || h.target <= 0 || !Number.isFinite(h.step) || h.step <= 0
      || !isDay(h.createdAt) || !dateOrEmpty(h.startDate) || !dateOrEmpty(h.archivedAt)
      || typeof h.unit !== 'string' || h.unit.length > 12
      || !Number.isInteger(h.weeklyTarget) || h.weeklyTarget < 1 || h.weeklyTarget > 7) return false;
    ids.add(h.id);
  }
  if (!Object.entries(p.logs).every(([day,values]) => isDay(day) && object(values)
    && Object.entries(values).every(([id,v]) => validId(id) && Number.isFinite(v) && v >= 0 && v <= 1000000))) return false;
  return Object.entries(p.plans).every(([day,plan]) => isDay(day) && object(plan)
    && Array.isArray(plan.daily) && Array.isArray(plan.weekly)
    && [...plan.daily, ...plan.weekly].every(g => object(g) && validId(g.id) && Number.isFinite(g.target) && g.target > 0));
}

// Перенос сохраняет оба прежних пространства; исходный ключ v1 остаётся нетронутым.
export function migrateLegacy(legacy) {
  if(legacy?.version!==1 || !legacy.spaces)throw new Error('Неподдерживаемый формат');
  const state=createState(),out=state.data;
  const order=legacy.mode==='personal'?['personal','demo']:['demo','personal'];
  for(const name of order){
    const source=legacy.spaces[name];if(!source||!Array.isArray(source.habits))continue;
    const ids=new Map();
    for(const original of source.habits){
      const h=structuredClone(original);let id=h.id;
      if(out.habits.some(x=>x.id===id))id=`${name}-${id}`;
      ids.set(h.id,id);h.id=id;
      const dates=Object.keys(source.logs||{}).filter(date=>Number(source.logs[date]?.[original.id])>0).sort();
      h.startDate=[h.createdAt,...dates].filter(isDay).sort()[0];out.habits.push(h);
    }
    for(const [key,values]of Object.entries(source.logs||{})){
      if(!isDay(key))continue;out.logs[key] ||= {};
      for(const [id,value]of Object.entries(values))if(ids.has(id)&&Number.isFinite(value)&&value>0)out.logs[key][ids.get(id)]=value;
    }
    for(const [key,plan]of Object.entries(source.plans||{})){
      if(!isDay(key))continue;out.plans[key] ||= {daily:[],weekly:[]};
      for(const type of ['daily','weekly'])for(const goal of plan[type]||[])if(ids.has(goal.id))out.plans[key][type].push({id:ids.get(goal.id),target:goal.target});
    }
  }
  if(!isValidState(state))throw new Error('Не удалось проверить прежние данные');
  return state;
}
export function weekSummary(space,start,today=dayKey()) {
  start=weekStart(start);
  const days=Array.from({length:7},(_,i)=>{const date=offsetDay(start,i);return{date,future:date>today,...progressFor(space,date)};});
  const elapsed=days.filter(d=>!d.future);
  const completed=elapsed.reduce((n,d)=>n+d.completed,0),total=elapsed.reduce((n,d)=>n+d.total,0);
  return{start,end:offsetDay(start,6),days,active:elapsed.filter(d=>d.hasAction).length,completed,total,elapsed:elapsed.length};
}
export function cosmosWeeks(space,selected,today=dayKey()) {
  const starts=new Set([weekStart(today),weekStart(selected)]);
  for(const key of Object.keys(space.logs))if(key<=today&&progressFor(space,key).hasAction)starts.add(weekStart(key));
  return [...starts].sort().map(start=>weekSummary(space,start,today));
}
