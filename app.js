const $=s=>document.querySelector(s);
const KIND={control:["Filtru","🚔"],radar:["Radar","📸"],police:["Poliție","🚔"],parking:["Parcare","🅿️"]};
const DOW_L=['Du','Lu','Ma','Mi','Jo','Vi','Sâ'];
let data=null, hist=null, ttl=+(localStorage.ttl||0), me=null, meMarker=null, showCleared=false, expanded=false, mode='live';
let filt={dows:new Set([0,1,2,3,4,5,6]), hfrom:0, hto:24, dfrom:null, dto:null};
const CFG=window.CFG||{mode:'api'};
if(CFG.mode==='auto'){ CFG.mode=(localStorage.gist||CFG.gist)?'gist':'ntfy'; }
const qs=new URLSearchParams(location.search), hs=new URLSearchParams(location.hash.slice(1));
if(qs.get('k')) localStorage.k=qs.get('k');
if(hs.get('t')||qs.get('t')) localStorage.topic=hs.get('t')||qs.get('t');
if(hs.get('g')) localStorage.gist=hs.get('g');
const NTFY=(CFG.server||'https://ntfy.sh').replace(/\/$/,'');
const TOPIC=CFG.topic||localStorage.topic||'';
const GIST=CFG.gist||localStorage.gist||'';
const MAPS_KEY=CFG.mapsKey||'';
if(CFG.mode!=='api' && !TOPIC && !GIST){
  const v=(prompt('Lipește codul de conectare (primit de la Ion/bot):')||'').trim();
  const m=v.match(/[#&?]([tg])=([\w-]+)/)||v.match(/^([tg]):([\w-]+)$/);
  if(m){ if(m[1]==='t') localStorage.topic=m[2]; else localStorage.gist=m[2]; location.reload(); }
}

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gmUrl=(la,ln)=>`https://www.google.com/maps/search/?api=1&query=${la},${ln}`;
const navUrl=(la,ln)=>`https://www.google.com/maps/dir/?api=1&destination=${la},${ln}&travelmode=driving`;
function ago(s){const m=Math.floor(s/60); if(m<1)return 'chiar acum'; if(m<60)return `acum ${m} min`; const h=Math.floor(m/60); return h>=24?`acum ${Math.floor(h/24)} z`:`acum ${h} h ${m%60} min`;}
function color(min){return min<20?'#FF6B6B':min<45?'#FFB020':'#E8C547'}
function dist(a,b){const R=6371e3,r=Math.PI/180,dp=(b[0]-a[0])*r,dl=(b[1]-a[1])*r;const h=Math.sin(dp/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dl/2)**2;return 2*R*Math.asin(Math.sqrt(h))}
const fmtD=m=>m<1000?Math.round(m/10)*10+' m':(m/1000).toFixed(1)+' km';
function pinSvg(c, label, count){
  const n=count&&count>1?`<circle cx="30" cy="6" r="7" fill="#0B0D12" stroke="#fff" stroke-width="1.2"/><text x="30" y="9.2" text-anchor="middle" font-size="9" font-weight="800" fill="#fff">${count}</text>`:'';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="48" viewBox="0 0 36 44">
    <path d="M18 1.5c8.3 0 15 6.5 15 14.6 0 10.2-15 26-15 26S3 26.3 3 16.1C3 8 9.7 1.5 18 1.5z" fill="${c}" stroke="#fff" stroke-width="1.6"/>
    <text x="18" y="20" text-anchor="middle" font-size="9" font-weight="800" fill="#fff" font-family="system-ui">${esc(label)}</text>${n}</svg>`;
}

/* Night-driving Google Map style (dim roads, muted labels, strong contrast for pins) */
const NIGHT_STYLE=[
  {elementType:'geometry',stylers:[{color:'#0f1218'}]},
  {elementType:'labels.text.stroke',stylers:[{color:'#0f1218'}]},
  {elementType:'labels.text.fill',stylers:[{color:'#8b93a2'}]},
  {featureType:'administrative',elementType:'geometry',stylers:[{color:'#2a3140'}]},
  {featureType:'administrative.locality',elementType:'labels.text.fill',stylers:[{color:'#c9d0dc'}]},
  {featureType:'poi',stylers:[{visibility:'off'}]},
  {featureType:'poi.park',elementType:'geometry',stylers:[{visibility:'on'},{color:'#132016'}]},
  {featureType:'poi.park',elementType:'labels',stylers:[{visibility:'off'}]},
  {featureType:'road',elementType:'geometry',stylers:[{color:'#2a3140'}]},
  {featureType:'road',elementType:'geometry.stroke',stylers:[{color:'#0f1218'}]},
  {featureType:'road',elementType:'labels.text.fill',stylers:[{color:'#9aa3b2'}]},
  {featureType:'road.highway',elementType:'geometry',stylers:[{color:'#3a4254'}]},
  {featureType:'road.highway',elementType:'geometry.stroke',stylers:[{color:'#0f1218'}]},
  {featureType:'road.highway',elementType:'labels.text.fill',stylers:[{color:'#c9d0dc'}]},
  {featureType:'transit',stylers:[{visibility:'off'}]},
  {featureType:'water',elementType:'geometry',stylers:[{color:'#0a1a28'}]},
  {featureType:'water',elementType:'labels.text.fill',stylers:[{color:'#4a6a80'}]}
];

/* ---------- map adapter: Google Maps if a key is present, otherwise Leaflet ---------- */
const MapUI=(()=>{
  const start={lat:47.3769,lng:8.5417,zoom:11};
  let engine='leaflet', gmap=null, lmap=null, lLive=null, lHist=null, gLive=[], gHeat=null, gMe=null, info=null, fitted=false;
  function ready(){return engine==='google'?!!gmap:!!lmap}
  function startLeaflet(){
    // wipe a failed Google overlay so Leaflet can take the same container
    const el=$('#map'); if(el) el.innerHTML='';
    document.body.classList.add('leaflet');
    if(lmap) return;
    L.Icon.Default.imagePath='vendor/images/';
    lmap=L.map('map',{zoomControl:false,attributionControl:false}).setView([start.lat,start.lng],start.zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19}).addTo(lmap);
    lLive=L.layerGroup().addTo(lmap); lHist=L.layerGroup();
    engine='leaflet';
  }
  async function init(){
    if(MAPS_KEY){
      try{
        window.gm_authFailure_seen=null;
        window.gm_authFailure=function(){ window.gm_authFailure_seen='gm_authFailure'; };
        await loadGoogle(MAPS_KEY);
        gmap=new google.maps.Map($('#map'),{
          center:start, zoom:start.zoom, disableDefaultUI:true, zoomControl:true, clickableIcons:false,
          gestureHandling:'greedy', backgroundColor:'#0B0D12', styles:NIGHT_STYLE,
          zoomControlOptions:{position:google.maps.ControlPosition.RIGHT_TOP}
        });
        info=new google.maps.InfoWindow();
        engine='google'; document.body.classList.remove('leaflet');
        // ApiNotActivated / RefererNotAllowed / BillingNotEnabled fire shortly after Map()
        await new Promise(r=>setTimeout(r,2500));
        if(window.gm_authFailure_seen) throw new Error(window.gm_authFailure_seen);
        return;
      }catch(e){ console.warn('Google Maps unavailable, Leaflet fallback', e); gmap=null; }
    }
    startLeaflet();
  }
  function loadGoogle(key){
    if(window.google&&google.maps) return Promise.resolve();
    return new Promise((res,rej)=>{
      const t=setTimeout(()=>rej(new Error('timeout')),12000);
      window.__gmapsInit=()=>{clearTimeout(t);res()};
      const s=document.createElement('script');
      s.src=`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&callback=__gmapsInit&language=ro`;
      s.async=true;
      s.onerror=()=>{clearTimeout(t);rej(new Error('script'));};
      document.head.appendChild(s);
    });
  }
  function clearLive(){ if(engine==='google'){ gLive.forEach(m=>m.setMap(null)); gLive=[]; if(info) info.close(); } else if(lLive) lLive.clearLayers(); }
  function clearHist(){
    if(engine==='google'){
      if(Array.isArray(gHeat)) gHeat.forEach(c=>c.setMap(null));
      else if(gHeat&&gHeat.setMap) gHeat.setMap(null);
      gHeat=null; gLive.forEach(m=>m.setMap(null)); gLive=[]; if(info) info.close();
    } else if(lHist) lHist.clearLayers();
  }
  function pinIcon(c,label,count){
    const svg=pinSvg(c,label,count);
    if(engine==='google') return {url:'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg), scaledSize:new google.maps.Size(40,48), anchor:new google.maps.Point(20,46)};
    return L.divIcon({className:'',iconSize:[40,48],iconAnchor:[20,46],popupAnchor:[0,-40],
      html:`<div class="pin" style="background:${c};position:relative"><span>${esc(label)}</span>${count>1?`<sup>${count}</sup>`:''}</div>`});
  }
  function addPin(lat,lng,c,label,count,html){
    if(engine==='google'){
      const m=new google.maps.Marker({position:{lat,lng},map:gmap,icon:pinIcon(c,label,count),optimized:true});
      m.addListener('click',()=>{info.setContent(`<div class="iw">${html}</div>`);info.open({map:gmap,anchor:m});});
      gLive.push(m);
    }else{
      L.marker([lat,lng],{icon:pinIcon(c,label,count)}).bindPopup(html,{maxWidth:280}).addTo(mode==='hist'?lHist:lLive);
    }
  }
  function setHeat(points){ // [{lat,lng,weight}] — Circles, not the retired visualization.HeatmapLayer (removed in 3.65)
    if(engine==='google'){
      if(Array.isArray(gHeat)) gHeat.forEach(c=>c.setMap(null));
      gHeat=(points||[]).map(p=>new google.maps.Circle({
        map:gmap, center:{lat:p.lat,lng:p.lng},
        radius:320+Math.min(10,p.weight||1)*90,
        fillColor:'#FF6B6B', fillOpacity:Math.min(.5,.16+(p.weight||1)*.07),
        strokeWeight:0, clickable:false
      }));
    }
    // Leaflet: the counted pins already show intensity
  }
  function fit(lls, maxZoom=13){
    if(!lls.length) return;
    if(engine==='google'){
      const b=new google.maps.LatLngBounds(); lls.forEach(p=>b.extend(p));
      gmap.fitBounds(b,{top:120,bottom:180,left:24,right:24});
      const z=gmap.getZoom(); if(z>maxZoom) gmap.setZoom(maxZoom);
    }else{
      try{ (mode==='hist'?lmap:lmap).fitBounds(L.latLngBounds(lls.map(p=>[p.lat,p.lng])).pad(.25),{maxZoom}); }catch(e){}
    }
  }
  function pan(lat,lng,zoom=15){ if(engine==='google'){ gmap.panTo({lat,lng}); gmap.setZoom(zoom);} else lmap.setView([lat,lng],zoom); }
  function showLive(){ if(engine==='google'){ if(gHeat) gHeat.setMap(null);} else { lmap.removeLayer(lHist); lLive.addTo(lmap);} }
  function showHist(){ if(engine==='leaflet'){ lmap.removeLayer(lLive); lHist.addTo(lmap);} }
  function myLoc(lat,lng){
    me=[lat,lng];
    if(engine==='google'){
      if(gMe) gMe.setMap(null);
      gMe=new google.maps.Marker({position:{lat,lng},map:gmap,zIndex:999,
        icon:{path:google.maps.SymbolPath.CIRCLE,scale:8,fillColor:'#7CB3FF',fillOpacity:1,strokeColor:'#fff',strokeWeight:3}});
    }else{
      if(meMarker) lmap.removeLayer(meMarker);
      meMarker=L.circleMarker([lat,lng],{radius:8,color:'#fff',weight:3,fillColor:'#7CB3FF',fillOpacity:1}).addTo(lmap);
    }
    pan(lat,lng,13);
  }
  function onceFit(lls){ if(!fitted && lls.length){ fitted=true; fit(lls,13);} }
  return {init,ready,clearLive,clearHist,addPin,setHeat,fit,pan,showLive,showHist,myLoc,onceFit,engine:()=>engine};
})();

function card(g){
  const a=g.top,k=KIND[a.kind]||KIND.control;
  const others=g.all.length>1?`<div class="mt">+${g.all.length-1} raport${g.all.length>2?'e':''} în același loc</div>`:'';
  const dd=g.d!=null?` · ${fmtD(g.d)} de tine`:'';
  return `<div class="pl">${k[1]} ${esc(a.place||'Loc necunoscut')}${a.cleared?' <small>(plecat)</small>':''}</div>
    <div class="or">„${esc(a.text||'')}”</div><div class="mt">${k[0]} · ${ago(a.age)}${dd}</div>${others}
    <div class="actions"><a class="gm" target="_blank" rel="noopener" href="${gmUrl(a.lat,a.lng)}">Deschide în Maps</a><a class="gm alt" target="_blank" rel="noopener" href="${navUrl(a.lat,a.lng)}">Navighează</a></div>`;
}
function build(){
  if(!data||mode!=='live'||!MapUI.ready()) return;
  const now=data.now+Math.floor((Date.now()-data.fetched)/1000);
  let items=data.alerts.map(a=>({...a,age:Math.max(0,now-a.ts)})).filter(a=>a.age<=ttl*60 && (showCleared||!a.cleared));
  const groups=[];
  for(const a of items.sort((x,y)=>x.age-y.age)){
    const g=groups.find(g=>!g.top.cleared===!a.cleared && dist([g.top.lat,g.top.lng],[a.lat,a.lng])<150);
    if(g) g.all.push(a); else groups.push({top:a,all:[a]});
  }
  MapUI.clearLive();
  if(me) groups.forEach(g=>g.d=dist(me,[g.top.lat,g.top.lng]));
  groups.sort((a,b)=>a.top.age-b.top.age);
  const html=[], lls=[];
  for(const g of groups){
    const a=g.top, min=Math.floor(a.age/60), c=a.cleared?'#6E7681':color(min), k=KIND[a.kind]||KIND.control;
    const label=min<1?'!':(min+"′");
    MapUI.addPin(a.lat,a.lng,c,label,g.all.length,card(g));
    lls.push({lat:a.lat,lng:a.lng});
    html.push(`<div class="it" data-ll="${a.lat},${a.lng}"><div class="dot" style="background:${c}">${k[1]}</div><div class="tx">${card(g)}</div></div>`);
  }
  MapUI.onceFit(lls);
  $('#count').textContent=groups.filter(g=>!g.top.cleared).length;
  $('#sum').textContent=groups.length?`${groups.length} locații active · ultimul ${ago(groups[0].top.age)} · trage în sus`:`Nicio alertă în ultimele ${ttl>=60?ttl/60+' h':ttl+' min'}`;
  $('#list').innerHTML=`<label class="tg"><input type="checkbox" id="chk" ${showCleared?'checked':''}> arată și cele marcate „plecat”</label>`+(html.join('')||'<div class="empty">Nicio alertă activă acum.</div>');
  const chk=$('#chk'); if(chk) chk.onchange=e=>{showCleared=e.target.checked;build()};
  bindListClicks();
  const b=$('#banner'), stale=!data.collector_ts||(now-data.collector_ts>15*60);  // 15 min: publish cadence + gist CDN, not last Telegram message
  b.hidden=!stale; b.style.display=stale?'block':'none';
  b.textContent=!data.collector_ts?'Încă nu e conectat la Telegram – harta e goală până se face autentificarea.':'Nu primesc date noi de la Telegram. Alertele afișate pot fi vechi.';
}
function bindListClicks(){
  document.querySelectorAll('.it').forEach(el=>el.addEventListener('click',e=>{
    if(e.target.closest('a')) return;
    const [la,ln]=el.dataset.ll.split(',').map(Number); MapUI.pan(la,ln,15); setSheet(false);
  }));
}
function setSheet(open){expanded=open; document.documentElement.style.setProperty('--sheet', open?(mode==='hist'?'62%':'62%'):(mode==='hist'?'42%':'168px'));}

function zhParts(ts){
  const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Zurich',weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const p={}; for(const x of fmt.formatToParts(new Date(ts*1000))) p[x.type]=x.value;
  const dow={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[p.weekday]??0;
  return {dow, hour:+p.hour, minute:+p.minute, day:`${p.year}-${p.month}-${p.day}`};
}
function fillHistControls(){
  if($('#hfrom').options.length) return;
  for(let h=0;h<=24;h++){const lab=(h<10?'0':'')+h+':00'; $('#hfrom').add(new Option(lab,h)); $('#hto').add(new Option(lab,h));}
  $('#hfrom').value='0'; $('#hto').value='24';
  $('#dows').innerHTML=DOW_L.map((n,i)=>`<button type="button" data-d="${i}" class="on">${n}</button>`).join('');
  $('#dows').onclick=e=>{const b=e.target.closest('button'); if(!b)return; const d=+b.dataset.d; if(filt.dows.has(d)){if(filt.dows.size>1)filt.dows.delete(d)} else filt.dows.add(d); b.classList.toggle('on',filt.dows.has(d)); renderHist()};
  $('#hfrom').onchange=$('#hto').onchange=$('#dfrom').onchange=$('#dto').onchange=()=>{
    filt.hfrom=+$('#hfrom').value; filt.hto=+$('#hto').value; filt.dfrom=$('#dfrom').value||null; filt.dto=$('#dto').value||null; renderHist()};
}
function unpackHist(raw){ return (raw||[]).map(a=>Array.isArray(a)?{msg_id:a[0],ts:a[1],lat:a[2],lng:a[3],place:a[4],kind:a[5]}:a); }
function inFilt(a){
  const d=zhParts(a.ts), dow=d.dow, hr=d.hour+d.minute/60;
  if(!filt.dows.has(dow)) return false;
  if(filt.hfrom<filt.hto){ if(hr<filt.hfrom||hr>=filt.hto) return false; }
  else if(filt.hfrom>filt.hto){ if(hr<filt.hfrom && hr>=filt.hto) return false; }
  if(filt.dfrom && d.day<filt.dfrom) return false;
  if(filt.dto && d.day>filt.dto) return false;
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
  const dows=[0,0,0,0,0,0,0], hours=Array(24).fill(0); let last=0;
  for(const a of all){const d=zhParts(a.ts); dows[d.dow]++; hours[d.hour]++; if(a.ts>last)last=a.ts}
  const topD=dows.map((n,i)=>[n,i]).sort((a,b)=>b[0]-a[0]).filter(x=>x[0]).slice(0,3).map(x=>DOW_L[x[1]]);
  const topH=hours.map((n,i)=>[n,i]).sort((a,b)=>b[0]-a[0]).filter(x=>x[0]).slice(0,3).map(x=>((x[1]<10?'0':'')+x[1]+':00'));
  return {topD,topH,last,n:all.length};
}
function histBody(g){
  const st=hourDays(g.all);
  return `<div class="pl">${esc(g.place||'Loc')}</div>
    <div class="mt">${st.n} raport${st.n===1?'':'e'} · de obicei ${st.topD.join(', ')||'–'} · ${st.topH.join(', ')||'–'}<br>ultima: ${ago(Math.floor(Date.now()/1000)-st.last)}</div>
    <div class="actions"><a class="gm" target="_blank" rel="noopener" href="${gmUrl(g.lat,g.lng)}">Deschide în Maps</a></div>`;
}
function renderHist(){
  if(!hist||mode!=='hist'||!MapUI.ready()) return;
  fillHistControls();
  const items=hist.filter(inFilt);
  const groups=cluster150(items);
  MapUI.clearHist();
  MapUI.setHeat(items.map(a=>({lat:a.lat,lng:a.lng,weight:1})));
  for(const g of groups){
    const c=g.all.length>=8?'#FF6B6B':g.all.length>=3?'#FFB020':'#7CB3FF';
    MapUI.addPin(g.lat,g.lng,c,String(g.all.length),0,histBody(g));
  }
  if(groups.length) MapUI.fit(groups.map(g=>({lat:g.lat,lng:g.lng})),13);
  $('#count').textContent=items.length;
  $('#sum').textContent=items.length?`${items.length} alerte în filtru · ${groups.length} locuri · trage în sus pentru top`:`Nicio alertă în acest filtru`;
  const top=groups.slice(0,40).map((g,i)=>{
    const st=hourDays(g.all);
    return `<div class="it" data-ll="${g.lat},${g.lng}"><div class="dot rk" style="background:#FF6B6B">${i+1}</div><div class="tx">
      <div class="pl">${esc(g.place||'Loc')}</div>
      <div class="mt">${st.n}× · ${st.topD.join(', ')||'–'} · ${st.topH.join(', ')||'–'} · ultima ${ago(Math.floor(Date.now()/1000)-st.last)}</div>
      <div class="actions"><a class="gm" target="_blank" rel="noopener" href="${gmUrl(g.lat,g.lng)}">Deschide în Maps</a></div></div></div>`;
  }).join('');
  $('#list').innerHTML=top||'<div class="empty">Nicio alertă în acest filtru.</div>';
  bindListClicks();
}
function setMode(m){
  mode=m;
  document.body.classList.toggle('hist', m==='hist');
  $('#top').classList.toggle('hist', m==='hist');
  $('#tabLive').classList.toggle('on', m==='live');
  $('#tabHist').classList.toggle('on', m==='hist');
  $('#tabLive').setAttribute('aria-selected', m==='live');
  $('#tabHist').setAttribute('aria-selected', m==='hist');
  const bar=$('#histbar'); if(bar) bar.hidden=m!=='hist';
  if(m==='hist'){ MapUI.showHist(); setSheet(true); renderHist(); loadHist(); }
  else { MapUI.clearHist(); MapUI.showLive(); setSheet(false); build(); }
}

async function fetchApi(){
  const r=await fetch('api/alerts?hours=12',{credentials:'same-origin',headers:{'X-K':localStorage.k||''}});
  if(!r.ok) throw r.status; return await r.json();
}
async function fetchNtfy(){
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
function gistRaw(file){
  const owner=CFG.gistOwner||'ioncosti2001-coder';
  return `https://gist.githubusercontent.com/${owner}/${GIST}/raw/${file}?_=${Math.floor(Date.now()/15000)}`;
}
async function fetchGist(){
  if(!GIST) throw 'lipsește gist-ul (deschide linkul complet)';
  const r=await fetch(gistRaw('alerts.json'),{cache:'no-store'});
  if(!r.ok) throw r.status; const d=await r.json(); d.now=Math.floor(Date.now()/1000); return d;
}
async function fetchHistApi(){
  const r=await fetch('api/history?days=90',{credentials:'same-origin',headers:{'X-K':localStorage.k||''}});
  if(!r.ok) throw r.status; const d=await r.json(); return unpackHist(d.alerts);
}
async function fetchHistGist(){
  if(!GIST) throw 'lipsește gist-ul';
  const r=await fetch(gistRaw('history.json'),{cache:'no-store'});
  if(!r.ok){ if(r.status===404) return []; throw r.status; }
  const d=await r.json(); return unpackHist(d.alerts);
}
async function load(){
  try{ data=await (CFG.mode==='ntfy'?fetchNtfy():CFG.mode==='gist'?fetchGist():fetchApi()); data.fetched=Date.now();
    if(!ttl){ttl=data.ttl_minutes||120; $('#ttl').value=String(ttl); if($('#ttl').value!==String(ttl)){const o=new Option(ttl+' min',ttl);$('#ttl').add(o);$('#ttl').value=String(ttl);}}
    if(mode==='live') build();
  }catch(e){const b=$('#banner'); b.hidden=false; b.style.display='block'; b.textContent='Nu pot încărca datele ('+e+'). Reîncerc…';}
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

$('#grab').onclick=()=>setSheet(!expanded);
$('#ttl').value=String(ttl||'');
$('#ttl').onchange=e=>{ttl=+e.target.value;localStorage.ttl=ttl;build()};
$('#fab').onclick=()=>{ if(!navigator.geolocation)return alert('Fără geolocație');
  navigator.geolocation.getCurrentPosition(p=>{MapUI.myLoc(p.coords.latitude,p.coords.longitude); if(mode==='live') build(); else renderHist();},()=>alert('Nu am putut lua locația'),{enableHighAccuracy:true,timeout:10000});};
$('#tabLive').onclick=()=>setMode('live');
$('#tabHist').onclick=()=>setMode('hist');
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});

(async()=>{
  await MapUI.init();
  await load();
  if((hs.get('tab')||qs.get('tab')||'')==='hist') setMode('hist');
  setInterval(load,20000);
  setInterval(()=>{ if(mode==='live') build(); },15000);
})();
