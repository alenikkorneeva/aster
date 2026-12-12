import {SESSION_KEY,readSession,signIn,signOut} from './auth-model.mjs';
const screen=document.getElementById('login-screen'),form=document.getElementById('login-form');
const error=document.getElementById('login-error'),submit=document.getElementById('login-submit');
let busy=false;
function message(text){error.textContent=text;error.hidden=false;}
async function openTracker(){
 try{
  screen.hidden=true;document.documentElement.dataset.auth='ready';
  await import('./app.js?v=5');
  document.getElementById('main').focus();
 }catch(e){screen.hidden=false;document.documentElement.dataset.auth='pending';message('Не удалось открыть трекер. Обнови страницу и попробуй снова.');console.error(e);}
}
form.addEventListener('submit',async event=>{
 event.preventDefault();if(busy)return;busy=true;submit.disabled=true;submit.textContent='Проверяем…';error.hidden=true;
 try{
  await new Promise(resolve=>setTimeout(resolve,350));
  signIn(localStorage,document.getElementById('login-email').value,document.getElementById('login-code').value);
  await openTracker();
 }catch(e){message(e.message);}
 finally{busy=false;submit.disabled=false;submit.textContent='Войти';}
});
document.getElementById('logout-button').addEventListener('click',()=>{
 try{signOut(localStorage);location.reload();}catch{window.alert('Не удалось выйти. Проверь доступ к хранилищу браузера.');}
});
window.addEventListener('storage',event=>{if(event.key===SESSION_KEY)location.reload();});
try{if(readSession(localStorage))await openTracker();}catch{message('Хранилище браузера недоступно. Разреши сохранение данных сайта и повтори вход.');}
