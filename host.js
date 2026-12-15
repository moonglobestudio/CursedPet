'use strict';
// 스마트폰 버전의 '두뇌': 데스크톱 main.js가 하던 일(저장, 시간 흐름, 돌보기, 창 열기)을 브라우저 안에서 해요.
// 저장은 이 휴대폰(브라우저)의 localStorage에만 해요. 어디로도 보내지 않아요.
(async function () {
  const game = window.game;
  const KEY = 'cursed-pet-mobile-v1';
  const $ = (id) => document.getElementById(id);
  const toastEl = $('toast');
  let toastT = null;
  function toast(text) { toastEl.textContent = text; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 2600); }

  // 인형·팝업 화면이 먼저 말을 걸어도 놓치지 않게, 준비될 때까지 기다렸다가 답해요
  let markReady;
  const readyP = new Promise((r) => { markReady = r; });
  window.addEventListener('message', async (e) => { await readyP; handleMessage(e); });

  // ---------- 데이터 ----------
  const names = ['items', 'lines', 'dex', 'emotions', 'character', 'animations', 'fortune', 'events', 'side'];
  const data = {};
  await Promise.all(names.map(async (n) => { data[n] = await (await fetch('data/' + n + '.json')).json(); }));
  let plush = [];
  try { plush = await (await fetch('plush.json')).json(); } catch (_) { /* 평면 그림만 */ }

  let save = null, greeting = 'hello', storageOk = true;
  try { const raw = localStorage.getItem(KEY); if (raw) save = JSON.parse(raw); } catch (_) { storageOk = false; }
  if (save) {
    const awayH = (Date.now() - (save.lastTick || Date.now())) / 3600000;
    save = game.migrate(save, data);
    game.applyElapsed(save, Date.now(), true);
    if (awayH >= 24) { game.markEvent(save, data, 'welcome_back'); greeting = 'welcome'; }
  } else save = game.createSave(data);
  save.settings.adminView = false;
  game.timedEvents(save, data);
  const ev = game.todayEvent(data);
  if (ev && greeting === 'hello' && ev.greet && ev.greet.length) greeting = game.pick(ev.greet);

  function persist() {
    save.lastSeen = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(save)); }
    catch (_) { if (storageOk) toast('이 브라우저에서는 저장이 안 돼요. 백업을 자주 해 주세요.'); storageOk = false; }
  }
  persist();

  // ---------- 화면 크기 ----------
  const stage = $('stage'), petFrame = $('pet');
  function geometry() {
    const ch = data.character, r = stage.getBoundingClientRect();
    const size = Math.max(110, Math.min(460, Math.floor(Math.min(r.width / 1.3, r.height / ch.window.heightRatio))));
    return { size, w: Math.round(size * ch.window.widthRatio), h: Math.round(size * ch.window.heightRatio), dollH: size, dollW: Math.round(size * ch.width / ch.height), foot: Math.round(size * ch.window.footPad) };
  }
  let geo = geometry();
  function placePet() {
    geo = geometry();
    const r = stage.getBoundingClientRect();
    Object.assign(petFrame.style, { width: geo.w + 'px', height: geo.h + 'px', left: Math.round((r.width - geo.w) / 2) + 'px', top: Math.round(r.height - geo.h) + 'px' });
  }
  placePet();
  try { new ResizeObserver(() => { const g = geo; placePet(); if (g.size !== geo.size) broadcastState(); }).observe(stage); } catch (_) {}

  // ---------- 작업 동반 모드 ----------
  const focus = { status: 'idle', kind: 'focus', totalMs: 0, remainingMs: 0, endsAt: 0, activity: null, timer: null };
  const focusPublic = () => ({ status: focus.status, kind: focus.kind, totalMs: focus.totalMs, remainingMs: focus.status === 'running' ? Math.max(0, focus.endsAt - Date.now()) : focus.remainingMs, activity: focus.activity });
  function focusTick() { const f = focusPublic(); emit('focus', f); if (focus.status === 'running' && f.remainingMs <= 0) focusComplete(); }
  function focusStart(kind, minutes) {
    minutes = game.clamp(Math.round(Number(minutes) || 25), 1, 180);
    clearInterval(focus.timer);
    Object.assign(focus, { kind: kind === 'break' ? 'break' : 'focus', totalMs: minutes * 60000, remainingMs: minutes * 60000, endsAt: Date.now() + minutes * 60000, status: 'running' });
    const acts = data.animations.focusActivities;
    focus.activity = focus.kind === 'focus' ? acts[Math.floor(Math.random() * acts.length)].id : null;
    focus.timer = setInterval(focusTick, 1000);
    toPet({ name: 'focusStart', res: { say: focus.kind === 'focus' ? 'focusStart' : null } });
    focusTick(); broadcastState();
    return focusPublic();
  }
  function focusComplete() {
    clearInterval(focus.timer); focus.status = 'done'; focus.remainingMs = 0;
    if (focus.kind === 'focus') toPet({ name: 'focusEnd', res: game.action(save, 'focusDone', { minutes: focus.totalMs / 60000 }, data) });
    else toPet({ name: 'breakEnd', res: { say: 'breakEnd' } });
    persist(); emit('focus', focusPublic()); broadcastState();
  }
  function focusPause() { if (focus.status !== 'running') return focusPublic(); focus.remainingMs = Math.max(0, focus.endsAt - Date.now()); focus.status = 'paused'; clearInterval(focus.timer); emit('focus', focusPublic()); return focusPublic(); }
  function focusResume() { if (focus.status !== 'paused') return focusPublic(); focus.endsAt = Date.now() + focus.remainingMs; focus.status = 'running'; focus.timer = setInterval(focusTick, 1000); focusTick(); return focusPublic(); }
  function focusStop() {
    const wasFocus = focus.kind === 'focus' && (focus.status === 'running' || focus.status === 'paused');
    const done = focus.totalMs - (focus.status === 'running' ? Math.max(0, focus.endsAt - Date.now()) : focus.remainingMs);
    clearInterval(focus.timer);
    if (wasFocus && done >= 60000) { const min = Math.round(done / 60000); save.focus.totalMin += min; save.focus.log.unshift({ date: new Date().toISOString(), minutes: min, partial: true }); save.focus.log = save.focus.log.slice(0, 200); persist(); }
    focus.status = 'idle'; focus.activity = null;
    toPet({ name: 'focusStop', res: {} }); emit('focus', focusPublic()); broadcastState();
    return focusPublic();
  }

  // ---------- 상태 알리기 ----------
  function publicState() {
    const now = Date.now();
    return { save, geo, focus: focusPublic(), petHidden: false,
      today: { admin: false, special: game.isSpecialDay(data, now), event: (game.todayEvent(data, now) || {}).id || null, fortuneDone: !!(save.fortune && save.fortune.date === game.localDay(now) && save.fortune.sent), hour: new Date(now).getHours(), days: game.daysTogether(save, now), moon: game.moonPhase(now) } };
  }
  const frames = () => [petFrame, ...[...document.querySelectorAll('.sheet iframe')]].map((f) => f.contentWindow).filter(Boolean);
  function emit(ch, v) { for (const w of frames()) { try { w.postMessage({ cp: 'ev', ch, v }, '*'); } catch (_) {} } }
  let stT = null;
  function broadcastState() { clearTimeout(stT); stT = setTimeout(() => { const p = publicState(); emit('state', p); renderHome(p); }, 30); }
  function toPet(payload) { try { petFrame.contentWindow.postMessage({ cp: 'ev', ch: 'petdo', v: payload }, '*'); } catch (_) {} }

  // ---------- 시트(팝업 화면) ----------
  const sheets = $('sheets');
  function openSheet(view) {
    const top = sheets.lastElementChild;
    if (top && top.dataset.view === view && !top.classList.contains('closing')) return;
    const el = document.createElement('div');
    el.className = 'sheet'; el.dataset.view = view;
    const f = document.createElement('iframe');
    f.title = view; f.src = 'src/renderer/popup/popup.html?view=' + encodeURIComponent(view);
    el.appendChild(f); sheets.appendChild(el);
  }
  function closeSheet(win) {
    const el = [...sheets.children].find((s) => s.querySelector('iframe').contentWindow === win) || sheets.lastElementChild;
    if (!el || el.classList.contains('closing')) return;
    el.classList.add('closing');
    setTimeout(() => el.remove(), 230);
  }
  function closeTopSheet() { const el = [...sheets.children].filter((s) => !s.classList.contains('closing')).pop(); if (el) { closeSheet(el.querySelector('iframe').contentWindow); return true; } return false; }

  // ---------- 설정 ----------
  function updateSettings(patch) {
    if (!patch || typeof patch !== 'object') return save.settings;
    const s = save.settings;
    for (const k of Object.keys(game.DEFAULT_SETTINGS)) {
      if (!(k in patch)) continue;
      const def = game.DEFAULT_SETTINGS[k];
      let v = patch[k];
      if (typeof def === 'boolean') v = !!v;
      else if (typeof def === 'number') { v = Number(v); if (!isFinite(v)) continue; }
      else v = String(v).slice(0, 40);
      s[k] = v;
    }
    s.ritualVolume = game.clamp(Math.round(s.ritualVolume), 0, 100);
    if (!['off', 'low', 'normal', 'high'].includes(s.bubbleFreq)) s.bubbleFreq = 'normal';
    if (!['maiden', 'altar', 'stake', 'cauldron'].includes(s.ritualTarget)) s.ritualTarget = 'maiden';
    if (!['plush', 'flat'].includes(s.artStyle)) s.artStyle = 'plush';
    if (!data.dex.doll.some((d) => d.id === s.dollFace) || (s.dollFace !== 'basic' && !save.dex['doll.' + s.dollFace])) s.dollFace = 'basic';
    s.adminView = false;
    if (!s.name.trim()) s.name = game.DEFAULT_SETTINGS.name;
    persist(); broadcastState();
    if ('artStyle' in patch) setTimeout(() => { petFrame.contentWindow.location.reload(); document.querySelectorAll('.sheet iframe').forEach((f) => f.contentWindow.location.reload()); }, 300);
    return s;
  }

  // ---------- 화면들이 부르는 기능 ----------
  const ACTIONS = ['click', 'annoyed', 'rage', 'pet', 'drag', 'feed', 'bath', 'repair', 'sleep', 'equip', 'unequipAll', 'buy', 'squish', 'nailDone', 'ritualDone', 'fortune', 'fortuneSend'];
  const PET_EVENTS = ['clover_found', 'letter', 'self_talisman', 'monitor_bless', 'corner_resident'];
  function doAction(name, payload, fromPet) {
    if (!ACTIONS.includes(name)) return { ok: false };
    const res = game.action(save, name, payload, data);
    persist(); broadcastState();
    if (!fromPet) toPet({ name, res });
    return res;
  }
  const H = {
    getState: () => Object.assign(publicState(), { data, overrides: {}, plush, greeting }),
    env: () => { const r = stage.getBoundingClientRect(); return { bounds: { x: parseFloat(petFrame.style.left) || 0, y: 0, width: geo.w, height: geo.h }, workArea: { x: 0, y: 0, width: Math.max(geo.w, Math.round(r.width)), height: geo.h }, home: null }; },
    dragEnd: () => ({ edges: [], unlocked: [] }),
    action: (src, name, payload) => doAction(name, payload, src === petFrame.contentWindow),
    reportEvent: (src, id) => { if (!PET_EVENTS.includes(id)) return { ok: false }; const r = game.markEvent(save, data, id); persist(); broadcastState(); return r; },
    setSettings: (src, patch) => updateSettings(patch),
    setMaidenPhoto: (src, d) => {
      if (d == null || d === '') { save.maidenPhoto = null; save.maidenPhotoAdj = null; persist(); broadcastState(); return { ok: true }; }
      if (typeof d !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(d) || d.length > 400000) return { ok: false };
      save.maidenPhoto = d; save.maidenPhotoAdj = null; persist(); broadcastState(); return { ok: true };
    },
    setMaidenPhotoAdj: (src, a) => {
      if (!a || typeof a !== 'object') return { ok: false };
      const n = (v, lo, hi, d) => { v = Number(v); return isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v * 100) / 100)) : d; };
      save.maidenPhotoAdj = { z: n(a.z, 1, 4, 1), x: n(a.x, -80, 80, 0), y: n(a.y, -80, 80, 0) };
      persist(); broadcastState(); return { ok: true };
    },
    resetData: (src, kind) => { if (!['outfit', 'unlock', 'diary', 'all'].includes(kind)) return { ok: false }; game.resetData(save, data, kind); persist(); broadcastState(); return { ok: true }; },
    exportText: () => JSON.stringify({ app: 'cursed-pet', format: 1, exportedAt: new Date().toISOString(), save }),
    importText: (src, text) => {
      try {
        const obj = JSON.parse(String(text || '').trim());
        const incoming = obj && obj.app === 'cursed-pet' ? obj.save : obj;
        if (!incoming || !incoming.pet || !incoming.settings) return { ok: false, msg: '저주인형 백업이 아니에요.' };
        save = game.migrate(incoming, data); save.lastTick = Date.now(); save.settings.adminView = false;
        persist(); broadcastState();
        return { ok: true };
      } catch (_) { return { ok: false, msg: '백업 글을 읽지 못했어요. 처음부터 끝까지 다 붙여 넣었는지 확인해 주세요.' }; }
    },
    diaryOffer: (src, entry) => {
      if (!entry || typeof entry !== 'object') return { ok: false };
      const emo = data.emotions.emotions.find((x) => x.id === entry.emotion);
      if (!emo) return { ok: false, msg: '감정을 골라 주세요.' };
      const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: new Date().toISOString(), emotion: emo.id, text: entry.storeBody === false ? null : String(entry.text || '').slice(0, 2000) };
      save.diary.unshift(rec);
      const res = game.action(save, 'offer', { emotion: emo.id }, data);
      persist(); broadcastState();
      if (entry.closeAfter !== false) closeSheet(src);
      setTimeout(() => toPet({ name: 'offer', res }), 260);
      return { ok: true, id: rec.id };
    },
    diaryUpdate: (src, id, text) => { const r = save.diary.find((d) => d.id === id); if (!r) return { ok: false }; r.text = String(text).slice(0, 2000); r.edited = new Date().toISOString(); persist(); broadcastState(); return { ok: true }; },
    diaryDelete: (src, id) => { const n = save.diary.length; save.diary = save.diary.filter((d) => d.id !== id); persist(); broadcastState(); return { ok: save.diary.length < n }; },
    focusStart: (src, k, m) => focusStart(k, m),
    focusPause: () => focusPause(),
    focusResume: () => focusResume(),
    focusStop: () => focusStop()
  };
  const SENDS = { moveTo: (src, x) => { if (src === petFrame.contentWindow && Number.isFinite(+x)) petFrame.style.left = Math.round(+x) + 'px'; }, openPopup: (src, v) => openSheet(v), closeSelf: (src) => { if (src !== petFrame.contentWindow) closeSheet(src); } };
  async function handleMessage(e) {
    const d = e.data;
    if (!d || !d.cp || !frames().includes(e.source)) return;
    if (d.cp === 'send') { const f = SENDS[d.m]; if (f) f(e.source, ...(d.a || [])); return; }
    if (d.cp !== 'call') return;
    const f = H[d.m];
    let v;
    try { v = f ? await f(e.source, ...(d.a || [])) : { ok: false }; } catch (err) { console.error(err); v = { ok: false }; }
    try { e.source.postMessage({ cp: 'ret', id: d.id, v }, '*'); } catch (_) {}
  }

  // ---------- 홈 화면 ----------
  const STAT_COLORS = { food: '#f2cd5c', love: '#ef6c9c', clean: '#7cc6e8', energy: '#8cc078', mood: '#c49cf0', curse: '#d6427e' };
  const statsEl = $('stats');
  statsEl.innerHTML = Object.keys(STAT_COLORS).map((k) => '<div class="st" id="st-' + k + '"><span>' + game.STAT_NAMES[k] + '</span><b>0</b><div class="tr"><i style="background:' + STAT_COLORS[k] + '"></i></div></div>').join('');
  function renderHome(p) {
    const s = p.save;
    $('name').textContent = s.settings.name;
    $('days').textContent = '함께한 지 ' + p.today.days + '일' + (p.today.event ? ' · ' + ((data.events.events.find((x) => x.id === p.today.event) || {}).name || '') : '');
    $('coins').textContent = '구슬 ' + s.pet.coins;
    for (const k of Object.keys(STAT_COLORS)) {
      const v = Math.round(s.pet.stats[k]); const el = $('st-' + k);
      el.querySelector('b').textContent = v; el.querySelector('i').style.width = v + '%';
      el.classList.toggle('low', k !== 'curse' && v < 20);
    }
    $('sleepBtn').querySelector('span').textContent = s.pet.sleeping ? '깨우기' : '재우기';
    $('cookieNew').hidden = p.today.fortuneDone;
  }
  document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.act;
    doAction(a, a === 'sleep' ? { wake: save.pet.sleeping } : null, false);
  }));
  document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => openSheet(b.dataset.open)));

  // ---------- 시간 흐름 ----------
  function tick() {
    const res = game.applyElapsed(save, Date.now(), false);
    const unlocked = game.timedEvents(save, data);
    if (res.woke) toPet({ name: 'wake', res: { say: 'wake' } });
    if (unlocked.length) toPet({ name: 'unlocked', res: { unlocked } });
    persist(); broadcastState();
  }
  setInterval(tick, 60000);
  document.addEventListener('visibilitychange', () => {
    const v = document.visibilityState === 'visible';
    emit('vis', v);
    if (v) tick(); else persist();
  });
  window.addEventListener('pagehide', persist);
  let rz = null;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { placePet(); broadcastState(); }, 120); });
  renderHome(publicState());
  window.cpOpen = openSheet; // 다른 화면 열기 (테스트·바로가기용)
  markReady();
  setTimeout(() => { $('loading').hidden = true; }, 600);

  // 안드로이드 앱(Capacitor): 뒤로 가기로 열린 화면부터 닫아요
  try {
    const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (App) App.addListener('backButton', () => { if (!closeTopSheet()) App.minimizeApp(); });
  } catch (_) {}
  // 홈 화면에 추가했을 때 인터넷 없이도 열리게 (지원하는 곳에서만)
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.Capacitor) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
