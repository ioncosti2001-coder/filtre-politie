const $=s=>document.querySelector(s);
const KIND={control:["Filtru","🚔"],radar:["Radar","📸"],police:["Poliție","🚔"],parking:["Parcare","🅿️"]};
let data=null, ttl=+(localStorage.ttl||0), me=null, showCleared=false, expanded=false;
L.Icon.Default.imagePath='vendor/images/';
const map=L.map('map',{zoomControl:false,attributionControl:true}).setView([47.3769,8.5417],11);
L.control.zoom({position:'topright'}).addTo(map);
// Keyless OSM tiles (CARTO now requires an API key). Swap the URL here if you get a MapTiler/Stadia key for a Google-like look.
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);
const layer=L.layerGroup().addTo(map);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gmUrl=(la,ln)=>`https://www.google.com/maps/search/?api=1&query=${la},${ln}`;
const navUrl=(la,ln)=>`https://www.google.com/maps/dir/?api=1&destination=${la},${ln}&travelmode=driving`;
function ago(s){const m=Math.floor(s/60); if(m<1)return 'chiar acum'; if(m<60)return `acum ${m} min`; const h=Math.floor(m/60); return `acum ${h} h ${m%60} min`;}
function color(min){return min<20?'#d93025':min<45?'#f29900':'#c9a400'}
function dist(a,b){const R=6371e3,r=Math.PI/180,dp=(b[0]-a[0])*r,dl=(b[1]-a[1])*r;const h=Math.sin(dp/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dl/2)**2;return 2*R*Math.asin(Math.sqrt(h))}
const fmtD=m=>m<1000?Math.round(m/10)*10+' m':(m/1000).toFixed(1)+' km';

function build(){
  if(!data) return;
  const now=data.now+Math.floor((Date.now()-data.fetched)/1000);
  let items=data.alerts.map(a=>({...a,age:Math.max(0,now-a.ts)})).filter(a=>a.age<=ttl*60 && (showCleared||!a.cleared));
  // merge reports within 150 m into one spot
  const groups=[];
  for(const a of items.sort((x,y)=>x.age-y.age)){
    const g=groups.find(g=>!g.top.cleared===!a.cleared && dist([g.top.lat,g.top.lng],[a.lat,a.lng])<150);
    if(g) g.all.push(a); else groups.push({top:a,all:[a]});
  }
  layer.clearLayers();
  if(me) groups.forEach(g=>g.d=dist(me,[g.top.lat,g.top.lng]));
  groups.sort((a,b)=>a.top.age-b.top.age);
  const html=[];
  for(const g of groups){
    const a=g.top, min=Math.floor(a.age/60), c=a.cleared?'#80868b':color(min), k=KIND[a.kind]||KIND.control;
    const icon=L.divIcon({className:'',iconSize:[34,34],iconAnchor:[17,34],popupAnchor:[0,-32],
      html:`<div class="pin" style="background:${c};position:relative"><span>${min<1?'!':min+'′'}</span>${g.all.length>1?`<sup>${g.all.length}</sup>`:''}</div>`});
    const body=card(g,true);
    L.marker([a.lat,a.lng],{icon}).bindPopup(body,{maxWidth:280}).addTo(layer);
    html.push(`<div class="it" data-ll="${a.lat},${a.lng}"><div class="dot" style="background:${c}">${k[1]}</div><div class="tx">${card(g,false)}</div></div>`);
  }
  if(!build.fit&&groups.length){build.fit=1;map.fitBounds(L.latLngBounds(groups.map(g=>[g.top.lat,g.top.lng])).pad(.3),{maxZoom:13});}
  $('#count').textContent=groups.filter(g=>!g.top.cleared).length;
  $('#sum').textContent=groups.length?`${groups.length} locații active · ultimul ${ago(groups[0].top.age)} · trage în sus pentru listă`:`Nicio alertă în ultimele ${ttl>=60?ttl/60+' h':ttl+' min'}`;
  $('#list').innerHTML=`<label class="tg"><input type="checkbox" id="chk" ${showCleared?'checked':''}> arată și cele marcate „plecat”</label>`+(html.join('')||'<div class="empty">Nicio alertă activă acum 👍</div>');
  $('#chk').onchange=e=>{showCleared=e.target.checked;build()};
  document.querySelectorAll('.it').forEach(el=>el.addEventListener('click',e=>{ if(e.target.closest('a'))return; const [la,ln]=el.dataset.ll.split(',').map(Number); map.setView([la,ln],15); setSheet(false);}));
  const b=$('#banner'), stale=!data.collector_ts||(now-data.collector_ts>420);
  b.style.display=stale?'block':'none';
  b.textContent=!data.collector_ts?'⚠️ Încă nu e conectat la Telegram – harta e goală până se face autentificarea.':'⚠️ Nu primesc date noi de la Telegram (colectorul e oprit?). Alertele afișate pot fi vechi.';
}
function card(g,popup){
  const a=g.top,k=KIND[a.kind]||KIND.control;
  const others=g.all.length>1?`<div class="mt">+${g.all.length-1} raport${g.all.length>2?'e':''} în același loc</div>`:'';
  const dd=g.d!=null?` · ${fmtD(g.d)} de tine`:'';
  return `<div class="pl">${k[1]} ${esc(a.place||'Loc necunoscut')}${a.cleared?' <small>(plecat)</small>':''}</div>
    <div class="or">„${esc(a.text)}”</div><div class="mt">${k[0]} · ${ago(a.age)}${dd}</div>${others}
    <a class="gm" target="_blank" rel="noopener" href="${gmUrl(a.lat,a.lng)}">🗺️ Deschide în Google Maps</a><a class="gm alt" target="_blank" rel="noopener" href="${navUrl(a.lat,a.lng)}">➡️ Navighează</a>`;
}
function setSheet(open){expanded=open; document.documentElement.style.setProperty('--sheet',open?'62%':'150px');}
$('#grab').onclick=()=>setSheet(!expanded);
$('#ttl').value=String(ttl||''); 
$('#ttl').onchange=e=>{ttl=+e.target.value;localStorage.ttl=ttl;build()};
$('#fab').onclick=()=>{ if(!navigator.geolocation)return alert('Fără geolocație');
  navigator.geolocation.getCurrentPosition(p=>{me=[p.coords.latitude,p.coords.longitude];
    L.circleMarker(me,{radius:8,color:'#fff',weight:3,fillColor:'#1a73e8',fillOpacity:1}).addTo(map); map.setView(me,13); build();},()=>alert('Nu am putut lua locația'),{enableHighAccuracy:true,timeout:10000});};
const CFG=window.CFG||{mode:'api'};
if(CFG.mode==='auto'){ CFG.mode=(localStorage.gist||CFG.gist)?'gist':'ntfy'; }
const qs=new URLSearchParams(location.search), hs=new URLSearchParams(location.hash.slice(1));
if(qs.get('k')) localStorage.k=qs.get('k');
if(hs.get('t')||qs.get('t')) localStorage.topic=hs.get('t')||qs.get('t');
const NTFY=(CFG.server||'https://ntfy.sh').replace(/\/$/,'');
const TOPIC=CFG.topic||localStorage.topic||'';
if(hs.get('g')) localStorage.gist=hs.get('g');
const GIST=CFG.gist||localStorage.gist||'';
// first run in the app / on a generic host: ask once for the connection code ("t:TOPIC", "g:GISTID" or the full link containing #t=… / #g=…)
if(CFG.mode!=='api' && !TOPIC && !GIST){
  const v=(prompt('Lipește codul de conectare (primit de la Ion/bot):')||'').trim();
  const m=v.match(/[#&?]([tg])=([\w-]+)/)||v.match(/^([tg]):([\w-]+)$/);
  if(m){ if(m[1]==='t') localStorage.topic=m[2]; else localStorage.gist=m[2]; location.reload(); }
}
async function fetchApi(){
  const r=await fetch('api/alerts?hours=12',{credentials:'same-origin',headers:{'X-K':localStorage.k||''}});
  if(!r.ok) throw r.status; return await r.json();
}
async function fetchNtfy(){            // event-sourced: every message is the full state of one alert (or a heartbeat)
  if(!TOPIC) throw 'lipsește topic-ul (deschide linkul complet)';
  const r=await fetch(`${NTFY}/${TOPIC}/json?poll=1&since=12h`,{cache:'no-store'});
  if(!r.ok) throw r.status;
  const byId=new Map(); let hb=null, now=Math.floor(Date.now()/1000);
  for(const line of (await r.text()).split('\n')){
    if(!line.trim()) continue; let m; try{m=JSON.parse(line)}catch(e){continue}
    if(m.event!=='message') continue; let e; try{e=JSON.parse(m.message)}catch(_){continue}
    if(e.t==='hb'){hb=Math.max(hb||0,e.ts);} else if(e.t==='a'){ const o=byId.get(e.id); if(!o||e.u>=o.u) byId.set(e.id,e); }
  }
  const alerts=[...byId.values()].filter(e=>!e.h).map(e=>({msg_id:e.id,ts:e.ts,text:e.text,kind:e.kind,lat:e.lat,lng:e.lng,place:e.place,cleared:e.cl?1:0}));
  return {now,ttl_minutes:CFG.ttl||120,collector_ts:hb,alerts};
}
async function fetchGist(){            // snapshot in a secret GitHub gist (ETag => 304s don't count against the rate limit)
  if(!GIST) throw 'lipsește gist-ul (deschide linkul complet)';
  const r=await fetch('https://api.github.com/gists/'+GIST,{headers:{Accept:'application/vnd.github+json'}});
  if(!r.ok) throw r.status; const g=await r.json(); const f=g.files&&g.files['alerts.json']; if(!f) throw 'gist gol';
  const d=JSON.parse(f.content); d.now=Math.floor(Date.now()/1000); d.collector_ts=d.collector_ts; return d;
}
async function load(){
  try{ data=await (CFG.mode==='ntfy'?fetchNtfy():CFG.mode==='gist'?fetchGist():fetchApi()); data.fetched=Date.now();
    if(!ttl){ttl=data.ttl_minutes; $('#ttl').value=String(ttl); if($('#ttl').value!==String(ttl)){const o=new Option(ttl+' min',ttl);$('#ttl').add(o);$('#ttl').value=String(ttl);}}
    build();
  }catch(e){const b=$('#banner');b.style.display='block';b.textContent='⚠️ Nu pot încărca datele ('+e+'). Reîncerc…';}
}
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
load(); setInterval(load,20000); setInterval(build,15000);

/* ---------- Istoric ---------- */
const DOW_L=['Du','Lu','Ma','Mi','Jo','Vi','Sâ'];
let mode='live', hist=null, histLayer=L.layerGroup(), filt={dows:new Set([0,1,2,3,4,5,6]), hfrom:0, hto:24, dfrom:null, dto:null};

function zhParts(ts){
  const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Zurich',weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const p={}; for(const x of fmt.formatToParts(new Date(ts*1000))) p[x.type]=x.value;
  const dow={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[p.weekday]??0;
  return {dow, hour:+p.hour, minute:+p.minute, day:`${p.year}-${p.month}-${p.day}`};
}
function fillHistControls(){
  if($('#hfrom').options.length) return;
  for(let h=0;h<=24;h++){const o1=new Option((h<10?'0':'')+h+':00',h),o2=new Option((h<10?'0':'')+h+':00',h);$('#hfrom').add(o1);$('#hto').add(o2)}
  $('#hfrom').value='0'; $('#hto').value='24';
  $('#dows').innerHTML=DOW_L.map((n,i)=>`<button type="button" data-d="${i}" class="on">${n}</button>`).join('');
  $('#dows').onclick=e=>{const b=e.target.closest('button'); if(!b)return; const d=+b.dataset.d; if(filt.dows.has(d)){if(filt.dows.size>1)filt.dows.delete(d)} else filt.dows.add(d); b.classList.toggle('on',filt.dows.has(d)); renderHist()};
  $('#hfrom').onchange=$('#hto').onchange=$('#dfrom').onchange=$('#dto').onchange=()=>{
    filt.hfrom=+$('#hfrom').value; filt.hto=+$('#hto').value; filt.dfrom=$('#dfrom').value||null; filt.dto=$('#dto').value||null; renderHist()};
}
function unpackHist(raw){
  // accept either compact [id,ts,lat,lng,place,kind] or object rows
  return (raw||[]).map(a=>Array.isArray(a)?{msg_id:a[0],ts:a[1],lat:a[2],lng:a[3],place:a[4],kind:a[5]}:a);
}
function inFilt(a){
  const d=zhParts(a.ts), dow=d.dow, hr=d.hour+d.minute/60;
  if(!filt.dows.has(dow)) return false;
  if(filt.hfrom<filt.hto){ if(hr<filt.hfrom||hr>=filt.hto) return false; }
  else if(filt.hfrom>filt.hto){ if(hr<filt.hfrom && hr>=filt.hto) return false; }
  const day=d.day;
  if(filt.dfrom && day<filt.dfrom) return false;
  if(filt.dto && day>filt.dto) return false;
  return true;
}
function cluster150(items){
  const groups=[];
  for(const a of items){
    const g=groups.find(g=>dist([g.lat,g.lng],[a.lat,a.lng])<250);
    if(g){ g.all.push(a); g.lat=(g.lat*(g.all.length-1)+a.lat)/g.all.length; g.lng=(g.lng*(g.all.length-1)+a.lng)/g.all.length; }
    else groups.push({lat:a.lat,lng:a.lng,place:a.place,all:[a]});
  }
  groups.sort((a,b)=>b.all.length-a.all.length);
  return groups;
}
function hourDays(all){
  const dows=[0,0,0,0,0,0,0], hours=Array(24).fill(0);
  let last=0;
  for(const a of all){const d=zhParts(a.ts); dows[d.dow]++; hours[d.hour]++; if(a.ts>last)last=a.ts}
  const topD=dows.map((n,i)=>[n,i]).sort((a,b)=>b[0]-a[0]).filter(x=>x[0]).slice(0,3).map(x=>DOW_L[x[1]]);
  const topH=hours.map((n,i)=>[n,i]).sort((a,b)=>b[0]-a[0]).filter(x=>x[0]).slice(0,3).map(x=>((x[1]<10?'0':'')+x[1]+':00'));
  return {topD,topH,last,n:all.length};
}
function heatIcon(n){
  const s=Math.min(28,14+Math.sqrt(n)*3), a=Math.min(.75,.28+n/40);
  return L.divIcon({className:'',iconSize:[s,s],iconAnchor:[s/2,s/2],
    html:`<div style="width:${s}px;height:${s}px;border-radius:50%;background:rgba(217,48,37,${a});border:1px solid rgba(140,20,16,.7);display:flex;align-items:center;justify-content:center;color:#fff;font:700 10px/1 system-ui">${n>1?n:''}</div>`});
}
function renderHist(){
  if(!hist) return;
  fillHistControls();
  const items=hist.filter(inFilt);
  const groups=cluster150(items);
  histLayer.clearLayers();
  for(const g of groups){
    const st=hourDays(g.all);
    const body=`<div class="pl">${esc(g.place||'Loc')}</div><div class="mt">${st.n} raport${st.n===1?'':'e'} · de obicei ${st.topD.join(', ')||'–'} · ${st.topH.join(', ')||'–'}<br>ultima: ${ago(Math.floor(Date.now()/1000)-st.last).replace('acum ','acum ')}</div>
      <a class="gm" target="_blank" rel="noopener" href="${gmUrl(g.lat,g.lng)}">🗺️ Deschide în Google Maps</a>`;
    L.marker([g.lat,g.lng],{icon:heatIcon(g.all.length)}).bindPopup(body,{maxWidth:280}).addTo(histLayer);
  }
  if(groups.length) try{map.fitBounds(L.latLngBounds(groups.map(g=>[g.lat,g.lng])).pad(.25),{maxZoom:13})}catch(e){}
  $('#count').textContent=items.length;
  $('#sum').textContent=items.length?`${items.length} alerte în filtru · ${groups.length} locuri · trage în sus pentru top`:`Nicio alertă în acest filtru`;
  const top=groups.slice(0,40).map((g,i)=>{
    const st=hourDays(g.all);
    return `<div class="it" data-ll="${g.lat},${g.lng}"><div class="dot rk" style="background:#d93025">${i+1}</div><div class="tx">
      <div class="pl">${esc(g.place||'Loc')}</div>
      <div class="mt">${st.n}× · ${st.topD.join(', ')||'–'} · ${st.topH.join(', ')||'–'} · ultima ${ago(Math.floor(Date.now()/1000)-st.last)}</div>
      <a class="gm" target="_blank" rel="noopener" href="${gmUrl(g.lat,g.lng)}">🗺️ Google Maps</a></div></div>`;
  }).join('');
  $('#list').innerHTML=top||'<div class="empty">Nicio alertă în acest filtru.</div>';
  document.querySelectorAll('.it').forEach(el=>el.addEventListener('click',e=>{ if(e.target.closest('a'))return; const [la,ln]=el.dataset.ll.split(',').map(Number); map.setView([la,ln],15);}));
}
function setMode(m){
  mode=m;
  document.body.classList.toggle('hist', m==='hist');
  $('#top').classList.toggle('hist', m==='hist');
  $('#tabLive').classList.toggle('on', m==='live');
  $('#tabHist').classList.toggle('on', m==='hist');
  if(m==='hist'){ map.removeLayer(layer); histLayer.addTo(map); setSheet(true); renderHist(); loadHist(); }
  else { map.removeLayer(histLayer); layer.addTo(map); setSheet(false); build(); }
}
async function fetchHistApi(){
  const r=await fetch('api/history?days=90',{credentials:'same-origin',headers:{'X-K':localStorage.k||''}});
  if(!r.ok) throw r.status; const d=await r.json(); return unpackHist(d.alerts);
}
async function fetchHistGist(){
  if(!GIST) throw 'lipsește gist-ul';
  const r=await fetch('https://api.github.com/gists/'+GIST,{headers:{Accept:'application/vnd.github+json'}});
  if(!r.ok) throw r.status; const g=await r.json(); const f=g.files&&g.files['history.json']; if(!f) return [];
  const d=JSON.parse(f.content); return unpackHist(d.alerts);
}
async function loadHist(){
  try{
    hist=await (CFG.mode==='gist'?fetchHistGist():fetchHistApi());
    const days=[...hist].map(a=>zhParts(a.ts).day).sort();
    if(days.length){ if(!$('#dfrom').value)$('#dfrom').value=days[0]; if(!$('#dto').value)$('#dto').value=days[days.length-1];
      $('#dfrom').min=days[0]; $('#dto').max=days[days.length-1]; }
    renderHist();
  }catch(e){ $('#sum').textContent='Nu pot încărca istoricul ('+e+')'; }
}
$('#tabLive').onclick=()=>setMode('live');
$('#tabHist').onclick=()=>setMode('hist');
