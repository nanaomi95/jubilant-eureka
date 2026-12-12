const map = L.map('map', { zoomControl: false, minZoom: 2 }).setView([23.9738, 120.9820], 7);
const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap', maxZoom: 19 });
const satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles &copy; Esri', maxZoom: 19 });
street.addTo(map);

let isSat = false;
const layerBtn = L.control({ position: 'bottomleft' });
layerBtn.onAdd = () => {
  const b = L.DomUtil.create('button', 'zoom-button');
  b.innerHTML = '🗺️';
  b.title = '切換街道/衛星';
  b.onclick = e => {
    L.DomEvent.stopPropagation(e);
    isSat = !isSat;
    isSat ? (map.removeLayer(street), satellite.addTo(map)) : (map.removeLayer(satellite), street.addTo(map));
  };
  return b;
};
layerBtn.addTo(map);

const CUSTOM = 'sensibility-map-custom-spots-v1', HIDDEN = 'hiddenSpots', DELETED = 'deletedIds', PROGRESS = 'sensibility-progress-v1';
let defaults = [], customs = [], hidden = [], markers = [], theme = 'all', season = 'all', recordMode = false, draft = null, draftMarker = null, currentSpot = null, gpsMarker = null, gpsCircle = null;

try { customs = JSON.parse(localStorage.getItem(CUSTOM) || '[]'); } catch { customs = []; }
try { hidden = JSON.parse(localStorage.getItem(HIDDEN) || '[]'); } catch { hidden = []; }
let progress = { points: 0, badges: {} };
try { progress = { points: 0, badges: {}, ...JSON.parse(localStorage.getItem(PROGRESS) || '{}') }; } catch {}

const deleted = () => { try { return JSON.parse(localStorage.getItem(DELETED) || '[]'); } catch { return []; } };
const visible = () => [...defaults, ...customs].filter(s => !hidden.some(h => h.id === s.id) && !deleted().includes(s.id));
const filtered = () => visible().filter(s => (theme === 'all' || s.theme === theme) && (season === 'all' || (s.season || '').includes(season)));

// 內建保底地標（確保即使 spots.json 載入失敗，地圖上依然有初始地標）
const FALLBACK_SPOTS = [
  { id: 'def-1', name: '審計新村紅磚花牆', country: '台灣', city: '台中市', theme: 'flower', flowerColor: 'bougainvillea', season: '春季、秋季', goldenTime: '15:30 - 17:00', note: '午後四點的斜射陽光穿過老宿舍紅磚牆，洋紅九重葛與斑駁光影最有台灣感性。', lat: 24.1449, lng: 120.6626 },
  { id: 'def-2', name: '模範市場巷弄牛肉麵攤', country: '台灣', city: '台中市', theme: 'street', season: '四季皆宜', goldenTime: '17:30 - 19:00', note: '黃昏微藍天色搭配路邊攤暖黃燈泡與塑膠紅椅，充滿日常電影感。', lat: 24.1482, lng: 120.6645 },
  { id: 'def-3', name: '大稻埕迪化街老宅咖啡', country: '台灣', city: '台北市', theme: 'partner', partner: true, offer: '出示感性地圖享手沖咖啡折 20 元', season: '春季、冬季', goldenTime: '14:00 - 16:30', note: '磨石子地板與木框老窗，適合拍完街景後進來歇腳補給。', lat: 25.0558, lng: 121.5097 },
  { id: 'def-4', name: '神農街燈籠夜色巷口', country: '台灣', city: '台南市', theme: 'night', season: '秋季、冬季', goldenTime: '18:30 - 21:00', note: '老街紅燈籠亮起時的暖色光暈與木造老屋線條。', lat: 22.9975, lng: 120.1965 }
];

function markerIcon(s) {
  const c = { flower: ['🌸', 'flower'], street: ['🍜', 'street'], night: ['🌙', 'night'], daily: ['☀️', 'daily'], partner: ['☕', 'partner'] }[s.theme] || ['☀️', 'daily'];
  const badge = s.theme === 'partner' || s.partner ? '<span class="partner-badge">合作</span>' : '';
  return L.divIcon({
    className: '',
    iconSize: [42, 42],
    iconAnchor: [21, 42],
    popupAnchor: [0, -42],
    html: `<div class="theme-marker-wrap ${c[1]}"><span>${c[0]}</span>${badge}</div>`
  });
}

function outfit(color) {
  const m = {
    bougainvillea: ['洋紅九重葛穿搭建議', '米白、淺丹寧或燕麥色柔化花牆。'],
    cassia: ['金黃阿勃勒穿搭建議', '白色、天空藍或薄荷綠清新亮麗。'],
    chinaberry: ['淡紫苦楝穿搭建議', '灰藍、奶茶或深炭色柔和搭配。'],
    snow: ['雪白流蘇穿搭建議', '米白、霧藕粉或淺灰綠襯托花瓣。']
  };
  return m[color] || ['花朵穿搭建議', '米白、淺丹寧或燕麥色適合花牆。'];
}

function km(a, b) {
  const rad = x => x * Math.PI / 180, dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng), p = rad(a.lat), q = rad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(p) * Math.cos(q) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function partnerSection(s) {
  const near = visible().filter(p => p.theme === 'partner' && p.id !== s.id).map(p => ({ ...p, distance: km(s, p) })).filter(p => p.distance <= 1).sort((a, b) => a.distance - b.distance);
  if (!near.length) return '<div class="partner-section"><h3>周邊順遊・感性補給站（特約合作）</h3><div>附近暫無特約店家</div></div>';
  return `<div class="partner-section"><h3>周邊順遊・感性補給站（特約合作）</h3>${near.map(p => `<div class="partner-item"><strong>${p.name}</strong><span>約 ${p.distance < .1 ? (p.distance * 1000).toFixed(0) + ' 公尺' : p.distance.toFixed(2) + ' 公里'}</span><span class="partner-offer">合作優惠：${p.offer || '出示地圖享優惠'}</span></div>`).join('')}</div>`;
}

function getSnapPhotos(s) {
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem('snap-photos-' + s.id) || '[]'); } catch {}
  const base = s.photos && s.photos.length ? s.photos : (s.photo ? [s.photo] : []);
  return [...saved, ...base.filter(u => u && !u.includes('unsplash.com'))];
}

function card(s) {
  const photos = getSnapPhotos(s);
  const p0 = photos[0] || '', p1 = photos[1] || '';
  let photoHtml = '';
  if (photos.length === 0) {
    photoHtml = `
      <div class="snap-empty-state">
        <div style="font-size:28px;margin-bottom:6px;">📷</div>
        <div style="font-weight:700;color:#4A443B;margin-bottom:4px;">還沒有人來過這裡留下照片</div>
        <div style="font-size:12px;margin-bottom:12px;">成為第一個分享這個街角光影的人吧！</div>
        <button type="button" data-upload="true" style="padding:8px 18px;border:none;border-radius:99px;background:#e3f2fd;color:#1565c0;font-weight:700;cursor:pointer;">📷＋ 新增相片</button>
      </div>`;
  } else {
    photoHtml = `
      <div class="snap-gallery">
        <div class="snap-main" data-light="true">
          <img src="${p0}" onerror="this.style.display='none'">
          <span class="snap-tag">☀️ 光影預覽</span>
        </div>
        <div class="snap-side">
          <div class="snap-sub" data-all-photos="true">
            <img src="${p1 || p0}" onerror="this.style.display='none'">
            <div class="snap-more-overlay"><span>🖼️</span><span>全部顯示 (${photos.length})</span></div>
          </div>
          <div class="snap-sub" data-upload="true">
            <div class="snap-add-box"><span style="font-size:22px;">📷＋</span><span>新增相片</span></div>
          </div>
        </div>
      </div>`;
  }

  let style = '';
  if (s.theme === 'flower' && s.flowerColor) {
    const o = outfit(s.flowerColor);
    style = `<div class="outfit-card"><strong>👗 ${o[0]}</strong><br>${o[1]}</div>`;
  }

  return `<article class="film-card sheet-mode"><div class="film-card-body">
    <h2>${s.name}</h2>
    <div class="place">${s.country || ''} · ${s.city || ''}</div>
    ${photoHtml}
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

function handleSnapUpload(file, spot) {
  if (!file || !spot) return;
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement('canvas');
      const maxW = 800;
      const scale = Math.min(1, maxW / img.width);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL('image/jpeg', 0.78);
      let saved = [];
      try { saved = JSON.parse(localStorage.getItem('snap-photos-' + spot.id) || '[]'); } catch {}
      saved.unshift(compressed);
      localStorage.setItem('snap-photos-' + spot.id, JSON.stringify(saved.slice(0, 30)));
      spot.photo = compressed;

      const publicUrl = await uploadPhotoToCloud(compressed, spot.id);
      const updatedPhotos = [...getSnapPhotos(spot), publicUrl];
      spot.photos = updatedPhotos;
      if (sb) {
        await sb.from('spots').update({ photos: updatedPhotos }).eq('id', spot.id);
      }

      openSpotSheet(spot);
      if (typeof renderInspirationWall === 'function') renderInspirationWall();
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

// ===== 自訂清單與最近瀏覽 =====
const LISTS_KEY = 'sensibility-lists-v2';
const RECENT_KEY = 'sensibility-recent-v1';

let userLists = [
  { id: 'list-default', name: '收藏的街角', icon: '★', spotIds: [] },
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
  pushUserProfile();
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
      closeSidebar();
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
  userLists.push({
    id: 'list-' + Date.now(),
    name: name.trim(),
    icon: icon.trim().slice(0, 2) || '📍',
    spotIds: []
  });
  saveListsData();
  openSavedDrawer('map');
}

function openSpotSheet(s) {
  currentSpot = s;
  recordRecentSpot(s);
  const sheet = document.getElementById('spotSheet');
  const content = document.getElementById('spotSheetContent');
  content.innerHTML = card(s);
  sheet.classList.add('open');

  // 地圖卡片：先一鍵收藏，需要再自己展開分類
  const body = content.querySelector('.film-card-body');
  if (body) {
    if (!userLists.some(l => l.id === 'list-default')) {
      userLists.unshift({ id: 'list-default', name: '收藏的街角', icon: '★', spotIds: [] });
    }
    const customCats = userLists.filter(l => l.id !== 'list-default');
    const isAnySaved = userLists.some(l => l.spotIds.includes(s.id));

    const saveWrap = document.createElement('div');
    saveWrap.innerHTML = `
      <div class="spot-save-row">
        <button type="button" class="btn-quick-save ${isAnySaved ? 'saved' : ''}" id="quickSaveSpotBtn">
          ${isAnySaved ? '★ 已收藏地點' : '☆ 收藏地點'}
        </button>
        <button type="button" class="btn-toggle-cats" id="toggleCatsBtn">▾ 加入分類清單</button>
      </div>
      <div class="save-cat-pills" id="spotCatDrawer" hidden style="margin-bottom:12px;">
        ${customCats.map(l => {
          const active = l.spotIds.includes(s.id);
          return `<button type="button" class="cat-pill ${active ? 'active' : ''}" data-toggle-list="${l.id}">
            ${active ? '✓ ' : '＋ '}${l.icon} ${l.name}
          </button>`;
        }).join('')}
        <button type="button" class="cat-pill" id="quickNewListBtn">＋ 新分類</button>
      </div>`;

    body.querySelector('.place')?.after(saveWrap);

    saveWrap.querySelector('#quickSaveSpotBtn')?.addEventListener('click', () => {
      const defList = userLists.find(l => l.id === 'list-default');
      if (isAnySaved) {
        userLists.forEach(l => { l.spotIds = l.spotIds.filter(id => id !== s.id); });
      } else {
        defList.spotIds.unshift(s.id);
      }
      saveListsData();
      openSpotSheet(s);
    });

    saveWrap.querySelector('#toggleCatsBtn')?.addEventListener('click', () => {
      const drawer = saveWrap.querySelector('#spotCatDrawer');
      if (drawer) drawer.hidden = !drawer.hidden;
    });

    saveWrap.querySelectorAll('[data-toggle-list]').forEach(btn => {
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
        const drawer = document.getElementById('spotCatDrawer');
        if (drawer) drawer.hidden = false;
      };
    });

    saveWrap.querySelector('#quickNewListBtn')?.addEventListener('click', () => {
      createNewList();
      openSpotSheet(s);
    });
  }

  content.querySelector('[data-navigate]')?.addEventListener('click', () => openNavigation(s));
  content.querySelector('[data-streetview]')?.addEventListener('click', () => {
    window.open(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${s.lat},${s.lng}`, '_blank', 'noopener');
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
      if (!input) return;
      input.value = '';
      input.onchange = e => handleSnapUpload(e.target.files[0], s);
      input.click();
    });
  });
  content.querySelector('[data-all-photos]')?.addEventListener('click', () => openFullGallery(s));
  document.getElementById('sheetBackdrop')?.classList.add('open');
}

// 展開整本相簿功能
function openFullGallery(s) {
  const photos = getSnapPhotos(s);
  const modal = document.getElementById('galleryModal');
  const grid = document.getElementById('galleryGrid');
  document.getElementById('galleryTitle').textContent = `${s.name}（共 ${photos.length} 張）`;
  grid.innerHTML = photos.map(src => `
    <div style="position:relative;aspect-ratio:1;border-radius:10px;overflow:hidden;cursor:pointer;" data-pick-photo="${src}">
      <img src="${src}" style="width:100%;height:100%;object-fit:cover;">
    </div>`).join('') + `
    <div data-gallery-add="true" style="aspect-ratio:1;border-radius:10px;background:#e3f2fd;color:#1565c0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:700;cursor:pointer;">
      <span style="font-size:26px;">📷＋</span><span>新增相片</span>
    </div>`;
  modal?.classList.add('open');

  grid.querySelectorAll('[data-pick-photo]').forEach(el => {
    el.onclick = () => { modal.classList.remove('open'); s.photo = el.dataset.pickPhoto; openLight(s); };
  });
  grid.querySelector('[data-gallery-add]')?.addEventListener('click', () => {
    modal.classList.remove('open');
    const input = document.getElementById('snapUploadInput');
    input.value = '';
    input.onchange = e => handleSnapUpload(e.target.files[0], s);
    input.click();
  });
}

function closeSpotSheet() {
  document.getElementById('spotSheet')?.classList.remove('open');
  document.getElementById('sheetBackdrop')?.classList.remove('open');
}
document.getElementById('closeSheet')?.addEventListener('click', closeSpotSheet);
document.getElementById('sheetBackdrop')?.addEventListener('click', closeSpotSheet);
document.getElementById('closeGallery')?.addEventListener('click', () => document.getElementById('galleryModal')?.classList.remove('open'));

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
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    defaults = (Array.isArray(data) && data.length ? data : FALLBACK_SPOTS).map(s => ({
      ...s,
      goldenTime: s.time || s.goldenTime || '',
      shadowType: 'open'
    }));
  } catch (err) {
    console.warn('改用內建保底地標：', err);
    defaults = FALLBACK_SPOTS.map(s => ({ ...s, shadowType: 'open' }));
  }
  renderMarkers();
  loadCloudSpots();
  updateHiddenButton();
  updateProgressUI();
}

function showSelectionHint() { document.getElementById('selectionBanner')?.classList.add('active'); }
function hideSelectionHint() { document.getElementById('selectionBanner')?.classList.remove('active'); }

// 搜尋與側邊欄
document.getElementById('placeSearchForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const q = document.getElementById('placeSearchInput').value.trim();
  if (!q) return;
  const m = visible().find(s => s.name.includes(q) || `${s.name} ${s.city || ''}`.includes(q));
  if (m) {
    openSpotSheet(m);
    map.flyTo([m.lat, m.lng], 15, { duration: .9 });
    return;
  }
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'zh-TW' } });
    const a = await r.json();
    if (a[0]) map.flyTo([+a[0].lat, +a[0].lon], 15, { duration: 1 });
  } catch {}
});

function openSidebar() {
  document.getElementById('exploreSidebar')?.classList.add('open');
  document.getElementById('sidebarOverlay')?.classList.add('open');
}
function closeSidebar() {
  document.getElementById('exploreSidebar')?.classList.remove('open');
  document.getElementById('sidebarOverlay')?.classList.remove('open');
}
document.getElementById('menuButton')?.addEventListener('click', openSidebar);
document.getElementById('sidebarClose')?.addEventListener('click', closeSidebar);
document.getElementById('sidebarOverlay')?.addEventListener('click', closeSidebar);

document.getElementById('themeFilter')?.addEventListener('change', e => { theme = e.target.value; renderMarkers(); });
document.getElementById('seasonFilter')?.addEventListener('change', e => { season = e.target.value; renderMarkers(); });
document.getElementById('resetFilters')?.addEventListener('click', () => {
  theme = 'all';
  season = 'all';
  document.getElementById('themeFilter').value = 'all';
  document.getElementById('seasonFilter').value = 'all';
  renderMarkers();
});

// 導航確認
function openNavigation(s) {
  if (!s) return;
  document.getElementById('navigationModal')?.classList.add('open');
  const confirmBtn = document.getElementById('navigationConfirm');
  if (confirmBtn) confirmBtn.onclick = () => window.open(`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`, '_blank', 'noopener');
}
document.getElementById('navigationCancel')?.addEventListener('click', () => document.getElementById('navigationModal')?.classList.remove('open'));

// 隱藏清單
function updateHiddenButton() {
  const b = document.getElementById('sidebarHiddenButton');
  if (b) b.textContent = `已隱藏地點 (${hidden.length})`;
}
function hideSpot(s) {
  if (!s || !confirm(`確定隱藏「${s.name}」？可在回收桶復原。`)) return;
  hidden.push({ ...s });
  localStorage.setItem(HIDDEN, JSON.stringify(hidden));
  if (s.custom) {
    customs = customs.filter(x => x.id !== s.id);
    localStorage.setItem(CUSTOM, JSON.stringify(customs));
  } else {
    const v = deleted();
    if (!v.includes(s.id)) localStorage.setItem(DELETED, JSON.stringify([...v, s.id]));
  }
  renderMarkers();
  updateHiddenButton();
  renderHiddenList();
}
function renderHiddenList() {
  const box = document.getElementById('hiddenList');
  if (!box) return;
  box.innerHTML = '';
  if (!hidden.length) {
    box.innerHTML = '<p>目前沒有隱藏地點。</p>';
    return;
  }
  hidden.forEach(s => {
    const el = document.createElement('div');
    el.className = 'hidden-item';
    el.innerHTML = `${s.photo ? `<img class="hidden-thumb" src="${s.photo}">` : '<div class="hidden-thumb"></div>'}<div><strong>${s.name}</strong></div><button data-restore="${s.id}">復原</button>`;
    box.appendChild(el);
  });
}
function restoreSpot(id) {
  const s = hidden.find(x => x.id === id);
  if (!s) return;
  hidden = hidden.filter(x => x.id !== id);
  localStorage.setItem(HIDDEN, JSON.stringify(hidden));
  localStorage.setItem(DELETED, JSON.stringify(deleted().filter(x => x !== id)));
  if (s.custom && !customs.some(x => x.id === id)) {
    customs.push(s);
    localStorage.setItem(CUSTOM, JSON.stringify(customs));
  }
  renderMarkers();
  renderHiddenList();
  updateHiddenButton();
}
document.getElementById('sidebarHiddenButton')?.addEventListener('click', () => {
  renderHiddenList();
  document.getElementById('hiddenModal')?.classList.add('open');
  closeSidebar();
});
document.getElementById('closeHidden')?.addEventListener('click', () => document.getElementById('hiddenModal')?.classList.remove('open'));
document.getElementById('hiddenList')?.addEventListener('click', e => {
  const b = e.target.closest('[data-restore]');
  if (b) restoreSpot(b.dataset.restore);
});
document.getElementById('clearHidden')?.addEventListener('click', () => {
  if (confirm('確定清空已隱藏清單？')) {
    const ids = new Set(hidden.filter(s => s.custom).map(s => s.id));
    customs = customs.filter(s => !ids.has(s.id));
    localStorage.setItem(CUSTOM, JSON.stringify(customs));
    hidden = [];
    localStorage.setItem(HIDDEN, '[]');
    renderMarkers();
    renderHiddenList();
    updateHiddenButton();
  }
});

// 新增街角
async function reverseGeocode(lat, lng) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1`, { headers: { 'Accept-Language': 'zh-TW' } });
    const j = await r.json(), a = j.address || {};
    const country = document.querySelector('[name="country"]'), city = document.querySelector('[name="city"]');
    if (a.country && country) country.value = a.country;
    const name = a.city || a.town || a.village || a.municipality || a.county || a.state;
    if (name && city) city.value = name;
  } catch {}
}
function resizePhoto(file) {
  return new Promise(resolve => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const s = Math.min(1, 1200 / im.width, 800 / im.height), c = document.createElement('canvas');
        c.width = Math.round(im.width * s);
        c.height = Math.round(im.height * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', .82));
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}
function analyzePhoto(file) {
  return new Promise(resolve => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas');
        c.width = 96; c.height = 96;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, 96, 96);
        const p = x.getImageData(0, 0, 96, 96).data;
        let green = 0, n = 0;
        for (let i = 0; i < p.length; i += 16) {
          if (p[i + 1] > p[i] * 1.12 && p[i + 1] > p[i + 2] * 1.08) green++;
          n++;
        }
        resolve(green / n > .16 ? 'tree' : 'open');
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

const themeSelect = document.getElementById('themeSelect'), flowerFields = document.getElementById('flowerFields'), flowerSelect = document.querySelector('[name="flowerColor"]');
function updateOutfit() {
  if (!flowerSelect) return;
  const o = outfit(flowerSelect.value);
  document.getElementById('outfitPreview').innerHTML = `<strong>${o[0]}</strong><br>${o[1]}`;
}
themeSelect?.addEventListener('change', () => {
  const yes = themeSelect.value === 'flower';
  if (flowerFields) flowerFields.hidden = !yes;
  const prev = document.getElementById('outfitPreview');
  if (prev) prev.hidden = !yes;
  if (yes) updateOutfit();
});
flowerSelect?.addEventListener('change', updateOutfit);

function closeRecordPanel() {
  recordMode = false;
  hideSelectionHint();
  document.getElementById('recordPanel')?.classList.remove('open');
  document.getElementById('sheetBackdrop')?.classList.remove('record-mode');
  if (draftMarker) { map.removeLayer(draftMarker); draftMarker = null; }
}

document.getElementById('recordButton')?.addEventListener('click', () => {
  recordMode = true;
  draft = null;
  showSelectionHint();
  document.getElementById('recordPanel')?.classList.add('open');
  document.getElementById('sheetBackdrop')?.classList.add('record-mode');
});

document.getElementById('closeRecord')?.addEventListener('click', closeRecordPanel);

document.getElementById('sheetBackdrop')?.addEventListener('click', () => {
  if (document.getElementById('recordPanel')?.classList.contains('open')) {
    closeRecordPanel();
  }
});

map.on('click', e => {
  if (!recordMode) return;
  draft = { lat: e.latlng.lat, lng: e.latlng.lng };
  hideSelectionHint();
  if (draftMarker) map.removeLayer(draftMarker);
  draftMarker = L.marker([draft.lat, draft.lng], { icon: markerIcon({ theme: 'daily' }) }).addTo(map);
  map.setView([draft.lat, draft.lng], 15, { animate: true });
  reverseGeocode(draft.lat, draft.lng);
});
document.getElementById('recordSearchButton')?.addEventListener('click', async () => {
  const q = document.getElementById('recordPlaceSearch').value.trim();
  if (!q) return;
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'zh-TW' } });
  const a = await r.json();
  if (a[0]) {
    draft = { lat: +a[0].lat, lng: +a[0].lon };
    hideSelectionHint();
    if (draftMarker) map.removeLayer(draftMarker);
    draftMarker = L.marker([draft.lat, draft.lng], { icon: markerIcon({ theme: 'daily' }) }).addTo(map);
    map.setView([draft.lat, draft.lng], 15, { animate: true });
    reverseGeocode(draft.lat, draft.lng);
  }
});
document.getElementById('recordForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  if (!draft) return alert('請先選定位置');
  const fd = new FormData(e.currentTarget), file = document.getElementById('recordPhoto').files[0];
  let photo = '', shadow = 'open';
  if (file) {
    photo = await resizePhoto(file);
    shadow = await analyzePhoto(file);
  }
  const s = {
    id: `custom-${Date.now()}`,
    name: fd.get('name'),
    country: fd.get('country'),
    city: fd.get('city'),
    theme: fd.get('theme'),
    flowerColor: fd.get('theme') === 'flower' ? fd.get('flowerColor') : null,
    season: fd.get('season'),
    goldenTime: fd.get('goldenTime'),
    note: fd.get('note'),
    lat: draft.lat,
    lng: draft.lng,
    photo,
    shadowType: shadow,
    custom: true
  };
  customs.push(s);
  localStorage.setItem(CUSTOM, JSON.stringify(customs));
  const cloudId = typeof makeSpotId === 'function' ? makeSpotId() : s.id;
  const cloudPhoto = photo ? await uploadPhotoToCloud(photo, cloudId) : '';
  if (sb) {
    await sb.from('spots').insert({
      id: cloudId,
      user_id: currentUser?.id || null,
      author_name: currentUser?.user_metadata?.nickname || currentUser?.email?.split('@')[0] || '感性旅人',
      name: s.name, country: s.country, city: s.city, theme: s.theme,
      flower_color: s.flowerColor, season: s.season, golden_time: s.goldenTime,
      note: s.note, lat: s.lat, lng: s.lng,
      photos: cloudPhoto ? [cloudPhoto] : [],
      shadow_type: s.shadowType, status: 'approved'
    });
  }
  unlockAchievement('first', '初次捕捉浪漫', '紀錄第 1 個街角', 20);
  if (s.theme === 'street') unlockAchievement('street', '路邊攤美學家', '紀錄路邊攤', 30);
  if (s.theme === 'flower') unlockAchievement('flower', '花季配色師', '紀錄花朵街角', 30);
  closeRecordPanel();
  e.currentTarget.reset();
  renderMarkers();
  map.setView([s.lat, s.lng], 15, { animate: true });
});

// 光影模擬與成就系統
let modalSpot = null;
const lightModal = document.getElementById('lightModal'), modalDate = document.getElementById('modalDate'), modalTime = document.getElementById('modalTime');
const today = new Date();
if (modalDate) modalDate.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

function openLight(s) {
  if (!s) return;
  unlockAchievement('light', '追光者', '使用照片光影模擬', 25);
  modalSpot = s;
  const img = document.getElementById('modalPhoto');
  if (img) img.src = s.photo || '';
  lightModal?.classList.add('open');
  updateLight();
}

function updateLight() {
  if (!modalSpot || !modalTime || !modalDate) return;
  const minutes = +modalTime.value;
  document.getElementById('modalTimeValue').textContent = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  const [y, m, d] = modalDate.value.split('-').map(Number);
  const p = SunCalc.getPosition(new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60), modalSpot.lat, modalSpot.lng);
  const alt = p.altitude * 180 / Math.PI, az = (p.azimuth * 180 / Math.PI + 360) % 360;
  document.getElementById('modalAngles').textContent = `方位角：${az.toFixed(1)}° 仰角：${alt.toFixed(1)}°`;
  const overlay = document.getElementById('lightOverlay'), shadow = document.getElementById('shadowLayer'), shift = az / 360 * 160 - 80;
  let tint = 'rgba(255,255,255,0)', opacity = .18;
  if (alt < -6 || minutes >= 1050) { tint = 'rgba(35,48,92,.58)'; opacity = .72; }
  else if (minutes <= 480 || minutes >= 990) { tint = 'rgba(255,145,72,.38)'; opacity = .55; }
  if (overlay) overlay.style.background = tint;
  if (shadow) {
    shadow.style.opacity = opacity;
    const type = modalSpot.shadowType || 'open';
    if (type === 'tree') {
      shadow.style.background = 'radial-gradient(circle at 55% 42%,transparent 0 6%,rgba(20,31,20,.6) 7% 18%,transparent 20%)';
      shadow.style.transform = `translateX(${shift * .35}px)`;
    } else {
      shadow.style.background = 'linear-gradient(115deg,rgba(12,18,20,.55) 0 32%,transparent 32% 72%,rgba(12,18,20,.22) 72%)';
      shadow.style.transform = `translateX(${shift * .5}px)`;
    }
  }
}
modalDate?.addEventListener('input', updateLight);
modalTime?.addEventListener('input', updateLight);
document.getElementById('closeLight')?.addEventListener('click', () => lightModal?.classList.remove('open'));
lightModal?.addEventListener('click', e => {
  if (e.target === lightModal) lightModal.classList.remove('open');
});

function saveProgress() { localStorage.setItem(PROGRESS, JSON.stringify(progress)); pushUserProfile(); }
function levelFor(p) { return p >= 500 ? '光影收藏家' : p >= 200 ? '街角詩人' : p >= 80 ? '感性觀察者' : '街角路人'; }
function updateProgressUI() {
  const ptsEl = document.getElementById('pointsValue'), lvlEl = document.getElementById('levelTitle');
  if (ptsEl) ptsEl.textContent = `${progress.points || 0} Pts`;
  if (lvlEl) lvlEl.textContent = levelFor(progress.points || 0);
}
function unlockAchievement(key, title, text, pts) {
  if (progress.badges?.[key]) return;
  progress.badges[key] = true;
  progress.points = (progress.points || 0) + pts;
  saveProgress();
  updateProgressUI();
  const toast = document.getElementById('achievementToast');
  if (toast) {
    document.getElementById('toastTitle').textContent = `成就解鎖｜${title}`;
    document.getElementById('toastText').textContent = `${text} +${pts} Pts`;
    toast.classList.add('show');
    clearTimeout(window.toastTimer);
    window.toastTimer = setTimeout(() => toast.classList.remove('show'), 4200);
  }
}

// 抽屜分頁（已儲存：分開地圖街角與靈感貼文 / 最近瀏覽 / 成就牆）
function openSavedDrawer(activeTab = 'map') {
  const sheet = document.getElementById('spotSheet'), content = document.getElementById('spotSheetContent');
  const allSpots = visible();
  const allIds = allSpots.map(s => s.id);

  if (activeTab === 'wall') {
    const likedSpots = wallLikedIds.map(id => allSpots.find(s => s.id === id)).filter(Boolean);
    content.innerHTML = `
      <h2>🔖 我的收藏</h2>
      <div class="drawer-tabs">
        <button type="button" class="drawer-tab" data-saved-tab="map">🗺️ 地圖街角</button>
        <button type="button" class="drawer-tab active" data-saved-tab="wall">✨ 靈感貼文 (${likedSpots.length})</button>
      </div>
      <div>
        ${likedSpots.length ? likedSpots.map(s => `
          <div class="drawer-spot-item" data-jump-wall="${s.id}">
            <img class="drawer-spot-thumb" src="${getSnapPhotos(s)[0] || ''}" onerror="this.style.display='none'">
            <div><strong>${s.note ? s.note.slice(0, 18) : s.name}</strong><div class="place">♥ 已按讚靈感</div></div>
          </div>`).join('') : '<p style="color:#7A7165;font-size:13px;">還沒有收藏的靈感貼文，去靈感牆點亮愛心吧！</p>'}
      </div>`;
  } else {
    content.innerHTML = `
      <h2>🔖 我的收藏</h2>
      <div class="drawer-tabs">
        <button type="button" class="drawer-tab active" data-saved-tab="map">🗺️ 地圖街角</button>
        <button type="button" class="drawer-tab" data-saved-tab="wall">✨ 靈感貼文 (${wallLikedIds.length})</button>
      </div>
      <button class="new-list-btn" id="drawerNewListBtn" type="button">＋ 新增自訂分類清單</button>
      <div>
        ${userLists.map(l => {
          const validCount = l.spotIds.filter(id => allIds.includes(id)).length;
          return `<div class="saved-list-row" data-view-list="${l.id}">
            <div class="saved-list-icon">${l.icon}</div>
            <div><strong>${l.name}</strong><div class="place">${validCount} 個地點</div></div>
          </div>`;
        }).join('')}
      </div>`;
    content.querySelector('#drawerNewListBtn')?.addEventListener('click', createNewList);
    content.querySelectorAll('[data-view-list]').forEach(row => {
      row.onclick = () => openSingleListDrawer(row.dataset.viewList);
    });
  }

  sheet.classList.add('open');
  document.getElementById('sheetBackdrop')?.classList.add('open');
  content.querySelectorAll('[data-saved-tab]').forEach(tab => {
    tab.onclick = () => openSavedDrawer(tab.dataset.savedTab);
  });
  content.querySelectorAll('[data-jump-wall]').forEach(item => {
    item.onclick = () => {
      const target = allSpots.find(x => x.id === item.dataset.jumpWall);
      if (target) openSpotSheet(target);
    };
  });
}

function openSingleListDrawer(listId) {
  const list = userLists.find(x => x.id === listId);
  if (!list) return openSavedDrawer('map');
  const sheet = document.getElementById('spotSheet'), content = document.getElementById('spotSheetContent');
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
  document.getElementById('sheetBackdrop')?.classList.add('open');
  content.querySelector('#backToListsBtn')?.addEventListener('click', () => openSavedDrawer('map'));
  content.querySelectorAll('[data-jump-id]').forEach(item => {
    item.onclick = () => {
      const target = allSpots.find(x => x.id === item.dataset.jumpId);
      if (target) { map.flyTo([target.lat, target.lng], 15); openSpotSheet(target); }
    };
  });
}

function openRecentDrawer() {
  const sheet = document.getElementById('spotSheet'), content = document.getElementById('spotSheetContent');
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
  document.getElementById('sheetBackdrop')?.classList.add('open');
  content.querySelectorAll('[data-jump-id]').forEach(item => {
    item.onclick = () => {
      const target = allSpots.find(x => x.id === item.dataset.jumpId);
      if (target) { map.flyTo([target.lat, target.lng], 15); openSpotSheet(target); }
    };
  });
}

function openAchievementsDrawer() {
  const sheet = document.getElementById('spotSheet'), content = document.getElementById('spotSheetContent');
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
  document.getElementById('sheetBackdrop')?.classList.add('open');
}

document.getElementById('railMenuBtn')?.addEventListener('click', openSidebar);
document.getElementById('railSavedBtn')?.addEventListener('click', () => { closeSidebar(); openSavedDrawer('map'); });
document.getElementById('railRecentBtn')?.addEventListener('click', () => { closeSidebar(); openRecentDrawer(); });
document.getElementById('sidebarSavedBtn')?.addEventListener('click', () => { closeSidebar(); openSavedDrawer('map'); });
document.getElementById('sidebarRecentBtn')?.addEventListener('click', () => { closeSidebar(); openRecentDrawer(); });
document.getElementById('openFullAchievements')?.addEventListener('click', () => { closeSidebar(); openAchievementsDrawer(); });

document.getElementById('zoomInButton')?.addEventListener('click', () => map.zoomIn());
document.getElementById('zoomOutButton')?.addEventListener('click', () => map.zoomOut());
document.getElementById('locateButton')?.addEventListener('click', () => {
  if (!navigator.geolocation) return alert('瀏覽器不支援 GPS 定位');
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude, longitude, accuracy } = pos.coords;
    if (gpsMarker) map.removeLayer(gpsMarker);
    if (gpsCircle) map.removeLayer(gpsCircle);
    gpsMarker = L.circleMarker([latitude, longitude], { radius: 8, color: '#fff', weight: 2, fillColor: '#1a73e8', fillOpacity: 1 }).addTo(map);
    gpsCircle = L.circle([latitude, longitude], { radius: accuracy, color: '#1a73e8', weight: 1, fillOpacity: 0.12 }).addTo(map);
    map.flyTo([latitude, longitude], 16);
  }, () => alert('無法取得目前位置，請確認已開啟定位權限'));
});

// ===== Supabase 初始化 =====
const SUPABASE_URL = 'https://udnogmlroodlrgxefsws.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_I4oosNpbCDBOdLmhEnDzng_BB2wVXij';
const sb = (window.supabase && SUPABASE_URL.startsWith('http'))
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

let currentUser = null;

// ===== 訪客權限守門員 =====
function requireLogin(actionName = '使用此功能') {
  if (currentUser) return true;
  const modal = document.getElementById('loginModal');
  const msgEl = document.getElementById('authMsg');
  if (msgEl) {
    msgEl.style.color = '#1A56DB';
    msgEl.textContent = `🔒 請先免費登入或註冊，即可${actionName}並累積感性點數！`;
  }
  modal?.classList.add('open');
  return false;
}

function applyGuestLockState() {
  const isGuest = !currentUser;

  // 1. 「＋ 紀錄街角」按鈕狀態
  const recBtn = document.getElementById('recordButton');
  if (recBtn) {
    recBtn.textContent = isGuest ? '🔒 登入紀錄街角' : '＋ 紀錄街角';
    recBtn.style.opacity = isGuest ? '0.85' : '1';
  }

  // 2. 「🦋 今日盲盒」按鈕狀態
  const boxBtn = document.getElementById('blindboxBtn');
  if (boxBtn) {
    boxBtn.textContent = isGuest ? '🔒 登入抽盲盒' : '🦋 今日盲盒';
  }

  // 3. 側邊欄點數卡片提示
  const ptsEl = document.getElementById('pointsValue');
  const lvlEl = document.getElementById('levelTitle');
  if (isGuest) {
    if (ptsEl) ptsEl.textContent = '🔒 未解鎖';
    if (lvlEl) lvlEl.textContent = '登入累積點數';
  } else {
    updateProgressUI();
  }
}

function updateAccountUI(user) {
  currentUser = user;
  const nameEl = document.getElementById('accountName');
  const subEl = document.querySelector('.account-subtitle');
  const avatarEl = document.querySelector('.account-avatar');
  const openBtn = document.getElementById('openLogin');

  if (user) {
    const displayName = user.user_metadata?.full_name || user.user_metadata?.name || user.user_metadata?.nickname || user.email?.split('@')[0] || '感性旅人';
    if (nameEl) nameEl.textContent = displayName;
    if (subEl) subEl.textContent = user.email || '社群帳號已連線';
    if (avatarEl) avatarEl.textContent = displayName.charAt(0).toUpperCase();
    if (openBtn) openBtn.textContent = '登出帳號';
    syncUserProfile(user);
  } else {
    if (nameEl) nameEl.textContent = '訪客探索模式';
    if (subEl) subEl.textContent = '部分互動功能未解鎖';
    if (avatarEl) avatarEl.textContent = '訪';
    if (openBtn) openBtn.textContent = '登入 / 註冊';
  }
  applyGuestLockState();
}
function initAuth() {
  const modal = document.getElementById('loginModal');
  const msgEl = document.getElementById('authMsg');
  const openBtn = document.getElementById('openLogin');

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

  document.getElementById('btnSignUp')?.addEventListener('click', async () => {
    if (!sb) return (msgEl.textContent = 'Supabase 尚未連線');
    const nickname = document.getElementById('authNickname').value.trim();
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;

    if (!email || password.length < 6) return (msgEl.textContent = '請輸入有效 Email 與至少 6 碼密碼');
    msgEl.style.color = '#5C5346';
    msgEl.textContent = '註冊處理中...';

    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { data: { nickname: nickname || email.split('@')[0] } }
    });

    if (error) {
      msgEl.style.color = '#ce176f';
      msgEl.textContent = '註冊失敗：' + error.message;
    } else {
      msgEl.style.color = '#2c6e49';
      msgEl.textContent = '註冊成功！已自動為您登入。';
      updateAccountUI(data.user);
      setTimeout(() => modal?.classList.remove('open'), 800);
    }
  });

  document.getElementById('btnSignIn')?.addEventListener('click', async () => {
    if (!sb) return (msgEl.textContent = 'Supabase 尚未連線');
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;

    if (!email || !password) return (msgEl.textContent = '請輸入 Email 與密碼');
    msgEl.style.color = '#5C5346';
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

  if (sb) {
    sb.auth.getSession().then(({ data }) => {
      if (data?.session?.user) updateAccountUI(data.session.user);
    });
  }

  document.getElementById('btnLineLogin')?.addEventListener('click', async () => {
    if (!sb) return;
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'custom:line',
      options: {
        redirectTo: window.location.origin + window.location.pathname
      }
    });
    if (error) {
      const msgEl = document.getElementById('authMsg');
      if (msgEl) msgEl.textContent = 'LINE 登入啟動失敗：' + error.message;
    }
  });
}

// ===== Supabase 雲端全套同步（景點、照片、點數與清單） =====
function makeSpotId() {
  const raw = currentUser?.user_metadata?.nickname || currentUser?.email?.split('@')[0] || 'guest';
  const safeUser = raw.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user';
  return `spot-${safeUser}-${crypto.randomUUID().slice(0, 6)}`;
}

async function loadCloudSpots() {
  if (!sb) return;
  const { data } = await sb.from('spots').select('*').eq('status', 'approved').order('created_at', { ascending: false });
  if (data && data.length) {
    const cloudList = data.map(r => ({
      id: r.id, name: r.name, country: r.country, city: r.city, theme: r.theme,
      flowerColor: r.flower_color, season: r.season, goldenTime: r.golden_time,
      note: r.note, lat: r.lat, lng: r.lng, photos: r.photos || [], photo: r.photos?.[0] || '',
      shadowType: r.shadow_type || 'open', author: r.author_name
    }));
    const existingIds = new Set(defaults.map(d => d.id));
    defaults = [...cloudList.filter(c => !existingIds.has(c.id)), ...defaults];
    renderMarkers();
    if (typeof renderInspirationWall === 'function') renderInspirationWall();
  }
}

async function syncUserProfile(user) {
  if (!sb || !user) return;
  const { data } = await sb.from('user_profiles').select('*').eq('user_id', user.id).single();
  if (data) {
    progress = { points: data.points || 0, badges: data.badges || {} };
    localStorage.setItem(PROGRESS, JSON.stringify(progress));
    updateProgressUI();
    if (Array.isArray(data.lists) && data.lists.length) {
      userLists = data.lists;
      localStorage.setItem(LISTS_KEY, JSON.stringify(userLists));
      renderLeftRailLists();
    }
  } else {
    await sb.from('user_profiles').upsert({
      user_id: user.id,
      nickname: user.user_metadata?.nickname || user.email?.split('@')[0],
      points: progress.points || 0,
      badges: progress.badges || {},
      lists: userLists
    });
  }
}

async function pushUserProfile() {
  if (!sb || !currentUser) return;
  await sb.from('user_profiles').upsert({
    user_id: currentUser.id,
    points: progress.points || 0,
    badges: progress.badges || {},
    lists: userLists,
    updated_at: new Date().toISOString()
  });
}

async function uploadPhotoToCloud(dataUrl, spotId) {
  if (!sb) return dataUrl;
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const path = `${spotId}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`;
    const { error } = await sb.storage.from('spot-photos').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) return dataUrl;
    const { data } = sb.storage.from('spot-photos').getPublicUrl(path);
    return data.publicUrl;
  } catch { return dataUrl; }
}

// ===== 地圖 ↔ 靈感牆切換與獨立按讚收藏 =====
const THEME_ICON = { flower: '🌸', street: '🍜', night: '🌙', daily: '☀️', partner: '☕' };
let currentWallTheme = 'all';
const WALL_LIKES_KEY = 'sensibility-wall-likes-v1';
let wallLikedIds = [];
try { wallLikedIds = JSON.parse(localStorage.getItem(WALL_LIKES_KEY) || '[]'); } catch {}

function toggleWallLike(spotId) {
  if (wallLikedIds.includes(spotId)) {
    wallLikedIds = wallLikedIds.filter(id => id !== spotId);
  } else {
    wallLikedIds.unshift(spotId);
  }
  localStorage.setItem(WALL_LIKES_KEY, JSON.stringify(wallLikedIds));
}

const WALL_PALETTES = {
  flower:  { colors: ['#CE176F', '#F4E8EE', '#4E6E58'], quote: '「老磚牆探出的九重葛，最適合米白與單寧。」' },
  daily:   { colors: ['#D99B38', '#FAF3E3', '#6E655F'], quote: '「午後四點半的斜射光，把日常變成電影。」' },
  street:  { colors: ['#D84A32', '#2E5A44', '#F2E6D0'], quote: '「紅塑膠椅與鐵皮招牌，最不刻意修飾的台味。」' },
  night:   { colors: ['#1E2B58', '#F2B84B', '#8FA3C4'], quote: '「日落後二十分鐘，街燈剛亮起的藍調時刻。」' },
  partner: { colors: ['#70472F', '#EDE4D8', '#A38B73'], quote: '「轉角老宅裡的一杯手沖，給散步留白。」' }
};

function renderInspirationWall() {
  const grid = document.getElementById('wallMasonry');
  if (!grid) return;

  const baseList = typeof filtered === 'function' ? filtered() : visible();
  const list = currentWallTheme === 'all'
    ? baseList
    : baseList.filter(s => s.theme === currentWallTheme);

  grid.innerHTML = list.map(s => {
    const photos = typeof getSnapPhotos === 'function' ? getSnapPhotos(s) : [];
    const photo = photos[0];
    const pal = WALL_PALETTES[s.theme] || WALL_PALETTES.daily;
    const caption = s.note ? s.note.slice(0, 18) : s.name;
    const timeTag = s.goldenTime ? `☀️ ${s.goldenTime}` : (THEME_ICON[s.theme] || '✨ 靈感');
    const isLiked = wallLikedIds.includes(s.id);
    const baseLikes = (s.id.charCodeAt(s.id.length - 1) % 28) + 12;

    return `
      <article class="wall-card" data-wall-spot="${s.id}">
        ${photo
          ? `<div class="wall-media">
               <img src="${photo}" loading="lazy" alt="${caption}">
               <span class="wall-float-tag">${timeTag}</span>
             </div>`
          : `<div class="wall-palette-card">
               <div>
                 <div class="wall-swatches">${pal.colors.map(c => `<span style="background:${c}"></span>`).join('')}</div>
                 <div class="wall-quote">${s.note || pal.quote}</div>
               </div>
               <div class="wall-add-hint">＋ 點擊上傳你的同款光影</div>
             </div>`}
        <div class="wall-card-info">
          <span class="wall-card-title">${caption}</span>
          <button type="button" class="wall-like-btn ${isLiked ? 'liked' : ''}" data-wall-like="${s.id}" aria-label="喜歡靈感">
            ${isLiked ? '♥' : '♡'} <span>${baseLikes + (isLiked ? 1 : 0)}</span>
          </button>
        </div>
      </article>`;
  }).join('');

  grid.querySelectorAll('[data-wall-spot]').forEach(cardEl => {
    cardEl.onclick = e => {
      const likeBtn = e.target.closest('[data-wall-like]');
      if (likeBtn) {
        toggleWallLike(likeBtn.dataset.wallLike);
        renderInspirationWall();
        return;
      }
      const target = visible().find(x => x.id === cardEl.dataset.wallSpot);
      if (target) openSpotSheet(target);
    };
  });
}

document.querySelectorAll('#wallPills .wall-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('#wallPills .wall-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    currentWallTheme = pill.dataset.wallTheme;
    renderInspirationWall();
  });
});

function switchMainView(mode) {
  const wall = document.getElementById('inspirationWall');
  document.querySelectorAll('#viewSwitcher .view-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === mode);
  });
  if (mode === 'wall') {
    renderInspirationWall();
    wall?.removeAttribute('hidden');
  } else {
    wall?.setAttribute('hidden', '');
    setTimeout(() => map.invalidateSize(), 100);
  }
}

document.querySelectorAll('#viewSwitcher .view-tab').forEach(btn => {
  btn.addEventListener('click', () => switchMainView(btn.dataset.view));
});

// 手機手指往下滑動收起底部卡片
(function enableSheetSwipe() {
  const sheet = document.getElementById('spotSheet');
  if (!sheet) return;
  let startY = 0;
  sheet.addEventListener('touchstart', e => {
    if (sheet.scrollTop <= 0) startY = e.touches[0].clientY;
  }, { passive: true });
  sheet.addEventListener('touchend', e => {
    if (startY && e.changedTouches[0].clientY - startY > 70) closeSpotSheet();
    startY = 0;
  }, { passive: true });
})();

// ===== 🦋 大藍閃蝶隨機盲盒系統 =====
const ADMIN_EMAIL = '你的管理員EMAIL';
const BLINDBOX_LIMIT_KEY = 'morpho-blindbox-daily-v1';

const FALLBACK_TASKS = [
  {
    id: 'fb-1', mode: 'solo', title: '紅磚牆下的四點二十分',
    clue_text: '午後 4:20 去這面紅磚九重葛牆下聽完一首歌，看陽光穿過葉縫的影子，再去轉角喝杯冰紅茶。',
    spot_name: '審計新村紅磚花牆', lat: 24.1449, lng: 120.6626, best_time: '16:00 - 17:00'
  },
  {
    id: 'fb-2', mode: 'duo', title: '夕陽巷口雙人會合處方',
    clue_text: '【旅人 A 任務】去買兩杯古早味紅茶，16:45 帶著飲料到紅磚花牆下會合！',
    duo_clue_b: '【旅人 B 任務】去買一份熱雞蛋糕，16:45 到紅磚花牆下跟拿紅茶的 A 會合！',
    spot_name: '審計新村 × 模範市場', lat: 24.1465, lng: 120.6635, best_time: '16:30 - 17:30'
  }
];

function getDailyDrawState() {
  const todayStr = new Date().toISOString().slice(0, 10);
  try {
    const data = JSON.parse(localStorage.getItem(BLINDBOX_LIMIT_KEY) || '{}');
    if (data.date === todayStr) return data;
  } catch {}
  return { date: todayStr, count: 0, unlockedIds: [] };
}

function saveDailyDrawState(state) {
  localStorage.setItem(BLINDBOX_LIMIT_KEY, JSON.stringify(state));
}

function checkDuoInviteLink() {
  const params = new URLSearchParams(window.location.search);
  const duoId = params.get('duo');
  if (!duoId) return;
  setTimeout(() => openBlindboxDrawer(duoId), 800);
}

async function openBlindboxDrawer(forcedDuoTaskId = null) {
  const sheet = document.getElementById('spotSheet');
  const content = document.getElementById('spotSheetContent');
  if (!sheet || !content) return;

  const state = getDailyDrawState();
  const remaining = Math.max(0, 2 - state.count);
  const isAdmin = currentUser && currentUser.email === ADMIN_EMAIL;

  content.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <h2 style="margin:0;">🦋 大藍閃蝶・感性盲盒</h2>
      <span style="font-size:12px;background:#E0F2FE;color:#0369A1;padding:4px 10px;border-radius:999px;font-weight:700;">今日免費剩餘 ${remaining}/2 次</span>
    </div>
    <p style="font-size:13px;color:#5C5346;margin-bottom:14px;">不知道去哪裡拍照散步？讓蝴蝶為你抽取一張神秘街角處方箋。</p>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px;">
      <button id="drawSoloBtn" type="button" style="padding:14px 10px;border:0;border-radius:14px;background:#1A56DB;color:#fff;font-weight:700;cursor:pointer;">
        🧍 單人療癒盲盒<br><small style="font-weight:400;opacity:.85;">一人散步處方</small>
      </button>
      <button id="drawDuoBtn" type="button" style="padding:14px 10px;border:0;border-radius:14px;background:#0F172A;color:#38BDF8;font-weight:700;cursor:pointer;">
        👯 雙人約會盲盒<br><small style="font-weight:400;color:#cbd5e1;">各拿一半線索會合</small>
      </button>
    </div>

    <div id="blindboxResultArea"></div>

    <div style="display:flex;gap:8px;margin-top:16px;padding-top:12px;border-top:1px solid #E5DFD3;">
      <button id="openSubmitTaskBtn" type="button" style="flex:1;padding:10px;border:1px solid #1A56DB;border-radius:10px;background:#F0F7FF;color:#1A56DB;font-weight:700;cursor:pointer;">
        ✍️ 投稿新任務進盲盒池（審核過 +50 Pts）
      </button>
      ${isAdmin ? `<button id="openAdminReviewBtn" type="button" style="padding:10px 12px;border:0;border-radius:10px;background:#be123c;color:#fff;font-weight:700;cursor:pointer;">🦋 審核箱</button>` : ''}
    </div>
  `;
  sheet.classList.add('open');
  document.getElementById('sheetBackdrop')?.classList.add('open');

  content.querySelector('#drawSoloBtn').onclick = () => drawBlindboxTask('solo');
  content.querySelector('#drawDuoBtn').onclick = () => drawBlindboxTask('duo');
  content.querySelector('#openSubmitTaskBtn').onclick = renderSubmitTaskForm;
  if (isAdmin) content.querySelector('#openAdminReviewBtn').onclick = renderAdminReviewPanel;

  if (forcedDuoTaskId) {
    drawBlindboxTask('duo', forcedDuoTaskId, true);
  }
}

async function drawBlindboxTask(mode, specificId = null, isPartnerB = false) {
  const area = document.getElementById('blindboxResultArea');
  if (!area) return;
  const state = getDailyDrawState();

  if (!isPartnerB && state.count >= 2) {
    area.innerHTML = `
      <div style="padding:16px;border-radius:14px;background:#FFF7ED;border:1px solid #FDBA74;text-align:center;">
        <strong>🔒 今日免費 2 次盲盒額度已用完</strong>
        <p style="font-size:13px;color:#7C2D12;margin:8px 0;">想無限次重抽＋直接解鎖所有迷霧座標與同款濾鏡嗎？</p>
        <button type="button" onclick="alert('VIP 解鎖串接位：可連接你的收款連結或輸入測試碼 MORPHO888 立即解鎖！')" style="padding:10px 18px;border:0;border-radius:999px;background:#1A56DB;color:#fff;font-weight:700;cursor:pointer;">
          ✨ NT$ 60 永久解鎖無限盲盒
        </button>
      </div>`;
    return;
  }

  area.innerHTML = `<p style="text-align:center;color:#1A56DB;">🦋 大藍閃蝶正在為你感應附近街角...</p>`;

  let pool = [];
  if (sb) {
    let query = sb.from('blindbox_tasks').select('*').eq('status', 'approved');
    if (specificId) query = query.eq('id', specificId);
    else query = query.eq('mode', mode);
    const { data } = await query;
    if (data && data.length) pool = data;
  }
  if (!pool.length) pool = FALLBACK_TASKS.filter(t => t.mode === mode);

  const task = pool[Math.floor(Math.random() * pool.length)];

  if (!isPartnerB) {
    state.count += 1;
    saveDailyDrawState(state);
  }

  const isRevealed = state.unlockedIds.includes(task.id);
  const clueToShow = (mode === 'duo' && isPartnerB && task.duo_clue_b) ? task.duo_clue_b : task.clue_text;
  const shareUrl = `${window.location.origin}${window.location.pathname}?duo=${task.id}`;

  area.innerHTML = `
    <div style="padding:16px;border-radius:16px;background:#0B132B;color:#F8FAFC;box-shadow:0 8px 24px rgba(15,23,42,.25);">
      <div style="display:flex;justify-content:space-between;font-size:12px;color:#38BDF8;margin-bottom:6px;">
        <span>${mode === 'duo' ? (isPartnerB ? '👯 雙人任務・旅人 B 專屬線索' : '👯 雙人任務・旅人 A 專屬線索') : '🧍 單人神秘處方箋'}</span>
        <span>黃金時段：${task.best_time || '午後'}</span>
      </div>
      <h3 style="margin:0 0 8px;color:#fff;font-size:18px;">「${task.title}」</h3>
      ${task.photo_url ? `<img src="${task.photo_url}" style="width:100%;height:160px;object-fit:cover;border-radius:10px;margin-bottom:10px;">` : ''}
      <p style="font-size:14px;line-height:1.6;color:#E2E8F0;background:rgba(255,255,255,.08);padding:12px;border-radius:10px;">${clueToShow}</p>

      ${mode === 'duo' && !isPartnerB ? `
        <div style="margin:10px 0;padding:10px;border-radius:10px;background:rgba(56,189,248,.15);font-size:12px;">
          💌 把這條專屬配對連結傳給你的約會對象，對方打開會看到另一半線索：<br>
          <button type="button" id="copyDuoLinkBtn" style="margin-top:6px;padding:6px 12px;border:0;border-radius:999px;background:#38BDF8;color:#0F172A;font-weight:700;cursor:pointer;">複製雙人邀請連結</button>
        </div>` : ''}

      <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" id="revealFogBtn" style="flex:1;padding:10px;border:0;border-radius:10px;background:#1A56DB;color:#fff;font-weight:700;cursor:pointer;">
          ${isRevealed ? `📍 已解鎖：${task.spot_name}` : '🌫️ 抵達現場／吹散迷霧看精準地標'}
        </button>
        <button type="button" id="completeTaskBtn" style="padding:10px 14px;border:1px solid #38BDF8;border-radius:10px;background:transparent;color:#38BDF8;font-weight:700;cursor:pointer;">
          ✅ 完成打卡 (+30 Pts)
        </button>
      </div>
    </div>`;

  area.querySelector('#copyDuoLinkBtn')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(shareUrl);
    alert('已複製雙人邀請連結！快貼到 LINE 傳給對方吧');
  });

  area.querySelector('#revealFogBtn')?.addEventListener('click', () => {
    if (!state.unlockedIds.includes(task.id)) {
      state.unlockedIds.push(task.id);
      saveDailyDrawState(state);
    }
    map.flyTo([task.lat, task.lng], 16);
    alert(`✨ 迷霧已吹散！\n目標地點：${task.spot_name}\n已為你把地圖移動到該街角附近！`);
    drawBlindboxTask(mode, task.id, isPartnerB);
  });

  area.querySelector('#completeTaskBtn')?.addEventListener('click', () => {
    unlockAchievement('morpho_explorer', '大藍閃蝶追尋者', `完成盲盒「${task.title}」`, 30);
    alert('🎉 恭喜完成今日感性盲盒任務！感性點數 +30 Pts');
  });
}

function renderSubmitTaskForm() {
  const area = document.getElementById('blindboxResultArea');
  if (!area) return;
  area.innerHTML = `
    <form id="submitBlindboxForm" style="margin-top:12px;padding:14px;border-radius:14px;background:#F8FAFC;border:1px solid #CBD5E1;display:flex;flex-direction:column;gap:8px;">
      <strong>✍️ 設計一張盲盒任務給陌生旅人</strong>
      <small style="color:#64748B;">送出後將由管理員審核安全與氛圍，通過後立即上架並贈送 +50 感性點數！</small>
      <select name="mode" style="padding:8px;border-radius:8px;border:1px solid #CBD5E1;">
        <option value="solo">🧍 單人盲盒任務</option>
        <option value="duo">👯 雙人約會會合任務</option>
      </select>
      <input name="title" required placeholder="任務標題（例：轉角紅磚牆的四點半）" style="padding:8px;border-radius:8px;border:1px solid #CBD5E1;">
      <input name="spot_name" required placeholder="實際地點名稱（迷霧吹散後才顯示）" style="padding:8px;border-radius:8px;border:1px solid #CBD5E1;">
      <textarea name="clue_text" required placeholder="浪漫迷霧線索（給旅人 A 的指令，請勿直接寫出完整門牌）" style="padding:8px;border-radius:8px;border:1px solid #CBD5E1;"></textarea>
      <textarea name="duo_clue_b" placeholder="（選填）若為雙人任務，寫給旅人 B 的另一半線索" style="padding:8px;border-radius:8px;border:1px solid #CBD5E1;"></textarea>
      <input name="best_time" placeholder="建議時段（例：16:00 - 17:30）" style="padding:8px;border-radius:8px;border:1px solid #CBD5E1;">
      <button type="submit" style="padding:10px;border:0;border-radius:10px;background:#1A56DB;color:#fff;font-weight:700;cursor:pointer;">送出任務等待審核</button>
    </form>`;

  area.querySelector('#submitBlindboxForm').onsubmit = async e => {
    e.preventDefault();
    if (!sb) return alert('請先確認 Supabase 連線');
    const fd = new FormData(e.currentTarget);
    const center = map.getCenter();
    const { error } = await sb.from('blindbox_tasks').insert({
      user_id: currentUser?.id || null,
      author_name: currentUser?.user_metadata?.nickname || currentUser?.email?.split('@')[0] || '感性旅人',
      mode: fd.get('mode'),
      title: fd.get('title'),
      spot_name: fd.get('spot_name'),
      clue_text: fd.get('clue_text'),
      duo_clue_b: fd.get('duo_clue_b') || null,
      best_time: fd.get('best_time') || '16:00 - 17:30',
      lat: center.lat,
      lng: center.lng,
      status: 'pending'
    });
    if (error) return alert('投稿失敗：' + error.message);
    area.innerHTML = `<div style="padding:14px;border-radius:12px;background:#ECFDF5;color:#065F46;font-weight:700;">✅ 投稿已送出！管理員審核通過後就會放進全台灣盲盒池！</div>`;
  };
}

async function renderAdminReviewPanel() {
  const area = document.getElementById('blindboxResultArea');
  if (!area || !sb) return;
  area.innerHTML = `<p>載入待審核投稿中...</p>`;
  const { data } = await sb.from('blindbox_tasks').select('*').eq('status', 'pending').order('created_at', { ascending: false });
  if (!data || !data.length) {
    area.innerHTML = `<p style="padding:12px;background:#F1F5F9;border-radius:10px;">🎉 目前沒有待審核的盲盒投稿！</p>`;
    return;
  }
  area.innerHTML = data.map(t => `
    <div style="margin-top:10px;padding:12px;border-radius:12px;border:1px solid #CBD5E1;background:#fff;">
      <strong>${t.title}</strong>（實際地點：${t.spot_name}）<br>
      <small>投稿人：${t.author_name} ｜ 模式：${t.mode}</small>
      <p style="font-size:13px;margin:6px 0;">${t.clue_text}</p>
      <div style="display:flex;gap:8px;">
        <button type="button" onclick="reviewTask('${t.id}','approved')" style="padding:6px 12px;border:0;border-radius:8px;background:#16a34a;color:#fff;cursor:pointer;">✅ 核准上架</button>
        <button type="button" onclick="reviewTask('${t.id}','rejected')" style="padding:6px 12px;border:0;border-radius:8px;background:#dc2626;color:#fff;cursor:pointer;">❌ 退回</button>
      </div>
    </div>`).join('');
}

window.reviewTask = async function(id, status) {
  if (!sb) return;
  await sb.from('blindbox_tasks').update({ status }).eq('id', id);
  renderAdminReviewPanel();
};

document.getElementById('blindboxBtn')?.addEventListener('click', () => openBlindboxDrawer());
checkDuoInviteLink();

// ===== 🗳️ 街角許願公投所 ＋ 開發者秘密意見箱 =====
const VOTED_POLLS_KEY = 'morpho-voted-polls-v1';
const FALLBACK_POLLS = [
  { id: 'p1', title: '🍎 加入 Apple / Google 一鍵快速登入', description: '手機點一下直接同步清單與盲盒紀錄。', status: 'voting', votes: 12 },
  { id: 'p2', title: '🎞️ 底片打卡明信片產生器', description: '自動印上經緯度、太陽仰角與復古邊框。', status: 'building', votes: 19 },
  { id: 'p3', title: '🍜 深夜老宅與牛肉麵主題地圖', description: '收錄晚上 9 點後還亮著暖燈的台味宵夜。', status: 'voting', votes: 8 }
];

function getVotedPollIds() {
  try { return JSON.parse(localStorage.getItem(VOTED_POLLS_KEY) || '[]'); } catch { return []; }
}

async function openPollDrawer() {
  closeSidebar();
  const sheet = document.getElementById('spotSheet');
  const content = document.getElementById('spotSheetContent');
  if (!sheet || !content) return;

  const isAdmin = typeof ADMIN_EMAIL !== 'undefined' && currentUser && currentUser.email === ADMIN_EMAIL;
  content.innerHTML = `<p style="text-align:center;color:#1A56DB;">🗳️ 正在載入街角公投提案...</p>`;
  sheet.classList.add('open');
  document.getElementById('sheetBackdrop')?.classList.add('open');

  let polls = [];
  if (sb) {
    const { data } = await sb.from('feature_polls').select('*').order('votes', { ascending: false });
    if (data && data.length) polls = data;
  }
  if (!polls.length) polls = FALLBACK_POLLS;

  const votedIds = getVotedPollIds();
  const statusBadge = {
    voting: '<span style="background:#E0F2FE;color:#0369A1;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;">🗳️ 投票中</span>',
    building: '<span style="background:#FEF3C7;color:#B45309;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;">🚧 開發施工中</span>',
    done: '<span style="background:#DCFCE7;color:#15803D;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;">✨ 已實現</span>'
  };

  content.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
      <h2 style="margin:0;">🗳️ 街角許願公投所</h2>
      ${isAdmin ? `<button type="button" id="viewSecretWishesBtn" style="padding:6px 12px;border:0;border-radius:999px;background:#0F172A;color:#38BDF8;font-size:12px;font-weight:700;cursor:pointer;">📮 查看秘密信箱</button>` : ''}
    </div>
    <p style="font-size:13px;color:#5C5346;margin-bottom:14px;">幫你最期待的新功能按讚附議，決定地圖下一個進化的方向！</p>

    <div id="pollListArea" style="display:flex;flex-direction:column;gap:10px;margin-bottom:18px;">
      ${polls.map(p => {
        const hasVoted = votedIds.includes(p.id);
        return `
          <div style="padding:12px 14px;border-radius:14px;border:1px solid #E2E8F0;background:#fff;display:flex;justify-content:space-between;align-items:center;gap:12px;">
            <div style="flex:1;">
              <div style="margin-bottom:4px;">${statusBadge[p.status] || statusBadge.voting}</div>
              <strong style="font-size:15px;color:#1E293B;">${p.title}</strong>
              <p style="font-size:12px;color:#64748B;margin:4px 0 0;line-height:1.4;">${p.description}</p>
            </div>
            <button type="button" data-vote-id="${p.id}" data-votes="${p.votes}" ${hasVoted ? 'disabled' : ''}
              style="min-width:74px;padding:10px 8px;border-radius:12px;border:${hasVoted ? '1px solid #CBD5E1' : '0'};background:${hasVoted ? '#F1F5F9' : '#1A56DB'};color:${hasVoted ? '#64748B' : '#fff'};font-weight:700;cursor:${hasVoted ? 'default' : 'pointer'};text-align:center;">
              👍 ${p.votes}<br><small style="font-size:11px;">${hasVoted ? '已附議' : '＋1 附議'}</small>
            </button>
          </div>`;
      }).join('')}
    </div>

    <div style="padding:14px;border-radius:16px;background:#F0F7FF;border:1px solid #BAE6FD;">
      <strong style="color:#0369A1;">📮 偷偷許願給開發者（僅作者可見）</strong>
      <p style="font-size:12px;color:#475569;margin:4px 0 10px;">希望增加什麼主題、或哪裡操作卡卡的？寫在這裡只有開發者看得到，送出立賺感性點數！</p>
      <form id="secretWishForm" style="display:flex;flex-direction:column;gap:8px;">
        <textarea name="content" required rows="3" placeholder="例：希望可以加台南安平夕陽路線、或是某個按鈕在手機上太大顆..." style="padding:10px;border-radius:10px;border:1px solid #93C5FD;font-size:13px;"></textarea>
        <button type="submit" style="padding:10px;border:0;border-radius:10px;background:#1A56DB;color:#fff;font-weight:700;cursor:pointer;">💌 寄出秘密許願（＋30 Pts）</button>
      </form>
    </div>
  `;

  content.querySelectorAll('[data-vote-id]').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.voteId;
      const currentVotes = Number(btn.dataset.votes || 0);
      const list = getVotedPollIds();
      if (list.includes(id)) return;

      list.push(id);
      localStorage.setItem(VOTED_POLLS_KEY, JSON.stringify(list));
      btn.disabled = true;
      btn.innerHTML = `👍 ${currentVotes + 1}<br><small style="font-size:11px;">已附議</small>`;
      btn.style.background = '#F1F5F9';
      btn.style.color = '#64748B';

      unlockAchievement('dreamer', '感性造夢者', '首次參與街角功能公投', 20);
      if (sb && !id.startsWith('p')) {
        await sb.from('feature_polls').update({ votes: currentVotes + 1 }).eq('id', id);
      }
    };
  });

  content.querySelector('#secretWishForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const text = new FormData(e.currentTarget).get('content').trim();
    if (!text) return;
    if (sb) {
      const { error } = await sb.from('secret_wishes').insert({
        user_id: currentUser?.id || null,
        sender_name: currentUser?.user_metadata?.nickname || currentUser?.email?.split('@')[0] || '感性旅人',
        content: text
      });
      if (error) return alert('寄出失敗：' + error.message);
    }
    unlockAchievement('guardian', '早期守護者', '寄出秘密許願信給開發者', 30);
    e.currentTarget.innerHTML = `<div style="padding:12px;border-radius:10px;background:#DCFCE7;color:#166534;font-weight:700;text-align:center;">💌 秘密信件已安全送達開發者信箱！感性點數 +30 Pts</div>`;
  });

  content.querySelector('#viewSecretWishesBtn')?.addEventListener('click', async () => {
    if (!sb) return;
    const { data } = await sb.from('secret_wishes').select('*').order('created_at', { ascending: false });
    const listArea = document.getElementById('pollListArea');
    if (!listArea) return;
    listArea.innerHTML = `
      <div style="padding:12px;border-radius:12px;background:#0F172A;color:#F8FAFC;">
        <strong style="color:#38BDF8;">📮 管理員專屬・秘密信箱（共 ${data?.length || 0} 封）</strong>
        ${data && data.length ? data.map(w => `
          <div style="margin-top:10px;padding:10px;border-radius:8px;background:rgba(255,255,255,.08);font-size:13px;">
            <div style="color:#94A3B8;font-size:11px;">來自：${w.sender_name} · ${new Date(w.created_at).toLocaleDateString()}</div>
            <div style="margin-top:4px;line-height:1.5;">${w.content}</div>
          </div>`).join('') : '<p style="font-size:13px;color:#94A3B8;margin-top:8px;">目前還沒有收到秘密信件喔！</p>'}
      </div>`;
  });
}

document.getElementById('sidebarPollBtn')?.addEventListener('click', openPollDrawer);

// 啟動初始化
renderLeftRailLists();
init();
initAuth();

// ===== 個人簽名與「👤 我的」小紅書 × Pinterest 主頁渲染 =====
const BIO_KEY = 'sensibility-user-bio-v1';
let currentMeTab = 'posts';

function updateMePageStats() {
  const myUid = currentUser?.id || 'guest-local';
  const myPosts = (typeof wallPosts !== 'undefined' ? wallPosts : []).filter(p => p.userId === myUid);
  const savedSet = new Set();
  userLists.forEach(l => l.spotIds.forEach(id => savedSet.add(id)));

  const displayName = currentUser?.user_metadata?.nickname || currentUser?.email?.split('@')[0] || '訪客探索模式';
  document.getElementById('meName').textContent = displayName;
  document.getElementById('meAvatar').textContent = currentUser ? displayName.charAt(0).toUpperCase() : '訪';
  document.getElementById('meHandle').textContent = currentUser
    ? `感性編號：${currentUser.id.slice(0, 8)} · 雲端已同步`
    : '感性編號：未登入 · 點右上角登入同步';
  document.getElementById('meAuthBtn').textContent = currentUser ? '登出' : '登入 / 註冊';

  const savedBio = localStorage.getItem(BIO_KEY);
  if (savedBio) document.getElementById('meBio').textContent = savedBio;

  document.getElementById('mePostsCount').textContent = myPosts.length;
  document.getElementById('meSavedCount').textContent = savedSet.size;
  document.getElementById('meLikedCount').textContent = (typeof wallLikedIds !== 'undefined' ? wallLikedIds.length : 0);
  document.getElementById('mePoints').textContent = `${progress.points || 0} Pts`;
  document.getElementById('meLevel').textContent = levelFor(progress.points || 0);
}

function renderMeTabContent() {
  const container = document.getElementById('meTabContent');
  if (!container) return;
  const myUid = currentUser?.id || 'guest-local';
  const allPosts = typeof wallPosts !== 'undefined' ? wallPosts : [];
  const allSpots = visible();

  if (currentMeTab === 'posts') {
    const mine = allPosts.filter(p => p.userId === myUid);
    if (!mine.length) {
      container.innerHTML = `<div class="wall-empty-box" style="margin:24px auto;">
        <p style="font-size:13px;color:#7A7165;margin:0 0 12px;">還沒有發布過筆記，點擊上方「＋ 去發布」分享第一張街拍吧！</p>
      </div>`;
      return;
    }
    container.innerHTML = `<div class="wall-masonry">${mine.map(p => `
      <article class="wall-card" data-my-post="${p.id}">
        <div class="wall-media">
          <img src="${p.photo}" loading="lazy" alt="${p.title}">
          <span class="wall-float-tag">${p.location || '我的筆記'}</span>
        </div>
        <div class="wall-card-info">
          <span class="wall-card-title">${p.title}</span>
          <button type="button" class="wall-like-btn" data-del-post="${p.id}" title="刪除">🗑️</button>
        </div>
      </article>`).join('')}</div>`;

    container.querySelectorAll('[data-my-post]').forEach(el => {
      el.onclick = e => {
        const del = e.target.closest('[data-del-post]');
        if (del) {
          if (confirm('確定刪除這篇筆記？')) {
            wallPosts = wallPosts.filter(x => x.id !== del.dataset.delPost);
            saveWallPosts();
            renderMeTabContent();
          }
          return;
        }
        const post = allPosts.find(x => x.id === el.dataset.myPost);
        if (post && typeof openWallPostDetail === 'function') openWallPostDetail(post);
      };
    });
  } else if (currentMeTab === 'boards') {
    // Pinterest 風格圖版方格
    container.innerHTML = `
      <button class="new-list-btn" id="meNewBoardBtn" type="button" style="margin-top:0;">＋ 新增收藏圖版</button>
      <div class="pinterest-boards-grid">
        ${userLists.map(l => {
          const spots = l.spotIds.map(id => allSpots.find(s => s.id === id)).filter(Boolean);
          const imgs = spots.map(s => getSnapPhotos(s)[0]).filter(Boolean);
          return `
            <div class="pin-board-card" data-open-board="${l.id}">
              <div class="pin-board-collage">
                ${imgs[0] ? `<img src="${imgs[0]}">` : `<div style="display:grid;place-items:center;font-size:28px;">${l.icon}</div>`}
                <div class="pin-board-right">
                  ${imgs[1] ? `<img src="${imgs[1]}">` : `<div style="background:#E6DFD3;"></div>`}
                  ${imgs[2] ? `<img src="${imgs[2]}">` : `<div style="background:#DDD6C8;"></div>`}
                </div>
              </div>
              <div class="pin-board-info">
                <strong>${l.icon} ${l.name}</strong>
                <span>${spots.length} 個地點</span>
              </div>
            </div>`;
        }).join('')}
      </div>`;

    container.querySelector('#meNewBoardBtn')?.addEventListener('click', () => {
      createNewList();
      renderMeTabContent();
    });
    container.querySelectorAll('[data-open-board]').forEach(card => {
      card.onclick = () => openSingleListDrawer(card.dataset.openBoard);
    });
  } else if (currentMeTab === 'likes') {
    const likedList = allPosts.filter(p => (typeof wallLikedIds !== 'undefined' ? wallLikedIds : []).includes(p.id));
    if (!likedList.length) {
      container.innerHTML = `<p style="text-align:center;color:#7A7165;font-size:13px;padding:28px 0;">還沒有按讚過的瀑布貼文，去「✨ 瀑布」探索靈感吧！</p>`;
      return;
    }
    container.innerHTML = `<div class="wall-masonry">${likedList.map(p => `
      <article class="wall-card" data-liked-post="${p.id}">
        <div class="wall-media"><img src="${p.photo}" loading="lazy"></div>
        <div class="wall-card-info"><span class="wall-card-title">${p.title}</span><span style="color:#CE176F;">♥</span></div>
      </article>`).join('')}</div>`;
    container.querySelectorAll('[data-liked-post]').forEach(el => {
      el.onclick = () => {
        const post = allPosts.find(x => x.id === el.dataset.likedPost);
        if (post && typeof openWallPostDetail === 'function') openWallPostDetail(post);
      };
    });
  }
}

// 綁定「👤 我的」頁面所有互動按鈕
document.getElementById('meMenuBtn')?.addEventListener('click', openSidebar);
document.getElementById('meEditBioBtn')?.addEventListener('click', () => {
  const cur = document.getElementById('meBio').textContent;
  const next = prompt('編輯你的感性個性簽名：', cur);
  if (next !== null && next.trim()) {
    localStorage.setItem(BIO_KEY, next.trim());
    document.getElementById('meBio').textContent = next.trim();
  }
});
document.getElementById('meRecentCard')?.addEventListener('click', openRecentDrawer);
document.getElementById('mePollCard')?.addEventListener('click', openPollDrawer);
document.getElementById('meBlindboxCard')?.addEventListener('click', () => openBlindboxDrawer());
document.getElementById('mePointsBox')?.addEventListener('click', openAchievementsDrawer);

document.querySelectorAll('#meSubTabs .me-sub-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#meSubTabs .me-sub-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentMeTab = btn.dataset.meTab;
    renderMeTabContent();
  });
});

document.querySelectorAll('[data-me-tab-jump]').forEach(item => {
  item.addEventListener('click', () => {
    const targetTab = item.dataset.meTabJump;
    document.querySelector(`#meSubTabs .me-sub-tab[data-me-tab="${targetTab}"]`)?.click();
  });
});

// 覆寫三頁切換函式：確保搜尋框 (#mapSearchWrap) 僅在「🗺️ 地圖」顯示
window.switchMainView = function(mode) {
  const wall = document.getElementById('inspirationWall');
  const me = document.getElementById('mePage');
  const searchWrap = document.getElementById('mapSearchWrap');
  const toolbar = document.getElementById('bottomToolbar');

  document.querySelectorAll('#viewSwitcher .view-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === mode);
  });

  if (mode === 'map') {
    searchWrap?.removeAttribute('hidden');
    toolbar?.removeAttribute('hidden');
    wall?.setAttribute('hidden', '');
    me?.setAttribute('hidden', '');
    setTimeout(() => map.invalidateSize(), 100);
  } else if (mode === 'wall') {
    searchWrap?.setAttribute('hidden', '');
    toolbar?.setAttribute('hidden', '');
    me?.setAttribute('hidden', '');
    if (typeof renderInspirationWall === 'function') renderInspirationWall();
    wall?.removeAttribute('hidden');
  } else if (mode === 'me') {
    searchWrap?.setAttribute('hidden', '');
    toolbar?.setAttribute('hidden', '');
    wall?.setAttribute('hidden', '');
    updateMePageStats();
    renderMeTabContent();
    me?.removeAttribute('hidden');
  }
};

// ===== 直接接管現有「🍂 發布瀑布貼文」表單並寫入 Supabase =====
(function bindExistingWallPublishForm() {
  // 1. 找到畫面中既有的發布貼文彈窗與表單（相容所有舊版 ID）
  const modal = document.getElementById('publishPostModal') || document.getElementById('wallPostModal');
  const form = modal?.querySelector('form') || document.getElementById('publishWallForm');
  const openBtn = document.getElementById('openPublishPostBtn');

  if (openBtn && modal) {
    openBtn.style.position = 'relative';
    openBtn.style.zIndex = '10';
    openBtn.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      document.getElementById('sheetBackdrop')?.classList.remove('open', 'record-mode');
      modal.style.zIndex = '2200';
      modal.classList.add('open');
      modal.style.display = 'flex';
    };
  }

  if (!form) {
    console.warn('找不到發布瀑布貼文表單');
    return;
  }

  // 2. 將圖片檔案壓縮成 Base64 的小工具
  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, 900 / img.width);
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // 3. 強制攔截該表單的送出事件（防止網址變成 ?title=... 重整頁面）
  form.addEventListener('submit', async e => {
    e.preventDefault();
    e.stopImmediatePropagation();

    const fileInput = form.querySelector('input[type="file"]');
    const file = fileInput?.files?.[0];
    if (!file) return alert('請先選擇一張街拍照片！');

    const submitBtn = form.querySelector('button[type="submit"]') || form.querySelector('button:last-of-type');
    const oldBtnText = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '上傳發布中...'; }

    try {
      const compressed = await compressImageFile(file);
      const postId = 'post-' + Date.now();

      // 嘗試上傳照片到 Supabase Storage，失敗則自動退回壓縮圖
      let photoUrl = compressed;
      if (typeof uploadPhotoToCloud === 'function') {
        try {
          const uploaded = await uploadPhotoToCloud(compressed, postId);
          if (uploaded && uploaded.startsWith('http')) photoUrl = uploaded;
        } catch {}
      }

      // 自動讀取表單內的標題、主題、地點與筆記欄位
      const titleInput = form.querySelector('[name="title"]') || form.querySelector('input[type="text"]');
      const themeSelect = form.querySelector('[name="theme"]') || form.querySelector('select');
      const locationInput = form.querySelector('[name="location"]') || form.querySelectorAll('input[type="text"]')[1];
      const noteInput = form.querySelector('[name="note"]') || form.querySelector('textarea');

      const newPost = {
        id: postId,
        userId: currentUser?.id || 'guest-local',
        authorName: currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.nickname || currentUser?.email?.split('@')[0] || '感性旅人',
        title: (titleInput?.value || '').trim() || '街角光影',
        theme: themeSelect?.value || 'daily',
        location: (locationInput?.value || '').trim(),
        note: (noteInput?.value || '').trim(),
        photo: photoUrl,
        likes: 0,
        createdAt: new Date().toISOString()
      };

      // 寫入 Supabase wall_posts 資料表
      if (sb) {
        const { error } = await sb.from('wall_posts').insert({
          id: newPost.id,
          user_id: currentUser?.id || null,
          author_name: newPost.authorName,
          title: newPost.title,
          theme: newPost.theme,
          location: newPost.location,
          note: newPost.note,
          photo: newPost.photo,
          likes: 0
        });
        if (error) {
          alert('❌ Supabase 寫入失敗：\n' + error.message);
          return;
        }
      }

      // 同步更新本機資料與畫面
      if (typeof wallPosts !== 'undefined') {
        wallPosts.unshift(newPost);
        try { if (typeof saveWallPosts === 'function') saveWallPosts(); } catch {}
      }

      form.reset();
      if (modal) {
        modal.classList.remove('open');
        modal.style.display = '';
      }
      if (typeof updateMePageStats === 'function') updateMePageStats();
      if (typeof renderMeTabContent === 'function') renderMeTabContent();
      if (typeof renderInspirationWall === 'function') renderInspirationWall();
      alert('🎉 發布成功！已同步登上「✨ 瀑布」靈感牆與雲端資料庫！');
    } catch (err) {
      alert('❌ 發布過程發生錯誤：\n' + (err?.message || err));
    } finally {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = oldBtnText || '確認發布到瀑布'; }
    }
  }, true); // 使用 capture 捕獲階段，優先於任何舊程式碼攔截
})();

// ===== 從 Supabase wall_posts 讀取貼文並同步顯示於「✨ 瀑布」與「👤 我的」 =====
(function syncWallPostsEverywhere() {
  window.cloudWallPosts = window.cloudWallPosts || [];

  // 1. 從 Supabase 讀取所有人的瀑布貼文
  async function fetchCloudWallPosts() {
    if (!sb) return;
    const { data, error } = await sb
      .from('wall_posts')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      window.cloudWallPosts = data.map(r => ({
        id: r.id,
        userId: r.user_id || 'guest-local',
        authorName: r.author_name || '感性旅人',
        title: r.title || '街角光影',
        theme: r.theme || 'daily',
        location: r.location || '',
        note: r.note || '',
        photo: r.photo || '',
        likes: r.likes || 0,
        createdAt: r.created_at
      }));
      renderAllWallViews();
    }
  }

  // 2. 同時更新「✨ 瀑布」與「👤 我的 ➔ 筆記 / 統計數字」
  function renderAllWallViews() {
    const posts = window.cloudWallPosts || [];

    // (A) 渲染「✨ 瀑布」靈感牆
    const wallGrid = document.getElementById('wallMasonry');
    if (wallGrid && posts.length) {
      const postCardsHtml = posts.map(p => `
        <article class="wall-card" data-post-id="${p.id}" style="break-inside:avoid;margin-bottom:12px;border-radius:14px;overflow:hidden;background:#fff;box-shadow:0 4px 14px rgba(0,0,0,.06);">
          ${p.photo ? `<img src="${p.photo}" loading="lazy" alt="${p.title}" style="width:100%;display:block;object-fit:cover;">` : ''}
          <div class="wall-card-info" style="padding:10px 12px;">
            <strong style="display:block;font-size:14px;color:#292826;">${p.title}</strong>
            ${p.note ? `<p style="font-size:12px;color:#5C5346;margin:4px 0 6px;line-height:1.4;">${p.note}</p>` : ''}
            <div class="wall-card-meta" style="display:flex;justify-content:space-between;font-size:11px;color:#7A7165;">
              <span>@${p.authorName}${p.location ? ' · ' + p.location : ''}</span>
              <span>🤍 ${p.likes || 0}</span>
            </div>
          </div>
        </article>
      `).join('');

      // 將雲端獨立貼文顯示在瀑布牆最上方（保留原本的景點卡片在下方）
      const existingCustom = wallGrid.querySelector('#cloudWallPostSection');
      if (existingCustom) {
        existingCustom.innerHTML = postCardsHtml;
      } else {
        const wrapper = document.createElement('div');
        wrapper.id = 'cloudWallPostSection';
        wrapper.style.display = 'contents';
        wrapper.innerHTML = postCardsHtml;
        wallGrid.prepend(wrapper);
      }
    }

    // (B) 更新「👤 我的」頁面的「發布筆記」數字與列表
    const myPosts = currentUser
      ? posts.filter(p => p.userId === currentUser.id)
      : posts; // 訪客探索模式顯示目前本機/雲端最新發表的筆記

    // 更新「發布筆記」統計數字（尋找畫面上寫著「發布筆記」的統計格）
    document.querySelectorAll('#mePage *').forEach(el => {
      if (el.children.length === 0 && el.textContent.trim() === '發布筆記') {
        const numEl = el.parentElement?.querySelector('strong, b, .stat-num, div:first-child');
        if (numEl && numEl !== el) numEl.textContent = String(myPosts.length);
      }
    });

    // 渲染「筆記」分頁下的貼文卡片
    const meListBox = document.getElementById('meTabContent') || document.getElementById('meNotesList');
    const activeTab = document.querySelector('#mePage .active')?.textContent || '';
    if (meListBox && (!activeTab || activeTab.includes('筆記'))) {
      if (myPosts.length) {
        meListBox.innerHTML = `
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-top:8px;">
            ${myPosts.map(p => `
              <div style="border-radius:12px;overflow:hidden;background:#fff;border:1px solid #EAE4DA;">
                ${p.photo ? `<img src="${p.photo}" style="width:100%;height:130px;object-fit:cover;display:block;">` : ''}
                <div style="padding:8px 10px;">
                  <strong style="font-size:13px;display:block;color:#292826;">${p.title}</strong>
                  <span style="font-size:11px;color:#7A7165;">${p.location || '台灣街角'}</span>
                </div>
              </div>
            `).join('')}
          </div>`;
      }
    }
  }

  // 3. 暴露全域重新整理函式（讓剛發布完貼文時也能立刻呼叫重抓）
  window.refreshCloudWallPosts = fetchCloudWallPosts;

  // 網頁載入後立即抓取一次，並監聽切到「瀑布」或「我的」分頁時自動同步
  fetchCloudWallPosts();
  document.addEventListener('click', e => {
    if (e.target.closest('[data-view="wall"], [data-view="me"], .view-tab')) {
      setTimeout(renderAllWallViews, 60);
    }
  });
})();
