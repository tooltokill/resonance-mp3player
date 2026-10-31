'use strict';
const $=s=>document.querySelector(s),audio=$('#audio');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const fmt=s=>{s=Math.max(0,s|0);return(s/60|0)+':'+String(s%60).padStart(2,'0')};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pl=n=>n%10===1&&n%100!==11?'трек':n%10>1&&n%10<5&&(n%100<10||n%100>=20)?'трека':'треков';
const ICON={
  play:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  pause:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'};

// Хранилище: файлы в IndexedDB, список и каталоги в localStorage
const dbp=new Promise((ok,no)=>{const r=indexedDB.open('resonance',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const idb=(mode,fn)=>dbp.then(db=>new Promise((ok,no)=>{const t=db.transaction('f',mode),q=fn(t.objectStore('f'));t.oncomplete=()=>ok(q.result);t.onerror=()=>no(t.error)}));
const M={tracks:[],cats:[],vol:.8,shuffle:false,repeat:false};
try{Object.assign(M,JSON.parse(localStorage.getItem('res.meta')||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem('res.meta',JSON.stringify(M))}catch(e){}};
const S={cat:'all',q:'',cur:null,url:null,queue:[],drag:false};
const byId=()=>new Map(M.tracks.map(t=>[t.id,t]));
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),3200)};

// Отрисовка
function visible(){
  const map=byId(),c=M.cats.find(x=>x.id===S.cat),q=S.q.trim().toLowerCase();
  return(c?c.ids:M.tracks.map(t=>t.id)).map(id=>map.get(id)).filter(t=>t&&(!q||(t.title+' '+t.artist).toLowerCase().includes(q)));
}
function renderCats(){
  const all=[{id:'all',name:'Все треки',n:M.tracks.length},...M.cats.map(c=>({id:c.id,name:c.name,n:c.ids.length}))];
  $('#cats').innerHTML=all.map(c=>`<button class="cat${S.cat===c.id?' on':''}" data-id="${c.id}"><span>${esc(c.name)}</span><b>${c.n}</b></button>`).join('');
  const d=$('#delCat');d.hidden=S.cat==='all';d.textContent='Удалить каталог';delete d.dataset.arm;
}
function renderList(){
  const l=visible(),c=M.cats.find(x=>x.id===S.cat);
  $('#title').textContent=c?c.name:'Все треки';
  $('#sub').textContent=l.length+' '+pl(l.length);
  $('#list').innerHTML=l.length?l.map((t,i)=>`<div class="row${t.id===S.cur?' on':''}" data-id="${t.id}"><span class="ix">${i+1}</span><div class="tt"><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></div><span class="d">${fmt(t.dur)}</span><button class="mb" data-m="${t.id}" aria-label="Меню">⋮</button></div>`).join(''):`<div class="empty">${M.tracks.length?'Ничего не найдено':'Здесь пока пусто.<br>Нажмите «Добавить файлы» и выберите музыку.'}</div>`;
}
const renderAll=()=>{renderCats();renderList()};
function ui(){
  const t=byId().get(S.cur);
  $('#npT').textContent=t?t.title:'Ничего не играет';$('#npA').textContent=t?t.artist:'';
  $('#play').innerHTML=audio.paused?ICON.play:ICON.pause;
  document.title=t?t.title+' · Resonance':'Resonance';
}

// Воспроизведение
async function play(id){
  const t=byId().get(id),f=await idb('readonly',s=>s.get(id));
  if(!t||!f){toast('Файл не найден в хранилище');return}
  if(S.url)URL.revokeObjectURL(S.url);
  S.url=URL.createObjectURL(f);audio.src=S.url;S.cur=id;
  renderList();media(t);
  try{await audio.play()}catch(_){}
  ui();
}
function step(d){
  if(!S.queue.length)S.queue=visible().map(t=>t.id);
  const n=S.queue.length;if(!n)return;
  const i=S.queue.indexOf(S.cur);
  play(S.queue[M.shuffle&&d>0?Math.floor(Math.random()*n):(i+d+n)%n]);
}
function media(t){
  if(!('mediaSession' in navigator))return;
  navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist});
  for(const[a,f]of[['play',()=>audio.play()],['pause',()=>audio.pause()],['previoustrack',()=>step(-1)],['nexttrack',()=>step(1)]])try{navigator.mediaSession.setActionHandler(a,f)}catch(_){}
}
audio.onplay=audio.onpause=ui;
audio.onended=()=>M.repeat?(audio.currentTime=0,audio.play()):step(1);
audio.onerror=()=>{if(S.cur)toast('Не удалось воспроизвести этот файл')};
audio.ontimeupdate=()=>{
  $('#cur').textContent=fmt(audio.currentTime);$('#dur').textContent=fmt(audio.duration||0);
  if(!S.drag&&audio.duration)$('#seek').value=audio.currentTime/audio.duration*1000;
};
$('#play').onclick=()=>{
  if(S.cur){audio.paused?audio.play():audio.pause();return}
  const l=visible();if(l.length){S.queue=l.map(t=>t.id);play(S.queue[0])}
};
$('#next').onclick=()=>step(1);$('#prev').onclick=()=>audio.currentTime>3?audio.currentTime=0:step(-1);
const tog=(id,k)=>{const b=$(id);b.classList.toggle('on',M[k]);b.onclick=()=>{M[k]=!M[k];b.classList.toggle('on',M[k]);save()}};
tog('#shuf','shuffle');tog('#rep','repeat');
const sk=$('#seek');
sk.addEventListener('pointerdown',()=>S.drag=true);
addEventListener('pointerup',()=>S.drag=false);addEventListener('pointercancel',()=>S.drag=false);
sk.oninput=()=>{if(audio.duration)audio.currentTime=sk.value/1000*audio.duration};
const vol=$('#vol');vol.value=M.vol;audio.volume=M.vol;
vol.oninput=()=>{audio.volume=M.vol=+vol.value;save()};

// Каталоги
$('#cats').onclick=e=>{const b=e.target.closest('.cat');if(b){S.cat=b.dataset.id;renderAll()}};
$('#newCatBtn').onclick=()=>{const f=$('#catForm');f.hidden=!f.hidden;if(!f.hidden)$('#catName').focus()};
$('#catForm').onsubmit=e=>{
  e.preventDefault();const n=$('#catName').value.trim();if(!n)return;
  const c={id:uid(),name:n.slice(0,30),ids:[]};M.cats.push(c);S.cat=c.id;
  $('#catName').value='';$('#catForm').hidden=true;save();renderAll();
};
$('#delCat').onclick=e=>{
  const b=e.currentTarget;
  if(!b.dataset.arm){b.dataset.arm=1;b.textContent='Нажмите ещё раз';setTimeout(()=>{delete b.dataset.arm;b.textContent='Удалить каталог'},3000);return}
  M.cats=M.cats.filter(c=>c.id!==S.cat);S.cat='all';save();renderAll();
};
$('#q').oninput=e=>{S.q=e.target.value;renderList()};

// Меню трека
const closeMenu=()=>document.querySelectorAll('.menu').forEach(m=>m.remove());
addEventListener('pointerdown',e=>{if(!e.target.closest('.menu,.mb'))closeMenu()});
function openMenu(id,btn){
  closeMenu();
  const d=document.createElement('div');d.className='menu';
  d.innerHTML=(M.cats.length?M.cats.map(c=>`<button data-c="${c.id}">${c.ids.includes(id)?'✓':'＋'} ${esc(c.name)}</button>`).join(''):'<p>Сначала создайте каталог.</p>')+'<button data-del class="dng">Удалить из библиотеки</button>';
  document.body.appendChild(d);
  const r=btn.getBoundingClientRect();
  d.style.left=Math.max(8,Math.min(r.right-210,innerWidth-218))+'px';
  d.style.top=Math.max(8,Math.min(r.bottom,innerHeight-d.offsetHeight-8))+'px';
  d.onclick=async e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.c){const c=M.cats.find(x=>x.id===b.dataset.c),i=c.ids.indexOf(id);i<0?c.ids.push(id):c.ids.splice(i,1)}
    else if(b.hasAttribute('data-del'))await removeTrack(id);
    save();closeMenu();renderAll();
  };
}
async function removeTrack(id){
  await idb('readwrite',s=>s.delete(id));
  M.tracks=M.tracks.filter(t=>t.id!==id);M.cats.forEach(c=>c.ids=c.ids.filter(x=>x!==id));
  if(S.cur===id){audio.pause();audio.removeAttribute('src');S.cur=null;ui()}
}
$('#list').onclick=e=>{
  const m=e.target.closest('.mb');if(m){openMenu(m.dataset.m,m);return}
  const r=e.target.closest('.row');if(!r)return;
  S.queue=visible().map(t=>t.id);play(r.dataset.id);
};

// Добавление файлов
const probe=f=>new Promise((ok,no)=>{
  const a=new Audio(),u=URL.createObjectURL(f),end=()=>URL.revokeObjectURL(u);
  a.preload='metadata';
  a.onloadedmetadata=()=>{end();ok(isFinite(a.duration)?a.duration:0)};
  a.onerror=()=>{end();no()};
  setTimeout(()=>{end();no()},8000);a.src=u;
});
$('#add').onclick=()=>$('#file').click();
$('#file').onchange=async e=>{
  const files=[...e.target.files];e.target.value='';
  const c=M.cats.find(x=>x.id===S.cat);let ok=0,bad=0;
  for(const f of files){
    let dur;try{dur=await probe(f)}catch(_){bad++;continue}
    const id=uid(),p=f.name.replace(/\.[^.]+$/,'').split(/\s+[-–—]\s+/);
    const artist=p.length>1?p.shift():'Неизвестный артист';
    await idb('readwrite',s=>s.put(f,id));
    M.tracks.push({id,title:p.join(' - '),artist,dur});if(c)c.ids.push(id);ok++;
  }
  save();renderAll();
  toast('Добавлено: '+ok+(bad?' · формат не поддерживается: '+bad:''));
};

addEventListener('keydown',e=>{
  if(e.target.closest&&e.target.closest('input'))return;
  if(e.code==='Space'){e.preventDefault();$('#play').click()}
  else if(e.code==='ArrowRight')step(1);else if(e.code==='ArrowLeft')step(-1);
});

renderAll();ui();
