export const SESSION_KEY='aster.session.v1';
export function readSession(storage){
 const raw=storage.getItem(SESSION_KEY);if(!raw)return null;
 try{const s=JSON.parse(raw);return s.version===1&&s.userId==='local-owner'&&s.mode==='mock'&&s.email==='demo@aster.test'?s:null;}catch{return null;}
}
export function signIn(storage,email,code){
 if(String(email).trim().toLowerCase()!=='demo@aster.test'||String(code).trim()!=='000000')throw new Error('Неверный email или код. Используй учебные данные под формой.');
 const session={version:1,userId:'local-owner',email:'demo@aster.test',mode:'mock'};
 try{storage.setItem(SESSION_KEY,JSON.stringify(session));}catch{throw new Error('Не удалось сохранить вход. Разреши сохранение данных сайта и попробуй снова.');}
 return session;
}
export function signOut(storage){storage.removeItem(SESSION_KEY);}
