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
