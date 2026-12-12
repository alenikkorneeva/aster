import {STORAGE_KEY,LEGACY_KEY,COLORS,SYMBOLS,dayKey,parseDay,offsetDay,weekStart,isDay,monthStart,shiftMonth,monthDays,starterHabits,activeHabits,getPlan,valueFor,targetFor,progressFor,recordValue,weeklyDone,archiveHabit,createState,isValidState,migrateLegacy,weekSummary,cosmosWeeks} from './model.mjs?v=3';
import {icon} from './icons.mjs';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2});
const shortDate=k=>parseDay(k).toLocaleDateString('ru-RU',{day:'numeric',month:'short'}).replace('.','');
const fullDate=k=>parseDay(k).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
const monthLabel=k=>parseDay(k).toLocaleDateString('ru-RU',{month:'long',year:'numeric'});
const range=(a,b)=>`${shortDate(a)} — ${shortDate(b)} ${parseDay(b).getFullYear()}`;
const daysOfWeek=['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'];
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
let storageFailed=false,migrated=false,loaded=null;
try{
  const saved=localStorage.getItem(STORAGE_KEY);
  if(saved){const parsed=JSON.parse(saved);if(!isValidState(parsed))throw new Error('Формат данных');loaded=parsed;}
  else{const previous=localStorage.getItem(LEGACY_KEY);if(previous){loaded=migrateLegacy(JSON.parse(previous));migrated=true;}}
}catch(error){storageFailed=true;console.warn('Хранилище не удалось прочитать; исходные данные оставлены.',error);}
let state=loaded||createState(),today=dayKey(),selected=today,shownWeek=weekStart(today),mainMonth=monthStart(today),statsMonth=monthStart(today),statsDay=today,selectedWeek=weekStart(today),currentView='today';
let editingId=null,entryContext=null,undoAction=null,scene=null,sceneLoading=false,habitSaving=false,entrySaving=false;
const habitModal=new bootstrap.Modal($('habit-modal')),entryModal=new bootstrap.Modal($('entry-modal')),archiveModal=new bootstrap.Modal($('archive-modal'));
const toast=new bootstrap.Toast($('notification'),{delay:5000});
const data=()=>state.data;
function notify(text,undo=null){$('toast-text').textContent=text;undoAction=undo;$('toast-undo').hidden=!undo;toast.show();}
function save(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));storageFailed=false;$('save-status').textContent='Сохранено в этом браузере';}catch{storageFailed=true;$('save-status').textContent='Пока не удалось сохранить';}$('storage-warning').hidden=!storageFailed;}
function dateName(key){return `${key===today?'Сегодня':key===offsetDay(today,-1)?'Вчера':parseDay(key).toLocaleDateString('ru-RU',{weekday:'long'})}, ${fullDate(key)}`;}
function setView(view){currentView=view;location.hash=view;render();window.scrollTo({top:0,left:0,behavior:'auto'});if(view==='cosmos')ensureScene();}
function selectDay(key,syncMonth=true){if(!isDay(key))return;selected=key;shownWeek=weekStart(key);if(syncMonth)mainMonth=monthStart(key);render();}
function render(){
  $('shell').dataset.view=currentView;
  for(const view of ['today','history','cosmos'])$('view-'+view).hidden=view!==currentView;
  document.querySelectorAll('.nav-item').forEach(b=>{const on=b.dataset.view===currentView;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const titles={today:'Твой маленький космос',history:'Прогресс по дням',cosmos:'Космос по неделям'};
  $('page-title').innerHTML=`${titles[currentView]}<span class="heading-star">✦</span>`;
  $('page-description').textContent={today:'Отмечай привычки за сегодня или любой прошедший день.',history:'Итоги месяца и подробности каждого дня.',cosmos:'Сравнивай недели и наблюдай, как растёт твой космос.'}[currentView];
  $('date-caption').textContent=parseDay(today).toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'});
  $('real-today').textContent=`Сегодня, ${shortDate(today)}`;$('storage-warning').hidden=!storageFailed;
  renderArchive();
  if(currentView==='today')renderHabits();else if(currentView==='history')renderDaily();else renderWeekly();
}
function renderHabits(){
  $('selected-day-label').textContent=dateName(selected);$('selected-date').value=selected;$('back-today').disabled=selected===today;
  $('future-note').hidden=selected<=today;
  $('week-days').innerHTML=Array.from({length:7},(_,i)=>{const key=offsetDay(shownWeek,i);return `<button type="button" class="day-button ${key===selected?'selected':''} ${key===today?'is-today':''} ${key>today?'future':''}" data-day="${key}" aria-label="Выбрать день: ${esc(fullDate(key))}" aria-pressed="${key===selected}"><span>${daysOfWeek[i]}</span><strong>${parseDay(key).getDate()}</strong>${key===today?'<small>сегодня</small>':''}</button>`;}).join('');
  const p=progressFor(data(),selected),percent=Math.round(p.dailyRatio*100);
  $('selected-summary').innerHTML=selected>today?'<span>Запись за будущую дату недоступна.</span>':`<div><strong>${p.completed} из ${p.total}</strong><span>ежедневных целей выполнено</span></div><div class="compact-progress"><span style="width:${percent}%"></span></div><span class="summary-star ${p.hasAction?'earned':''}">${p.hasAction?'✦ День со звездой':'✧ Пока нет записей'}</span>`;
  $('main-month-label').textContent=monthLabel(mainMonth);
  const habits=activeHabits(data(),selected);$('habit-grid').innerHTML=habits.map(renderHabit).join('');$('empty-state').hidden=habits.length>0;
}
function renderHabit(h){
  const value=valueFor(data(),selected,h.id),target=targetFor(data(),selected,h),done=value>=target,future=selected>today,boolean=h.type==='boolean';
  const dates=monthDays(mainMonth),padding=(parseDay(dates[0]).getDay()+6)%7;
  let cells='<span class="calendar-gap"></span>'.repeat(padding);
  cells+=dates.map(key=>{
    const val=valueFor(data(),key,h.id),goal=targetFor(data(),key,h),ratio=boolean?(val>0?1:0):Math.min(1,val/goal),isFuture=key>today;
    const description=boolean?(val>0?'выполнено':'нет отметки'):`${fmt(val)} из ${fmt(goal)} ${h.unit}`;
    return `<button type="button" class="habit-day ${val>0?'recorded':''} ${key===selected?'selected':''} ${key===today?'today':''} ${boolean?'binary':''}" data-cell-habit="${esc(h.id)}" data-cell-date="${key}" style="--intensity:${ratio}" ${isFuture?'disabled':''} title="${esc(fullDate(key)+': '+(isFuture?'будущий день':description))}" aria-label="${esc(`${h.title}, ${fullDate(key)}: ${description}`)}" aria-pressed="${val>0}"><span>${parseDay(key).getDate()}</span>${boolean&&val>0?icon('check'):''}</button>`;
  }).join('');
  const subtitle=h.schedule==='weekly'?`${weeklyDone(data(),selected,h)} из ${h.weeklyTarget} выполнений за неделю`:'Ежедневная привычка';
  return `<article class="habit-card" style="--habit:${h.color}" data-habit-card="${esc(h.id)}"><header><span class="habit-symbol">${icon(h.icon)}</span><div class="habit-title-wrap"><h3>${esc(h.title)}</h3><p>${subtitle}</p></div><button type="button" class="icon-button" data-edit="${esc(h.id)}" aria-label="Настроить: ${esc(h.title)}">${icon('more')}</button></header><div class="record-context">${esc(shortDate(selected))}${selected===today?' · сегодня':''}</div><div class="habit-value"><strong>${boolean?(done?'Выполнено':'Нет отметки'):fmt(value)}</strong>${!boolean?`<small>/ ${fmt(target)} ${esc(h.unit)}</small>`:''}</div><div class="weekday-labels" aria-hidden="true">${daysOfWeek.map(d=>`<span>${d}</span>`).join('')}</div><div class="habit-calendar" aria-label="${esc(monthLabel(mainMonth))}">${cells}</div><div class="entry-for-date">Запись за ${esc(shortDate(selected))}</div><div class="habit-actions">${boolean?`<button type="button" class="habit-action ${done?'done':''}" data-toggle="${esc(h.id)}" data-date="${selected}" ${future?'disabled':''}>${icon(done?'check':'plus')}${done?'Отменить отметку':'Отметить'}</button>`:`<button type="button" class="habit-action" data-entry="${esc(h.id)}" data-date="${selected}" ${future?'disabled':''}>${icon('plus')}Записать</button><button type="button" class="habit-action complete-action" data-complete="${esc(h.id)}" data-date="${selected}" ${future||done?'disabled':''}>${icon('check')}${done?'Цель выполнена':'Выполнить цель'}</button>`}</div></article>`;
}
function monthStats(){
  const keys=monthDays(statsMonth).filter(k=>k<=today),all=keys.map(k=>progressFor(data(),k)),planned=all.filter(p=>p.total>0);
  return{active:all.filter(p=>p.hasAction).length,completed:all.reduce((n,p)=>n+p.completed,0),average:planned.length?Math.round(planned.reduce((n,p)=>n+p.dailyRatio,0)/planned.length*100):0};
}
function renderDaily(){
  $('stats-month').value=statsMonth.slice(0,7);const m=monthStats();
  $('month-summary').innerHTML=[['Дней с записями',m.active,'Любое полезное действие'],['Ежедневных целей выполнено',m.completed,'Сумма за выбранный месяц'],['Средний прогресс',m.average+'%','По прошедшим дням с планом']].map(([label,value,note])=>`<div class="glass stat-card"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`).join('');
  const dates=monthDays(statsMonth),padding=(parseDay(dates[0]).getDay()+6)%7;
  $('stats-calendar').innerHTML='<span class="calendar-gap"></span>'.repeat(padding)+dates.map(key=>{const p=progressFor(data(),key);return `<button type="button" class="stats-day ${key===statsDay?'selected':''} ${key===today?'today':''} ${key>today?'future':''}" data-stat-day="${key}" aria-label="Итоги за ${esc(fullDate(key))}" aria-pressed="${key===statsDay}"><span>${parseDay(key).getDate()}</span><span class="day-star ${p.hasAction?'earned':''}" style="--power:${p.starIntensity}">${p.hasAction?'✦':'·'}</span><small>${key>today?'позже':p.actions?`${p.actions} с записью`:'нет записей'}</small></button>`;}).join('');
  renderDayDetail();
}
function renderDayDetail(){
  const p=progressFor(data(),statsDay),plan=getPlan(data(),statsDay),ids=new Set([...plan.daily,...plan.weekly].map(h=>h.id));Object.keys(data().logs[statsDay]||{}).forEach(id=>ids.add(id));
  const rows=data().habits.filter(h=>ids.has(h.id));
  $('day-detail').innerHTML=`<span class="eyebrow">ВЫБРАННЫЙ ДЕНЬ</span><h2>${esc(fullDate(statsDay))}</h2><div class="day-detail-reward"><span>${p.hasAction?'✦':'✧'}</span><div><strong>${p.hasAction?'Есть звезда за этот день':'Пока нет записей'}</strong><p>${p.hasAction?`${p.completed} из ${p.total} ежедневных целей выполнено`:'Для звезды достаточно любого полезного действия.'}</p></div></div><div class="day-records">${rows.length?rows.map(h=>{const val=valueFor(data(),statsDay,h.id),target=targetFor(data(),statsDay,h);return `<div class="day-record"><span class="row-symbol" style="color:${h.color}">${icon(h.icon)}</span><span>${esc(h.title)}</span><strong>${h.type==='boolean'?(val>0?'Готово':'—'):`${fmt(val)} / ${fmt(target)} ${esc(h.unit)}`}</strong></div>`;}).join(''):'<p class="no-records">За этот день ещё нет плана или записей. Их можно добавить на экране привычек.</p>'}</div><button type="button" class="btn btn-primary day-open" data-open-day="${statsDay}">${icon('grid')}${statsDay>today?'Посмотреть этот день':'Записать или изменить'} ${icon('arrow-right')}</button>`;
}
function renderWeekly(){
  const options=new Set(cosmosWeeks(data(),selectedWeek,today).map(w=>w.start));for(let i=0;i<16;i++)options.add(offsetDay(weekStart(today),-7*i));options.add(selectedWeek);
  $('cosmos-week').innerHTML=[...options].sort().reverse().map(start=>`<option value="${start}" ${start===selectedWeek?'selected':''}>${range(start,offsetDay(start,6))}</option>`).join('');
  $('cosmos-next-week').disabled=selectedWeek>=weekStart(today);
  const week=weekSummary(data(),selectedWeek,today),weeks=cosmosWeeks(data(),selectedWeek,today);
  $('cosmos-count').textContent=`${weeks.filter(w=>w.active>0).length} недель с записями`;
  $('cosmos-range').textContent=range(week.start,week.end);$('cosmos-stars').textContent=`${week.active} из 7 дней со звездой`;
  $('weekly-detail').innerHTML=`<span class="eyebrow">ВЫБРАННАЯ НЕДЕЛЯ</span><h2>${range(week.start,week.end)}</h2><div class="week-stat"><strong>${week.active}<small> / 7</small></strong><span>дней с полезными действиями</span></div><div class="week-stat secondary"><strong>${week.completed}<small> / ${week.total}</small></strong><span>ежедневных целей за прошедшие дни</span></div><h3>Дни этой недели</h3><div class="week-day-results">${week.days.map((d,i)=>`<button type="button" data-week-day="${d.date}" class="week-result ${d.hasAction?'earned':''} ${d.future?'future':''}" aria-label="Итоги за ${esc(fullDate(d.date))}"><span>${daysOfWeek[i]}</span><strong>${parseDay(d.date).getDate()}</strong><span>${d.hasAction?'✦':d.future?'·':'—'}</span></button>`).join('')}</div><p class="table-note">Нажми на день, чтобы открыть подробные записи на экране «По дням». Пропуски не отнимают звёзды.</p>`;
  const relevant=data().habits.filter(h=>!h.archivedAt&&(h.startDate||h.createdAt)<=week.end||week.days.some(d=>valueFor(data(),d.date,h.id)>0));
  $('weekly-habits').innerHTML=relevant.length?relevant.map(h=>{
    let sum=0,done=0,goals=0;for(const d of week.days){if(d.future)continue;const val=valueFor(data(),d.date,h.id);sum+=val;const plan=getPlan(data(),d.date);if([...plan.daily,...plan.weekly].some(g=>g.id===h.id)){goals++;if(val>=targetFor(data(),d.date,h))done++;}}
    return `<tr><td><span style="color:${h.color}">${icon(h.icon)}</span>${esc(h.title)}</td><td>${h.type==='boolean'?`${done} раз`:fmt(sum)+' '+esc(h.unit)}</td><td>${done} из ${h.schedule==='weekly'?h.weeklyTarget:goals}${h.schedule==='weekly'?' за неделю':''}</td></tr>`;
  }).join(''):'<tr><td colspan="3">За эту неделю пока нет привычек или записей.</td></tr>';
  scene?.update(weeks,selectedWeek);
}
function renderArchive(){const archived=data().habits.filter(h=>h.archivedAt);$('show-archive').hidden=!archived.length;$('show-archive').textContent=`Архив привычек · ${archived.length}`;$('archive-list').innerHTML=archived.map(h=>`<div class="archive-row"><span style="color:${h.color}">${icon(h.icon)}</span><strong>${esc(h.title)}</strong><button type="button" class="text-button" data-restore="${esc(h.id)}">Вернуть</button></div>`).join('');}
function write(id,key,value){
  if(!isDay(key)||key>today){notify('Записи доступны только за сегодня и прошлые дни.');return false;}
  const h=data().habits.find(h=>h.id===id);if(!h)return false;
  recordValue(data(),key,h,value);save();render();return true;
}
function toggleCheck(id,key){const h=data().habits.find(h=>h.id===id);if(!h||key>today)return;selected=key;shownWeek=weekStart(key);const value=valueFor(data(),key,id)>0?0:targetFor(data(),key,h);if(write(id,key,value))notify(`${h.title}: ${value>0?'отмечено':'отметка снята'} за ${shortDate(key)}.`);}
function openEntry(id,key){if(key>today)return;entrySaving=false;$('entry-form').querySelector('[type=submit]').disabled=false;entryContext={id,date:key};selected=key;shownWeek=weekStart(key);render();$('entry-date').max=today;$('entry-date').value=key;$('entry-error').hidden=true;fillEntry();entryModal.show();}
function fillEntry(){const h=data().habits.find(h=>h.id===entryContext.id),key=$('entry-date').value;if(!h||!isDay(key))return;entryContext.date=key;const value=valueFor(data(),key,h.id),target=targetFor(data(),key,h);$('entry-title').textContent=h.title;$('entry-value').value=value;$('entry-value-label').textContent=`Всего за этот день${h.unit?' ('+h.unit+')':''}`;$('entry-current').textContent=`${fullDate(key)} · сейчас записано: ${fmt(value)} ${h.unit}`;$('entry-goal').textContent=`Выполнить цель: ${fmt(target)} ${h.unit}`;}
function saveEntry(value){if(entrySaving||!$('entry-modal').classList.contains('show'))return;const key=$('entry-date').value;if(!isDay(key)||key>today||!Number.isFinite(value)||value<0||value>1000000){$('entry-error').textContent='Проверь дату и количество: от 0 до 1 000 000.';$('entry-error').hidden=false;return;}entrySaving=true;$('entry-form').querySelector('[type=submit]').disabled=true;const h=data().habits.find(h=>h.id===entryContext.id);selected=key;shownWeek=weekStart(key);mainMonth=monthStart(key);if(write(h.id,key,value)){entryModal.hide();notify(`${shortDate(key)}: ${h.title} — ${value?fmt(value)+' '+h.unit:'запись очищена'}.`);}}
function openHabit(id=null){
  editingId=id;habitSaving=false;$('save-habit').disabled=false;const h=id?data().habits.find(h=>h.id===id):null;
  $('habit-modal-title').textContent=h?'Настройки привычки':'Новая привычка';$('habit-name').value=h?.title||'';$('habit-type').value=h?.type||'boolean';$('habit-target').value=h?.target||1;$('habit-unit').value=h?.unit||'стак.';$('habit-schedule').value=h?.schedule||'daily';$('habit-weekly').value=h?.weeklyTarget||3;
  $('habit-start').max=today;$('habit-start').value=h?.startDate||h?.createdAt||(currentView==='today'&&selected<=today?selected:today);$('habit-start-field').hidden=!!h;$('habit-start').required=!h;
  const color=h?.color||COLORS[0],symbol=h?.icon||'sparkles';
  $('color-options').innerHTML=COLORS.map((c,i)=>`<label class="color-choice" style="--color:${c}"><input type="radio" name="color" value="${c}" aria-label="${['Лаванда','Голубой','Мята','Розовый','Персиковый','Серебристый'][i]}" ${c===color?'checked':''}><span></span></label>`).join('');
  $('icon-options').innerHTML=SYMBOLS.map((s,i)=>`<label class="icon-choice"><input type="radio" name="symbol" value="${s}" aria-label="${['Вода','Книга','Луна','Тренировка','Лист','Солнце','Сердце','Звёзды'][i]}" ${s===symbol?'checked':''}><span>${icon(s)}</span></label>`).join('');
  $('save-habit').textContent=h?'Сохранить':'Создать привычку';$('archive-habit').hidden=!h;$('edit-note').hidden=!h;$('form-error').hidden=true;updateTypeFields();habitModal.show();
}
function updateTypeFields(){const type=$('habit-type').value;$('target-field').hidden=type==='boolean';$('unit-field').hidden=type!=='quantity';$('weekly-field').hidden=$('habit-schedule').value!=='weekly';}
function submitHabit(event){
  event.preventDefault();if(habitSaving||!$('habit-modal').classList.contains('show'))return;const title=$('habit-name').value.trim(),type=$('habit-type').value,target=type==='boolean'?1:Number($('habit-target').value),schedule=$('habit-schedule').value,weeklyTarget=Number($('habit-weekly').value),unit=type==='boolean'?'':type==='minutes'?'мин':$('habit-unit').value.trim(),color=document.querySelector('input[name=color]:checked')?.value,symbol=document.querySelector('input[name=symbol]:checked')?.value,start=$('habit-start').value;
  const error=!title?'Напиши название привычки.':!Number.isFinite(target)||target<=0||target>100000?'Цель должна быть больше нуля и не больше 100 000.':type!=='boolean'&&!unit?'Укажи единицу измерения.':schedule==='weekly'&&(!Number.isInteger(weeklyTarget)||weeklyTarget<1||weeklyTarget>7)?'Выбери от 1 до 7 выполнений в неделю.':!COLORS.includes(color)||!SYMBOLS.includes(symbol)?'Выбери цвет и символ.':!editingId&&(!isDay(start)||start>today)?'Дата начала должна быть сегодняшней или прошедшей.':null;
  if(error){$('form-error').textContent=error;$('form-error').hidden=false;return;}
  habitSaving=true;$('save-habit').disabled=true;
  const old=editingId?data().habits.find(h=>h.id===editingId):null,h=old||{id:crypto.randomUUID(),createdAt:today,startDate:start,archivedAt:null};
  Object.assign(h,{title,type,target,schedule,weeklyTarget,unit,color,icon:symbol,step:type==='minutes'?5:1});
  if(!old){data().habits.push(h);if(data().plans[selected]&&selected>=start)data().plans[selected][schedule==='weekly'?'weekly':'daily'].push({id:h.id,target:h.target});}
  save();habitModal.hide();render();notify(old?'Настройки сохранены. Записи прошлых дней остались без изменений.':'Привычка создана. Можно сразу записать результат за выбранную дату.');
}
async function ensureScene(){
  if(scene||sceneLoading)return;sceneLoading=true;
  try{const {createScene}=await import('./weekly-scene.js');scene=await createScene($('constellation-canvas'));if(matchMedia('(prefers-reduced-motion: reduce)').matches){$('auto-rotate').setAttribute('aria-pressed','false');$('auto-rotate').innerHTML=icon('play')+'<span>Автовращение</span>';}}
  catch(error){console.warn('3D недоступно, показана схема недель.',error);const {createFallback}=await import('./weekly-scene-fallback.js');scene=createFallback($('constellation-canvas'));$('auto-rotate').disabled=true;$('interact-scene').disabled=true;$('scene-hint').textContent='3D недоступно в этом браузере. Показана плоская схема тех же недель.';}
  sceneLoading=false;renderWeekly();
}
document.addEventListener('click',event=>{
  const b=event.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.view){setView(b.dataset.view);return;}
  if(b.dataset.day){selectDay(b.dataset.day);return;}
  if(b.dataset.cellHabit){const h=data().habits.find(h=>h.id===b.dataset.cellHabit),key=b.dataset.cellDate;if(h?.type==='boolean')toggleCheck(h.id,key);else if(h)openEntry(h.id,key);return;}
  if(b.dataset.toggle){toggleCheck(b.dataset.toggle,b.dataset.date);return;}
  if(b.dataset.entry){openEntry(b.dataset.entry,b.dataset.date);return;}
  if(b.dataset.complete){const h=data().habits.find(h=>h.id===b.dataset.complete);if(h&&write(h.id,b.dataset.date,targetFor(data(),b.dataset.date,h)))notify(`Цель выполнена за ${shortDate(b.dataset.date)}.`);return;}
  if(b.dataset.edit){openHabit(b.dataset.edit);return;}
  if(b.dataset.statDay){statsDay=b.dataset.statDay;renderDaily();return;}
  if(b.dataset.openDay){selected=b.dataset.openDay;shownWeek=weekStart(selected);mainMonth=monthStart(selected);setView('today');return;}
  if(b.dataset.weekDay){statsDay=b.dataset.weekDay;statsMonth=monthStart(statsDay);setView('history');return;}
  if(b.dataset.restore){const h=data().habits.find(h=>h.id===b.dataset.restore);if(h){h.archivedAt=null;save();render();archiveModal.hide();notify('Привычка возвращена из архива.');}}
});
$('add-habit').addEventListener('click',()=>openHabit());$('empty-add').addEventListener('click',()=>openHabit());
$('add-starters').addEventListener('click',()=>{if(data().habits.some(h=>!h.archivedAt))return;const start=selected<=today?selected:today;data().habits.push(...starterHabits(today).map(h=>({...h,id:crypto.randomUUID(),startDate:start})));save();render();notify('Четыре привычки добавлены. Все отметки пока пустые.');});
$('selected-date').addEventListener('change',e=>selectDay(e.target.value));
$('selected-date').addEventListener('input',e=>{if(isDay(e.target.value))selectDay(e.target.value);});
$('prev-week').addEventListener('click',()=>selectDay(offsetDay(selected,-7)));$('next-week').addEventListener('click',()=>selectDay(offsetDay(selected,7)));
$('back-today').addEventListener('click',()=>selectDay(today));$('global-today').addEventListener('click',()=>{selected=today;shownWeek=weekStart(today);mainMonth=monthStart(today);setView('today');});
$('main-prev-month').addEventListener('click',()=>{mainMonth=shiftMonth(mainMonth,-1);renderHabits();});$('main-next-month').addEventListener('click',()=>{mainMonth=shiftMonth(mainMonth,1);renderHabits();});
function changeStatsMonth(month){statsMonth=month;statsDay=statsDay.slice(0,7)===month.slice(0,7)?statsDay:month;renderDaily();}
$('stats-prev-month').addEventListener('click',()=>changeStatsMonth(shiftMonth(statsMonth,-1)));$('stats-next-month').addEventListener('click',()=>changeStatsMonth(shiftMonth(statsMonth,1)));$('stats-month').addEventListener('change',e=>{if(isDay(e.target.value+'-01'))changeStatsMonth(e.target.value+'-01');});
$('cosmos-week').addEventListener('change',e=>{selectedWeek=e.target.value;renderWeekly();});$('cosmos-prev-week').addEventListener('click',()=>{selectedWeek=offsetDay(selectedWeek,-7);renderWeekly();});$('cosmos-next-week').addEventListener('click',()=>{selectedWeek=offsetDay(selectedWeek,7);renderWeekly();});
$('entry-date').addEventListener('change',()=>fillEntry());$('entry-form').addEventListener('submit',event=>{event.preventDefault();saveEntry(Number($('entry-value').value));});
$('entry-goal').addEventListener('click',()=>{const h=data().habits.find(h=>h.id===entryContext.id);$('entry-value').value=targetFor(data(),$('entry-date').value,h);$('entry-value').focus();});$('entry-clear').addEventListener('click',()=>saveEntry(0));
$('entry-modal').addEventListener('shown.bs.modal',()=>{$('entry-value').focus();$('entry-value').select();});
$('habit-form').addEventListener('submit',submitHabit);$('habit-modal').addEventListener('shown.bs.modal',()=>$('habit-name').focus());
$('habit-type').addEventListener('change',()=>{const t=$('habit-type').value;if(t==='minutes')$('habit-target').value=15;else if(t==='quantity'){$('habit-target').value=8;$('habit-unit').value='стак.';}updateTypeFields();});$('habit-schedule').addEventListener('change',updateTypeFields);
$('show-archive').addEventListener('click',()=>archiveModal.show());
$('archive-habit').addEventListener('click',()=>{const h=data().habits.find(h=>h.id===editingId);if(!h)return;const undo=archiveHabit(data(),h,today);save();habitModal.hide();render();notify('Привычка в архиве. Прошлые записи сохранены.',()=>{undo();save();render();});});
$('toast-undo').addEventListener('click',()=>{undoAction?.();undoAction=null;toast.hide();});
$('interact-scene').addEventListener('click',()=>{if(!scene)return;const enabled=$('interact-scene').getAttribute('aria-pressed')!=='true';$('interact-scene').setAttribute('aria-pressed',String(enabled));$('interact-scene').innerHTML=icon('move')+`<span>${enabled?'Завершить вращение':'Вращать'}</span>`;$('scene-wrap').classList.toggle('interacting',enabled);scene.setInteraction(enabled);});
$('auto-rotate').addEventListener('click',()=>{if(!scene)return;const on=scene.toggleRotation();$('auto-rotate').setAttribute('aria-pressed',String(on));$('auto-rotate').innerHTML=icon(on?'pause':'play')+`<span>${on?'Пауза':'Автовращение'}</span>`;});$('reset-camera').addEventListener('click',()=>scene?.reset());
window.addEventListener('hashchange',()=>{const view=location.hash.slice(1);if(['today','history','cosmos'].includes(view)&&view!==currentView){currentView=view;render();window.scrollTo({top:0,left:0,behavior:'auto'});if(view==='cosmos')ensureScene();}});
window.addEventListener('storage',event=>{if(event.key!==STORAGE_KEY)return;try{const updated=JSON.parse(event.newValue);if(isValidState(updated)){state=updated;render();}}catch{/* текущая вкладка сохраняет свои данные */}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;const now=dayKey();if(now!==today){const keep=selected===today;today=now;if(keep){selected=today;shownWeek=weekStart(today);mainMonth=monthStart(today);}render();}});
const requested=location.hash.slice(1);if(['today','history','cosmos'].includes(requested))currentView=requested;
render();if(!storageFailed&&(!loaded||migrated))save();if(migrated)notify('Обновлено: прежние привычки и записи сохранены, включая ранние примеры.');if(currentView==='cosmos')ensureScene();
