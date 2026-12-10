const map=L.map('map',{zoomControl:true,minZoom:2}).setView([23.9738,120.9820],7);

/* ===== 底圖圖層 ===== */
const street=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; OpenStreetMap',maxZoom:19});
const satellite=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri, Maxar, Earthstar',maxZoom:19});
street.addTo(map);
L.control.layers({'平面街道':street,'衛星實景':satellite},null,{position:'topright',collapsed:true}).addTo(map);

/* ===== 資料與狀態 ===== */
const CUSTOM_KEY='sensibility-map-custom-spots-v1';
const HIDDEN_KEY='hiddenSpots';
const DELETED_KEY='deletedIds';
let defaultSpots=[],customSpots=[],hiddenSpots=[],markers=[],activeTheme='all';
let recordMode=false,draft=null,draftMarker=null,currentSpot=null,locationMarker=null,locationCircle=null;
try{customSpots=JSON.parse(localStorage.getItem(CUSTOM_KEY)||'[]')}catch{customSpots=[]}
try{hiddenSpots=JSON.parse(localStorage.getItem(HIDDEN_KEY)||'[]')}catch{hiddenSpots=[]}

function deletedIds(){try{return JSON.parse(localStorage.getItem(DELETED_KEY)||'[]')}catch{return[]}}
function saveCustom(){localStorage.setItem(CUSTOM_KEY,JSON.stringify(customSpots))}
function saveHidden(){localStorage.setItem(HIDDEN_KEY,JSON.stringify(hiddenSpots))}
function allVisibleSpots(){return [...defaultSpots,...customSpots].filter(s=>!hiddenSpots.some(h=>h.id===s.id)&&!deletedIds().includes(s.id))}
function filteredSpots(){const visible=allVisibleSpots();return activeTheme==='all'?visible:visible.filter(s=>s.theme===activeTheme)}

/* ===== 主題圖釘 ===== */
function markerIconFor(spot){
  const config={
    flower:{icon:'🌸',theme:'flower'},
    street:{icon:'🍜',theme:'street'},
    night:{icon:'🌙',theme:'night'},
    daily:{icon:'☀️',theme:'daily'},
    partner:{icon:'☕',theme:'partner'}
  };
  const item=config[spot.theme]||config.daily;
  const badge=spot.theme==='partner'||spot.partner?'<span class="partner-badge">合作</span>':'';
  return L.divIcon({className:'',iconSize:[42,42],iconAnchor:[21,42],popupAnchor:[0,-42],html:`<div class="theme-marker-wrap ${item.theme}"><span>${item.icon}</span>${badge}</div>`});
}

/* ===== 花朵穿搭建議 ===== */
function outfitSuggestion(color){
  return {
    bougainvillea:{title:'洋紅九重葛穿搭建議',text:'米白、淺丹寧或燕麥色可柔化鮮豔花牆，建議搭小面積深藍。'},
    cassia:{title:'金黃阿勃勒穿搭建議',text:'推薦白色、天空藍或薄荷綠，讓金黃色花景更加清新明亮。'},
    chinaberry:{title:'淡紫苦楝穿搭建議',text:'適合灰藍、奶茶或深炭色，上身可保留一點柔粉灰。'},
    snow:{title:'雪白流蘇穿搭建議',text:'日系米白、霧藕粉或淺灰綠能襯托雪白花瓣的柔亮質感。'}
  }[color]||{title:'花朵穿搭建議',text:'米白、淺丹寧或燕麥色適合多數花牆。'};
}

/* ===== 合作店家距離 ===== */
function distanceKm(a,b){
  const rad=x=>x*Math.PI/180;
  const dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);
  const lat1=rad(a.lat),lat2=rad(b.lat);
  const h=Math.sin(dLat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLng/2)**2;
  return 6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
}

function partnerSectionFor(spot){
  const partners=allVisibleSpots().filter(s=>s.theme==='partner'&&s.id!==spot.id);
  const nearby=partners.map(p=>({...p,distance:distanceKm(spot,p)})).filter(p=>p.distance<=1).sort((a,b)=>a.distance-b.distance);
  if(!nearby.length)return '<div class="partner-section"><h3>周邊順遊・感性補給站（特約合作）</h3><div class="no-partner">附近 1 公里內暫無特約合作店家</div></div>';
  return `<div class="partner-section"><h3>周邊順遊・感性補給站（特約合作）</h3>${nearby.map(p=>`<div class="partner-item"><span class="partner-name">☕ ${p.name}</span><span class="partner-distance">約 ${p.distance<0.1?(p.distance*1000).toFixed(0)+' 公尺':p.distance.toFixed(2)+' 公里'}</span><span class="partner-offer">合作優惠：${p.offer||'出示地圖享優惠'}</span></div>`).join('')}</div>`;
}

/* ===== 資訊卡片 ===== */
function cardFor(spot){
  const photo=spot.photo?`<div class="film-card-photo-frame" data-light="true"><img class="film-card-photo" src="${spot.photo}" alt="${spot.name}"></div>`:'';
  let outfit='';
  if(spot.theme==='flower'&&spot.flowerColor){const suggestion=outfitSuggestion(spot.flowerColor);outfit=`<div class="outfit-card"><strong>${suggestion.title}</strong><br>${suggestion.text}</div>`}
  return `<article class="film-card">${photo}<div class="film-card-body"><h2>${spot.name}</h2><div class="place">${spot.country||''} · ${spot.city||''}</div><dl><dt>推薦季節</dt><dd>${spot.season||'未指定'}</dd><dt>黃金時間</dt><dd>${spot.goldenTime||spot.time||'未指定'}</dd><dt>感性筆記</dt><dd>${spot.note||'尚無筆記'}</dd></dl>${outfit}${spot.photo?'<button class="light-button" data-light="true">進入光影模擬</button>':''}${partnerSectionFor(spot)}<div class="card-actions"><button class="navigate-button" data-navigate="true">導航前往</button><button class="delete-button" data-delete="true">刪除地點</button></div></div></article>`;
}

/* ===== 地圖圖釘 ===== */
function renderMarkers(){
  markers.forEach(marker=>marker.remove());markers=[];
  filteredSpots().forEach(spot=>{
    const marker=L.marker([spot.lat,spot.lng],{icon:markerIconFor(spot)}).bindPopup(cardFor(spot),{maxWidth:280,className:'sensibility-popup'}).addTo(map);
    marker.sensibilitySpot=spot;
    marker.on('click',()=>{currentSpot=spot;map.setView([spot.lat,spot.lng],15,{animate:true,duration:.8});marker.getElement()?.classList.add('active-marker')});
    markers.push(marker);
  });
}

/* ===== 初始資料 ===== */
async function init(){
  const response=await fetch('spots.json');
  const spots=await response.json();
  defaultSpots=spots.map(spot=>({...spot,goldenTime:spot.time||spot.goldenTime||'',shadowType:'open'}));
  renderMarkers();updateHiddenButton();
}

/* ===== 主題篩選與搜尋 ===== */
const themeNames={flower:'花朵',street:'台味路邊攤',night:'夜景',partner:'特約小店',daily:'日常光影'};
document.querySelectorAll('.season-chip').forEach(chip=>chip.addEventListener('click',()=>{
  document.querySelectorAll('.season-chip').forEach(item=>item.classList.remove('active'));
  chip.classList.add('active');activeTheme=chip.dataset.theme;renderMarkers();
}));

document.getElementById('placeSearchForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const query=document.getElementById('placeSearchInput').value.trim();if(!query)return;
  const match=allVisibleSpots().find(spot=>spot.name.includes(query)||`${spot.name} ${spot.city||''} ${spot.country||''}`.includes(query));
  if(match){currentSpot=match;map.flyTo([match.lat,match.lng],15,{duration:.9});setTimeout(()=>markers.find(marker=>Math.abs(marker.getLatLng().lat-match.lat)<0.00001&&Math.abs(marker.getLatLng().lng-match.lng)<0.00001)?.openPopup(),700);return}
  try{const response=await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,{headers:{'Accept-Language':'zh-TW'}});const results=await response.json();if(results[0])map.flyTo([Number(results[0].lat),Number(results[0].lon)],15,{duration:1})}catch(error){console.warn(error)}
});

/* ===== 資訊卡片操作 ===== */
map.on('popupopen',event=>{
  if(event.popup._source?.sensibilitySpot)currentSpot=event.popup._source.sensibilitySpot;
  const element=event.popup.getElement();
  element?.querySelector('[data-navigate]')?.addEventListener('click',()=>openNavigation(currentSpot));
  element?.querySelector('[data-delete]')?.addEventListener('click',()=>hideSpot(currentSpot));
  element?.querySelector('[data-light]')?.addEventListener('click',()=>openLightModal(currentSpot));
});

function openNavigation(spot){if(!spot)return;document.getElementById('navigationModal').classList.add('open');document.getElementById('navigationConfirm').onclick=()=>window.open(`https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lng}`,'_blank','noopener')}
document.getElementById('navigationCancel').onclick=()=>document.getElementById('navigationModal').classList.remove('open');
document.getElementById('navigationModal').onclick=event=>{if(event.target.id==='navigationModal')event.currentTarget.classList.remove('open')};

/* ===== 隱藏清單與復原 ===== */
function updateHiddenButton(){document.getElementById('hiddenButton').textContent=`已隱藏地點 (${hiddenSpots.length})`}
function hideSpot(spot){if(!spot)return;if(confirm(`確定要隱藏「${spot.name}」嗎？可在回收桶復原。`)){hiddenSpots.push({...spot});saveHidden();if(spot.custom){customSpots=customSpots.filter(item=>item.id!==spot.id);saveCustom()}else{const ids=deletedIds();if(!ids.includes(spot.id))localStorage.setItem(DELETED_KEY,JSON.stringify([...ids,spot.id]))}map.closePopup();renderMarkers();updateHiddenButton();renderHiddenList()}}
function renderHiddenList(){const box=document.getElementById('hiddenList');box.innerHTML='';if(!hiddenSpots.length){box.innerHTML='<p>目前沒有隱藏地點。</p>';return}hiddenSpots.forEach(spot=>{const item=document.createElement('div');item.className='hidden-item';item.innerHTML=`${spot.photo?`<img class="hidden-thumb" src="${spot.photo}" alt="">`:'<div class="hidden-thumb"></div>'}<div><strong>${spot.name}</strong><div style="font-size:12px;color:#777">${spot.country||''} · ${spot.city||''}</div></div><button data-restore="${spot.id}">復原</button>`;box.appendChild(item)})}
function restoreSpot(id){const restored=hiddenSpots.find(spot=>spot.id===id);if(!restored)return;hiddenSpots=hiddenSpots.filter(spot=>spot.id!==id);saveHidden();localStorage.setItem(DELETED_KEY,JSON.stringify(deletedIds().filter(value=>value!==id)));if(restored.custom&&!customSpots.some(spot=>spot.id===id)){customSpots.push(restored);saveCustom()}updateHiddenButton();renderHiddenList();renderMarkers()}
document.getElementById('hiddenButton').onclick=()=>{renderHiddenList();document.getElementById('hiddenModal').classList.add('open')};
document.getElementById('closeHidden').onclick=()=>document.getElementById('hiddenModal').classList.remove('open');
document.getElementById('hiddenModal').onclick=event=>{if(event.target.id==='hiddenModal')event.currentTarget.classList.remove('open')};
document.getElementById('hiddenList').addEventListener('click',event=>{const button=event.target.closest('[data-restore]');if(button)restoreSpot(button.dataset.restore)});
document.getElementById('clearHidden').onclick=()=>{if(confirm('確定清空已隱藏清單嗎？')){const customIds=new Set(hiddenSpots.filter(spot=>spot.custom).map(spot=>spot.id));customSpots=customSpots.filter(spot=>!customIds.has(spot.id));saveCustom();hiddenSpots=[];saveHidden();updateHiddenButton();renderHiddenList();renderMarkers()}};

/* ===== 自由選點與新增地點 ===== */
async function reverseGeocode(lat,lng){try{const response=await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=10&addressdetails=1`,{headers:{'Accept-Language':'zh-TW'}});const result=await response.json(),address=result.address||{};const country=document.querySelector('[name="country"]'),city=document.querySelector('[name="city"]');if(address.country&&country)country.value=address.country;if(address.city||address.town||address.village||address.municipality||address.county||address.state_district||address.state&&city)city.value=address.city||address.town||address.village||address.municipality||address.county||address.state_district||address.state}catch(error){console.warn(error)}}
function resizePhoto(file){return new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>{const image=new Image();image.onload=()=>{const scale=Math.min(1,1200/image.width,800/image.height),canvas=document.createElement('canvas');canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/jpeg',.82))};image.src=reader.result};reader.readAsDataURL(file)})}
function analyzePhoto(file){return new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>{const image=new Image();image.onload=()=>{const canvas=document.createElement('canvas');canvas.width=96;canvas.height=96;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,96,96);const pixels=ctx.getImageData(0,0,96,96).data;let green=0,lum=0,sq=0,n=0;for(let i=0;i<pixels.length;i+=16){const r=pixels[i],g=pixels[i+1],b=pixels[i+2];if(g>r*1.12&&g>b*1.08)green++;const v=(r+g+b)/3;lum+=v;sq+=v*v;n++}const mean=lum/n,contrast=Math.sqrt(Math.max(0,sq/n-mean*mean));resolve(green/n>.16?'tree':contrast>48?'building':'open')};image.src=reader.result};reader.readAsDataURL(file)})}

const themeSelect=document.getElementById('themeSelect');
const flowerFields=document.getElementById('flowerFields');
const flowerSelect=document.querySelector('[name="flowerColor"]');
function updateFlowerPreview(){const suggestion=outfitSuggestion(flowerSelect.value);document.getElementById('outfitPreview').innerHTML=`<strong>${suggestion.title}</strong><br>${suggestion.text}`}
themeSelect.addEventListener('change',()=>{const isFlower=themeSelect.value==='flower';flowerFields.hidden=!isFlower;document.getElementById('outfitPreview').hidden=!isFlower;if(isFlower)updateFlowerPreview()});
flowerSelect.addEventListener('change',updateFlowerPreview);

document.getElementById('recordButton').onclick=()=>{recordMode=true;draft=null;document.getElementById('selectionBanner').classList.add('active');document.getElementById('recordPanel').classList.add('open')};
document.getElementById('closeRecord').onclick=()=>{recordMode=false;document.getElementById('selectionBanner').classList.remove('active');document.getElementById('recordPanel').classList.remove('open');if(draftMarker){map.removeLayer(draftMarker);draftMarker=null}};
map.on('click',async event=>{if(!recordMode)return;draft={lat:event.latlng.lat,lng:event.latlng.lng};if(draftMarker)map.removeLayer(draftMarker);draftMarker=L.marker([draft.lat,draft.lng],{icon:markerIconFor({theme:'daily'})}).addTo(map);map.setView([draft.lat,draft.lng],15,{animate:true});await reverseGeocode(draft.lat,draft.lng)});
document.getElementById('recordSearchButton').onclick=async()=>{const query=document.getElementById('recordPlaceSearch').value.trim();if(!query)return;const response=await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,{headers:{'Accept-Language':'zh-TW'}});const results=await response.json();if(results[0]){draft={lat:Number(results[0].lat),lng:Number(results[0].lon)};if(draftMarker)map.removeLayer(draftMarker);draftMarker=L.marker([draft.lat,draft.lng],{icon:markerIconFor({theme:'daily'})}).addTo(map);map.setView([draft.lat,draft.lng],15,{animate:true});await reverseGeocode(draft.lat,draft.lng)}};

document.getElementById('recordForm').addEventListener('submit',async event=>{event.preventDefault();if(!draft)return alert('請先點擊地圖或搜尋地名選定位置');const form=new FormData(event.currentTarget),file=document.getElementById('recordPhoto').files[0];let photo='',shadowType='open';if(file){photo=await resizePhoto(file);shadowType=await analyzePhoto(file)}const spot={id:`custom-${Date.now()}`,name:form.get('name'),country:form.get('country'),city:form.get('city'),theme:form.get('theme'),flowerColor:form.get('theme')==='flower'?form.get('flowerColor'):null,season:form.get('season'),goldenTime:form.get('goldenTime'),note:form.get('note'),lat:draft.lat,lng:draft.lng,photo,shadowType,custom:true};customSpots.push(spot);saveCustom();if(draftMarker)map.removeLayer(draftMarker);draftMarker=null;draft=null;recordMode=false;event.currentTarget.reset();document.getElementById('flowerFields').hidden=true;document.getElementById('outfitPreview').hidden=true;document.getElementById('recordPanel').classList.remove('open');document.getElementById('selectionBanner').classList.remove('active');renderMarkers();map.setView([spot.lat,spot.lng],15,{animate:true})});

/* ===== 現在位置 ===== */
document.getElementById('locateButton').onclick=()=>{if(!navigator.geolocation){fallbackLocation();return}navigator.geolocation.getCurrentPosition(position=>showLocation(position.coords.latitude,position.coords.longitude,position.coords.accuracy),fallbackLocation,{enableHighAccuracy:true,timeout:10000,maxAge:60000})};
function fallbackLocation(){showLocation(24.147736,120.673648,80)}
function showLocation(lat,lng,accuracy){map.flyTo([lat,lng],16,{duration:1.2});if(locationCircle)map.removeLayer(locationCircle);if(locationMarker)map.removeLayer(locationMarker);locationCircle=L.circle([lat,lng],{radius:Math.max(accuracy||18,18),color:'#1a73e8',fillColor:'#4285f4',fillOpacity:.16,weight:2,interactive:false}).addTo(map);locationMarker=L.circleMarker([lat,lng],{radius:7,color:'#fff',weight:2,fillColor:'#1a73e8',fillOpacity:1}).addTo(map);if(recordMode){draft={lat,lng};if(draftMarker)map.removeLayer(draftMarker);draftMarker=L.marker([lat,lng],{icon:markerIconFor({theme:'daily'})}).addTo(map);reverseGeocode(lat,lng)}}

/* ===== SunCalc 全螢幕光影 ===== */
let modalSpot=null;
const lightModal=document.getElementById('lightModal'),modalDate=document.getElementById('modalDate'),modalTime=document.getElementById('modalTime');
const today=new Date();modalDate.value=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
function openLightModal(spot){if(!spot)return;modalSpot=spot;document.getElementById('modalPhoto').src=spot.photo||'';lightModal.classList.add('open');updateLight()}
function updateLight(){if(!modalSpot)return;const minutes=Number(modalTime.value);document.getElementById('modalTimeValue').textContent=`${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;const [year,month,day]=modalDate.value.split('-').map(Number),position=SunCalc.getPosition(new Date(year,month-1,day,Math.floor(minutes/60),minutes%60),modalSpot.lat,modalSpot.lng);const altitude=position.altitude*180/Math.PI,azimuth=(position.azimuth*180/Math.PI+360)%360;document.getElementById('modalAngles').textContent=`方位角：${azimuth.toFixed(1)}°　仰角：${altitude.toFixed(1)}°`;const overlay=document.getElementById('lightOverlay'),shadow=document.getElementById('shadowLayer'),shift=(azimuth/360)*160-80;let tint='rgba(255,255,255,0)',opacity=.18;if(altitude<-6||minutes>=1050){tint='rgba(35,48,92,.58)';opacity=.72}else if(minutes<=480||minutes>=990){tint='rgba(255,145,72,.38)';opacity=.55}else if(altitude>=55){tint='rgba(255,250,220,.12)';opacity=.24}overlay.style.background=tint;shadow.style.opacity=opacity;const type=modalSpot.shadowType||'open';if(type==='tree'){shadow.style.background=`radial-gradient(circle at ${50+shift/3}% 42%,transparent 0 5%,rgba(20,31,20,.68) 6% 9%,transparent 10% 14%,rgba(20,31,20,.55) 15% 20%,transparent 21%)`;shadow.style.transform=`translateX(${shift*.35}px) scale(${1+Math.max(0,55-altitude)/120}) rotate(${azimuth/8}deg)`}else if(type==='building'){shadow.style.background='linear-gradient(115deg,rgba(12,18,20,.75) 0 32%,transparent 32% 58%,rgba(12,18,20,.38) 58% 72%,transparent 72%)';shadow.style.transform=`translateX(${shift*.8}px) rotate(${-18+azimuth/10}deg)`}else{shadow.style.background='radial-gradient(circle at 50% 18%,rgba(255,255,255,.12),transparent 58%)';shadow.style.transform=`translateX(${shift*.18}px)`}}
modalDate.oninput=updateLight;modalTime.oninput=updateLight;document.getElementById('closeLight').onclick=()=>lightModal.classList.remove('open');lightModal.onclick=event=>{if(event.target===lightModal)lightModal.classList.remove('open')};

init();
