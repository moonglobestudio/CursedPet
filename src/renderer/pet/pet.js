'use strict';
// 바탕화면 위 저주인형: 움직임, 표정, 마우스 반응, 말풍선, 이벤트 연출.
(async function main() {
  const api = window.api;
  const $ = (id) => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const boot = await api.getState();
  const D = boot.data;
  const CH = D.character;
  const ANIM = D.animations;
  let S = boot.save;
  let geo = boot.geo;
  let today = boot.today;
  let focusState = boot.focus;
  let visible = !boot.petHidden;

  const anchor = $('anchor'), flip = $('flip'), motion = $('motion'), hit = $('hit'), bubble = $('bubble'), fx = $('fx');
  const doll = window.Doll.create(motion, { side: D.side, character: CH, overrides: boot.overrides, plush: boot.plush, style: S.settings.artStyle });
  document.body.classList.toggle('plush', S.settings.artStyle !== 'flat');
  const url = doll.url;

  // ---------- 배치 ----------
  let scale = 1;
  function layout() {
    scale = geo.dollH / CH.height;
    anchor.style.left = (geo.w - geo.dollW) / 2 + 'px';
    anchor.style.bottom = geo.foot + 'px';
    anchor.style.width = geo.dollW + 'px';
    anchor.style.height = geo.dollH + 'px';
    doll.setScale(scale);
    const hb = CH.hitbox;
    hit.style.left = hb.x * scale + 'px';
    hit.style.top = hb.y * scale + 'px';
    hit.style.width = hb.w * scale + 'px';
    hit.style.height = hb.h * scale + 'px';
    bubble.style.fontSize = Math.max(11, Math.min(16, geo.size * 0.082)) + 'px';
    placeBubble();
  }
  // 머리 장식 높이만큼 말풍선을 올립니다.
  function placeBubble() {
    const eq = S.equipped || {};
    let lift = 0.97;
    if ((eq.hair === 'wig' || ['cat_hood', 'maiden_helmet'].includes(eq.head)) && !doll.pose) lift = 1.17;
    else if (eq.head === 'satan_horns' && !doll.pose) lift = 1.04;
    else if ((eq.head === 'candles' || eq.head === 'wreath') && !doll.pose) lift = 1.02;
    bubble.style.bottom = geo.foot + geo.dollH * lift + 'px';
  }
  function anchorBox() {
    return { left: (geo.w - geo.dollW) / 2, top: geo.h - geo.foot - geo.dollH };
  }

  // ---------- 옷 / 추가 레이어 ----------
  let lastItemsKey = '';
  function equippedIds() {
    const ids = Object.values(S.equipped || {}).filter((id) => S.items[id]);
    return ids;
  }
  function refreshItems() {
    const ids = equippedIds();
    const key = ids.join(',');
    doll.setPhoto(S.maidenPhoto || null, S.maidenPhotoAdj);
    if (key !== lastItemsKey) { doll.setItems(ids, D.items.items); lastItemsKey = key; }
    placeBubble();
    const h = new Date().getHours();
    // 잘 때는 관 속에 들어가요
    if (S.pet.sleeping) {
      if (!doll.hasExtra('coffin-back')) {
        doll.addExtra('coffin-back', { src: 'props/coffin_back.svg', x: -34, y: -70, w: 416, z: 3 });
        doll.addExtra('coffin-front', { src: 'props/coffin_front.svg', x: -34, y: 260, w: 416, z: 86 });
      }
    } else { doll.removeExtra('coffin-back'); doll.removeExtra('coffin-front'); }
    // 실밥이 터지면 꿰맨 자국
    if (S.pet.tattered >= 5) { if (!doll.hasExtra('stitch')) doll.addExtra('stitch', { src: 'effects/stitch.svg', x: 200, y: 300, w: 80, z: 38, rot: -20 }, 'body-extra'); }
    else doll.removeExtra('stitch');
    doll.removeExtra('aura-circle'); // 예전 버전의 자동 마법진은 이제 안 나와요 (마법진은 옷장에서만)
  }

  // ---------- 표정 ----------
  let faceOverride = null, faceTimer = null;
  function baseFace() {
    const st = S.pet.stats;
    if (S.pet.sleeping || mode === 'doze') return 'sleep';
    if (focusAct && mode === 'focus') return focusAct.face || 'default';
    if (st.clean < 15) return 'dirty';
    if (st.energy < 20) return 'tired';
    if (st.food < 15) return 'hungry';
    if (st.mood < 20) return 'sensitive';
    if (st.curse >= 80) return 'bloodtears';
    // 상태이상이 아니면 도감에서 고른 표정
    const pick = chosenFace();
    if (pick) return pick;
    if (st.love >= 90) return 'love';
    return 'default';
  }
  function chosenFace() {
    const id = S.settings.dollFace;
    if (!id || id === 'basic' || !S.dex['doll.' + id]) return null;
    const d = (D.dex.doll || []).find((x) => x.id === id);
    return d ? d.face : null;
  }
  function renderFace() { doll.setFace(faceOverride || baseFace()); }
  function showFace(name, ms = 1600) {
    faceOverride = name;
    renderFace();
    clearTimeout(faceTimer);
    faceTimer = setTimeout(() => { faceOverride = null; renderFace(); }, ms);
  }
  function scheduleBlink() {
    setTimeout(() => {
      if (visible && S.settings.animation && !faceOverride && ['default', 'dirty'].includes(doll.face) && mode !== 'drag') {
        const prev = doll.face;
        doll.setFace('blink');
        setTimeout(() => { if (doll.face === 'blink') doll.setFace(faceOverride || prev); }, ANIM.blinkDuration);
      }
      scheduleBlink();
    }, rand(ANIM.blinkInterval[0], ANIM.blinkInterval[1]));
  }

  // ---------- 효과음 (설정에서 켤 때만) ----------
  let audio = null;
  function sound(kind) {
    if (!S.settings.sound) return;
    try {
      audio = audio || new AudioContext();
      const notes = { pop: [660], eat: [330, 260], chime: [880, 1175, 1568], heart: [784, 988], drop: [220] }[kind] || [600];
      notes.forEach((f, i) => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = 'triangle'; o.frequency.value = f;
        const t = audio.currentTime + i * 0.09;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.08, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        o.connect(g).connect(audio.destination);
        o.start(t); o.stop(t + 0.2);
      });
    } catch (_) {}
  }

  // ---------- 파티클 ----------
  const FX_SRC = { heart: 'effects/heart.svg', star: 'effects/star.svg', sparkle: 'effects/sparkle.svg', dust: 'effects/dust.svg', zzz: 'effects/zzz.svg', bubble: 'effects/bubble.svg', clover: 'effects/clover.svg' };
  function particle(kind, opts = {}) {
    if (!visible || !S.settings.animation) return;
    if (fx.childElementCount > 24) return;
    const a = anchorBox();
    const el = document.createElement('img');
    el.src = url(FX_SRC[kind] || kind);
    el.className = 'p' + (opts.cls ? ' ' + opts.cls : '');
    const size = (opts.size || 0.14) * geo.dollH;
    el.style.setProperty('--s', size + 'px');
    const x = opts.x != null ? opts.x : a.left + geo.dollW * rand(0.15, 0.85);
    const y = opts.y != null ? opts.y : a.top + geo.dollH * rand(0.05, 0.45);
    el.style.left = x - size / 2 + 'px';
    el.style.top = y - size / 2 + 'px';
    el.style.setProperty('--dx', (opts.dx != null ? opts.dx : rand(-25, 25)) + 'px');
    el.style.setProperty('--dy', (opts.dy != null ? opts.dy : -rand(40, 80)) + 'px');
    el.style.setProperty('--d', (opts.d || rand(1.5, 2.2)) + 's');
    el.addEventListener('animationend', () => el.remove());
    fx.appendChild(el);
  }
  function burst(kind, n = 6) {
    const a = anchorBox();
    for (let i = 0; i < n; i++) {
      const ang = (Math.PI * 2 * i) / n + rand(-0.3, 0.3);
      particle(kind, { cls: 'burst', x: a.left + geo.dollW / 2, y: a.top + geo.dollH * 0.35, dx: Math.cos(ang) * geo.dollW * 0.6, dy: Math.sin(ang) * geo.dollH * 0.4 });
    }
  }

  // ---------- 말풍선 ----------
  const queue = [];
  let bubbleTimer = null, bubbleBusy = false;
  function fill(text, vars = {}) {
    return text.replace(/\{name\}/g, S.settings.name).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  }
  function say(keyOrText, opts = {}) {
    if (!keyOrText) return;
    const list = D.lines[keyOrText];
    const text = fill(list ? pick(list) : keyOrText, opts.vars);
    if (bubbleBusy && !opts.now) { if (queue.length < 4) queue.push([keyOrText, opts]); return; }
    bubbleBusy = true;
    bubble.hidden = false;
    bubble.className = 'bubble' + (opts.letter ? ' letter' : '');
    bubble.textContent = text;
    clearTimeout(bubbleTimer);
    const ms = opts.ms || Math.max(2800, Math.min(7500, 2200 + text.length * 95));
    bubbleTimer = setTimeout(hideBubble, ms);
  }
  function hideBubble() {
    bubble.classList.add('fade');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => {
      bubble.hidden = true;
      bubble.classList.remove('fade');
      bubbleBusy = false;
      if (queue.length) { const [k, o] = queue.shift(); setTimeout(() => say(k, o), 250); }
    }, 450);
  }
  bubble.addEventListener('click', hideBubble);

  function announce(unlocked) {
    unlocked = (unlocked || []).filter((u) => !u.silent);
    for (const u of unlocked) {
      if (u.kind === 'item') say('newItem', { vars: { item: u.name } });
      else say('newDex', { vars: { dex: u.name } });
    }
    if (unlocked && unlocked.length) { sound('chime'); burst('sparkle', 8); }
  }

  // ---------- 행동 상태 ----------
  let mode = 'idle';         // idle | walk | drag | sleep | focus | busy | doze
  let behaviorTimer = null;
  let walkRaf = null;
  let focusAct = null;
  let lastInteraction = Date.now();

  // 모션 시트는 쓰지 않아요: 언제나 원본 스티커 그림으로 움직여요
  function sheetAllowed() { return false; }
  function setPose() { return false; }
  const SQUASH = ['a-sit', 'a-doze', 'a-sleep'];
  function setMotion(cls, poseName) {
    void poseName;
    motion.className = '';
    void motion.offsetWidth; // 같은 애니메이션도 다시 시작
    motion.className = cls || 'a-breathe';
  }
  const IDLE_POSE = { sit: 'sit', doze: 'lie', jump: 'joy', look: 'lookaround' };
  function stopWalk() {
    if (walkRaf) cancelAnimationFrame(walkRaf);
    walkRaf = null;
    faceFront();
  }
  // 옆모습 → 정면으로 돌아서기
  function faceFront() {
    if (doll.view === 'front') return;
    doll.setWalking(false);
    doll.setView('front');
  }
  function schedule(ms) {
    clearTimeout(behaviorTimer);
    behaviorTimer = setTimeout(nextBehavior, ms);
  }
  function canAct() { return visible && mode !== 'drag' && mode !== 'busy'; }

  function nextBehavior() {
    if (!visible) return;
    if (mode === 'drag' || mode === 'busy') return schedule(1500);
    stopWalk();
    const st = S.pet.stats;
    if (S.pet.sleeping) { if (mode !== 'sleep') { setMotion('a-coffin'); refreshItems(); } mode = 'sleep'; renderFace(); particle('zzz', { size: 0.13 }); return schedule(rand(2500, 4000)); }
    if (focusState.status === 'running' && focusState.kind === 'focus') return enterFocus();
    // 새벽에 한동안 아무도 안 건드리면 이불 덮고 잠들기
    const h = new Date().getHours();
    if (h >= 3 && h < 6 && Date.now() - lastInteraction > 10 * 60000) {
      api.action('sleep').then((r) => { S.pet.sleeping = true; refreshItems(); say(r.say); nextBehavior(); });
      return;
    }
    mode = 'idle';
    let pool = ANIM.idle.filter((a) => a.weight > 0);
    if (st.energy < 15) pool = pool.filter((a) => a.id === 'doze' || a.id === 'sit');
    const mayMove = true; // 옆모습으로 걸어 다녀요: 걷다가 멈추면 정면
    if (mayMove && st.energy >= 15 && Math.random() < ANIM.walkChance) return startWalk();
    if (st.mood >= 80 && Math.random() < 0.15) pool = [ANIM.idle.find((a) => a.id === 'jump')];
    const total = pool.reduce((s, a) => s + a.weight || 1, 0);
    let r = Math.random() * total, chosen = pool[0];
    for (const a of pool) { r -= a.weight || 1; if (r <= 0) { chosen = a; break; } }
    runIdle(chosen);
  }

  function runIdle(a) {
    mode = a.id === 'doze' ? 'doze' : 'idle';
    let poseName = IDLE_POSE[a.id] || null;
    if (!poseName && S.pet.stats.mood < 25 && (a.id === 'breathe' || a.id === 'sway')) poseName = 'gloomy';
    setMotion(a.css, poseName);
    if (a.face && a.id !== 'doze') showFace(a.face, a.duration[0]);
    renderFace();
    const dur = rand(a.duration[0], a.duration[1]);
    if (a.particle === 'zzz') { let n = Math.floor(dur / 2500); const t = setInterval(() => { if (n-- <= 0 || mode !== 'doze') return clearInterval(t); particle('zzz', { size: 0.12 }); }, 2500); }
    schedule(dur);
    if (['tilt', 'look', 'yawn', 'jump'].includes(a.id)) setTimeout(() => { if (mode === 'idle') setMotion('a-breathe'); }, dur);
  }

  // ---------- 걷기 / 이동 ----------
  async function startWalk() {
    const env = await api.env();
    if (!env || mode === 'drag') return schedule(2000);
    const b = env.bounds, wa = env.workArea;
    const pad = (geo.w - geo.dollW) / 2;
    const minX = wa.x - pad + 4, maxX = wa.x + wa.width - geo.w + pad - 4;
    const range = S.settings.moveRange;
    // 화면 전체 모드: 가끔 다른 자리로 순간 이동
    if (range === 'screen' && Math.random() < ANIM.hopChance * 3) return hopTo(env);
    let tx;
    if (range === 'nearby') {
      const home = env.home || { x: b.x };
      tx = home.x + rand(-180, 180);
    } else tx = b.x + rand(-1, 1) * Math.min(420, wa.width * 0.35);
    tx = Math.max(minX, Math.min(maxX, tx));
    if (Math.abs(tx - b.x) < 30) return runIdle(ANIM.idle[0]);
    mode = 'walk';
    const running = range === 'screen' && Math.abs(tx - b.x) > 300;
    const dir = tx > b.x ? 1 : -1;
    const lr = dir < 0 ? 'L' : 'R';
    flip.classList.remove('left');
    // 이동할 때는 옆모습: 살짝 눌렸다 펴지며 돌아서고 → 두 다리로 뚜벅뚜벅 → 멈추면 정면
    const sheet = false;
    setMotion('a-turn');
    doll.setView(lr);
    doll.setWalking(true, running ? 0.24 : 0.45);
    await wait(160);
    if (mode !== 'walk') return faceFront();
    motion.className = '';
    renderFace();
    const vmax = ANIM.walkSpeed * geo.dollH / 1000 * (running ? 2.2 : 1); // px/ms
    const total = Math.abs(tx - b.x);
    const startT = performance.now();
    let x = b.x, last = startT;
    const finish = async (atEdge) => {
      walkRaf = null;
      doll.setWalking(false);
      setMotion('a-turn');
      doll.setView('front');
      await wait(160);
      if (mode !== 'walk') return;
      if (sheet) {
        setPose('back' + lr, true);
        motion.className = 'a-breathe';
        await wait(300);
        if (mode !== 'walk') return;
      }
      runIdle(atEdge ? ANIM.idle.find((a) => a.id === 'sit') : ANIM.idle[0]); // 가장자리에 닿으면 앉기
    };
    const step = (now) => {
      if (mode !== 'walk' || !visible) return stopWalk();
      const dt = Math.min(40, now - last); last = now;
      // 출발할 때 천천히 빨라지고, 도착할 때 천천히 멈춰요
      const remain = Math.abs(tx - x);
      const ease = Math.min(1, (now - startT) / 400, remain / Math.min(80, total / 2) + 0.15);
      x += dir * vmax * Math.max(0.15, ease) * dt;
      const done = dir > 0 ? x >= tx : x <= tx;
      if (done) x = tx;
      api.moveTo(Math.round(x), b.y);
      if (done) return finish(x <= minX + 2 || x >= maxX - 2);
      walkRaf = requestAnimationFrame(step);
    };
    walkRaf = requestAnimationFrame(step);
  }

  async function hopTo(env) {
    mode = 'busy';
    const wa = env.workArea;
    setMotion('a-hop-out');
    await wait(450);
    const x = wa.x + rand(0, Math.max(0, wa.width - geo.w));
    const bottomY = wa.y + wa.height - geo.h + geo.foot;
    const y = Math.random() < 0.6 ? bottomY : wa.y + rand(0, Math.max(0, wa.height - geo.h));
    api.moveTo(x, y);
    await wait(80);
    setMotion('a-hop-in');
    await wait(520);
    mode = 'idle';
    runIdle(ANIM.idle[0]);
  }

  // ---------- 작업 동반 모드 ----------
  function enterFocus() {
    stopWalk();
    mode = 'focus';
    const act = ANIM.focusActivities.find((a) => a.id === focusState.activity) || ANIM.focusActivities[0];
    focusAct = act;
    setMotion(act.css, 'sit');
    if (act.prop) doll.addExtra('focus', { src: act.prop, x: 210, y: 285, w: act.id === 'book' ? 130 : 70, z: 88 }, act.id === 'sew' ? 'sewing' : act.id === 'candle' ? 'flicker' : 'held');
    else doll.removeExtra('focus');
    renderFace();
    schedule(30000);
  }
  function leaveFocus() {
    focusAct = null;
    doll.removeExtra('focus');
    if (mode === 'focus') { mode = 'idle'; renderFace(); nextBehavior(); }
  }

  // ---------- 연출 ----------
  async function eatOrb(color) {
    mode = 'busy'; stopWalk();
    setMotion('a-breathe', 'eat');
    const a = anchorBox();
    const size = geo.dollH * 0.16;
    const orb = document.createElement('div');
    orb.className = 'orb';
    orb.style.width = orb.style.height = size + 'px';
    orb.style.background = 'radial-gradient(circle at 35% 35%, #ffffff 0 12%, ' + color + ' 14% 58%, #1c1418 100%)';
    orb.style.boxShadow = '0 0 ' + size * 0.6 + 'px ' + color;
    const startLeft = Math.random() < 0.5;
    orb.style.left = (startLeft ? 6 : geo.w - size - 6) + 'px';
    orb.style.top = a.top + geo.dollH * 0.05 + 'px';
    fx.appendChild(orb);
    await wait(500);
    showFace('eat', 1500);
    const mx = a.left + CH.mouth.x * scale - size / 2;
    const my = a.top + (doll.pose === 'eat' ? 330 : CH.mouth.y) * scale - size / 2;
    orb.style.left = mx + 'px';
    orb.style.top = my + 'px';
    orb.style.transform = 'scale(.35)';
    await wait(900);
    orb.style.opacity = '0';
    sound('eat');
    say('eat', { now: true, ms: 1400 });
    await wait(500);
    orb.remove();
    showFace('happy', 2600);
    setMotion('a-jump', 'joy');
    await wait(650);
    mode = 'idle';
  }

  // 돌봄(목욕·수선·재우기)은 한 번에 하나만: 새로 누르면 하던 것을 바로 정리해요
  let careSeq = 0;
  function stopCare() {
    careSeq++;
    doll.removeExtra('tub-back'); doll.removeExtra('tub-front'); doll.removeExtra('needle');
    if (mode === 'busy') mode = 'idle';
  }
  async function handleResult(name, res) {
    if (!res) return;
    if (['bath', 'repair', 'sleep', 'wake', 'feed', 'offer'].includes(name) && !(name === 'repair' && !res.ok)) {
      stopCare();
      if (name !== 'sleep' && S.pet.sleeping) { S.pet.sleeping = false; refreshItems(); }
    }
    const my = careSeq;
    switch (name) {
      case 'offer':
      case 'feed':
        await eatOrb(res.color || '#d6427e');
        burst(res.effect || 'star', 7);
        sound('heart');
        await wait(600);
        say(res.say);
        break;
      case 'pet':
        petReaction(res);
        break;
      case 'fortune':
        if (!res.fortune || res.already) break;
        showFace('happy', 2500); burst('sparkle', 6); say(res.say, { now: true });
        break;
      case 'fortuneSend':
        if (!res.ok) break;
        // 저주가 날아가요: 피눈물 표정으로 씨익
        showFace('bloodtears', 3500); burst('dust', 8); say(res.say, { now: true });
        break;
      case 'bath':
        mode = 'busy'; stopWalk(); setMotion('a-wiggle'); showFace('happy', 4200);
        doll.addExtra('tub-back', { src: 'props/tub_back.svg', x: -56, y: 282, w: 460, z: 3 });
        doll.addExtra('tub-front', { src: 'props/tub_front.svg', x: -56, y: 300, w: 460, z: 87 });
        for (let i = 0; i < 18; i++) setTimeout(() => particle('bubble', { size: rand(0.07, 0.15), y: anchorBox().top + geo.dollH * rand(0.45, 0.65) }), i * 220);
        sound('pop'); say(res.say);
        await wait(4400);
        if (my !== careSeq) break;
        doll.removeExtra('tub-back'); doll.removeExtra('tub-front');
        burst('sparkle', 5); mode = 'idle';
        break;
      case 'repair':
        if (!res.ok) { say(res.say); break; }
        mode = 'busy'; stopWalk(); setMotion('a-sit', 'sit');
        doll.addExtra('needle', { src: 'effects/needle_black.svg', x: 170, y: 225, w: 135, z: 95 }, 'sewing');
        await wait(2600);
        if (my !== careSeq) break;
        doll.removeExtra('needle'); refreshItems();
        burst('sparkle', 6); showFace('happy', 2000); say(res.say); mode = 'idle';
        break;
      case 'sleep':
        S.pet.sleeping = res.say === 'sleep';
        stopWalk(); refreshItems(); say(res.say);
        mode = 'idle'; nextBehavior();
        break;
      case 'wake':
        S.pet.sleeping = false; refreshItems(); say('wake'); mode = 'idle';
        break;
      case 'focusStart':
        focusState.status = 'running';
        if (res.say) say(res.say);
        break;
      case 'focusEnd':
        leaveFocus(); showFace('happy', 2500); setMotion('a-jump', 'joy'); burst('star', 7); sound('chime'); say(res.say, { now: true });
        break;
      case 'breakEnd':
        sound('chime'); say('breakEnd', { now: true });
        break;
      case 'focusStop':
        leaveFocus();
        break;
      case 'squish':
        if (Math.random() < 0.12) { showFace(pick(['tired', 'happy']), 1200); say('squishFeel'); }
        break;
      case 'ritualDone':
      case 'nailDone':
        showFace('happy', 2200); setMotion('a-jump', 'joy'); burst('star', 7); sound('chime'); say(res.say, { now: true });
        break;
    }
    announce(res.unlocked);
    if (mode === 'idle') schedule(1200);
  }

  function petReaction(res) {
    lastInteraction = Date.now();
    showFace('love', 1800);
    if (mode === 'idle' && sheetAllowed()) { setMotion('a-breathe', 'like'); schedule(2000); }
    for (let i = 0; i < 3; i++) setTimeout(() => particle('heart', { size: 0.12 }), i * 180);
    sound('heart');
    if (res && res.say && Math.random() < 0.6) say(res.say);
  }

  // ---------- 마우스 ----------
  let overHit = false;
  function setOver(v) {
    if (v === overHit) return;
    overHit = v;
    api.setIgnore(!v);
  }
  // 투명한 곳은 클릭이 뒤 프로그램으로 통과하고, 인형 위에서만 마우스를 받습니다.
  document.addEventListener('mousemove', (e) => {
    if (mode === 'drag' || down) return;
    setOver(!!(e.target && e.target.closest && e.target.closest('[data-hit]')));
    if (e.target === hit) trackStroke(e);
  });
  document.addEventListener('mouseleave', () => { if (!down) setOver(false); });

  // 쓰다듬기: 머리 위에서 좌우로 문지르기
  let strokeDir = 0, strokeX = 0, strokes = [], lastPet = 0;
  function trackStroke(e) {
    const r = hit.getBoundingClientRect();
    const headBottom = r.top + r.height * 0.5;
    if (e.clientY > headBottom) return;
    const dx = e.clientX - strokeX;
    if (Math.abs(dx) < 5) return;
    const d = Math.sign(dx);
    strokeX = e.clientX;
    if (d !== strokeDir) {
      strokeDir = d;
      const now = Date.now();
      strokes = strokes.filter((t) => now - t < 1200);
      strokes.push(now);
      if (strokes.length >= 4 && now - lastPet > 1500) {
        strokes = []; lastPet = now;
        if (!S.pet.sleeping) api.action('pet').then((r) => { petReaction(r); announce(r.unlocked); });
      }
    }
  }

  let down = null, clickTimes = [], clickTimer = null, dragSaid = false;
  // 누르는 순간 바로 기록하고(창 위치는 나중에 채움), 버튼을 떼면 언제나 풀어요.
  // 예전에는 짧게 누르면 '누름' 상태가 남아서 인형이 커서를 계속 따라다녔어요.
  hit.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    lastInteraction = Date.now();
    try { hit.setPointerCapture(e.pointerId); } catch (_) {}
    const d = down = { sx: e.screenX, sy: e.screenY, bx: null, by: null, moved: false };
    api.env().then((env) => { if (down === d && env) { d.bx = env.bounds.x; d.by = env.bounds.y; } });
  });
  hit.addEventListener('pointermove', (e) => {
    if (!down) return;
    if (!(e.buttons & 1)) { finishPress(false); return; } // 버튼이 이미 떨어졌으면 끝
    if (down.bx == null) return;
    const dx = e.screenX - down.sx, dy = e.screenY - down.sy;
    if (!down.moved && Math.hypot(dx, dy) < 5) return;
    if (S.settings.locked) { if (!down.moved) { down.moved = true; say('위치가 고정돼 있어요.', { now: true }); } return; }
    if (!down.moved) {
      down.moved = true;
      stopWalk();
      clearTimeout(behaviorTimer);
      mode = 'drag';
      hit.classList.add('dragging');
      setMotion('a-lift');
      showFace('surprised', 60000);
      dragSaid = false;
    }
    if (!dragSaid && Math.hypot(dx, dy) > 40) { dragSaid = true; if (Math.random() < 0.5) say('drag', { now: true, ms: 1800 }); }
    api.moveTo(down.bx + dx, down.by + dy);
  });
  hit.addEventListener('pointerup', () => finishPress(true));
  hit.addEventListener('pointercancel', () => finishPress(false));
  hit.addEventListener('lostpointercapture', () => { if (down) finishPress(false); });
  window.addEventListener('blur', () => { if (down) finishPress(false); });

  async function finishPress(isClick) {
    if (!down) return;
    const wasDrag = down.moved && !S.settings.locked;
    down = null;
    hit.classList.remove('dragging');
    if (!wasDrag && mode === 'drag') { mode = 'idle'; faceOverride = null; setMotion('a-breathe'); renderFace(); }
    if (wasDrag) {
      const r = await api.dragEnd();
      faceOverride = null;
      setMotion('a-land');
      sound('drop');
      if (S.pet.sleeping) S.pet.sleeping = false;
      api.action('drag').then((res) => announce(res.unlocked));
      if (r && r.unlocked) announce(r.unlocked);
      if (Math.random() < 0.35) say('drop');
      mode = 'idle';
      renderFace();
      // 가장자리에 놓이면 잠시 앉아 있기
      if (r && r.edges && r.edges.length) setTimeout(() => runIdle(ANIM.idle.find((a) => a.id === 'sit')), 460);
      else schedule(rand(4000, 8000));
      return;
    }
    if (isClick) registerClick();
  }

  function registerClick() {
    const now = Date.now();
    clickTimes = clickTimes.filter((t) => now - t < 2500);
    clickTimes.push(now);
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => handleClick(clickTimes.length), 260);
  }
  hit.addEventListener('dblclick', () => {
    clearTimeout(clickTimer);
    clickTimes = [];
    api.openPopup('status');
  });
  hit.addEventListener('contextmenu', (e) => { e.preventDefault(); if (down) finishPress(false); api.openMenu(); });

  async function handleClick(count) {
    if (S.pet.sleeping) {
      if (count >= 3) { const r = await api.action('sleep', { wake: true }); handleResult('sleep', r); }
      else { say('sleepClick', { now: true, ms: 1600 }); api.action('click'); }
      return;
    }
    if (count >= 10) {
      clickTimes = [];
      const r = await api.action('rage');
      setMotion('a-annoyed', 'sulk'); showFace('angry', 2500); burst('dust', 5); say(r.say, { now: true }); announce(r.unlocked);
      schedule(2500);
      return;
    }
    if (count >= 5) {
      const r = await api.action('annoyed');
      setMotion('a-annoyed', 'sulk'); showFace('angry', 1800); say(r.say, { now: true }); announce(r.unlocked);
      schedule(2000);
      return;
    }
    const r = await api.action('click');
    if (mode === 'idle' || mode === 'doze') { setMotion('a-jump', 'joy'); schedule(1200); }
    showFace(count >= 3 ? 'suspicious' : pick(['surprised', 'happy', 'default']), 1200);
    sound('pop');
    say(statusLine() || 'click', { now: true, ms: 2400 });
    announce(r.unlocked);
  }

  // 상태에 맞는 대사 (없으면 null)
  function statusLine() {
    const st = S.pet.stats;
    if (st.food < 25) return 'hungry';
    if (st.clean < 25) return 'dirty';
    if (st.energy < 20) return 'tired';
    if (S.pet.tattered >= 5) return 'tattered';
    return null;
  }

  // ---------- 랜덤 말풍선 ----------
  const FREQ = { low: [600, 900], normal: [240, 420], high: [90, 180] };
  let chatTimer = null;
  function scheduleChat() {
    clearTimeout(chatTimer);
    const f = FREQ[S.settings.bubbleFreq];
    if (!f) return;
    chatTimer = setTimeout(() => { randomChat(); scheduleChat(); }, rand(f[0], f[1]) * 1000);
  }
  function randomChat() {
    if (!visible || S.pet.sleeping || mode === 'drag') return;
    if (focusState.status === 'running') return; // 집중 중엔 조용히
    const st = S.pet.stats;
    const h = new Date().getHours();
    let key = statusLine() && Math.random() < 0.7 ? statusLine() : null;
    // 기념일엔 그날의 말
    const ev = today.event && D.events ? (D.events.events || []).find((e) => e.id === today.event) : null;
    if (!key && ev && ev.lines && Math.random() < 0.3) return say(pick(ev.lines));
    if (!key && !today.fortuneDone && Math.random() < 0.18) key = 'fortuneHint';
    if (!key && st.curse >= 80 && Math.random() < 0.3) key = 'cursed';
    if (!key && st.mood >= 85 && Math.random() < 0.3) key = 'happy';
    if (!key && st.mood < 25) key = 'sad';
    if (!key && (h >= 21 || h < 2) && Math.random() < 0.3) key = 'night';
    if (!key && h >= 2 && h < 5 && Math.random() < 0.5) key = 'dawn';
    if (!key && h >= 7 && h < 10 && Math.random() < 0.3) key = 'morning';
    if (!key && h >= 12 && h < 14 && Math.random() < 0.3) key = 'lunch';
    say(key || 'random');
  }

  // ---------- 상태 효과 (먼지, 하트, 별, 오라) ----------
  let ambientTick = 0;
  setInterval(() => {
    if (!visible || !S.settings.animation) return;
    ambientTick++;
    const st = S.pet.stats;
    if (st.clean < 25 && ambientTick % 2 === 0) particle('dust', { cls: 'fall', size: 0.1, y: anchorBox().top + geo.dollH * rand(0.3, 0.8) });
    if (st.love >= 80 && ambientTick % 4 === 0) particle('heart', { size: 0.09 });
    if (st.curse >= 70 && ambientTick % 3 === 0) particle('star', { size: 0.08 });
    const aura = D.items.items.find((i) => i.id === S.equipped.aura && S.items[i.id]);
    if (aura && aura.effect) particle(aura.effect, { size: 0.09 });
  }, 2600);

  // ---------- 랜덤 이벤트 ----------
  setInterval(async () => {
    if (!canAct() || S.pet.sleeping || focusState.status === 'running' || mode === 'focus') return;
    const roll = Math.random();
    let res = null;
    if (roll < 0.04) {
      res = await api.reportEvent('clover_found');
      particle('clover', { cls: 'burst', size: 0.2, dy: -30 });
      showFace('surprised', 1500); say('clover');
    } else if (roll < 0.08) {
      res = await api.reportEvent('letter');
      doll.addExtra('letter', { src: 'effects/letter.svg', x: 250, y: 255, w: 90, z: 92 }, 'held');
      showFace('love', 4000);
      say(pick(D.lines.letters), { letter: true, ms: 8000 });
      setTimeout(() => doll.removeExtra('letter'), 8000);
    } else if (roll < 0.11) {
      mode = 'busy'; stopWalk(); setMotion('a-sit', 'sit');
      doll.addExtra('craft', { src: 'items/' + pick(['t1', 't2', 't3', 't4']) + '.png', x: 225, y: 280, w: 56, z: 92, rot: -10 }, 'held');
      await wait(5000);
      doll.removeExtra('craft');
      res = await api.reportEvent('self_talisman');
      say('talisman'); burst('sparkle', 5); mode = 'idle';
    } else if (roll < 0.14 && S.pet.stats.mood >= 70) {
      res = await api.reportEvent('monitor_bless');
      burst('star', 8); showFace('happy', 2000); say('bless');
    }
    if (res && res.unlocked) announce(res.unlocked);
  }, 4 * 60000);

  // ---------- 메인에서 오는 소식 ----------
  api.onState((ns) => {
    const sizeChanged = ns.geo.dollH !== geo.dollH || ns.geo.w !== geo.w;
    const freqChanged = ns.save.settings.bubbleFreq !== S.settings.bubbleFreq;
    if (ns.save.settings.clickThrough !== S.settings.clickThrough) overHit = false; // 다음 마우스 움직임에 다시 판정
    S = ns.save; geo = ns.geo; today = ns.today;
    if (sizeChanged) layout();
    document.body.classList.toggle('no-anim', !S.settings.animation);
    refreshItems();
    renderFace();
    if (freqChanged) scheduleChat();
    if (S.pet.sleeping && mode !== 'sleep' && mode !== 'busy' && mode !== 'drag') nextBehavior();
    if (!S.pet.sleeping && mode === 'sleep') nextBehavior();
  });
  api.onPetDo((m) => handleResult(m.name, m.res));
  api.onFocus((f) => {
    const was = focusState.status;
    focusState = f;
    if (f.status === 'running' && f.kind === 'focus' && mode !== 'focus' && mode !== 'drag' && mode !== 'busy') enterFocus();
    if (was === 'running' && f.status !== 'running' && mode === 'focus') leaveFocus();
  });
  api.onVisibility((v) => {
    visible = v;
    document.body.classList.toggle('paused', !v);
    if (v) { scheduleChat(); nextBehavior(); }
    else { stopWalk(); clearTimeout(behaviorTimer); clearTimeout(chatTimer); }
  });

  // ---------- 시작 ----------
  layout();
  document.body.classList.toggle('no-anim', !S.settings.animation);
  refreshItems();
  renderFace();
  scheduleBlink();
  scheduleChat();
  if (focusState.status === 'running' && focusState.kind === 'focus') enterFocus();
  else nextBehavior();
  setTimeout(() => {
    if (mode === 'idle' && sheetAllowed()) { setMotion('a-breathe', 'wave'); schedule(2400); }
    say(boot.greeting || 'hello'); if (boot.greeting === 'welcome') { showFace('happy', 2500); burst('heart', 6); } }, 1200);
})();
