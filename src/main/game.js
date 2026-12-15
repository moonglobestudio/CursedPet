'use strict';
// 육성 규칙. Electron에 의존하지 않는 순수 로직이라 모바일 버전과 공유하거나 테스트하기 쉽습니다.

const SAVE_VERSION = 1;
const STAT_KEYS = ['food', 'love', 'clean', 'energy', 'mood', 'curse'];
const STAT_NAMES = { food: '포만감', love: '애착', clean: '청결', energy: '기력', mood: '기분', curse: '저주력' };

// 시간당 변화량 (깨어 있을 때)
const DECAY = { food: -5, love: -0.8, clean: -2.5, energy: -3, mood: -2, curse: -1 };
const OFFLINE_FLOOR = 5;      // 오래 꺼 둬도 이 아래로는 안 내려감 (인형은 죽지 않음)
const OFFLINE_CAP_H = 72;     // 오프라인 시간 반영 최대치

const DEFAULT_SETTINGS = {
  name: '無',
  size: 160,
  moveRange: 'bottom',        // bottom | nearby | screen
  autoMove: true,
  locked: false,
  alwaysOnTop: true,
  clickThrough: false,
  bubbleFreq: 'normal',       // off | low | normal | high
  animation: true,
  sound: false,
  autoLaunch: false,
  hideOnFullscreen: false,
  dollFace: 'basic',       // 도감에서 고른 평소 표정 (저주인형 도감 id)
  diaryStoreBody: true,
  adminView: false,
  artStyle: 'plush',          // 그림 스타일: plush(봉제 인형) | flat(평면 스티커)           // 관리자 보기: 잠긴 도감·옷의 이름과 해금 조건 보기
  ritualVolume: 70,           // 저주 의식 노래 크기 (0~100)
  ritualTarget: 'maiden'      // 저주 의식 제물대: maiden | altar | stake | cauldron
};

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const iso = (t) => new Date(t).toISOString();
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function createSave(data, now = Date.now()) {
  const s = {
    version: SAVE_VERSION,
    createdAt: iso(now),
    lastTick: now,
    lastSeen: now,
    pet: {
      stats: { food: 70, love: 30, clean: 90, energy: 80, mood: 60, curse: 10 },
      sleeping: false,
      tattered: 0,
      coins: 3,
      counters: { clicks: 0, pets: 0, drags: 0, grudges: 0, feeds: 0, baths: 0, repairs: 0, focusSessions: 0, squishes: 0, nails: 0, rituals: 0, fortunes: 0, cursesSent: 0, maidenRituals: 0 }
    },
    equipped: Object.assign({}, data.items.defaultEquipped),
    items: {},
    dex: {},
    diary: [],
    focus: { log: [], totalMin: 0 },
    fortune: null,          // 오늘 뽑은 운세 { date, rank, line, lucky }
    settings: Object.assign({}, DEFAULT_SETTINGS),
    window: null
  };
  evaluate(s, data, { now });
  return s;
}

// 예전 저장 파일이나 가져온 파일에 빠진 값을 채웁니다.
function migrate(save, data, now = Date.now()) {
  const fresh = createSave(data, now);
  if (!save || typeof save !== 'object') return fresh;
  const out = Object.assign({}, fresh, save);
  out.pet = Object.assign({}, fresh.pet, save.pet || {});
  out.pet.stats = Object.assign({}, fresh.pet.stats, (save.pet || {}).stats || {});
  out.pet.counters = Object.assign({}, fresh.pet.counters, (save.pet || {}).counters || {});
  STAT_KEYS.forEach((k) => { out.pet.stats[k] = clamp(Number(out.pet.stats[k]) || 0); });
  out.settings = Object.assign({}, DEFAULT_SETTINGS, save.settings || {});
  if (out.settings.name === '저주미') out.settings.name = '無'; // 예전 기본 이름은 새 기본 이름으로
  out.settings.size = clamp(Number(out.settings.size) || 160, 80, 360);
  out.items = Object.assign({}, fresh.items, save.items || {});
  out.dex = Object.assign({}, fresh.dex, save.dex || {});
  out.equipped = save.equipped && typeof save.equipped === 'object' ? save.equipped : fresh.equipped;
  out.diary = Array.isArray(save.diary) ? save.diary : [];
  out.focus = Object.assign({ log: [], totalMin: 0 }, save.focus || {});
  // 예전 이름 정리: 'collar'는 사실 검은 레이스 팬티
  if (out.items.collar) { out.items.lacepanty = out.items.collar; delete out.items.collar; }
  for (const k of Object.keys(out.equipped)) if (out.equipped[k] === 'collar') { delete out.equipped[k]; out.equipped.outfit = out.equipped.outfit || 'lacepanty'; }
  // 팬티는 이제 하의가 아니라 옷(의상) 한 벌: 옷 칸이 비어 있으면 옮기고, 아니면 벗기기
  if (out.equipped.bottom) { if (!out.equipped.outfit) out.equipped.outfit = out.equipped.bottom; delete out.equipped.bottom; }
  // 없어진 소품(볼터치) 정리
  delete out.items.blush;
  for (const k of Object.keys(out.equipped)) if (out.equipped[k] === 'blush') delete out.equipped[k];
  out.version = SAVE_VERSION;
  if (typeof out.lastTick !== 'number') out.lastTick = now;
  return out;
}

// 실제로 흐른 시간만큼 상태를 바꿉니다. offline=true면 프로그램이 꺼져 있던 시간.
function applyElapsed(save, now = Date.now(), offline = false) {
  let hours = (now - save.lastTick) / 3600000;
  save.lastTick = now;
  if (!(hours > 0)) return { hours: 0 };
  if (offline) hours = Math.min(hours, OFFLINE_CAP_H);
  const st = save.pet.stats;
  const rate = offline ? 0.5 : 1;
  const before = Object.assign({}, st);
  for (const k of STAT_KEYS) {
    let d = DECAY[k] * hours * rate;
    if (save.pet.sleeping) {
      if (k === 'energy') d = 200 * hours; // 30분이면 0 → 100
      if (k === 'food') d = -3 * hours * rate;
      if (k === 'mood') d = 0;
    }
    st[k] = clamp(st[k] + d);
  }
  // 배고프거나 더럽거나 지치면 기분이 더 떨어집니다.
  if (st.food < 20 || st.clean < 20 || st.energy < 15) st.mood = clamp(st.mood - 2 * hours * rate);
  if (offline) {
    for (const k of STAT_KEYS) if (k !== 'curse') st[k] = Math.max(st[k], Math.min(before[k], OFFLINE_FLOOR));
  }
  let woke = false;
  if (save.pet.sleeping && st.energy >= 100) { save.pet.sleeping = false; woke = true; }
  return { hours, woke };
}

function add(save, patch) {
  const st = save.pet.stats;
  for (const k in patch) st[k] = clamp(st[k] + patch[k]);
}

// 행동 처리. 결과의 say는 lines.json 키, face는 표정, effect는 이펙트 이름입니다.
function action(save, name, payload, data, now = Date.now()) {
  const p = save.pet;
  const c = p.counters;
  const r = { ok: true };
  switch (name) {
    case 'click':
      c.clicks++; add(save, { mood: 0.5 });
      if (p.sleeping) r.say = 'sleepClick';
      break;
    case 'annoyed':
      add(save, { mood: -3 }); p.tattered = Math.min(10, p.tattered + 0.3);
      r.say = 'annoyed'; r.face = 'angry';
      break;
    case 'rage':
      add(save, { mood: -5 }); p.tattered = Math.min(10, p.tattered + 1);
      markDex(save, 'hidden', 'rage', now);
      r.say = 'rage'; r.face = 'angry';
      break;
    case 'pet':
      c.pets++; add(save, { love: 3, mood: 2 });
      r.say = 'pet'; r.face = 'love'; r.effect = 'heart';
      break;
    case 'drag':
      c.drags++; p.tattered = Math.min(10, p.tattered + 0.15);
      if (p.sleeping) p.sleeping = false;
      break;
    case 'feed':
      p.sleeping = false;
      c.feeds++; add(save, { food: 15, curse: 3, mood: 2 });
      r.say = 'eatAfter'; r.face = 'happy'; r.effect = 'star';
      break;
    case 'offer': {
      const emo = data.emotions.emotions.find((e) => e.id === (payload && payload.emotion)) || data.emotions.emotions[6];
      c.grudges++;
      if (emo.positive) { add(save, { food: 15, love: 10, mood: 10, curse: 1 }); r.effect = emo.id === 'luck' ? 'clover' : 'heart'; r.say = 'eatHappy'; }
      else {
        const curse = { anger: 10, revenge: 12, annoy: 8 }[emo.id] || 7;
        add(save, { food: 22, love: 5, mood: 6, curse });
        r.effect = 'star'; r.say = 'eatAfter';
      }
      markDex(save, 'emotion', emo.id, now);
      const d = new Date(now);
      const m = d.getHours() * 60 + d.getMinutes();
      if (m >= 23 * 60 + 50 || m <= 10) markDex(save, 'hidden', 'midnight_ritual', now);
      r.face = 'happy'; r.emotion = emo.id; r.color = emo.color;
      break;
    }
    case 'fortune': {
      // 하루에 한 번 포춘쿠키 깨기: 귀여운 저주 쪽지가 나와요
      const day = localDay(now);
      if (save.fortune && save.fortune.date === day) { r.fortune = save.fortune; r.already = true; break; }
      const F = data.fortune || { curses: [] };
      const ev = todayEvent(data, now);
      let pool = F.curses || [];
      if (ev && ev.curseLevel) pool = pool.filter((x) => x.level === ev.curseLevel);
      if (!pool.length) pool = F.curses || [];
      if (!pool.length) { r.ok = false; break; }
      const cz = pick(pool);
      save.fortune = { date: day, text: cz.text, level: cz.level, sent: false, event: ev ? ev.name : null };
      c.fortunes = (c.fortunes || 0) + 1;
      r.fortune = save.fortune; r.say = pick(F.crackLines || ['바삭!']); r.face = 'happy';
      break;
    }
    case 'fortuneSend': {
      // 접어서 불태워 미운 상대에게 날려 보내요 (상대 이름은 저장하지 않아요)
      const f = save.fortune;
      if (!f || f.date !== localDay(now) || f.sent) { r.ok = false; break; }
      const F = data.fortune || {};
      const ev = todayEvent(data, now);
      const lv = clamp(Number(f.level) || 1, 1, 3);
      const bonus = ev && ev.bonusCoins ? ev.bonusCoins : 0;
      f.sent = true; f.coins = lv + bonus; f.curse = lv * 4;
      c.cursesSent = (c.cursesSent || 0) + 1;
      p.coins += f.coins;
      add(save, { curse: f.curse, mood: 5 });
      const name = String((payload && payload.target) || '').trim().slice(0, 20);
      r.fortune = f; r.target = name;
      r.say = pick(F.sentLines || ['{target}에게 날아갔어요.']).split('{target}').join(name || F.noTarget || '그 사람');
      r.face = 'bloodtears';
      break;
    }
    case 'bath':
      p.sleeping = false; // 다른 돌봄을 시작하면 깨워요 (겹치지 않게)
      c.baths++;
      add(save, { energy: -3, mood: save.pet.stats.clean < 50 ? 6 : 2 });
      save.pet.stats.clean = 100;
      r.say = 'bath'; r.face = 'happy'; r.effect = 'bubble';
      break;
    case 'repair':
      if (p.tattered < 1 && c.repairs > 0) { r.say = 'repairNot'; r.ok = false; break; }
      p.sleeping = false;
      c.repairs++; p.tattered = 0; add(save, { mood: 6, love: 3 });
      r.say = 'repair'; r.face = 'happy'; r.effect = 'sparkle';
      break;
    case 'sleep':
      p.sleeping = !(payload && payload.wake);
      if (p.sleeping) { r.say = 'sleep'; r.face = 'sleep'; } else { r.say = 'wake'; }
      break;
    case 'equip': {
      const it = data.items.items.find((i) => i.id === (payload && payload.id));
      if (!it || !save.items[it.id]) { r.ok = false; break; }
      if (save.equipped[it.slot] === it.id) delete save.equipped[it.slot];
      else save.equipped[it.slot] = it.id;
      break;
    }
    case 'unequipAll':
      save.equipped = {};
      break;
    case 'buy': {
      const it = data.items.items.find((i) => i.id === (payload && payload.id));
      if (!it || it.unlock.type !== 'buy' || save.items[it.id]) { r.ok = false; break; }
      if (p.coins < it.unlock.price) { r.ok = false; r.msg = '구슬이 모자라요'; break; }
      p.coins -= it.unlock.price; save.items[it.id] = iso(now);
      r.unlockedNow = [{ kind: 'item', id: it.id, name: it.name }];
      break;
    }
    case 'squish':
      c.squishes++; add(save, { mood: 0.6, love: 0.3 });
      if (c.squishes % 25 === 0) p.coins += 1;
      break;
    case 'nailDone':
      c.nails++; add(save, { curse: 8, mood: 6, food: 4 }); p.coins += 1;
      r.say = 'nailDone'; r.effect = 'star';
      break;
    case 'ritualDone':
      c.rituals++; add(save, { curse: 12, mood: 8, love: 2 }); p.coins += 2;
      if (payload && payload.target === 'maiden') c.maidenRituals = (c.maidenRituals || 0) + 1;
      r.say = 'ritualDone'; r.effect = 'star';
      break;
    case 'focusDone': {
      const min = Math.max(1, Math.round((payload && payload.minutes) || 25));
      c.focusSessions++;
      p.coins += Math.max(1, Math.round(min / 5));
      add(save, { mood: 5, love: 2 });
      save.focus.totalMin += min;
      save.focus.log.unshift({ date: iso(now), minutes: min });
      save.focus.log = save.focus.log.slice(0, 200);
      markDex(save, 'event', 'focus_first', now);
      r.say = 'focusEnd'; r.face = 'happy'; r.effect = 'star';
      break;
    }
    default:
      r.ok = false;
  }
  const un = evaluate(save, data, { now });
  r.unlocked = (r.unlockedNow || []).concat(un);
  return r;
}

function markDex(save, tab, id, now = Date.now()) {
  const key = tab + '.' + id;
  if (save.dex[key]) return false;
  save.dex[key] = iso(now);
  save._fresh = (save._fresh || []).concat([key]);
  return true;
}

// 초기화: outfit(입은 옷만 벗기기) · unlock(해금·도감·구슬을 처음으로) · diary(원한일기 지우기) · all(인형을 처음부터, 설정은 유지)
function resetData(save, data, kind, now = Date.now()) {
  const fresh = createSave(data, now);
  if (kind === 'outfit') { save.equipped = {}; return true; }
  if (kind === 'diary') { save.diary = []; return true; }
  if (kind === 'unlock') {
    save.items = fresh.items; save.dex = fresh.dex; save.equipped = {};
    save.pet.counters = fresh.pet.counters; save.pet.coins = fresh.pet.coins;
    save.maidenPhoto = null; save.maidenPhotoAdj = null;
    return true;
  }
  if (kind === 'all') {
    const keep = { settings: save.settings, window: save.window };
    for (const k of Object.keys(save)) delete save[k];
    Object.assign(save, fresh, keep);
    save.settings.dollFace = 'basic';
    return true;
  }
  return false;
}

// 관리자 모드: 옷·도감·감정·사건을 모두 해금해서 한눈에 확인할 수 있게 해요
function unlockAll(save, data, now = Date.now()) {
  const t = iso(now);
  for (const it of data.items.items) if (!save.items[it.id]) save.items[it.id] = t;
  const mark = (tab, list) => (list || []).forEach((e) => { if (!save.dex[tab + '.' + e.id]) save.dex[tab + '.' + e.id] = t; });
  mark('doll', data.dex.doll); mark('set', data.dex.set); mark('event', data.dex.event); mark('hidden', data.dex.hidden);
  mark('emotion', data.emotions.emotions);
  save.pet.coins = Math.max(save.pet.coins, 999);
  save.settings.adminView = true;
  return save;
}

// 이벤트 기록 (첫 발견 시 구슬 2개 보상)
function markEvent(save, data, id, now = Date.now()) {
  const def = data.dex.event.find((e) => e.id === id) || data.dex.hidden.find((e) => e.id === id);
  if (!def) return { ok: false };
  const tab = data.dex.event.includes(def) ? 'event' : 'hidden';
  const first = markDex(save, tab, id, now);
  if (first) save.pet.coins += 2;
  const unlocked = evaluate(save, data, { now });
  return { ok: true, first, unlocked };
}

function condMet(cond, save) {
  const st = save.pet.stats;
  switch (cond.type) {
    case 'start': return true;
    case 'stat':
      if (cond.gte !== undefined && st[cond.key] >= cond.gte) return true;
      if (cond.lte !== undefined && st[cond.key] <= cond.lte) return true;
      return false;
    case 'allStats': return STAT_KEYS.filter((k) => k !== 'curse').every((k) => st[k] >= cond.gte);
    case 'counter': return (save.pet.counters[cond.key] || 0) >= cond.gte;
    case 'event': return !!save.dex['event.' + cond.id];
    case 'emotion': return !!save.dex['emotion.' + cond.id];
    default: return false;
  }
}

// 해금 조건을 확인하고 새로 열린 것들을 돌려줍니다.
function evaluate(save, data, ctx = {}) {
  const now = ctx.now || Date.now();
  const out = [];
  for (const it of data.items.items) {
    if (save.items[it.id] || it.unlock.type === 'buy') continue;
    if (condMet(it.unlock, save)) { save.items[it.id] = iso(now); out.push({ kind: 'item', id: it.id, name: it.name }); }
  }
  for (const d of data.dex.doll) {
    if (!save.dex['doll.' + d.id] && condMet(d.cond, save)) { markDex(save, 'doll', d.id, now); out.push({ kind: 'dex', id: 'doll.' + d.id, name: d.name }); }
  }
  const eq = Object.values(save.equipped || {});
  for (const s of data.dex.set) {
    if (!save.dex['set.' + s.id] && s.items.every((i) => eq.includes(i))) { markDex(save, 'set', s.id, now); out.push({ kind: 'dex', id: 'set.' + s.id, name: s.name }); }
  }
  const c = save.pet.counters;
  const hidden = [['pet100', c.pets >= 100], ['grudge100', c.grudges >= 100], ['dizzy', c.drags >= 30], ['focus10', c.focusSessions >= 10], ['squish100', c.squishes >= 100], ['nail10', c.nails >= 10], ['ritual5', c.rituals >= 5]];
  for (const [id, ok] of hidden) {
    if (ok && markDex(save, 'hidden', id, now)) out.push({ kind: 'dex', id: 'hidden.' + id, name: (data.dex.hidden.find((h) => h.id === id) || {}).name, silent: true });
  }
  // 다른 곳(markDex 직접 호출)에서 생긴 새 도감도 알림에 포함
  for (const key of save._fresh || []) {
    if (!out.find((o) => o.id === key)) {
      const [tab, id] = key.split('.');
      const list = tab === 'emotion' ? data.emotions.emotions : (data.dex[tab] || []);
      const def = list.find((x) => x.id === id);
      out.push({ kind: 'dex', id: key, name: def ? def.name : key, silent: tab === 'event' || tab === 'hidden' });
    }
  }
  delete save._fresh;
  return out;
}

function moonPhase(now = Date.now()) {
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  const syn = 29.530588853;
  const days = (now - ref) / 86400000;
  return ((days % syn) + syn) % syn / syn;
}

// 실제 시각에 따라 일어나는 사건을 확인합니다. (1분마다 호출)
function timedEvents(save, data, now = Date.now()) {
  const d = new Date(now);
  const h = d.getHours(), m = d.getMinutes(), dow = d.getDay();
  const hm = h * 60 + m;
  const weekday = dow >= 1 && dow <= 5;
  const ids = [];
  if (weekday && h >= 7 && h < 10) ids.push('first_commute');
  if (h >= 2 && h < 5) ids.push('dawn_doll');
  if (dow === 1 && h >= 9 && h < 11) ids.push('no_work');
  if (weekday && hm >= 17 * 60 + 30 && hm <= 18 * 60 + 30) ids.push('wait_leave');
  if (h >= 22) ids.push('survived');
  if (h >= 21 || h < 2) ids.push('night_candle');
  if (save.pet.sleeping && h >= 12 && h < 16) ids.push('secret_nap');
  if (save.pet.sleeping && h >= 3 && h < 6) ids.push('dawn_sleep');
  if (isSpecialDay(data, now)) ids.push('special_ribbon');
  const ev = todayEvent(data, now);
  if (ev && data.dex.event.some((e) => e.id === 'ev_' + ev.id)) ids.push('ev_' + ev.id);
  const ph = moonPhase(now);
  if ((h >= 20 || h < 5) && ph > 0.47 && ph < 0.53) ids.push('fullmoon');
  const unlocked = [];
  for (const id of ids) {
    const res = markEvent(save, data, id, now);
    if (res.first) {
      const def = data.dex.event.concat(data.dex.hidden).find((e) => e.id === id);
      unlocked.push({ kind: 'dex', id, name: def.name, silent: true });
      unlocked.push(...res.unlocked.filter((u) => u.kind === 'item'));
    }
  }
  unlocked.push(...evaluate(save, data, { now }));
  return unlocked;
}

function isSpecialDay(data, now = Date.now()) {
  const d = new Date(now);
  const md = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return data.dex.specialDates.includes(md) || !!todayEvent(data, now);
}

// 내 컴퓨터 시계 기준 날짜 (YYYY-MM-DD)
function localDay(now = Date.now()) {
  const d = new Date(now);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// 오늘이 기념일이면 그 이벤트 (data/events.json)
function todayEvent(data, now = Date.now()) {
  const list = (data.events && data.events.events) || [];
  const d = new Date(now);
  const md = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return list.find((e) => (e.date && e.date === md) || (e.rule === 'fri13' && d.getDate() === 13 && d.getDay() === 5)) || null;
}

function daysTogether(save, now = Date.now()) {
  return Math.floor((now - new Date(save.createdAt).getTime()) / 86400000) + 1;
}

module.exports = {
  STAT_KEYS, STAT_NAMES, DEFAULT_SETTINGS,
  createSave, migrate, applyElapsed, action, markEvent, evaluate, timedEvents, unlockAll, resetData,
  isSpecialDay, todayEvent, localDay, daysTogether, moonPhase, clamp, pick
};
