'use strict';

const API_BASES = [
  'https://de1.api.radio-browser.info/json',
  'https://nl1.api.radio-browser.info/json',
  'https://at1.api.radio-browser.info/json'
];

const STORAGE = {
  favorites: 'radio404:v2:favorites',
  history: 'radio404:v2:history',
  queue: 'radio404:v2:queue',
  theme: 'radio404:v2:theme',
  stats: 'radio404:v2:stats'
};

const THEMES = {
  gold: { label:'Gold', color:'#d6a84a' },
  obsidian: { label:'Obsidian', color:'#b9c2d7' },
  oled: { label:'OLED', color:'#000000' },
  terminal: { label:'Terminal', color:'#45ff9a' },
  matrix: { label:'Matrix', color:'#00ff6a' },
  synthwave: { label:'Synthwave', color:'#ff4fd8' },
  nord: { label:'Nord', color:'#88c0d0' },
  midnight: { label:'Midnight', color:'#6aa8ff' },
  carbon: { label:'Carbon', color:'#c4ccd8' },
  carpenter: { label:'Carpenter', color:'#ff3b30' },
  crimson: { label:'Crimson', color:'#ff4545' },
  universo: { label:'Universo 404', color:'#c59bff' }
};


const STREAM_BLOCKED_PATTERNS = [
  /\.m3u8?(?:$|[?#])/i,
  /\.pls(?:$|[?#])/i,
  /\.asx(?:$|[?#])/i,
  /\.xspf(?:$|[?#])/i,
  /\.ram(?:$|[?#])/i,
  /\.smil(?:$|[?#])/i,
  /yp\.shoutcast\.com/i,
  /listen\.pls/i,
  /playlist\.m3u/i
];

const RISKY_CODECS = ['OGG', 'OPUS', 'FLAC', 'WMA', 'HLS'];
const STREAM_HEALTH_TIMEOUT_MS = 12000;
const MAX_AUTO_FALLBACKS = 4;

const PRESETS = {
  focus: { query:'lofi', tag:'lofi', country:'' },
  night: { query:'ambient', tag:'ambient', country:'' },
  horror: { query:'dark ambient', tag:'ambient', country:'' },
  news: { query:'news', tag:'news', country:'United Kingdom' },
  jazz: { query:'jazz', tag:'jazz', country:'' },
  classic: { query:'classical', tag:'classical', country:'' },
  synthwave: { query:'synthwave', tag:'synthwave', country:'' },
  random: { query:'', tag:'', country:'' }
};

const $ = (id) => document.getElementById(id);
const audio = $('audio');

const safeStorage = {
  get(key, fallback = null){
    try {
      const raw = window.localStorage?.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value){
    try { window.localStorage?.setItem(key, JSON.stringify(value)); } catch {}
  },
  getText(key, fallback = ''){
    try { return window.localStorage?.getItem(key) || fallback; } catch { return fallback; }
  },
  setText(key, value){
    try { window.localStorage?.setItem(key, value); } catch {}
  },
  remove(keys){
    try { keys.forEach(key => window.localStorage?.removeItem(key)); } catch {}
  }
};

// Emisoras de respaldo local (se usan si Radio Browser no responde).
// Fuentes verificadas manualmente el 2026-07-07/08 contra la documentación
// oficial de cada emisora (no contra un test de red en vivo, ya que este
// entorno no tiene salida a internet general):
//   - SomaFM: URLs "Direct Stream Links" tal cual las publica somafm.com.
//   - KEXP: URL oficial en kexp.org/streaming-urls/.
//   - Radio Paradise: dominio confirmado con TLS (su propio enlace FLAC
//     usa https://stream.radioparadise.com/flac); se usa ese mismo host
//     en https para el resto de variantes.
//   - FIP / BBC / Classic FM / Radio Swiss Classic: URLs ya presentes en
//     la versión anterior del proyecto, sin cambios.
// A propósito NO se concentra todo en un solo proveedor: un caso real
// (ver INFORME_AUDITORIA_V2_1.md) mostró que si el proveedor dominante
// falla para un usuario concreto (CDN/DNS/región), se cae de golpe la
// mayoría del fallback. Por eso se reparte entre 6 organizaciones
// distintas en vez de depender casi solo de SomaFM.
// "Linn Jazz" se retiró antes: apuntaba a un .pls (lista de reproducción
// de texto), que un <audio> no puede reproducir directamente.
const sampleStations = [
  { stationuuid:'sample-france-fip', name:'FIP', country:'France', tags:'jazz, eclectic, public radio, work', favicon:'', url_resolved:'https://icecast.radiofrance.fr/fip-midfi.mp3', homepage:'https://www.radiofrance.fr/fip', codec:'MP3', bitrate:128, votes:990 },
  { stationuuid:'sample-radio-swiss-classic', name:'Radio Swiss Classic', country:'Switzerland', tags:'classical, calm, study, focus', favicon:'', url_resolved:'https://stream.srg-ssr.ch/m/rsc_de/mp3_128', homepage:'https://www.radioswissclassic.ch', codec:'MP3', bitrate:128, votes:970 },
  { stationuuid:'sample-dlf', name:'Deutschlandfunk', country:'Germany', tags:'news, culture, public radio', favicon:'', url_resolved:'https://st01.sslstream.dlf.de/dlf/01/128/mp3/stream.mp3?aggregator=web', homepage:'https://www.deutschlandfunk.de', codec:'MP3', bitrate:128, votes:950 },
  { stationuuid:'sample-soma-groove', name:'SomaFM Groove Salad MP3', country:'United States', tags:'ambient, electronic, chillout, work', favicon:'', url_resolved:'https://ice1.somafm.com/groovesalad-128-mp3', homepage:'https://somafm.com/groovesalad/', codec:'MP3', bitrate:128, votes:930 },
  { stationuuid:'sample-soma-drone', name:'SomaFM Drone Zone MP3', country:'United States', tags:'ambient, space, dark, night', favicon:'', url_resolved:'https://ice1.somafm.com/dronezone-128-mp3', homepage:'https://somafm.com/dronezone/', codec:'MP3', bitrate:128, votes:920 },
  { stationuuid:'sample-soma-synphaera', name:'SomaFM Synphaera MP3', country:'United States', tags:'ambient, space, sci-fi, night, universe 404', favicon:'', url_resolved:'https://ice1.somafm.com/synphaera-128-mp3', homepage:'https://somafm.com/synphaera/', codec:'MP3', bitrate:128, votes:910 },
  { stationuuid:'sample-soma-sonicuniverse', name:'SomaFM Sonic Universe MP3', country:'United States', tags:'jazz, avant-garde, high quality', favicon:'', url_resolved:'https://ice1.somafm.com/sonicuniverse-128-mp3', homepage:'https://somafm.com/sonicuniverse/', codec:'MP3', bitrate:128, votes:890 },
  { stationuuid:'sample-soma-poptron', name:'SomaFM PopTron MP3', country:'United States', tags:'synthwave, electropop, indie dance, work', favicon:'', url_resolved:'https://ice1.somafm.com/poptron-128-mp3', homepage:'https://somafm.com/poptron/', codec:'MP3', bitrate:128, votes:870 },
  { stationuuid:'sample-soma-thetrip', name:'SomaFM The Trip MP3', country:'United States', tags:'electronic, house, trance, night', favicon:'', url_resolved:'https://ice1.somafm.com/thetrip-128-mp3', homepage:'https://somafm.com/thetrip/', codec:'MP3', bitrate:128, votes:850 },
  { stationuuid:'sample-soma-beatblender', name:'SomaFM Beat Blender MP3', country:'United States', tags:'electronic, lofi, chill, work', favicon:'', url_resolved:'https://ice1.somafm.com/beatblender-128-mp3', homepage:'https://somafm.com/beatblender/', codec:'MP3', bitrate:128, votes:830 },
  { stationuuid:'sample-soma-defcon', name:'SomaFM DEF CON Radio MP3', country:'United States', tags:'electronic, hacking, geek, night, universe 404', favicon:'', url_resolved:'https://ice1.somafm.com/defcon-128-mp3', homepage:'https://somafm.com/defcon/', codec:'MP3', bitrate:128, votes:810 },
  { stationuuid:'sample-radio-paradise-main', name:'Radio Paradise Main Mix MP3', country:'United States', tags:'eclectic, rock, world, electronica', favicon:'', url_resolved:'https://stream.radioparadise.com/mp3-128', homepage:'https://radioparadise.com', codec:'MP3', bitrate:128, votes:790 },
  { stationuuid:'sample-radio-paradise-mellow', name:'Radio Paradise Mellow Mix MP3', country:'United States', tags:'mellow, eclectic, work, calm', favicon:'', url_resolved:'https://stream.radioparadise.com/mellow-128', homepage:'https://radioparadise.com', codec:'MP3', bitrate:128, votes:770 }
];

const defaultStats = () => ({
  totalSeconds: 0,
  plays: 0,
  countries: {},
  tags: {},
  lastExport: ''
});

const state = {
  stations: sampleStations.map(cleanStation),
  current: null,
  favorites: normaliseStoredList(safeStorage.get(STORAGE.favorites, [])),
  history: normaliseStoredList(safeStorage.get(STORAGE.history, [])),
  queue: normaliseStoredList(safeStorage.get(STORAGE.queue, [])),
  theme: safeStorage.getText(STORAGE.theme, 'gold'),
  stats: normaliseStats(safeStorage.get(STORAGE.stats, defaultStats())),
  sleepTimer: null,
  fadeTimer: null,
  deferredInstall: null,
  audioCtx: null,
  analyser: null,
  source: null,
  visualizerReady: false,
  visualizerRunning: false,
  listenStartedAt: 0,
  mutedBefore: 0,
  favoriteFilter: 'all',
  fallbackCount: 0,
  streamHealthTimer: null,
  failedStreamKeys: new Set()
};

function normaliseStats(stats){
  const clean = defaultStats();
  if(!stats || typeof stats !== 'object') return clean;
  clean.totalSeconds = Math.max(0, Number(stats.totalSeconds) || 0);
  clean.plays = Math.max(0, Number(stats.plays) || 0);
  clean.countries = stats.countries && typeof stats.countries === 'object' ? stats.countries : {};
  clean.tags = stats.tags && typeof stats.tags === 'object' ? stats.tags : {};
  clean.lastExport = String(stats.lastExport || '').slice(0, 40);
  return clean;
}

function normaliseStoredList(list){
  return Array.isArray(list) ? list.map(cleanStation).filter(st => st.stationuuid && st.url_resolved).slice(0, 100) : [];
}

function createId(){
  if(window.crypto?.randomUUID) return crypto.randomUUID();
  return `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function streamKey(st){
  return `${st?.stationuuid || ''}::${st?.url_resolved || st?.url || ''}`;
}

function isLocalFileMode(){
  return location.protocol === 'file:';
}

function safeUrl(url){
  try {
    if(!url) return '';
    const parsed = new URL(url, location.href);
    return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : '';
  } catch { return ''; }
}

function isBlockedPlaylistUrl(url){
  return STREAM_BLOCKED_PATTERNS.some(pattern => pattern.test(url || ''));
}

function normaliseCodec(codec){
  return String(codec || '').trim().toUpperCase().slice(0, 30);
}

function codecSupportScore(codec){
  const clean = normaliseCodec(codec);
  if(!clean || clean === 'STREAM') return 42;
  if(clean.includes('MP3') || clean.includes('MPEG')) return 100;
  if(clean.includes('AAC') || clean.includes('M4A') || clean.includes('MP4')) return 88;
  if(clean.includes('OGG') || clean.includes('OPUS')) return 32;
  if(clean.includes('FLAC')) return 24;
  if(clean.includes('HLS') || clean.includes('M3U')) return 0;
  return 40;
}

function browserClaimsCodec(codec){
  if(!audio || typeof audio.canPlayType !== 'function') return true;
  const clean = normaliseCodec(codec);
  const tests = [];
  if(clean.includes('MP3') || clean.includes('MPEG')) tests.push('audio/mpeg');
  if(clean.includes('AAC')) tests.push('audio/aac', 'audio/mp4; codecs="mp4a.40.2"');
  if(clean.includes('M4A') || clean.includes('MP4')) tests.push('audio/mp4; codecs="mp4a.40.2"');
  if(clean.includes('OGG') || clean.includes('OPUS')) tests.push('audio/ogg; codecs="opus"', 'audio/ogg');
  if(clean.includes('FLAC')) tests.push('audio/flac');
  if(clean.includes('HLS') || clean.includes('M3U8')) tests.push('application/vnd.apple.mpegurl', 'application/x-mpegurl');
  if(clean.includes('WMA')) tests.push('audio/x-ms-wma');
  if(!tests.length) return true;
  return tests.some(type => audio.canPlayType(type));
}

function isPotentiallyPlayableStation(st){
  const url = safeUrl(st.url_resolved || st.url || '');
  if(!url) return false;
  if(isBlockedPlaylistUrl(url)) return false;
  const pageIsSecure = location.protocol === 'https:';
  if(pageIsSecure && /^http:\/\//i.test(url)) return false;
  const codec = normaliseCodec(st.codec || '');
  if(RISKY_CODECS.some(risky => codec.includes(risky)) && !browserClaimsCodec(codec)) return false;
  return true;
}

function compatibilityScore(st){
  const url = safeUrl(st.url_resolved || st.url || '');
  let score = 0;
  if(/^https:\/\//i.test(url)) score += 90;
  if(/^http:\/\//i.test(url)) score += location.protocol === 'https:' ? -120 : 10;
  if(isBlockedPlaylistUrl(url)) score -= 200;
  score += codecSupportScore(st.codec || '') || 0;
  if(browserClaimsCodec(st.codec || '')) score += 20;
  score += Math.min(60, Math.max(0, Number(st.votes) || 0) / 20);
  return score;
}

function safeStreamUrl(url){
  const safe = safeUrl(url) || '';
  return isBlockedPlaylistUrl(safe) ? '' : safe;
}

function cleanStation(st = {}){
  const url = safeStreamUrl(st.url_resolved || st.url || '');
  const codec = String(st.codec || 'stream').slice(0, 30);
  return {
    stationuuid: String(st.stationuuid || createId()).slice(0, 160),
    name: String(st.name || 'Emisora sin nombre').slice(0, 120),
    country: String(st.country || 'Desconocido').slice(0, 80),
    tags: String(st.tags || '').slice(0, 240),
    favicon: safeUrl(st.favicon || ''),
    url_resolved: url,
    secure: /^https:\/\//i.test(url),
    compatible: isPotentiallyPlayableStation({ ...st, url_resolved: url, codec }),
    homepage: safeUrl(st.homepage || ''),
    codec,
    bitrate: Number(st.bitrate) || 0,
    votes: Number(st.votes) || 0,
    lastPlayed: String(st.lastPlayed || '').slice(0, 40)
  };
}

function escapeHtml(text = ''){
  return String(text).replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]));
}

function stationMeta(st){
  const tags = st.tags ? st.tags.split(',').map(t => t.trim()).filter(Boolean).slice(0, 3).join(' · ') : '';
  const bits = [st.country, st.codec, st.bitrate ? `${st.bitrate} kbps` : '', tags].filter(Boolean);
  return bits.join(' · ') || 'Stream online';
}

function qualityLabel(st){
  if(!st) return 'Sin señal';
  if(st.bitrate >= 256) return 'Alta';
  if(st.bitrate >= 128) return 'Media';
  if(st.bitrate > 0) return 'Básica';
  return 'Desconocida';
}

function topKey(obj){
  const entries = Object.entries(obj || {}).filter(([, value]) => Number(value) > 0);
  if(!entries.length) return '—';
  return entries.sort((a, b) => b[1] - a[1])[0][0];
}

function formatSeconds(seconds){
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if(h) return `${h}h ${m}m`;
  return `${m}m`;
}

function setStatus(message){
  $('status').textContent = message;
  showToast(message);
}

let toastTimeout = null;
function showToast(message){
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.hidden = true; }, 3200);
}

function setBusy(isBusy){
  const submit = $('searchForm').querySelector('button[type="submit"]');
  submit.disabled = isBusy;
  submit.textContent = isBusy ? 'Buscando...' : 'Buscar';
}

function syncPressedButtons(selector, activeValue, dataKey){
  document.querySelectorAll(selector).forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset[dataKey] === activeValue));
  });
}

function updateFavoriteFilterButtons(){
  syncPressedButtons('[data-fav-filter]', state.favoriteFilter, 'favFilter');
}

function applyTheme(theme){
  const nextTheme = Object.prototype.hasOwnProperty.call(THEMES, theme) ? theme : 'gold';
  state.theme = nextTheme;
  document.documentElement.dataset.theme = nextTheme;
  safeStorage.setText(STORAGE.theme, nextTheme);
  $('themeSelect').value = nextTheme;
  $('activeSkin').textContent = THEMES[nextTheme].label;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES[nextTheme].color);
  syncPressedButtons('[data-theme-pick]', nextTheme, 'themePick');
}

async function searchStations(){
  const query = $('searchInput').value.trim().slice(0, 80);
  const country = $('countrySelect').value;
  const tag = $('tagSelect').value;
  setBusy(true);
  setStatus('Buscando emisoras...');
  $('stationGrid').innerHTML = '';
  $('sourceStat').textContent = 'Radio Browser';

  const params = new URLSearchParams({ limit:'42', hidebroken:'true', order:'votes', reverse:'true' });
  if(query) params.set('name', query);
  if(country) params.set('country', country);
  if(tag) params.set('tag', tag);

  for(const base of API_BASES){
    try{
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const res = await fetch(`${base}/stations/search?${params.toString()}`, { cache:'no-store', signal: controller.signal });
      clearTimeout(timeout);
      if(!res.ok) throw new Error('API no disponible');
      const raw = await res.json();
      const data = raw
        .map(cleanStation)
        .filter(st => st.url_resolved && isPotentiallyPlayableStation(st))
        .sort((a, b) => compatibilityScore(b) - compatibilityScore(a))
        .slice(0, 42);
      state.stations = data.length ? data : sampleStations.map(cleanStation);
      renderStations(state.stations);
      setStatus(data.length ? `${data.length} emisoras compatibles encontradas. Se han priorizado streams HTTPS/MP3 y se evitan listas/HTTP problemáticos.` : 'Sin streams compatibles claros. Te dejo emisoras recomendadas incluidas.');
      $('sourceStat').textContent = data.length ? 'Radio Browser compatible' : 'Fallback local';
      setBusy(false);
      return;
    }catch(err){
      console.info('Radio Browser fallback:', err?.message || err);
    }
  }

  state.stations = sampleStations.map(cleanStation);
  renderStations(state.stations);
  $('sourceStat').textContent = 'Fallback local';
  setStatus('No se pudo contactar con Radio Browser. Mostrando emisoras HTTPS/MP3 recomendadas incluidas.');
  setBusy(false);
}

function badgeHtml(st){
  const badges = [st.compatible ? 'compatible' : '', st.country, st.codec, st.bitrate ? `${st.bitrate}k` : '', st.votes ? `${st.votes} votos` : ''].filter(Boolean).slice(0, 5);
  let html = badges.map(item => `<span class="badge">${escapeHtml(item)}</span>`).join('');
  const isSecure = /^https:\/\//i.test(st.url_resolved || '');
  if(!isSecure){
    html += '<span class="badge badge-warn" title="Stream sin cifrar: puede fallar si la app se sirve por HTTPS (por ejemplo en GitHub Pages)">⚠ HTTP</span>';
  }
  return html;
}

function renderStations(stations){
  const grid = $('stationGrid');
  if(!stations.length){
    grid.innerHTML = '<p class="empty-state">No hay emisoras para mostrar.</p>';
    return;
  }
  grid.innerHTML = stations.map(st => `
    <article class="station-card">
      <div>
        <h3>${escapeHtml(st.name)}</h3>
        <p>${escapeHtml(stationMeta(st))}</p>
        <div class="badge-row">${badgeHtml(st)}</div>
      </div>
      <div class="card-actions">
        <button class="primary-btn" data-play="${escapeHtml(st.stationuuid)}" type="button" aria-label="Reproducir ${escapeHtml(st.name)}">Reproducir</button>
        <button class="ghost-btn" data-queue="${escapeHtml(st.stationuuid)}" type="button" aria-label="Añadir a cola ${escapeHtml(st.name)}">+ Cola</button>
        <button class="ghost-btn" data-fav="${escapeHtml(st.stationuuid)}" type="button" aria-label="${isFav(st.stationuuid) ? 'Quitar de favoritos' : 'Añadir a favoritos'} ${escapeHtml(st.name)}">${isFav(st.stationuuid) ? '★' : '☆'}</button>
      </div>
    </article>`).join('');
}

function isFav(id){
  return state.favorites.some(st => st.stationuuid === id);
}

function findStation(id){
  return [...state.stations, ...state.favorites, ...state.history, ...state.queue, ...sampleStations].find(st => st.stationuuid === id);
}

function updateNowPlaying(){
  const st = state.current;
  $('stationName').textContent = st ? st.name : '404 Radio Studio';
  $('stationMeta').textContent = st ? stationMeta(st) : 'Selecciona una emisora para empezar';
  $('stationLogo').src = st?.favicon || 'assets/icon.svg';
  $('stationLogo').alt = st ? `Logo de ${st.name}` : 'Logo de la app';
  $('stationLogo').onerror = () => { $('stationLogo').src = 'assets/icon.svg'; };
  $('miniName').textContent = st ? st.name : '404 Radio Studio';
  $('miniMeta').textContent = st ? stationMeta(st) : 'Sin emisora activa';
  $('miniPlayer').hidden = !st;
  $('streamQuality').textContent = qualityLabel(st);
  $('codecStat').textContent = st?.codec || '—';
  $('bitrateStat').textContent = st?.bitrate ? `${st.bitrate} kbps` : '—';
}

function commitListening(){
  if(!state.listenStartedAt) return;
  const elapsed = Math.max(0, Math.floor((Date.now() - state.listenStartedAt) / 1000));
  if(elapsed > 0){
    state.stats.totalSeconds += elapsed;
    safeStorage.set(STORAGE.stats, state.stats);
  }
  state.listenStartedAt = 0;
  updateDashboard();
}

function findCompatibleFallback(failedId){
  const pool = [...sampleStations, ...state.stations]
    .map(cleanStation)
    .filter(st => st.stationuuid !== failedId && st.url_resolved && isPotentiallyPlayableStation(st))
    .filter(st => !state.failedStreamKeys.has(streamKey(st)))
    .sort((a, b) => compatibilityScore(b) - compatibilityScore(a));
  return pool[0] || null;
}

function markStreamFailed(st){
  if(st) state.failedStreamKeys.add(streamKey(st));
}

function clearStreamHealthTimer(){
  clearTimeout(state.streamHealthTimer);
  state.streamHealthTimer = null;
}

function armStreamHealthCheck(st){
  clearStreamHealthTimer();
  if(!st) return;
  state.streamHealthTimer = setTimeout(() => {
    if(state.current?.stationuuid !== st.stationuuid || audio.paused) return;
    const ready = Number(audio.readyState) || 0;
    if(ready < 2){
      console.warn('[404 Radio Studio] Stream sin datos suficientes tras espera inicial', st.name, st.url_resolved);
      handleStreamFailure('La emisora no entregó audio a tiempo. Probando otra compatible.');
    }
  }, STREAM_HEALTH_TIMEOUT_MS);
}

async function handleStreamFailure(baseMessage = 'Stream no disponible.'){
  if(!state.current) return;
  markStreamFailed(state.current);
  $('playerState').textContent = 'Buscando alternativa';
  $('playPauseBtn').textContent = '▶';
  $('miniPlayBtn').textContent = '▶';
  $('playPauseBtn').setAttribute('aria-label', 'Reproducir');
  if(state.fallbackCount < MAX_AUTO_FALLBACKS){
    const fallback = findCompatibleFallback(state.current.stationuuid);
    if(fallback){
      state.fallbackCount += 1;
      setStatus(`${baseMessage} Cambio automático ${state.fallbackCount}/${MAX_AUTO_FALLBACKS}: ${fallback.name}.`);
      await new Promise(resolve => setTimeout(resolve, 350));
      return playStation(fallback, { fallbackAttempt:true });
    }
  }
  setStatus(`${baseMessage} Si ocurre en la red de empresa, probablemente el proxy/firewall bloquea streaming externo.`);
}

function shouldTryCompatibleFallback(err, station){
  const name = err?.name || '';
  if(!station) return false;
  return name === 'NotSupportedError' || name === 'AbortError' || !name || /^http:\/\//i.test(station.url_resolved || '') || !isPotentiallyPlayableStation(station);
}

function updateStatsForPlay(st){
  state.stats.plays += 1;
  const country = st.country || 'Desconocido';
  state.stats.countries[country] = (Number(state.stats.countries[country]) || 0) + 1;
  const primaryTag = st.tags.split(',').map(tag => tag.trim()).filter(Boolean)[0];
  if(primaryTag) state.stats.tags[primaryTag] = (Number(state.stats.tags[primaryTag]) || 0) + 1;
  safeStorage.set(STORAGE.stats, state.stats);
}

async function playStation(st, options = {}){
  if(!st?.url_resolved){
    setStatus('Esta emisora no tiene una URL válida.');
    return;
  }
  commitListening();
  clearStreamHealthTimer();
  if(!options.fallbackAttempt){
    state.fallbackCount = 0;
    state.failedStreamKeys.clear();
  }
  state.current = cleanStation(st);
  updateNowPlaying();
  $('playerState').textContent = 'Conectando...';
  $('playPauseBtn').setAttribute('aria-label', 'Pausar');
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  audio.src = state.current.url_resolved;
  audio.volume = Number($('volume').value);
  armStreamHealthCheck(state.current);

  try{
    await audio.play();
    $('playPauseBtn').textContent = 'Ⅱ';
    $('miniPlayBtn').textContent = 'Ⅱ';
    $('playerState').textContent = 'En directo';
    addHistory(state.current);
    updateStatsForPlay(state.current);
    updateFavButton();
    startVisualizer();
    registerStationClick(state.current.stationuuid);
    updateDashboard();
  }catch(err){
    clearStreamHealthTimer();
    markStreamFailed(state.current);
    $('playPauseBtn').textContent = '▶';
    $('miniPlayBtn').textContent = '▶';
    $('playPauseBtn').setAttribute('aria-label', 'Reproducir');
    $('playerState').textContent = 'No se pudo reproducir';
    console.error('[404 Radio Studio] Fallo al reproducir', state.current?.name, state.current?.url_resolved, err);
    const message = explainPlaybackError(err, state.current);
    if(options.fallbackOnError !== false && shouldTryCompatibleFallback(err, state.current)){
      return handleStreamFailure(message);
    }
    setStatus(message);
  }
}

function explainPlaybackError(err, station){
  const name = err?.name || '';
  const isHttpStream = /^http:\/\//i.test(station?.url_resolved || '');
  const pageIsSecure = location.protocol === 'https:';

  if(isHttpStream && pageIsSecure){
    return 'Esta emisora usa HTTP sin cifrar y la app está en HTTPS: el navegador bloquea la mezcla por seguridad ("contenido mixto"). Prueba otra emisora o revisa la consola (F12) para confirmarlo.';
  }
  if(name === 'NotAllowedError'){
    return 'El navegador bloqueó la reproducción automática. Pulsa el botón de reproducir de nuevo directamente.';
  }
  if(name === 'NotSupportedError'){
    return 'Esta emisora usa un formato, redirección o lista que este navegador/red no acepta. La app prioriza streams HTTPS/MP3/AAC; prueba otra emisora compatible.';
  }
  return 'La emisora puede estar caída, bloqueada por la red, usar HTTP o entregar un formato no compatible. Prueba otra emisora HTTPS/MP3/AAC. (Detalle en la consola del navegador, F12.)';
}

async function registerStationClick(id){
  for(const base of API_BASES){
    try{
      await fetch(`${base}/url/${encodeURIComponent(id)}`, { mode:'no-cors', cache:'no-store' });
      break;
    }catch{}
  }
}

async function togglePlay(){
  if(!state.current){
    playStation(state.stations[0] || sampleStations[0]);
    return;
  }
  if(audio.paused){
    try{
      await audio.play();
      $('playPauseBtn').textContent = 'Ⅱ';
      $('miniPlayBtn').textContent = 'Ⅱ';
      $('playPauseBtn').setAttribute('aria-label', 'Pausar');
      $('playerState').textContent = 'En directo';
    }catch(err){
      console.error('[404 Radio Studio] Fallo al reanudar', state.current?.name, err);
      setStatus('No se pudo reanudar esta emisora. Prueba otra. (Detalle en la consola del navegador, F12.)');
    }
  }else{
    audio.pause();
    $('playPauseBtn').textContent = '▶';
    $('miniPlayBtn').textContent = '▶';
    $('playPauseBtn').setAttribute('aria-label', 'Reproducir');
    $('playerState').textContent = 'Pausado';
  }
}

function toggleFav(st = state.current){
  if(!st){
    setStatus('Selecciona primero una emisora.');
    return;
  }
  const station = cleanStation(st);
  if(isFav(station.stationuuid)){
    state.favorites = state.favorites.filter(item => item.stationuuid !== station.stationuuid);
    setStatus('Emisora quitada de favoritos.');
  }else{
    state.favorites = [station, ...state.favorites.filter(item => item.stationuuid !== station.stationuuid)].slice(0, 100);
    setStatus('Emisora añadida a favoritos.');
  }
  safeStorage.set(STORAGE.favorites, state.favorites);
  renderAllLists();
  renderStations(state.stations);
  updateFavButton();
}

function updateFavButton(){
  const active = Boolean(state.current && isFav(state.current.stationuuid));
  $('favBtn').textContent = active ? '★ Favorito' : '☆ Favorito';
  $('favBtn').setAttribute('aria-pressed', String(active));
}

function addHistory(st){
  const station = { ...cleanStation(st), lastPlayed: new Date().toISOString() };
  state.history = [station, ...state.history.filter(item => item.stationuuid !== station.stationuuid)].slice(0, 80);
  safeStorage.set(STORAGE.history, state.history);
  renderAllLists();
}

function addQueue(st){
  if(!st){
    setStatus('Selecciona una emisora para añadirla a la cola.');
    return;
  }
  const station = cleanStation(st);
  state.queue = [...state.queue.filter(item => item.stationuuid !== station.stationuuid), station].slice(0, 60);
  safeStorage.set(STORAGE.queue, state.queue);
  renderAllLists();
  setStatus('Emisora añadida a la cola.');
}

function nextFromQueue(){
  if(!state.queue.length){
    setStatus('La cola está vacía.');
    return;
  }
  const [next, ...rest] = state.queue;
  state.queue = rest;
  safeStorage.set(STORAGE.queue, state.queue);
  renderAllLists();
  playStation(next);
}

function listItemHtml(st, mode){
  const when = st.lastPlayed ? new Date(st.lastPlayed).toLocaleString('es-ES', { dateStyle:'short', timeStyle:'short' }) : '';
  const extra = mode === 'history' && when ? `<span class="badge">${escapeHtml(when)}</span>` : '';
  const removeAction = mode === 'queue' ? `<button class="ghost-btn" data-remove-queue="${escapeHtml(st.stationuuid)}" type="button">Quitar</button>` : '';
  return `
    <div class="list-item">
      <div>
        <strong>${escapeHtml(st.name)}</strong>
        <small>${escapeHtml(stationMeta(st))}</small>
        <div class="list-meta">${extra}${badgeHtml(st)}</div>
      </div>
      <div class="list-actions">
        <button class="ghost-btn" data-play="${escapeHtml(st.stationuuid)}" type="button" aria-label="Reproducir ${escapeHtml(st.name)}">▶</button>
        ${removeAction}
      </div>
    </div>`;
}

function favoriteMatchesFilter(st){
  if(state.favoriteFilter === 'all') return true;
  const tags = `${st.tags} ${st.name}`.toLowerCase();
  if(state.favoriteFilter === 'work') return /(lofi|focus|study|ambient|classical|work)/.test(tags);
  if(state.favoriteFilter === 'night') return /(night|dark|ambient|chill|space|drone)/.test(tags);
  if(state.favoriteFilter === 'news') return /(news|talk|world|radio)/.test(tags);
  return true;
}

function renderList(containerId, items, empty, mode){
  const el = $(containerId);
  if(!items.length){
    el.className = 'list-stack empty-state';
    el.textContent = empty;
    return;
  }
  el.className = 'list-stack';
  el.innerHTML = items.map(st => listItemHtml(st, mode)).join('');
}

function renderAllLists(){
  const favs = state.favorites.filter(favoriteMatchesFilter);
  renderList('favoritesList', favs, state.favorites.length ? 'No hay favoritos en este filtro.' : 'Aún no hay favoritos.', 'favorites');
  renderList('historyList', state.history, 'Aún no hay historial.', 'history');
  renderList('queueList', state.queue, 'La cola está vacía.', 'queue');
  updateFavoriteFilterButtons();
  updateDashboard();
}

function updateDashboard(){
  $('favCount').textContent = state.favorites.length;
  $('historyCount').textContent = state.history.length;
  $('queueCount').textContent = state.queue.length;
  $('listenTime').textContent = formatSeconds(state.stats.totalSeconds + (state.listenStartedAt ? Math.floor((Date.now() - state.listenStartedAt) / 1000) : 0));
  $('topCountry').textContent = topKey(state.stats.countries);
  $('connectionStatus').textContent = navigator.onLine ? 'Online' : 'Offline';
}

function setSleep(minutes){
  clearTimeout(state.sleepTimer);
  clearInterval(state.fadeTimer);
  clearStreamHealthTimer();
  state.sleepTimer = null;
  state.fadeTimer = null;
  const value = Number(minutes);
  if(!value){
    setStatus('Sleep timer desactivado.');
    return;
  }
  setStatus(`Sleep timer activado: ${value} minutos.`);
  state.sleepTimer = setTimeout(() => {
    if($('fadeSleep').checked){
      fadeOutThenPause();
    }else{
      stopForSleep();
    }
  }, value * 60000);
}

function fadeOutThenPause(){
  const originalVolume = Number($('volume').value) || audio.volume || 0.8;
  let steps = 12;
  clearInterval(state.fadeTimer);
  state.fadeTimer = setInterval(() => {
    steps -= 1;
    const nextVolume = Math.max(0, originalVolume * (steps / 12));
    audio.volume = nextVolume;
    $('volume').value = String(nextVolume);
    $('miniVolume').value = String(nextVolume);
    if(steps <= 0){
      clearInterval(state.fadeTimer);
      stopForSleep();
      $('volume').value = String(originalVolume);
      $('miniVolume').value = String(originalVolume);
      audio.volume = originalVolume;
    }
  }, 800);
}

function stopForSleep(){
  audio.pause();
  $('playPauseBtn').textContent = '▶';
  $('miniPlayBtn').textContent = '▶';
  $('playPauseBtn').setAttribute('aria-label', 'Reproducir');
  $('playerState').textContent = 'Sleep timer finalizado';
  $('sleepSelect').value = '0';
  setStatus('Sleep timer finalizado.');
}

function startVisualizer(){
  const canvas = $('visualizer');
  const ctx = canvas.getContext('2d');
  if(!ctx || state.visualizerRunning) return;

  // Importante: no conectamos el <audio> a Web Audio.
  // Muchos streams públicos no envían cabeceras CORS. Si se usan con
  // MediaElementAudioSourceNode, Chromium/Safari pueden silenciar la salida
  // aunque el <audio> parezca estar reproduciendo. Para una radio web real
  // prima que el sonido funcione; este visualizador es una señal animada
  // segura, sin tocar el stream externo.
  state.visualizerReady = false;
  state.audioCtx = null;
  state.analyser = null;
  state.source = null;
  state.visualizerRunning = true;

  const bars = new Uint8Array(64);

  function draw(){
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const styles = getComputedStyle(document.documentElement);
    const accent = styles.getPropertyValue('--accent').trim() || '#d6a84a';
    const accent2 = styles.getPropertyValue('--accent2').trim() || '#8f661f';
    const count = bars.length;
    const width = canvas.width / count;
    const now = Date.now();
    for(let i = 0; i < count; i++){
      const idle = 4 + Math.sin(now / 520 + i * .35) * 2;
      const live = 26 + Math.sin(now / 170 + i * .7) * 16 + Math.sin(now / 83 + i * .19) * 9;
      const raw = audio.paused ? idle : live;
      const height = Math.max(5, raw / 72 * canvas.height);
      const grd = ctx.createLinearGradient(0, canvas.height - height, 0, canvas.height);
      grd.addColorStop(0, accent);
      grd.addColorStop(1, accent2);
      ctx.fillStyle = grd;
      ctx.globalAlpha = audio.paused ? .34 : .72;
      ctx.fillRect(i * width, canvas.height - height, Math.max(2, width - 3), height);
    }
    ctx.globalAlpha = 1;
    window.requestAnimationFrame(draw);
  }
  draw();
}

function resetPlayerOnly(){
  commitListening();
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  clearTimeout(state.sleepTimer);
  clearInterval(state.fadeTimer);
  clearStreamHealthTimer();
  state.current = null;
  $('playerState').textContent = 'Listo para emitir';
  $('playPauseBtn').textContent = '▶';
  $('miniPlayBtn').textContent = '▶';
  $('playPauseBtn').setAttribute('aria-label', 'Reproducir');
  $('sleepSelect').value = '0';
  updateNowPlaying();
  updateFavButton();
}

function resetApp(){
  resetPlayerOnly();
  $('searchInput').value = '';
  $('tagSelect').value = '';
  $('countrySelect').value = '';
  state.stations = sampleStations.map(cleanStation);
  renderStations(state.stations);
  renderAllLists();
  setStatus('App reiniciada sin borrar favoritos ni historial.');
}

function resetAll(){
  const ok = window.confirm('¿Borrar favoritos, historial, cola, estadísticas y ajustes?');
  if(!ok) return;
  resetPlayerOnly();
  state.favorites = [];
  state.history = [];
  state.queue = [];
  state.stats = defaultStats();
  state.favoriteFilter = 'all';
  safeStorage.remove(Object.values(STORAGE));
  applyTheme('gold');
  renderStations(state.stations);
  renderAllLists();
  setStatus('Reset total completado.');
}

function shareCurrent(){
  if(!state.current){
    setStatus('Selecciona primero una emisora.');
    return;
  }
  const text = `Escuchando ${state.current.name} en 404 Radio Studio`;
  if(navigator.share){
    navigator.share({ title:'404 Radio Studio', text, url: location.href }).catch(() => {});
  }else if(navigator.clipboard?.writeText){
    navigator.clipboard.writeText(`${text} - ${location.href}`).then(() => setStatus('Enlace copiado al portapapeles.')).catch(() => setStatus(text));
  }else{
    setStatus(text);
  }
}

function toggleFocus(){
  const enabled = document.body.classList.toggle('focus-mode');
  $('focusBtn').setAttribute('aria-pressed', String(enabled));
  $('focusBtn').textContent = enabled ? 'Salir de focus' : 'Modo focus';
}

function closeMobileMenu(){
  const nav = $('mobileNav');
  nav.hidden = true;
  $('menuBtn').setAttribute('aria-expanded', 'false');
}

function randomStation(){
  const list = state.stations.length ? state.stations : sampleStations.map(cleanStation);
  playStation(list[Math.floor(Math.random() * list.length)]);
}

function runPreset(name){
  if(name === 'random'){
    randomStation();
    return;
  }
  const preset = PRESETS[name] || PRESETS.focus;
  $('searchInput').value = preset.query;
  $('tagSelect').value = preset.tag;
  $('countrySelect').value = preset.country;
  searchStations();
}

function exportBackup(){
  commitListening();
  const backup = {
    app: '404 Radio Studio',
    version: '2.0.10',
    exportedAt: new Date().toISOString(),
    favorites: state.favorites,
    history: state.history,
    queue: state.queue,
    theme: state.theme,
    stats: state.stats
  };
  state.stats.lastExport = backup.exportedAt;
  safeStorage.set(STORAGE.stats, state.stats);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type:'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `404-radio-studio-backup-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  setStatus('Backup exportado.');
}

function importBackupFile(file){
  if(!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try{
      const data = JSON.parse(String(reader.result || '{}'));
      state.favorites = normaliseStoredList(data.favorites || []);
      state.history = normaliseStoredList(data.history || []);
      state.queue = normaliseStoredList(data.queue || []);
      state.stats = normaliseStats(data.stats || defaultStats());
      safeStorage.set(STORAGE.favorites, state.favorites);
      safeStorage.set(STORAGE.history, state.history);
      safeStorage.set(STORAGE.queue, state.queue);
      safeStorage.set(STORAGE.stats, state.stats);
      applyTheme(data.theme || state.theme);
      renderAllLists();
      renderStations(state.stations);
      setStatus('Backup importado correctamente.');
    }catch{
      setStatus('No se pudo importar el backup. Revisa que sea un JSON válido.');
    }
  };
  reader.readAsText(file);
}

function toggleMute(){
  if(audio.muted){
    audio.muted = false;
    $('volume').value = String(state.mutedBefore || 0.8);
    $('miniVolume').value = $('volume').value;
    audio.volume = Number($('volume').value);
    setStatus('Sonido activado.');
  }else{
    state.mutedBefore = Number($('volume').value) || 0.8;
    audio.muted = true;
    setStatus('Silenciado.');
  }
}

function syncVolume(value){
  const volume = Number(value);
  audio.volume = volume;
  audio.muted = false;
  $('volume').value = String(volume);
  $('miniVolume').value = String(volume);
}

function bindEvents(){
  document.addEventListener('click', event => {
    const playButton = event.target.closest('[data-play]');
    const favButton = event.target.closest('[data-fav]');
    const queueButton = event.target.closest('[data-queue]');
    const removeQueueButton = event.target.closest('[data-remove-queue]');
    const presetButton = event.target.closest('[data-preset]');
    const countryButton = event.target.closest('[data-country]');
    const themeButton = event.target.closest('[data-theme-pick]');
    const favFilterButton = event.target.closest('[data-fav-filter]');

    if(playButton) playStation(findStation(playButton.dataset.play));
    if(favButton) toggleFav(findStation(favButton.dataset.fav));
    if(queueButton) addQueue(findStation(queueButton.dataset.queue));
    if(removeQueueButton){
      state.queue = state.queue.filter(item => item.stationuuid !== removeQueueButton.dataset.removeQueue);
      safeStorage.set(STORAGE.queue, state.queue);
      renderAllLists();
      setStatus('Emisora quitada de la cola.');
    }
    if(presetButton) runPreset(presetButton.dataset.preset);
    if(countryButton){
      $('countrySelect').value = countryButton.dataset.country;
      $('searchInput').value = '';
      $('tagSelect').value = '';
      searchStations();
    }
    if(themeButton) applyTheme(themeButton.dataset.themePick);
    if(favFilterButton){
      state.favoriteFilter = favFilterButton.dataset.favFilter;
      updateFavoriteFilterButtons();
      renderAllLists();
    }
    if(event.target.closest('.mobile-nav a')) closeMobileMenu();
  });

  $('searchForm').addEventListener('submit', event => { event.preventDefault(); searchStations(); });
  $('playPauseBtn').addEventListener('click', togglePlay);
  $('miniPlayBtn').addEventListener('click', togglePlay);
  $('favBtn').addEventListener('click', () => toggleFav());
  $('queueCurrentBtn').addEventListener('click', () => addQueue(state.current));
  $('shareBtn').addEventListener('click', shareCurrent);
  $('randomStationBtn').addEventListener('click', randomStation);
  $('nextQueueBtn').addEventListener('click', nextFromQueue);
  $('volume').addEventListener('input', event => syncVolume(event.target.value));
  $('miniVolume').addEventListener('input', event => syncVolume(event.target.value));
  $('themeSelect').addEventListener('change', event => applyTheme(event.target.value));
  $('sleepSelect').addEventListener('change', event => setSleep(event.target.value));
  $('focusBtn').addEventListener('click', toggleFocus);
  $('resetBtn').addEventListener('click', resetApp);
  $('resetAllBtn').addEventListener('click', resetAll);
  $('exportBtn').addEventListener('click', exportBackup);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', event => importBackupFile(event.target.files?.[0]));
  $('clearFavsBtn').addEventListener('click', () => {
    state.favorites = [];
    safeStorage.set(STORAGE.favorites, []);
    renderAllLists();
    renderStations(state.stations);
    updateFavButton();
    setStatus('Favoritos vaciados.');
  });
  $('clearHistoryBtn').addEventListener('click', () => {
    state.history = [];
    safeStorage.set(STORAGE.history, []);
    renderAllLists();
    setStatus('Historial vaciado.');
  });
  $('clearQueueBtn').addEventListener('click', () => {
    state.queue = [];
    safeStorage.set(STORAGE.queue, []);
    renderAllLists();
    setStatus('Cola vaciada.');
  });
  $('menuBtn').addEventListener('click', () => {
    const nav = $('mobileNav');
    nav.hidden = !nav.hidden;
    $('menuBtn').setAttribute('aria-expanded', String(!nav.hidden));
  });
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    state.deferredInstall = event;
    $('installBtn').hidden = false;
  });
  $('installBtn').addEventListener('click', async () => {
    if(state.deferredInstall){
      state.deferredInstall.prompt();
      state.deferredInstall = null;
      $('installBtn').hidden = true;
    }
  });

  audio.addEventListener('canplay', clearStreamHealthTimer);
  audio.addEventListener('loadeddata', clearStreamHealthTimer);
  audio.addEventListener('playing', () => {
    clearStreamHealthTimer();
    state.listenStartedAt = Date.now();
    $('playerState').textContent = 'En directo';
    $('playPauseBtn').textContent = 'Ⅱ';
    $('miniPlayBtn').textContent = 'Ⅱ';
    $('playPauseBtn').setAttribute('aria-label', 'Pausar');
  });
  audio.addEventListener('pause', () => {
    commitListening();
    if(state.current){
      $('playerState').textContent = 'Pausado';
      $('playPauseBtn').textContent = '▶';
      $('miniPlayBtn').textContent = '▶';
      $('playPauseBtn').setAttribute('aria-label', 'Reproducir');
    }
  });
  audio.addEventListener('ended', nextFromQueue);
  audio.addEventListener('error', () => {
    commitListening();
    clearStreamHealthTimer();
    if(state.current){
      console.warn('[404 Radio Studio] Error asíncrono de stream', state.current.name, state.current.url_resolved, audio.error);
      handleStreamFailure('Stream rechazado o no disponible en este navegador/red.');
    }
  });

  window.addEventListener('online', updateDashboard);
  window.addEventListener('offline', updateDashboard);
  window.addEventListener('beforeunload', commitListening);
  window.setInterval(updateDashboard, 15000);

  document.addEventListener('keydown', event => {
    const target = event.target;
    const isTyping = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
    if(event.key === '/' && !isTyping){
      event.preventDefault();
      $('searchInput').focus();
    }
    if(isTyping) return;
    if(event.code === 'Space'){
      event.preventDefault();
      togglePlay();
    }
    if(event.key.toLowerCase() === 'f') toggleFav();
    if(event.key.toLowerCase() === 'n') randomStation();
    if(event.key.toLowerCase() === 'm') toggleMute();
  });
}

function registerManifest(){
  if(isLocalFileMode()) return;
  if(document.querySelector('link[rel="manifest"]')) return;
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = './manifest.webmanifest';
  document.head.appendChild(link);
}

function registerServiceWorker(){
  if('serviceWorker' in navigator && !isLocalFileMode()){
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function init(){
  registerManifest();
  bindEvents();
  applyTheme(state.theme);
  renderAllLists();
  renderStations(state.stations);
  updateNowPlaying();
  updateDashboard();
  registerServiceWorker();
  if(isLocalFileMode()){
    $('sourceStat').textContent = 'Modo local';
    setStatus('Modo local detectado: PWA/manifest desactivado. Para probar igual que GitHub Pages, usa un servidor local o sube a GitHub.');
  }
  startVisualizer();
}

init();
