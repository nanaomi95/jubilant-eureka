const map=L.map('map',{zoomControl:false,minZoom:2}).setView([23.9738,120.9820],7);
const street=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; OpenStreetMap',maxZoom:19});
const satellite=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri',maxZoom:19});street.addTo(map);
let isSat=false;const layerBtn=L.control({position:'bottomleft'});layerBtn.onAdd=()=>{const b=L.DomUtil.create('button','zoom-button');b.innerHTML='🗺️';b.title='切換街道/衛星';b.onclick=e=>{L.DomEvent.stopPropagation(e);isSat=!isSat;isSat?(map.removeLayer(street),satellite.addTo(map)):(map.removeLayer(satellite),street.addTo(map))};return b};layerBtn.addTo(map);


const CUSTOM='sensibility-map-custom-spots-v1',HIDDEN='hiddenSpots',DELETED='deletedIds',PROGRESS='sensibility-progress-v1';
let defaults=[],customs=[],hidden=[],markers=[],theme='all',season='all',recordMode=false,draft=null,draftMarker=null,currentSpot=null,gpsMarker=null,gpsCircle=null;
try{customs=JSON.parse(localStorage.getItem(CUSTOM)||'[]')}catch{customs=[]}try{hidden=JSON.parse(localStorage.getItem(HIDDEN)||'[]')}catch{hidden=[]}let progress={points:0,badges:{}};try{progress={points:0,badges:{},...JSON.parse(localStorage.getItem(PROGRESS)||'{}')}}catch{}
const deleted=()=>{try{return JSON.parse(localStorage.getItem(DELETED)||'[]')}catch{return[]}};
const visible=()=>[...defaults,...customs].filter(s=>!hidden.some(h=>h.id===s.id)&&!deleted().includes(s.id));
const filtered=()=>visible().filter(s=>(theme==='all'||s.theme===theme)&&(season==='all'||(s.season||'').includes(season)));

function markerIcon(s){const c={flower:['🌸','flower'],street:['🍜','street'],night:['🌙','night'],daily:['☀️','daily'],partner:['☕','partner']}[s.theme]||['☀️','daily'];const badge=s.theme==='partner'||s.partner?'<span class="partner-badge">合作</span>':'';return L.divIcon({className:'',iconSize:[42,42],iconAnchor:[21,42],popupAnchor:[0,-42],html:`<div class="theme-marker-wrap ${c[1]}"><span>${c[0]}</span>${badge}</div>`})}
function outfit(color){const m={bougainvillea:['洋紅九重葛穿搭建議','米白、淺丹寧或燕麥色柔化花牆。'],cassia:['金黃阿勃勒穿搭建議','白色、天空藍或薄荷綠清新亮麗。'],chinaberry:['淡紫苦楝穿搭建議','灰藍、奶茶或深炭色柔和搭配。'],snow:['雪白流蘇穿搭建議','米白、霧藕粉或淺灰綠襯托花瓣。']};return m[color]||['花朵穿搭建議','米白、淺丹寧或燕麥色適合花牆。']}
function km(a,b){const rad=x=>x*Math.PI/180,dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng),p=rad(a.lat),q=rad(b.lat),h=Math.sin(dLat/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(dLng/2)**2;return 6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h))}
function partnerSection(s){const near=visible().filter(p=>p.theme==='partner'&&p.id!==s.id).map(p=>({...p,distance:km(s,p)})).filter(p=>p.distance<=1).sort((a,b)=>a.distance-b.distance);if(!near.length)return '<div class="partner-section"><h3>周邊順遊・感性補給站（特約合作）</h3><div>附近暫無特約店家</div></div>';return `<div class="partner-section"><h3>周邊順遊・感性補給站（特約合作）</h3>${near.map(p=>`<div class="partner-item"><strong>${p.name}</strong><span>約 ${p.distance<.1?(p.distance*1000).toFixed(0)+' 公尺':p.distance.toFixed(2)+' 公里'}</span><span class="partner-offer">合作優惠：${p.offer||'出示地圖享優惠'}</span></div>`).join('')}</div>`}

// 讀取該地點本機上傳的街拍照片
function getSnapPhotos(s) {
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem('snap-photos-' + s.id) || '[]'); } catch {}
  const base = s.photos && s.photos.length ? s.photos : (s.photo ? [s.photo] : []);
  // 優先顯示剛上傳的照片，不足3張再用原本的補齊
  const merged = [...saved, ...base.filter(u => u && !u.includes('unsplash.com'))];
  return merged;
}

function card(s) {
  const photos = getSnapPhotos(s);
  const p0 = photos[0] || '';
  const p1 = photos[1] || '';
  const p2 = photos[2] || '';

  // 永遠顯示三格拼貼牆，沒照片時顯示漂亮的「點擊上傳」空格
  const photoHtml = `
    <div class="snap-gallery">
      <div class="snap-main" ${p0 ? 'data-light="true"' : 'data-upload="true"'}>
        ${p0 ? `<img src="${p0}" onerror="this.style.display='none'">` : '<div class="snap-empty">＋ 點擊上傳<br>構圖示範</div>'}
        <span class="snap-tag">📸 構圖示範</span>
      </div>
      <div class="snap-side">
        <div class="snap-sub" ${p1 ? 'data-light="true"' : 'data-upload="true"'}>
          ${p1 ? `<img src="${p1}" onerror="this.style.display='none'">` : '<div class="snap-empty">＋ 補上照片</div>'}
          <span class="snap-tag">✨ 現場氛圍</span>
        </div>
        <div class="snap-sub" ${p2 ? 'data-light="true"' : 'data-upload="true"'}>
          ${p2 ? `<img src="${p2}" onerror="this.style.display='none'">` : '<div class="snap-empty">＋ 補上照片</div>'}
          <span class="snap-tag">🌿 細節特寫</span>
        </div>
      </div>
    </div>`;

  let style = '';
  if (s.theme === 'flower' && s.flowerColor) {
    const o = outfit(s.flowerColor);
    style = `<div class="outfit-card"><strong>👗 ${o[0]}</strong><br>${o[1]}</div>`;
  }

  return `<article class="film-card sheet-mode"><div class="film-card-body">
    <h2>${s.name}</h2>
    <div class="place">${s.country || ''} · ${s.city || ''}</div>
    ${photoHtml}
    <button class="upload-snap-btn" data-upload="true" type="button">📸 上傳街拍 / 新增打卡照</button>
    <dl>
      <dt>季節</dt><dd>${s.season || '未指定'}</dd>
      <dt>黃金時間</dt><dd>${s.goldenTime || s.time || '未指定'}</dd>
      <dt>感性筆記</dt><dd>${s.note || '尚無筆記'}</dd>
    </dl>
    ${style}
    ${p0 ? '<button class="light-button" data-light="true">☀️ 進入照片光影模擬</button>' : ''}
    ${partnerSection(s)}
    <div class="card-actions">
      <button class="navigate-button" data-navigate="true">導航前往</button>
      <button class="navigate-button" data-streetview="true" type="button">🚶 現場街景</button>
      <button class="delete-button" data-delete="true">刪除地點</button>
    </div>
  </div></article>`;
}

// 壓縮並儲存上傳的照片
function handleSnapUpload(file, spot) {
  if (!file || !spot) return;
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const maxW = 800;
      const scale = Math.min(1, maxW / img.width);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL('image/jpeg', 0.78);
      let saved = [];
      try { saved = JSON.parse(localStorage.getItem('snap-photos-' + spot.id) || '[]'); } catch {}
      saved.unshift(compressed); // 新照片放最前面
      localStorage.setItem('snap-photos-' + spot.id, JSON.stringify(saved.slice(0, 6)));
      spot.photo = compressed; // 同步更新光影模擬用的主圖
      openSpotSheet(spot); // 立刻重新整理大卡片顯示新照片
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function openSpotSheet(s) {
  currentSpot = s;
  const sheet = document.getElementById('spotSheet');
  const content = document.getElementById('spotSheetContent');
  content.innerHTML = card(s);
  sheet.classList.add('open');

  content.querySelector('[data-navigate]')?.addEventListener('click', () => openNavigation(s));
  
  content.querySelector('[data-streetview]')?.addEventListener('click', () => {
    const host = ['www', 'google', 'com'].join('.');
    const path = 'maps/@?api=1&map_action=pano&viewpoint=' + s.lat + ',' + s.lng;
    window.open('https://' + host + '/' + path, '_blank', 'noopener');
  });

  content.querySelector('[data-delete]')?.addEventListener('click', () => { closeSpotSheet(); hideSpot(s); });
  content.querySelectorAll('[data-light]').forEach(el => {
    el.addEventListener('click', () => {
      const photos = getSnapPhotos(s);
      if (photos[0]) s.photo = photos[0];
      openLight(s);
    });
  });
  content.querySelectorAll('[data-upload]').forEach(el => {
    el.addEventListener('click', () => {
      const input = document.getElementById('snapUploadInput');
      input.value = '';
      input.onchange = e => handleSnapUpload(e.target.files[0], s);
      input.click();
    });
  });
}

function closeSpotSheet() { document.getElementById('spotSheet')?.classList.remove('open'); }
document.getElementById('closeSheet')?.addEventListener('click', closeSpotSheet);
map.on('click', closeSpotSheet);
map.on('click', () => document.getElementById('recordPanel')?.classList.remove('open'));

function renderMarkers() {
  markers.forEach(m => m.remove());
  markers = [];
  filtered().forEach(s => {
    const m = L.marker([s.lat, s.lng], { icon: markerIcon(s) }).addTo(map);
    m.sensibilitySpot = s;
    m.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      openSpotSheet(s);
      const targetPoint = map.project([s.lat, s.lng], 15).add([0, 140]);
      map.setView(map.unproject(targetPoint, 15), 15, { animate: true, duration: 0.8 });
    });
    markers.push(m);
  });
}

async function init() {
  try {
    const r = await fetch(`spots.json?v=${Date.now()}`);
    defaults = (await r.json()).map(s => ({ ...s, goldenTime: s.time || s.goldenTime || '', shadowType: 'open' }));
  } catch (err) { console.error('載入 spots.json 失敗', err); }
  renderMarkers();
  if (typeof updateHiddenButton === 'function') updateHiddenButton();
  if (typeof updateProgressUI === 'function') updateProgressUI();
}


function renderMarkers() {
  markers.forEach(m => m.remove());
  markers = [];
  filtered().forEach(s => {
    const m = L.marker([s.lat, s.lng], { icon: markerIcon(s) }).addTo(map);
    m.sensibilitySpot = s;
    m.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      openSpotSheet(s);
      const targetPoint = map.project([s.lat, s.lng], 15).add([0, 140]);
      map.setView(map.unproject(targetPoint, 15), 15, { animate: true, duration: 0.8 });
    });
    markers.push(m);
  });
}

async function init(){const r=await fetch(`spots.json?v=${Date.now()}`);defaults=(await r.json()).map(s=>({...s,goldenTime:s.time||s.goldenTime||'',shadowType:'open'}));renderMarkers();updateHiddenButton();updateProgressUI()}

function showSelectionHint(){const b=document.getElementById('selectionBanner');if(b)b.classList.add('active')}
function hideSelectionHint(){const b=document.getElementById('selectionBanner');if(b)b.classList.remove('active')}

// 搜尋與側邊欄
document.getElementById('placeSearchForm').addEventListener('submit',async e=>{e.preventDefault();const q=document.getElementById('placeSearchInput').value.trim();if(!q)return;const m=visible().find(s=>s.name.includes(q)||`${s.name} ${s.city||''}`.includes(q));if(m){currentSpot=m;map.flyTo([m.lat,m.lng],15,{duration:.9});setTimeout(()=>markers.find(x=>Math.abs(x.getLatLng().lat-m.lat)<.00001)?.openPopup(),700);return}try{const r=await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,{headers:{'Accept-Language':'zh-TW'}});const a=await r.json();if(a[0])map.flyTo([+a[0].lat,+a[0].lon],15,{duration:1})}catch{}});
function openSidebar(){document.getElementById('exploreSidebar').classList.add('open');document.getElementById('sidebarOverlay').classList.add('open')}function closeSidebar(){document.getElementById('exploreSidebar').classList.remove('open');document.getElementById('sidebarOverlay').classList.remove('open')}
document.getElementById('menuButton').onclick=openSidebar;document.getElementById('sidebarClose').onclick=closeSidebar;document.getElementById('sidebarOverlay').onclick=closeSidebar;
document.getElementById('themeFilter').onchange=e=>{theme=e.target.value;renderMarkers()};document.getElementById('seasonFilter').onchange=e=>{season=e.target.value;renderMarkers()};document.getElementById('resetFilters').onclick=()=>{theme='all';season='all';document.getElementById('themeFilter').value='all';document.getElementById('seasonFilter').value='all';renderMarkers()};

// 卡片與導航
map.on('popupopen',e=>{if(e.popup._source?.sensibilitySpot)currentSpot=e.popup._source.sensibilitySpot;const el=e.popup.getElement();el?.querySelector('[data-navigate]')?.addEventListener('click',()=>openNavigation(currentSpot));el?.querySelector('[data-delete]')?.addEventListener('click',()=>hideSpot(currentSpot));el?.querySelector('[data-light]')?.addEventListener('click',()=>openLight(currentSpot))});
function openNavigation(s){if(!s)return;document.getElementById('navigationModal').classList.add('open');document.getElementById('navigationConfirm').onclick=()=>window.open(`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`,'_blank','noopener')}document.getElementById('navigationCancel').onclick=()=>document.getElementById('navigationModal').classList.remove('open');

// 隱藏清單
function updateHiddenButton(){const b=document.getElementById('sidebarHiddenButton');if(b)b.textContent=`已隱藏地點 (${hidden.length})`}
function hideSpot(s){if(!s||!confirm(`確定隱藏「${s.name}」？可在回收桶復原。`))return;hidden.push({...s});localStorage.setItem(HIDDEN,JSON.stringify(hidden));if(s.custom){customs=customs.filter(x=>x.id!==s.id);localStorage.setItem(CUSTOM,JSON.stringify(customs))}else{const v=deleted();if(!v.includes(s.id))localStorage.setItem(DELETED,JSON.stringify([...v,s.id]))}map.closePopup();renderMarkers();updateHiddenButton();renderHiddenList()}
function renderHiddenList(){const box=document.getElementById('hiddenList');box.innerHTML='';if(!hidden.length){box.innerHTML='<p>目前沒有隱藏地點。</p>';return}hidden.forEach(s=>{const el=document.createElement('div');el.className='hidden-item';el.innerHTML=`${s.photo?`<img class="hidden-thumb" src="${s.photo}">`:'<div class="hidden-thumb"></div>'}<div><strong>${s.name}</strong></div><button data-restore="${s.id}">復原</button>`;box.appendChild(el)})}
function restoreSpot(id){const s=hidden.find(x=>x.id===id);if(!s)return;hidden=hidden.filter(x=>x.id!==id);localStorage.setItem(HIDDEN,JSON.stringify(hidden));localStorage.setItem(DELETED,JSON.stringify(deleted().filter(x=>x!==id)));if(s.custom&&!customs.some(x=>x.id===id)){customs.push(s);localStorage.setItem(CUSTOM,JSON.stringify(customs))}renderMarkers();renderHiddenList();updateHiddenButton()}
document.getElementById('sidebarHiddenButton').onclick=()=>{renderHiddenList();document.getElementById('hiddenModal').classList.add('open');closeSidebar()};document.getElementById('closeHidden').onclick=()=>document.getElementById('hiddenModal').classList.remove('open');document.getElementById('hiddenList').addEventListener('click',e=>{const b=e.target.closest('[data-restore]');if(b)restoreSpot(b.dataset.restore)});document.getElementById('clearHidden').onclick=()=>{if(confirm('確定清空已隱藏清單？')){const ids=new Set(hidden.filter(s=>s.custom).map(s=>s.id));customs=customs.filter(s=>!ids.has(s.id));localStorage.setItem(CUSTOM,JSON.stringify(customs));hidden=[];localStorage.setItem(HIDDEN,'[]');renderMarkers();renderHiddenList();updateHiddenButton()}};

// 新增街角
async function reverseGeocode(lat,lng){try{const r=await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1`,{headers:{'Accept-Language':'zh-TW'}});const j=await r.json(),a=j.address||{};const country=document.querySelector('[name="country"]'),city=document.querySelector('[name="city"]');if(a.country)country.value=a.country;const name=a.city||a.town||a.village||a.municipality||a.county||a.state;if(name)city.value=name}catch{}}
function resizePhoto(file){return new Promise(resolve=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const s=Math.min(1,1200/im.width,800/im.height),c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.82))};im.src=r.result};r.readAsDataURL(file)})}
function analyzePhoto(file){return new Promise(resolve=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=96;c.height=96;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0,96,96);const p=x.getImageData(0,0,96,96).data;let green=0,lum=0,n=0;for(let i=0;i<p.length;i+=16){const rr=p[i],g=p[i+1],b=p[i+2];if(g>rr*1.12&&g>b*1.08)green++;lum+=(rr+g+b)/3;n++}resolve(green/n>.16?'tree':'open')};im.src=r.result};r.readAsDataURL(file)})}
const themeSelect=document.getElementById('themeSelect'),flowerFields=document.getElementById('flowerFields'),flowerSelect=document.querySelector('[name="flowerColor"]');function updateOutfit(){const o=outfit(flowerSelect.value);document.getElementById('outfitPreview').innerHTML=`<strong>${o[0]}</strong><br>${o[1]}`}themeSelect.onchange=()=>{const yes=themeSelect.value==='flower';flowerFields.hidden=!yes;document.getElementById('outfitPreview').hidden=!yes;if(yes)updateOutfit()};flowerSelect.onchange=updateOutfit;
document.getElementById('recordButton').onclick=()=>{recordMode=true;draft=null;showSelectionHint();document.getElementById('recordPanel').classList.add('open')};document.getElementById('closeRecord').onclick=()=>{recordMode=false;hideSelectionHint();document.getElementById('recordPanel').classList.remove('open');if(draftMarker){map.removeLayer(draftMarker);draftMarker=null}};
map.on('click',e=>{if(!recordMode)return;draft={lat:e.latlng.lat,lng:e.latlng.lng};hideSelectionHint();if(draftMarker)map.removeLayer(draftMarker);draftMarker=L.marker([draft.lat,draft.lng],{icon:markerIcon({theme:'daily'})}).addTo(map);map.setView([draft.lat,draft.lng],15,{animate:true});reverseGeocode(draft.lat,draft.lng)});
document.getElementById('recordSearchButton').onclick=async()=>{const q=document.getElementById('recordPlaceSearch').value.trim();if(!q)return;const r=await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,{headers:{'Accept-Language':'zh-TW'}});const a=await r.json();if(a[0]){draft={lat:+a[0].lat,lng:+a[0].lon};hideSelectionHint();if(draftMarker)map.removeLayer(draftMarker);draftMarker=L.marker([draft.lat,draft.lng],{icon:markerIcon({theme:'daily'})}).addTo(map);map.setView([draft.lat,draft.lng],15,{animate:true});reverseGeocode(draft.lat,draft.lng)}};
document.getElementById('recordForm').addEventListener('submit',async e=>{e.preventDefault();if(!draft)return alert('請先選定位置');const fd=new FormData(e.currentTarget),file=document.getElementById('recordPhoto').files[0];let photo='',shadow='open';if(file){photo=await resizePhoto(file);shadow=await analyzePhoto(file)}const s={id:`custom-${Date.now()}`,name:fd.get('name'),country:fd.get('country'),city:fd.get('city'),theme:fd.get('theme'),flowerColor:fd.get('theme')==='flower'?fd.get('flowerColor'):null,season:fd.get('season'),goldenTime:fd.get('goldenTime'),note:fd.get('note'),lat:draft.lat,lng:draft.lng,photo,shadowType:shadow,custom:true};customs.push(s);localStorage.setItem(CUSTOM,JSON.stringify(customs));unlockAchievement('first','初次捕捉浪漫','紀錄第 1 個街角',20);if(s.theme==='street')unlockAchievement('street','路邊攤美學家','紀錄路邊攤',30);if(s.theme==='flower')unlockAchievement('flower','花季配色師','紀錄花朵街角',30);if(draftMarker)map.removeLayer(draftMarker);draft=null;recordMode=false;hideSelectionHint();e.currentTarget.reset();document.getElementById('recordPanel').classList.remove('open');renderMarkers();map.setView([s.lat,s.lng],15,{animate:true})});

// 光影與成就
let modalSpot=null;const lightModal=document.getElementById('lightModal'),modalDate=document.getElementById('modalDate'),modalTime=document.getElementById('modalTime');const today=new Date();modalDate.value=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
function openLight(s){if(!s)return;unlockAchievement('light','追光者','使用照片光影模擬',25);modalSpot=s;document.getElementById('modalPhoto').src=s.photo||'';lightModal.classList.add('open');updateLight()}function updateLight(){if(!modalSpot)return;const minutes=+modalTime.value;document.getElementById('modalTimeValue').textContent=`${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;const [y,m,d]=modalDate.value.split('-').map(Number),p=SunCalc.getPosition(new Date(y,m-1,d,Math.floor(minutes/60),minutes%60),modalSpot.lat,modalSpot.lng),alt=p.altitude*180/Math.PI,az=(p.azimuth*180/Math.PI+360)%360;document.getElementById('modalAngles').textContent=`方位角：${az.toFixed(1)}°　仰角：${alt.toFixed(1)}°`;const overlay=document.getElementById('lightOverlay'),shadow=document.getElementById('shadowLayer'),shift=az/360*160-80;let tint='rgba(255,255,255,0)',opacity=.18;if(alt<-6||minutes>=1050){tint='rgba(35,48,92,.58)';opacity=.72}else if(minutes<=480||minutes>=990){tint='rgba(255,145,72,.38)';opacity=.55}overlay.style.background=tint;shadow.style.opacity=opacity;const type=modalSpot.shadowType||'open';if(type==='tree'){shadow.style.background='radial-gradient(circle at 55% 42%,transparent 0 6%,rgba(20,31,20,.6) 7% 18%,transparent 20%)';shadow.style.transform=`translateX(${shift*.35}px)`}else{shadow.style.background='linear-gradient(115deg,rgba(12,18,20,.55) 0 32%,transparent 32% 72%,rgba(12,18,20,.22) 72%)';shadow.style.transform=`translateX(${shift*.5}px)`}}modalDate.oninput=updateLight;modalTime.oninput=updateLight;document.getElementById('closeLight').onclick=()=>lightModal.classList.remove('open');

function saveProgress(){localStorage.setItem(PROGRESS,JSON.stringify(progress))}function levelFor(p){return p>=500?'光影收藏家':p>=200?'街角詩人':p>=80?'感性觀察者':'街角路人'}function updateProgressUI(){document.getElementById('pointsValue').textContent=`${progress.points||0} Pts`;document.getElementById('levelTitle').textContent=levelFor(progress.points||0);document.querySelectorAll('.achievement-badge').forEach(b=>b.classList.toggle('unlocked',!!progress.badges?.[b.dataset.badge]))}function unlockAchievement(key,title,text,pts){if(progress.badges?.[key])return;progress.badges[key]=true;progress.points=(progress.points||0)+pts;saveProgress();updateProgressUI();const toast=document.getElementById('achievementToast');document.getElementById('toastTitle').textContent=`成就解鎖｜${title}`;document.getElementById('toastText').textContent=`${text}　+${pts} Pts`;toast.classList.add('show');clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>toast.classList.remove('show'),4200)}
function openSidebar(){document.getElementById('exploreSidebar').classList.add('open');document.getElementById('sidebarOverlay').classList.add('open')}function closeSidebar(){document.getElementById('exploreSidebar').classList.remove('open');document.getElementById('sidebarOverlay').classList.remove('open')}
document.getElementById('menuButton').onclick=openSidebar;document.getElementById('sidebarClose').onclick=closeSidebar;document.getElementById('sidebarOverlay').onclick=closeSidebar;
document.getElementById('openLogin').onclick=()=>document.getElementById('loginModal').classList.add('open');document.getElementById('closeLogin').onclick=()=>document.getElementById('loginModal').classList.remove('open');document.getElementById('guestLogin').onclick=()=>{document.getElementById('accountName').textContent='訪客探索模式';document.getElementById('loginModal').classList.remove('open')};document.getElementById('nicknameLogin').onclick=()=>{const n=document.getElementById('nicknameInput').value.trim();if(!n)return;document.getElementById('accountName').textContent=`${n}的感性探索`;document.querySelector('.account-avatar').textContent=n.slice(0,1);document.getElementById('loginModal').classList.remove('open')};

init();
document.getElementById('zoomInButton').addEventListener('click',function(){map.zoomIn()});
document.getElementById('zoomOutButton').addEventListener('click',function(){map.zoomOut()});

if (typeof renderLeftRailLists === 'function') renderLeftRailLists();
if (typeof init === 'function' && (!markers || !markers.length)) init();

// ===== 補回：左側快捷列按鈕與自訂清單功能 =====
const LISTS_KEY = 'sensibility-lists-v2';
const RECENT_KEY = 'sensibility-recent-v1';

let userLists = [
  { id: 'list-flower', name: '九重葛清單', icon: '🌸', spotIds: [] },
  { id: 'list-cafe', name: '順遊咖啡', icon: '☕', spotIds: [] },
  { id: 'list-snap', name: '同款打卡構圖', icon: '📸', spotIds: [] }
];
let recentIds = [];
try {
  const raw = JSON.parse(localStorage.getItem(LISTS_KEY));
  if (Array.isArray(raw) && raw.length) userLists = raw;
} catch {}
try { recentIds = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch {}

function saveListsData() {
  localStorage.setItem(LISTS_KEY, JSON.stringify(userLists));
  renderLeftRailLists();
}

function renderLeftRailLists() {
  const box = document.getElementById('railCustomLists');
  if (!box) return;
  box.innerHTML = `<div class="rail-divider"></div>` + userLists.map(l => `
    <button class="rail-btn" type="button" data-open-list="${l.id}" title="${l.name}">
      ${l.icon}
      <span style="max-width:52px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${l.name}</span>
    </button>
  `).join('');

  box.querySelectorAll('[data-open-list]').forEach(btn => {
    btn.onclick = () => {
      if (typeof closeSidebar === 'function') closeSidebar();
      openSingleListDrawer(btn.dataset.openList);
    };
  });
}

function recordRecentSpot(s) {
  if (!s || !s.id) return;
  recentIds = [s.id, ...recentIds.filter(id => id !== s.id)].slice(0, 15);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recentIds));
}

function createNewList() {
  const name = prompt('請輸入新清單名稱（例如：台中九重葛巡禮、周末咖啡）：');
  if (!name || !name.trim()) return;
  const icon = prompt('請輸入一個代表 Emoji 圖示（直接按確定預設為 📍）：', '📍') || '📍';
  userLists.unshift({
    id: 'list-' + Date.now(),
    name: name.trim(),
    icon: icon.trim().slice(0, 2) || '📍',
    spotIds: []
  });
  saveListsData();
  openSavedDrawer();
}

// 讓大卡片支援加入自訂清單與紀錄最近瀏覽
const _origOpenSpotSheet2 = openSpotSheet;
openSpotSheet = function(s) {
  recordRecentSpot(s);
  _origOpenSpotSheet2(s);
  const body = document.querySelector('#spotSheetContent .film-card-body');
  if (!body) return;

  const saveBar = document.createElement('div');
  saveBar.className = 'save-cat-pills';
  saveBar.innerHTML = userLists.map(l => {
    const isSaved = l.spotIds.includes(s.id);
    return `<button type="button" class="cat-pill ${isSaved ? 'active' : ''}" data-toggle-list="${l.id}">
      ${isSaved ? '★ ' : '☆ '}${l.icon} ${l.name}
    </button>`;
  }).join('') + `<button type="button" class="cat-pill" id="quickNewListBtn">＋ 新清單</button>`;

  body.querySelector('.place')?.after(saveBar);

  saveBar.querySelectorAll('[data-toggle-list]').forEach(btn => {
    btn.onclick = () => {
      const list = userLists.find(x => x.id === btn.dataset.toggleList);
      if (!list) return;
      if (list.spotIds.includes(s.id)) {
        list.spotIds = list.spotIds.filter(id => id !== s.id);
      } else {
        list.spotIds.push(s.id);
      }
      saveListsData();
      openSpotSheet(s);
    };
  });

  saveBar.querySelector('#quickNewListBtn')?.addEventListener('click', () => {
    createNewList();
    openSpotSheet(s);
  });
};

function openSavedDrawer() {
  const sheet = document.getElementById('spotSheet');
  const content = document.getElementById('spotSheetContent');
  const allIds = visible().map(s => s.id);

  content.innerHTML = `
    <h2>🔖 已儲存的清單</h2>
    <button class="new-list-btn" id="drawerNewListBtn" type="button">＋ 新增清單</button>
    <div>
      ${userLists.map(l => {
        const validCount = l.spotIds.filter(id => allIds.includes(id)).length;
        return `
          <div class="saved-list-row" data-view-list="${l.id}">
            <div class="saved-list-icon">${l.icon}</div>
            <div>
              <strong>${l.name}</strong>
              <div class="place">私人 · ${validCount} 個地點</div>
            </div>
          </div>`;
      }).join('')}
    </div>`;
  sheet.classList.add('open');

  content.querySelector('#drawerNewListBtn')?.addEventListener('click', createNewList);
  content.querySelectorAll('[data-view-list]').forEach(row => {
    row.onclick = () => openSingleListDrawer(row.dataset.viewList);
  });
}

function openSingleListDrawer(listId) {
  const list = userLists.find(x => x.id === listId);
  if (!list) return openSavedDrawer();
  const sheet = document.getElementById('spotSheet');
  const content = document.getElementById('spotSheetContent');
  const allSpots = visible();
  const spotsInList = list.spotIds.map(id => allSpots.find(s => s.id === id)).filter(Boolean);

  content.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
      <button type="button" id="backToListsBtn" style="border:none;background:#EFECE4;border-radius:8px;padding:4px 10px;cursor:pointer;">‹ 返回</button>
      <h2 style="margin:0;">${list.icon} ${list.name}</h2>
    </div>
    <div class="place" style="margin-bottom:14px;">私人 · ${spotsInList.length} 個地點</div>
    <div>
      ${spotsInList.length ? spotsInList.map(s => `
        <div class="drawer-spot-item" data-jump-id="${s.id}">
          <img class="drawer-spot-thumb" src="${getSnapPhotos(s)[0] || ''}" onerror="this.style.display='none'">
          <div><strong>${s.name}</strong><div class="place">${s.country || ''} · ${s.city || ''}</div></div>
        </div>`).join('') : '<p style="color:#7A7165;font-size:13px;">這個清單還是空的，點擊地圖上的景點即可加入！</p>'}
    </div>`;
  sheet.classList.add('open');

  content.querySelector('#backToListsBtn')?.addEventListener('click', openSavedDrawer);
  content.querySelectorAll('[data-jump-id]').forEach(item => {
    item.onclick = () => {
      const target = allSpots.find(x => x.id === item.dataset.jumpId);
      if (target) { map.flyTo([target.lat, target.lng], 15); openSpotSheet(target); }
    };
  });
}

function openRecentDrawer() {
  const sheet = document.getElementById('spotSheet');
  const content = document.getElementById('spotSheetContent');
  const allSpots = visible();
  const list = recentIds.map(id => allSpots.find(s => s.id === id)).filter(Boolean);

  content.innerHTML = `
    <h2>🕒 最近瀏覽的街角</h2>
    <div style="margin-top:12px;">
      ${list.length ? list.map(s => `
        <div class="drawer-spot-item" data-jump-id="${s.id}">
          <img class="drawer-spot-thumb" src="${getSnapPhotos(s)[0] || ''}" onerror="this.style.display='none'">
          <div><strong>${s.name}</strong><div class="place">${s.country || ''} · ${s.city || ''}</div></div>
        </div>`).join('') : '<p style="color:#7A7165;font-size:13px;">還沒有瀏覽紀錄，點擊地圖上的地標開始探索吧！</p>'}
    </div>`;
  sheet.classList.add('open');

  content.querySelectorAll('[data-jump-id]').forEach(item => {
    item.onclick = () => {
      const target = allSpots.find(x => x.id === item.dataset.jumpId);
      if (target) { map.flyTo([target.lat, target.lng], 15); openSpotSheet(target); }
    };
  });
}

function openAchievementsDrawer() {
  const sheet = document.getElementById('spotSheet');
  const content = document.getElementById('spotSheetContent');
  content.innerHTML = `
    <h2>🏅 感性點數與成就牆</h2>
    <div class="points-row" style="margin:14px 0;">
      <div><span>目前累積</span><strong>${progress.points || 0} Pts</strong></div>
      <div class="level-badge">${document.getElementById('levelTitle')?.textContent || '街角路人'}</div>
    </div>
    <div class="badge-grid">
      <div class="achievement-badge ${progress.badges?.first ? 'unlocked' : ''}"><span>🌷</span><strong>初次捕捉浪漫</strong><small>紀錄第 1 個街角</small></div>
      <div class="achievement-badge ${progress.badges?.street ? 'unlocked' : ''}"><span>🍜</span><strong>路邊攤美學家</strong><small>紀錄路邊攤</small></div>
      <div class="achievement-badge ${progress.badges?.flower ? 'unlocked' : ''}"><span>🌸</span><strong>花季配色師</strong><small>紀錄花朵街角</small></div>
      <div class="achievement-badge ${progress.badges?.light ? 'unlocked' : ''}"><span>☀️</span><strong>追光者</strong><small>使用照片光影模擬</small></div>
    </div>`;
  sheet.classList.add('open');
}

// 正式綁定左側三個按鈕與側邊欄按鈕
document.getElementById('railMenuBtn')?.addEventListener('click', () => {
  document.getElementById('exploreSidebar')?.classList.add('open');
  document.getElementById('sidebarOverlay')?.classList.add('open');
});
document.getElementById('railSavedBtn')?.addEventListener('click', () => {
  document.getElementById('exploreSidebar')?.classList.remove('open');
  document.getElementById('sidebarOverlay')?.classList.remove('open');
  openSavedDrawer();
});
document.getElementById('railRecentBtn')?.addEventListener('click', () => {
  document.getElementById('exploreSidebar')?.classList.remove('open');
  document.getElementById('sidebarOverlay')?.classList.remove('open');
  openRecentDrawer();
});
document.getElementById('sidebarSavedBtn')?.addEventListener('click', () => {
  document.getElementById('exploreSidebar')?.classList.remove('open');
  document.getElementById('sidebarOverlay')?.classList.remove('open');
  openSavedDrawer();
});
document.getElementById('sidebarRecentBtn')?.addEventListener('click', () => {
  document.getElementById('exploreSidebar')?.classList.remove('open');
  document.getElementById('sidebarOverlay')?.classList.remove('open');
  openRecentDrawer();
});
document.getElementById('openFullAchievements')?.addEventListener('click', () => {
  document.getElementById('exploreSidebar')?.classList.remove('open');
  document.getElementById('sidebarOverlay')?.classList.remove('open');
  openAchievementsDrawer();
});

renderLeftRailLists();

// ===== Supabase 初始化（請到 supabase.com 免費建專案並填入這兩個值） =====
const SUPABASE_URL = '你的_SUPABASE_PROJECT_URL';
const SUPABASE_ANON_KEY = '你的_SUPABASE_ANON_KEY';
const sb = (window.supabase && SUPABASE_URL.startsWith('http'))
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

let currentUser = null; // 儲存目前登入的全球用戶資訊

// 更新側邊欄的帳號顯示狀態
function updateAccountUI(user) {
  currentUser = user;
  const nameEl = document.getElementById('accountName');
  const subEl = document.querySelector('.account-subtitle');
  const avatarEl = document.querySelector('.account-avatar');
  const openBtn = document.getElementById('openLogin');

  if (user) {
    const displayName = user.user_metadata?.nickname || user.email.split('@')[0];
    if (nameEl) nameEl.textContent = displayName;
    if (subEl) subEl.textContent = user.email;
    if (avatarEl) avatarEl.textContent = displayName.charAt(0).toUpperCase();
    if (openBtn) openBtn.textContent = '登出帳號';
  } else {
    if (nameEl) nameEl.textContent = '訪客探索模式';
    if (subEl) subEl.textContent = '免登入即可使用';
    if (avatarEl) avatarEl.textContent = '訪';
    if (openBtn) openBtn.textContent = '登入 / 註冊';
  }
}

// 綁定登入彈窗事件
function initAuth() {
  const modal = document.getElementById('loginModal');
  const msgEl = document.getElementById('authMsg');
  const openBtn = document.getElementById('openLogin');

  // 點擊側邊欄「登入 / 註冊」或「登出帳號」
  openBtn?.addEventListener('click', async () => {
    if (currentUser && sb) {
      await sb.auth.signOut();
      updateAccountUI(null);
      return;
    }
    if (msgEl) msgEl.textContent = '';
    modal?.classList.add('open');
  });

  document.getElementById('closeLogin')?.addEventListener('click', () => modal?.classList.remove('open'));
  document.getElementById('guestLogin')?.addEventListener('click', () => modal?.classList.remove('open'));

  // 註冊新帳號
  document.getElementById('btnSignUp')?.addEventListener('click', async () => {
    if (!sb) return (msgEl.textContent = '請先在 app.js 填入 Supabase 網址與金鑰');
    const nickname = document.getElementById('authNickname').value.trim();
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;

    if (!email || password.length < 6) return (msgEl.textContent = '請輸入有效 Email 與至少 6 碼密碼');
    msgEl.textContent = '註冊處理中...';

    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { data: { nickname: nickname || email.split('@')[0] } }
    });

    if (error) {
      msgEl.textContent = '註冊失敗：' + error.message;
    } else {
      msgEl.style.color = '#2c6e49';
      msgEl.textContent = '註冊成功！已自動為您登入。';
      updateAccountUI(data.user);
      setTimeout(() => modal?.classList.remove('open'), 800);
    }
  });

  // 立即登入
  document.getElementById('btnSignIn')?.addEventListener('click', async () => {
    if (!sb) return (msgEl.textContent = '請先在 app.js 填入 Supabase 網址與金鑰');
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;

    if (!email || !password) return (msgEl.textContent = '請輸入 Email 與密碼');
    msgEl.textContent = '驗證中...';

    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      msgEl.style.color = '#ce176f';
      msgEl.textContent = '登入失敗：帳號或密碼錯誤';
    } else {
      updateAccountUI(data.user);
      modal?.classList.remove('open');
    }
  });

  // 網頁重新整理時，自動恢復登入狀態
  if (sb) {
    sb.auth.getSession().then(({ data }) => {
      if (data?.session?.user) updateAccountUI(data.session.user);
    });
  }
}

initAuth();

{
const SUPABASE_URL = 'https://udnogmlroodlrgxefsws.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_I4oosNpbCDBOdLmhEnDzng_BB2wVXij';
}

