'use strict';
const $ = id => document.getElementById(id);
const categories = [
  ['all','Все'],['travel','Перелёты'],['hotel','Гостиница'],['design','Design Week'],
  ['food','Рестораны'],['night','Бары и клубы'],['afterdark','Милан после полуночи'],
  ['shopping','Шопинг'],['useful','Полезное']
];
let guide = null, selected = 'all';
function el(tag, cls, content) {
  const x = document.createElement(tag);
  if (cls) x.className = cls;
  if (content !== undefined && content !== null) x.textContent = String(content);
  return x;
}
function decode64(s) {
  if(typeof s !== 'string' || !/^[A-Za-z0-9_-]+$/.test(s)) throw Error('format');
  return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
}
function safeLink(label,url) {
  try {
    const u = new URL(url);
    if(!['https:','http:','tel:','mailto:'].includes(u.protocol))return null;
    const a=el('a','action',label);a.href=u.href;
    if(u.protocol==='https:'||u.protocol==='http:'){a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';}
    return a;
  }catch{return null;}
}
function placeCard(p) {
  const article=el('article','place');
  const top=el('div','place-top');
  top.append(el('span','tag',categories.find(c=>c[0]===p.category)?.[1]||'Место'));
  if(p.status)top.append(el('span','status',p.status));
  article.append(top,el('h3','',p.title));
  if(p.description)article.append(el('p','description',p.description));
  const rows=[['Дата',p.date],['Время',p.hours],['Цена',p.price],['Адрес',p.address],['Контакт',p.contact]];
  const details=el('dl','details');
  rows.filter(([,v])=>v).forEach(([k,v])=>{const d=el('div','detail');d.append(el('dt','',k),el('dd','',v));details.append(d);});
  if(details.children.length)article.append(details);
  if(p.note)article.append(el('p','note',p.note));
  const actions=el('div','actions');
  for(const link of Array.isArray(p.links)?p.links:[]) {const a=safeLink(link.label,link.url);if(a)actions.append(a);}
  if(p.address){const a=safeLink('На карте','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.address));if(a)actions.append(a);}
  if(actions.children.length)article.append(actions);
  return article;
}
function render() {
  const q=$('search').value.trim().toLocaleLowerCase('ru');
  const filtered=guide.places.filter(p=>(selected==='all'||p.category===selected)&&(!q||[p.title,p.description,p.address,p.note,p.status,p.price,p.date,p.hours,p.contact].join(' ').toLocaleLowerCase('ru').includes(q)));
  $('results-label').textContent='Найдено: '+filtered.length;
  $('cards').replaceChildren(...filtered.map(placeCard));
  if(!filtered.length)$('cards').append(el('p','empty','В этом разделе пока ничего нет или поиск не дал результатов.'));
  for(const b of $('categories').children)b.setAttribute('aria-pressed',String(b.dataset.category===selected));
}
function show(data) {
  if(!data || !Array.isArray(data.places)||!data.trip||data.places.some(p=>!p||typeof p.title!=='string'))throw Error('data');
  guide=data;
  $('trip-title').textContent=data.trip.title||'Milano';
  $('trip-dates').textContent=data.trip.dates||'';
  $('trip-subtitle').textContent=data.trip.subtitle||'';
  $('updated').textContent=data.updated?'Обновлено: '+data.updated:'';
  $('categories').replaceChildren(...categories.map(([id,label])=>{
    const b=el('button','tab',label);b.type='button';b.dataset.category=id;
    b.addEventListener('click',()=>{selected=id;render();});return b;
  }));
  $('gate').hidden=true;$('guide').hidden=false;$('lock').hidden=false;$('key').value='';
  render();
}
async function unlock(raw) {
  const button=$('unlock-form').querySelector('button');
  if(button.disabled)return;
  button.disabled=true;$('gate-message').textContent='Открываем путеводитель…';
  try {
    const keyText=raw.trim();
    const keyBytes=decode64(keyText);
    if(keyBytes.length!==32 || keyText.length!==43)throw Error('key');
    const res=await fetch('content.enc.json',{cache:'no-store',credentials:'omit'});
    if(!res.ok)throw Error('file');
    const envelope=await res.json();
    if(envelope.version!==1||envelope.alg!=='AES-256-GCM')throw Error('version');
    const nonce=decode64(envelope.iv);
    if(nonce.length!==12)throw Error('iv');
    const key=await crypto.subtle.importKey('raw',keyBytes,{name:'AES-GCM'},false,['decrypt']);
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce,tagLength:128},key,decode64(envelope.data));
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(clear));
    history.replaceState(null,'',location.pathname+location.search+'#key='+keyText);
    show(data);
    $('gate-message').textContent='';
  } catch(e) {
    $('gate-message').textContent=e.message==='file'?'Путеводитель ещё не опубликован.':'Не удалось открыть: проверь ключ и попробуй снова.';
  } finally {button.disabled=false;}
}
$('unlock-form').addEventListener('submit',e=>{e.preventDefault();unlock($('key').value);});
$('search').addEventListener('input',()=>{if(guide)render();});
$('lock').addEventListener('click',()=>{history.replaceState(null,'',location.pathname+location.search);location.reload();});
$('home').addEventListener('click',e=>{if(guide){e.preventDefault();selected='all';$('search').value='';render();window.scrollTo({top:0,behavior:'smooth'});}});
const initialKey=new URLSearchParams(location.hash.slice(1)).get('key');
if(initialKey)unlock(initialKey);
window.addEventListener('hashchange',()=>{
  const nextKey=new URLSearchParams(location.hash.slice(1)).get('key');
  if(guide){location.reload();return;}
  if(nextKey)unlock(nextKey);
});
