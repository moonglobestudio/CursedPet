'use strict';
// 작은 팝업 창들: 메뉴, 상태, 원한일기, 옷장, 도감, 작업 동반 모드, 환경 설정.
(async function main() {
  const api = window.api;
  // 비어 있는 자리(null)가 'null' 글자로 보이지 않게
  for (const fn of ['replaceChildren', 'append', 'after']) {
    const orig = Element.prototype[fn];
    Element.prototype[fn] = function (...kids) { return orig.apply(this, kids.filter((k) => k != null && k !== false)); };
  }
  const MOBILE = !!window.__MOBILE__; // 스마트폰(링크·앱) 버전: 데스크톱 전용 항목은 숨겨요
  const view = new URLSearchParams(location.search).get('view') || 'status';
  const boot = await api.getState();
  const D = boot.data;
  let S = boot.save, today = boot.today, focus = boot.focus;
  const url = window.Doll.makeUrl(boot.overrides, boot.plush, S.settings.artStyle);
  document.body.classList.toggle('plush', S.settings.artStyle !== 'flat');
  const content = document.getElementById('content');
  const TITLES = { menu: '저주인형', status: '인형 상태', diary: '원한일기', closet: '옷장', dex: '도감', focus: '작업 동반 모드', settings: '환경 설정', squishy: '말랑 주무르기', nailtree: '부적 못 박기', ritual: '둥글게 저주 의식', fortune: '오늘의 저주 쿠키' };
  document.getElementById('title').textContent = (TITLES[view] || '저주인형') + (boot.today && boot.today.admin ? ' · 관리자' : '');
  document.body.classList.add(view);
  document.getElementById('close').addEventListener('click', () => api.closeSelf());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') api.closeSelf(); });

  // 안전한 DOM 만들기 (사용자 글은 항상 textContent로)
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
    return el;
  }
  const fmtDate = (iso) => { const d = new Date(iso); return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0'); };
  const fmtTime = (iso) => { const d = new Date(iso); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const STAT = [
    ['food', '포만감', '#f2cd5c'], ['love', '애착', '#ef6c9c'], ['clean', '청결', '#9fd3e8'],
    ['energy', '기력', '#8cc078'], ['mood', '기분', '#fbf3e6'], ['curse', '저주력', '#b04ad0']
  ];
  const FX_ICON = { sparkle: 'effects/sparkle.svg', heart: 'effects/heart.svg', clover: 'effects/clover.svg' };

  // 작은 인형 미리보기
  function miniDoll(holder, scale, opts = {}) {
    const d = window.Doll.create(holder, { character: D.character, overrides: boot.overrides, plush: boot.plush, style: S.settings.artStyle });
    d.setScale(scale);
    const ids = Object.values(opts.equipped || S.equipped).filter((id) => S.items[id]);
    d.setItems(ids, D.items.items);
    if (opts.face) d.setFace(opts.face);
    return d;
  }

  const views = {};

  // ================= 메뉴 =================
  views.menu = {
    mount() { this.render(); },
    update() { this.render(); },
    render() {
      const s = S.settings;
      const act = (name, payload) => () => { api.action(name, payload); api.closeSelf(); };
      const open = (v) => () => { api.openPopup(v); api.closeSelf(); };
      const tog = (key) => () => { api.setSettings({ [key]: !s[key] }); };
      const ico = (src) => h('span', { class: 'ico' }, h('img', { src: url(src), alt: '' }));
      const item = (label, onclick, icon, extra) => h('button', { class: 'mi', type: 'button', onclick }, icon ? ico(icon) : h('span', { class: 'ico' }), label, extra || null);
      const state = (on) => h('span', { class: 'chk' }, on ? h('span', { class: 'on', text: 'ON' }) : 'OFF');
      const sizes = [['작게', 100], ['보통', 160], ['크게', 240], ['아주 크게', 320]];
      content.replaceChildren(
        item('인형 상태 보기', open('status'), 'effects/heart.svg'),
        item('쓰다듬기', act('pet'), 'effects/sparkle.svg'),
        item('원한 먹이기', act('feed'), 'effects/orb.svg'),
        item('원한일기 작성', open('diary'), 'effects/letter.svg'),
        item('오늘의 저주 쿠키', open('fortune'), 'props/fortune_cookie.png', today && today.fortuneDone ? h('span', { class: 'chk' }, '봤음') : h('span', { class: 'chk' }, h('span', { class: 'on', text: 'NEW' }))),
        item('목욕시키기', act('bath'), 'effects/bubble.svg'),
        item('수선하기', act('repair'), 'effects/needle.svg'),
        item(S.pet.sleeping ? '깨우기' : '재우기', act('sleep', { wake: S.pet.sleeping }), 'effects/zzz.svg'),
        h('div', { class: 'sep' }),
        item('옷 갈아입히기', open('closet'), 'items/tiara.png'),
        item('도감 열기', open('dex'), 'effects/book.svg'),
        item('작업 동반 모드', open('focus'), 'props/candle.png', focus.status === 'running' ? h('span', { class: 'chk' }, h('span', { class: 'on', text: '진행 중' })) : null),
        h('div', { class: 'sep' }),
        h('div', { class: 'small muted', style: 'padding:4px 12px 2px' }, '스트레스 해소'),
        item('말랑 주무르기', open('squishy'), 'effects/heart.svg'),
        item('부적 못 박기', open('nailtree'), 'items/nail.png'),
        item('둥글게 저주 의식', open('ritual'), 'effects/star.svg'),
        h('div', { class: 'sep' }),
        ...(MOBILE ? [] : [
          h('div', { class: 'small muted', style: 'padding:4px 12px 0' }, '크기 조절'),
          h('div', { class: 'sizes' }, sizes.map(([l, v]) => h('button', { type: 'button', 'aria-pressed': String(s.size === v), onclick: () => api.setSettings({ size: v }) }, l))),
          item('위치 고정', tog('locked'), null, state(s.locked)),
          item('항상 위에 표시', tog('alwaysOnTop'), null, state(s.alwaysOnTop)),
          item('클릭 통과 모드', () => { api.setSettings({ clickThrough: true }); api.closeSelf(); }, null, h('span', { class: 'chk' }, 'Ctrl+Alt+P'))]),
        item('환경 설정', open('settings'), 'effects/moon.svg'),
        ...(MOBILE ? [] : [h('div', { class: 'sep' }), item('프로그램 종료', () => api.quit(), null)])
      );
    }
  };

  // ================= 상태 =================
  views.status = {
    mount() {
      this.mini = h('div', { class: 'holder' });
      this.body = h('div');
      content.replaceChildren(
        h('div', { class: 'hero' }, h('div', { class: 'mini' }, this.mini), this.body),
        this.bars = h('div'),
        h('div', { class: 'actions' },
          h('button', { class: 'btn', type: 'button', onclick: () => api.action('pet') }, '쓰다듬기'),
          h('button', { class: 'btn', type: 'button', onclick: () => api.action('feed') }, '원한 먹이기'),
          h('button', { class: 'btn', type: 'button', onclick: () => api.openPopup('diary') }, '원한일기'),
          h('button', { class: 'btn', type: 'button', onclick: () => api.action('bath') }, '목욕'),
          h('button', { class: 'btn', type: 'button', onclick: () => api.action('repair') }, '수선'),
          this.sleepBtn = h('button', { class: 'btn', type: 'button', onclick: () => api.action('sleep', { wake: S.pet.sleeping }) }, '재우기')
        )
      );
      this.doll = miniDoll(this.mini, 0.25);
      this.update();
    },
    update() {
      const st = S.pet.stats;
      const mood = S.pet.sleeping ? '쿨쿨 자는 중' : st.food < 20 ? '배고파함' : st.clean < 20 ? '꼬질꼬질함' : st.energy < 15 ? '졸려함' : st.mood >= 80 ? '기분 최고' : st.mood < 25 ? '시무룩함' : st.curse >= 80 ? '원한으로 빛남' : '평온함';
      this.body.replaceChildren(
        h('h3', { text: S.settings.name }),
        h('div', { class: 'muted' }, '함께한 지 ' + today.days + '일째'),
        h('div', { class: 'chips' },
          h('span', { class: 'chip' }, mood),
          h('span', { class: 'chip gold' }, '구슬 ' + S.pet.coins + '개'),
          S.pet.tattered >= 5 ? h('span', { class: 'chip' }, '실밥 터짐') : null)
      );
      this.bars.replaceChildren(...STAT.map(([k, label, color]) => h('div', { class: 'stat' },
        h('div', { class: 'top' }, h('span', { text: label }), h('span', { class: 'muted', text: Math.round(st[k]) })),
        h('div', { class: 'track' }, h('div', { class: 'fill', style: 'width:' + st[k] + '%;background:' + color }))
      )));
      this.sleepBtn.textContent = S.pet.sleeping ? '깨우기' : '재우기';
      this.doll.setPhoto(S.maidenPhoto || null, this.adjDraft || S.maidenPhotoAdj);
      this.doll.setItems(Object.values(S.equipped).filter((id) => S.items[id]), D.items.items);
      this.doll.setFace(S.pet.sleeping ? 'sleep' : st.clean < 15 ? 'dirty' : st.food < 15 ? 'hungry' : st.mood < 20 ? 'sensitive' : st.curse >= 80 ? 'bloodtears' : st.mood >= 80 ? 'happy' : 'default');
    }
  };

  // ================= 원한일기 =================
  views.diary = {
    tab: 'write', emotion: null, editing: null, delArm: null,
    mount() {
      this.tabs = h('div', { class: 'tabs', role: 'tablist' });
      this.body = h('div');
      content.replaceChildren(this.tabs, this.body);
      this.renderTabs();
      this.renderBody();
    },
    update() { this.renderTabs(); if ((this.tab === 'list' && !this.editing) || this.tab === 'report') this.renderBody(); },
    renderTabs() {
      const t = (id, label) => h('button', { class: 'tab', role: 'tab', type: 'button', 'aria-selected': String(this.tab === id), onclick: () => { this.tab = id; this.editing = null; this.renderTabs(); this.renderBody(); } }, label);
      this.tabs.replaceChildren(t('write', '쓰기'), t('list', '기록 ' + S.diary.length), t('report', '월말 정산'));
    },
    renderBody() { if (this.tab === 'write') this.renderWrite(); else if (this.tab === 'report') this.renderReport(); else this.renderList(); },
    renderWrite() {
      const ta = h('textarea', { placeholder: '오늘 나를 괴롭힌 일을 부적에 적어 주세요. 인형이 대신 먹어 줄게요.', maxlength: '2000', 'aria-label': '원한 내용' });
      const noBody = h('input', { type: 'checkbox', id: 'nobody' });
      noBody.checked = !S.settings.diaryStoreBody;
      const submit = h('button', { class: 'btn primary block', type: 'button', disabled: !this.emotion }, '원한 바치기');
      const emos = h('div', { class: 'emos' }, D.emotions.emotions.map((e) => h('button', {
        class: 'emo', type: 'button', 'aria-pressed': String(this.emotion === e.id), title: e.desc,
        onclick: () => { this.emotion = e.id; [...emos.children].forEach((b, i) => b.setAttribute('aria-pressed', String(D.emotions.emotions[i].id === e.id))); submit.disabled = false; }
      }, h('i', { style: 'background:' + e.color }), e.name)));
      submit.addEventListener('click', async () => {
        submit.disabled = true;
        const r = await api.diaryOffer({ emotion: this.emotion, text: ta.value, storeBody: !noBody.checked });
        if (!r || !r.ok) { submit.disabled = false; msg.textContent = (r && r.msg) || '다시 시도해 주세요.'; }
      });
      const msg = h('div', { class: 'toast' });
      const corner = (c) => h('span', { class: 'corner ' + c, 'aria-hidden': 'true' });
      this.body.replaceChildren(h('div', { class: 'talisman' },
        corner('tl'), corner('tr'), corner('bl'), corner('br'),
        h('img', { class: 'bow top', src: url('effects/bow.svg'), alt: '' }),
        h('h3', {}, '원한 부적'),
        emos,
        h('div', { class: 'write' }, ta, h('div', { class: 'stamp', 'aria-hidden': 'true' }, h('i', {}, '「'), '원', '한', '봉', '인', h('i', {}, '」'))),
        h('label', { class: 'check', for: 'nobody' }, noBody, '본문은 저장하지 않기 (감정과 날짜만 남겨요)'),
        h('div', { class: 'note' }, '일기는 이 컴퓨터에만 저장되고, 어떤 서버나 AI에도 보내지 않아요.'),
        submit, msg,
        h('img', { class: 'bow bottom', src: url('effects/bow.svg'), alt: '' })));
      setTimeout(() => ta.focus(), 50);
    },
    // 한 달 동안 바친 감정 정산 (이 컴퓨터 안에서만 계산해요)
    renderReport() {
      const now = new Date();
      if (this.ym == null) this.ym = { y: now.getFullYear(), m: now.getMonth() };
      const { y, m } = this.ym;
      const inMonth = (r, yy, mm) => { const d = new Date(r.date); return d.getFullYear() === yy && d.getMonth() === mm; };
      const recs = S.diary.filter((r) => inMonth(r, y, m));
      const py = m === 0 ? y - 1 : y, pm = m === 0 ? 11 : m - 1;
      const prevN = S.diary.filter((r) => inMonth(r, py, pm)).length;
      const emos = D.emotions.emotions;
      const counts = emos.map((e) => ({ e, n: recs.filter((r) => r.emotion === e.id).length })).sort((a, b) => b.n - a.n);
      const max = Math.max(1, ...counts.map((c) => c.n));
      const isNow = y === now.getFullYear() && m === now.getMonth();
      const move = (d) => () => { let mm = m + d, yy = y; if (mm < 0) { mm = 11; yy--; } if (mm > 11) { mm = 0; yy++; } this.ym = { y: yy, m: mm }; this.renderReport(); };
      const nav = h('div', { class: 'row rep-nav' },
        h('button', { class: 'btn', type: 'button', 'aria-label': '이전 달', onclick: move(-1) }, '‹'),
        h('b', { class: 'rep-month', text: y + '년 ' + (m + 1) + '월' }),
        h('button', { class: 'btn', type: 'button', 'aria-label': '다음 달', disabled: isNow, onclick: move(1) }, '›'));
      const corner = (c) => h('span', { class: 'corner ' + c, 'aria-hidden': 'true' });
      if (!recs.length) {
        this.body.replaceChildren(nav, h('div', { class: 'report' }, h('img', { class: 'rep-title', src: url('props/report_title.png'), alt: '원한 정산' }),
          h('p', { class: 'rep-big', text: (isNow ? '이번 달엔' : (m + 1) + '월엔') + ' 아직 바친 원한이 없어요.' }),
          h('p', { class: 'rep-sub', text: '평화로운 달이었네요. 인형이 조금 심심해해요.' })));
        return;
      }
      const top = counts[0];
      // 가장 원한이 많았던 날과 요일
      const byDay = {}; const byDow = [0, 0, 0, 0, 0, 0, 0];
      recs.forEach((r) => { const d = new Date(r.date); byDay[d.getDate()] = (byDay[d.getDate()] || 0) + 1; byDow[d.getDay()]++; });
      const worstDay = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0];
      const DOW = ['일', '월', '화', '수', '목', '금', '토'];
      const worstDow = byDow.indexOf(Math.max(...byDow));
      const diff = recs.length - prevN;
      const bars = h('div', { class: 'rep-bars', role: 'list' }, counts.filter((c) => c.n > 0).map((c) => h('div', { class: 'rep-row', role: 'listitem' },
        h('span', { class: 'rep-name' }, h('span', { class: 'dot', style: 'background:' + c.e.color }), c.e.name),
        h('span', { class: 'rep-track' }, h('span', { class: 'rep-fill', style: 'width:' + Math.round(c.n / max * 100) + '%;background:' + c.e.color })),
        h('b', { class: 'rep-n', text: c.n + '번' }))));
      this.body.replaceChildren(nav, h('div', { class: 'report' }, h('img', { class: 'rep-title', src: url('props/report_title.png'), alt: '원한 정산' }),
        h('p', { class: 'rep-big' }, (isNow ? '이번 달엔 ' : (m + 1) + '월엔 '), h('b', { text: "'" + top.e.name + "'" }), '을(를) ' + top.n + '번 바쳤어요'),
        bars,
        h('div', { class: 'rep-facts' },
          h('div', {}, '바친 원한 ', h('b', { text: recs.length + '개' }), prevN || !isNow ? h('span', { class: 'small', text: ' (지난달보다 ' + (diff >= 0 ? diff + '개 많음' : -diff + '개 적음') + ')' }) : null),
          h('div', {}, '가장 힘들었던 날 ', h('b', { text: (m + 1) + '월 ' + worstDay[0] + '일' }), ' · ' + worstDay[1] + '개'),
          h('div', {}, '원한이 많은 요일 ', h('b', { text: DOW[worstDow] + '요일' }))),
        h('p', { class: 'rep-sub', text: recs.length >= 20 ? '많이 버텼어요. 원한은 제가 다 먹었어요.' : recs.length >= 8 ? '이번 달도 잘 넘겼어요. 제 솜이 든든해요.' : '조용한 달이었어요. 남은 원한도 언제든 주세요.' }),
        h('div', { class: 'note' }, '정산은 이 컴퓨터 안에서만 계산해요.')));
    },
    renderList() {
      if (!S.diary.length) { this.body.replaceChildren(h('p', { class: 'muted' }, '아직 바친 원한이 없어요.')); return; }
      const emo = (id) => D.emotions.emotions.find((e) => e.id === id) || { name: id, color: '#888' };
      this.body.replaceChildren(...S.diary.map((r) => {
        const e = emo(r.emotion);
        const head = h('div', { class: 'row' },
          h('span', {}, h('span', { class: 'dot', style: 'background:' + e.color }), h('b', { text: e.name })),
          h('span', { class: 'muted small', text: fmtDate(r.date) + ' ' + fmtTime(r.date) + (r.edited ? ' · 수정됨' : '') }));
        if (this.editing === r.id) {
          const ta = h('textarea', { maxlength: '2000' });
          ta.value = r.text || '';
          return h('div', { class: 'rec tali' }, head, ta, h('div', { class: 'row', style: 'margin-top:6px' }, h('span', { class: 'spacer' }),
            h('button', { class: 'btn', type: 'button', onclick: () => { this.editing = null; this.renderList(); } }, '취소'),
            h('button', { class: 'btn primary', type: 'button', onclick: async () => { await api.diaryUpdate(r.id, ta.value); this.editing = null; this.renderList(); } }, '저장')));
        }
        const armed = this.delArm === r.id;
        return h('div', { class: 'rec tali' }, head,
          r.text == null ? h('p', { class: 'muted small', text: '(본문 저장 안 함)' }) : h('p', { text: r.text || '(빈 일기)' }),
          h('div', { class: 'row' }, h('span', { class: 'spacer' }),
            h('button', { class: 'btn', type: 'button', onclick: () => { this.editing = r.id; this.renderList(); } }, r.text == null ? '본문 쓰기' : '수정'),
            h('button', { class: 'btn danger', type: 'button', onclick: async () => {
              if (!armed) { this.delArm = r.id; this.renderList(); setTimeout(() => { if (this.delArm === r.id) { this.delArm = null; this.renderList(); } }, 3000); return; }
              this.delArm = null; await api.diaryDelete(r.id);
            } }, armed ? '정말 삭제?' : '삭제')));
      }));
    }
  };

  // ================= 옷장 =================
  views.closet = {
    cat: 'head',
    mount() {
      this.holder = h('div', { class: 'holder' });
      this.coins = h('span', { class: 'chip gold' });
      this.tabs = h('div', { class: 'tabs' });
      this.grid = h('div', { class: 'grid' });
      content.replaceChildren(
        h('div', { class: 'stage' }, this.holder),
        h('div', { class: 'row', style: 'margin:10px 0' }, this.coins, h('span', { class: 'spacer' }),
          h('button', { class: 'btn', type: 'button', onclick: () => api.action('unequipAll') }, '모두 벗기기')),
        this.photoRow = h('div', { class: 'row photo-row' }),
        this.tabs, this.grid);
      const sc = 0.36;
      this.holder.style.marginLeft = -(D.character.width * sc) / 2 + 'px';
      this.doll = miniDoll(this.holder, sc);
      this.update();
    },
    // 아이언 메이든 몸통: 동그란 사진 칸 (사진은 이 컴퓨터에만 저장돼요)
    renderPhotoRow() {
      const holders = D.items.items.filter((i) => i.photo && S.items[i.id]);
      if (!holders.length) { this.photoRow.replaceChildren(); this.photoRow.hidden = true; return; }
      this.photoRow.hidden = false;
      const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
      file.addEventListener('change', async () => {
        const f = file.files && file.files[0]; if (!f) return;
        const dataUrl = await squarePhoto(f, 320);
        if (dataUrl) {
          await api.setMaidenPhoto(dataUrl);
          // 사진을 넣으면 몸통도 바로 입혀 줘요
          const it = holders[0];
          if (!Object.values(S.equipped).includes(it.id)) api.action('equip', { id: it.id });
        }
      });
      const has = !!S.maidenPhoto;
      if (!has) this.adjOpen = false;
      const adjBtn = has ? h('button', { class: 'btn' + (this.adjOpen ? ' primary' : ''), type: 'button', 'aria-pressed': String(!!this.adjOpen), onclick: () => { this.adjOpen = !this.adjOpen; this.renderPhotoRow(); } }, '조절') : null;
      this.photoRow.replaceChildren(
        has ? h('img', { class: 'photo-mini', src: S.maidenPhoto, alt: '넣은 사진' }) : h('span', { class: 'photo-mini empty', text: '?' }),
        h('span', { class: 'small' }, holders[0].name, h('br'), h('span', { class: 'muted', text: '동그란 칸에 미운 얼굴 넣기' })),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn', type: 'button', onclick: () => file.click() }, has ? '사진 바꾸기' : '사진 넣기'),
        ...(has ? [adjBtn, h('button', { class: 'btn', type: 'button', onclick: () => api.setMaidenPhoto(null) }, '빼기')] : []),
        file);
      if (has && this.adjOpen) this.photoRow.after(this.photoEditor()); else if (this.editorEl) { this.editorEl.remove(); this.editorEl = null; }
    },
    // 사진 위치·크기 조절: 동그란 창 안에서 끌어서 옮기고, 막대로 크기를 바꿔요
    photoEditor() {
      if (this.editorEl) this.editorEl.remove();
      const base = S.maidenPhotoAdj || { z: 1, x: 0, y: 0 };
      const a = this.adjDraft = Object.assign({ z: 1, x: 0, y: 0 }, base);
      const img = h('img', { src: S.maidenPhoto, alt: '', draggable: 'false' });
      const win = h('div', { class: 'pe-win', title: '끌어서 위치 옮기기' }, img);
      const zoom = h('input', { type: 'range', min: '1', max: '4', step: '0.05', value: String(a.z), 'aria-label': '사진 크기' });
      const clamp = (v) => Math.max(-80, Math.min(80, v));
      const paint = () => {
        img.style.transform = 'translate(' + a.x + '%,' + a.y + '%) scale(' + a.z + ')';
        this.doll.setPhoto(S.maidenPhoto, a);
      };
      let saveT = null;
      const commit = () => { clearTimeout(saveT); saveT = setTimeout(() => api.setMaidenPhotoAdj({ z: a.z, x: a.x, y: a.y }), 250); };
      let drag = null;
      win.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, ox: a.x, oy: a.y }; win.setPointerCapture(e.pointerId); });
      win.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const r = win.getBoundingClientRect();
        a.x = clamp(drag.ox + (e.clientX - drag.x) / r.width * 100); a.y = clamp(drag.oy + (e.clientY - drag.y) / r.height * 100);
        paint();
      });
      const end = () => { if (drag) { drag = null; commit(); } };
      win.addEventListener('pointerup', end); win.addEventListener('pointercancel', end);
      // 마우스 휠로도 크기 조절
      win.addEventListener('wheel', (e) => { e.preventDefault(); a.z = Math.max(1, Math.min(4, a.z - Math.sign(e.deltaY) * 0.1)); zoom.value = String(a.z); paint(); commit(); }, { passive: false });
      zoom.addEventListener('input', () => { a.z = Number(zoom.value); paint(); });
      zoom.addEventListener('change', commit);
      const reset = h('button', { class: 'btn', type: 'button', onclick: () => { a.z = 1; a.x = 0; a.y = 0; zoom.value = '1'; paint(); commit(); } }, '처음대로');
      paint();
      this.editorEl = h('div', { class: 'photo-editor' }, win,
        h('div', { class: 'pe-ctrl' },
          h('b', { class: 'small' }, '사진 위치·크기'),
          h('span', { class: 'small muted' }, '동그라미 안의 사진을 끌어서 옮기고, 막대나 마우스 휠로 크기를 바꿔요.'),
          h('label', { class: 'pe-zoom small' }, '작게', zoom, '크게'),
          h('div', { class: 'row' }, reset, h('span', { class: 'spacer' }), h('button', { class: 'btn primary', type: 'button', onclick: () => { commit(); this.adjOpen = false; this.adjDraft = null; this.renderPhotoRow(); } }, '완료'))));
      return this.editorEl;
    },
    update() {
      this.coins.textContent = '구슬 ' + S.pet.coins + '개';
      this.doll.setPhoto(S.maidenPhoto || null, this.adjDraft || S.maidenPhotoAdj);
      this.doll.setItems(Object.values(S.equipped).filter((id) => S.items[id]), D.items.items);
      this.renderPhotoRow();
      this.tabs.replaceChildren(...D.items.categories.map((c) => h('button', { class: 'tab', type: 'button', 'aria-selected': String(this.cat === c.id), onclick: () => { this.cat = c.id; this.update(); } }, c.name)));
      const worn = Object.values(S.equipped);
      this.grid.replaceChildren(...D.items.items.filter((i) => i.category === this.cat).map((it) => {
        const owned = !!S.items[it.id];
        const thumb = it.layers.length ? it.layers[0].src : FX_ICON[it.effect];
        const on = owned && worn.includes(it.id);
        const buy = !owned && it.unlock.type === 'buy';
        const cls = 'tile' + (on ? ' on' : '') + (owned ? '' : ' locked');
        if (owned) return h('button', { class: cls, type: 'button', 'aria-pressed': String(on), title: it.desc, onclick: () => api.action('equip', { id: it.id }) },
          h('div', { class: 'th' }, h('img', { src: url(thumb), alt: '' })), it.name);
        if (buy) return h('button', { class: isAdmin() ? 'tile admin' : cls, type: 'button', title: it.desc, disabled: S.pet.coins < it.unlock.price, onclick: () => api.action('buy', { id: it.id }) },
          h('div', { class: 'th' }, h('img', { src: url(thumb), alt: '' })), isAdmin() ? h('span', { class: 'lock', text: '잠김' }) : h('span', { class: 'q', text: '?' }), isAdmin() ? it.name : null,
          h('span', { class: 'price', text: '구슬 ' + it.unlock.price + '개로 교환' }));
        if (isAdmin()) return h('div', { class: 'tile admin' },
          h('div', { class: 'th' }, h('img', { src: url(thumb), alt: '' })), h('span', { class: 'lock', text: '잠김' }),
          it.name, h('span', { class: 'hint', text: it.unlock.hint || '' }));
        return h('div', { class: cls },
          h('div', { class: 'th' }, h('img', { src: url(thumb), alt: '' })), h('span', { class: 'q', text: '?' }),
          '???', h('span', { class: 'hint', text: it.unlock.hint || '' }));
      }));
    }
  };

  // 해금 조건을 사람이 읽을 수 있는 말로
  const STAT_KO = { food: '포만감', love: '애착', clean: '청결', energy: '기력', mood: '기분', curse: '저주력' };
  function condText(c) {
    if (!c) return '';
    if (c.type === 'start') return '처음부터 있어요';
    if (c.type === 'stat') return STAT_KO[c.key] + (c.gte != null ? ' ' + c.gte + ' 이상이' : ' ' + c.lte + ' 이하가') + ' 되면';
    if (c.type === 'allStats') return '모든 상태가 ' + c.gte + ' 이상이 되면';
    return c.hint || '';
  }
  const isAdmin = () => !!(today && today.admin) && !!S.settings.adminView; // 관리자 보기는 관리자 모드에서만

  // ================= 도감 =================
  views.dex = {
    tab: 'doll',
    mount() {
      this.tabs = h('div', { class: 'tabs' });
      this.adminBtn = h('button', { class: 'tab admin-btn', type: 'button', hidden: !(today && today.admin), onclick: () => api.setSettings({ adminView: !isAdmin() }) });
      this.top = h('div', { class: 'progress muted' });
      this.cards = h('div', { class: 'cards' });
      content.replaceChildren(this.tabs, h('div', { class: 'row', style: 'margin-bottom:10px' }, this.top, h('span', { class: 'spacer' }), this.adminBtn), this.cards);
      this.update();
    },
    entries() {
      const t = this.tab;
      if (t === 'outfit') return D.items.items.map((it) => ({ name: it.name, desc: it.desc, how: it.unlock.type === 'buy' ? '구슬 ' + it.unlock.price + '개로 교환' : (it.unlock.type === 'start' ? '처음부터 있어요' : it.unlock.hint), date: S.items[it.id], thumb: h('img', { src: url(it.layers.length ? it.layers[0].src : FX_ICON[it.effect]), alt: '' }) }));
      if (t === 'emotion') return D.emotions.emotions.map((e) => ({ name: e.name, desc: e.desc, how: "원한일기에 '" + e.name + "'을(를) 바치면", date: S.dex['emotion.' + e.id], thumb: h('div', { class: 'orbv', style: 'background:radial-gradient(circle at 35% 35%,#fff 0 12%,' + e.color + ' 14% 60%,#1c1418 100%)' }) }));
      if (t === 'doll') return D.dex.doll.map((d) => ({ id: d.id, pickable: true, name: d.name, desc: d.desc, how: condText(d.cond), date: S.dex['doll.' + d.id], thumb: h('div', { class: 'stack' }, h('img', { src: url(D.character.base), alt: '' }), h('img', { src: url(D.character.faces[d.face] || D.character.faces.default), alt: '' })) }));
      if (t === 'set') return D.dex.set.map((s) => ({ name: s.name, desc: s.desc, how: s.items.map((id) => (D.items.items.find((i) => i.id === id) || {}).name).join(' + ') + ' 함께 입기', date: S.dex['set.' + s.id],
        thumb: h('div', { class: 'setthumbs' }, s.items.slice(0, 4).map((id) => { const it = D.items.items.find((i) => i.id === id); return h('img', { src: url(it.layers[0].src), alt: '' }); })) }));
      const list = D.dex[t] || [];
      return list.map((e) => ({ name: e.name, desc: e.desc, date: S.dex[t + '.' + e.id], thumb: h('img', { src: url(e.icon), alt: '' }), hidden: t === 'hidden' }));
    },
    update() {
      this.tabs.replaceChildren(...D.dex.tabs.map((t) => h('button', { class: 'tab', type: 'button', 'aria-selected': String(this.tab === t.id), onclick: () => { this.tab = t.id; this.update(); } }, t.name)));
      const list = this.entries();
      const found = list.filter((e) => e.date).length;
      this.top.textContent = found + ' / ' + list.length + ' 발견';
      const admin = isAdmin();
      this.adminBtn.textContent = admin ? '관리자 보기 켬' : '관리자 보기';
      this.adminBtn.setAttribute('aria-pressed', String(admin));
      this.cards.replaceChildren(...list.map((e) => {
        if (e.date) {
          // 해금한 인형은 바탕화면 평소 표정으로 고를 수 있어요
          const using = e.pickable && (S.settings.dollFace || 'basic') === e.id;
          const pickBtn = e.pickable ? h('button', { class: 'btn small face-pick' + (using ? ' on' : ''), type: 'button', 'aria-pressed': String(using), disabled: using,
            onclick: () => api.setSettings({ dollFace: e.id }) }, using ? '표정 사용 중' : '이 표정 쓰기') : null;
          return h('div', { class: 'card' + (using ? ' using' : '') }, h('div', { class: 'th' }, e.thumb), h('b', { text: e.name }), h('div', { class: 'date', text: fmtDate(e.date) + ' 발견' }), h('div', { class: 'desc', text: e.desc }), admin && e.how ? h('div', { class: 'how', text: '해금: ' + e.how }) : null, pickBtn);
        }
        // 관리자 보기: 잠긴 항목도 이름·설명·해금 조건을 보여 줘요
        if (admin) return h('div', { class: 'card admin' }, h('div', { class: 'th' }, e.thumb, h('span', { class: 'lock', text: '잠김' })), h('b', { text: e.name }), h('div', { class: 'desc', text: e.desc }), e.how ? h('div', { class: 'how', text: '해금: ' + e.how }) : null);
        return h('div', { class: 'card locked' }, h('div', { class: 'th' }, e.thumb), h('b', { text: '???' }), h('div', { class: 'desc', text: '아직 발견하지 못했어요' }));
      }));
    }
  };

  // ================= 작업 동반 모드 =================
  views.focus = {
    mount() {
      this.clock = h('div', { class: 'clock' }, h('div', { class: 'inner' }, this.label = h('div', { class: 'muted' }), this.time = h('div', { class: 'time' }), this.act = h('div', { class: 'small muted' })));
      this.controls = h('div');
      this.stats = h('div');
      content.replaceChildren(this.clock, this.controls, this.stats);
      this.update();
    },
    tick() {
      const f = focus;
      const ms = f.status === 'idle' ? 25 * 60000 : f.remainingMs;
      const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
      this.time.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
      const p = f.totalMs ? 100 - (ms / f.totalMs) * 100 : 0;
      this.clock.style.setProperty('--p', (f.status === 'idle' ? 0 : p) + '%');
      this.label.textContent = f.status === 'idle' ? '준비' : f.status === 'done' ? (f.kind === 'focus' ? '집중 완료!' : '휴식 끝') : (f.kind === 'focus' ? '집중 중' : '휴식 중') + (f.status === 'paused' ? ' · 일시 정지' : '');
      const a = D.animations.focusActivities.find((x) => x.id === f.activity);
      this.act.textContent = a && f.status !== 'done' ? '인형은 ' + a.name : '';
    },
    update() {
      this.tick();
      const f = focus;
      const start = (kind, min) => () => api.focusStart(kind, min);
      const custom = h('input', { type: 'number', min: '1', max: '180', value: '50', 'aria-label': '직접 설정 (분)' });
      if (f.status === 'running' || f.status === 'paused') {
        this.controls.replaceChildren(h('div', { class: 'presets' },
          f.status === 'running' ? h('button', { class: 'btn', type: 'button', onclick: () => api.focusPause() }, '일시 정지') : h('button', { class: 'btn primary', type: 'button', onclick: () => api.focusResume() }, '다시 시작'),
          h('button', { class: 'btn danger', type: 'button', onclick: () => api.focusStop() }, '타이머 종료')));
      } else {
        this.controls.replaceChildren(
          f.status === 'done' && f.kind === 'focus' ? h('button', { class: 'btn gold block', type: 'button', style: 'margin-bottom:6px', onclick: start('break', 5) }, '5분 휴식 시작') : null,
          h('div', { class: 'presets' },
            h('button', { class: 'btn primary', type: 'button', onclick: start('focus', 25) }, '25분 집중'),
            h('button', { class: 'btn', type: 'button', onclick: start('break', 5) }, '5분 휴식')),
          h('div', { class: 'custom' }, custom, h('span', { class: 'muted', style: 'align-self:center' }, '분'),
            h('button', { class: 'btn', type: 'button', style: 'flex:1', onclick: () => api.focusStart('focus', custom.value) }, '직접 설정해 집중')));
      }
      const todayStr = new Date().toDateString();
      const todayMin = S.focus.log.filter((l) => new Date(l.date).toDateString() === todayStr).reduce((a, l) => a + l.minutes, 0);
      this.stats.replaceChildren(
        h('h2', {}, '집중 기록'),
        h('div', { class: 'chips' }, h('span', { class: 'chip gold' }, '오늘 ' + todayMin + '분'), h('span', { class: 'chip' }, '전체 ' + S.focus.totalMin + '분'), h('span', { class: 'chip' }, '완료 ' + S.pet.counters.focusSessions + '회')),
        h('ul', { class: 'log', style: 'margin-top:8px' }, S.focus.log.slice(0, 8).map((l) => h('li', {}, h('span', { text: fmtDate(l.date) + ' ' + fmtTime(l.date) }), h('span', { class: 'muted', text: l.minutes + '분' + (l.partial ? ' (중간 종료)' : '') })))));
    }
  };

  // ================= 환경 설정 =================
  views.settings = {
    mount() {
      const s = S.settings;
      const set = (k, v) => api.setSettings({ [k]: v });
      const sw = (k, label, hint) => {
        const inp = h('input', { type: 'checkbox', 'aria-label': label });
        inp.checked = !!s[k];
        inp.addEventListener('change', () => set(k, inp.checked));
        this.inputs[k] = inp;
        return h('label', { class: 'field' }, h('span', {}, label, hint ? h('small', { text: hint }) : null), h('span', { class: 'switch' }, inp, h('i')));
      };
      const sel = (k, label, opts, hint) => {
        const el = h('select', { 'aria-label': label }, opts.map(([v, l]) => h('option', { value: v }, l)));
        el.value = String(s[k]);
        el.addEventListener('change', () => set(k, el.value));
        this.inputs[k] = el;
        return h('label', { class: 'field' }, h('span', {}, label, hint ? h('small', { text: hint }) : null), el);
      };
      this.inputs = {};
      const name = h('input', { type: 'text', maxlength: '20', 'aria-label': '인형 이름' });
      name.value = s.name;
      name.addEventListener('change', () => set('name', name.value));
      this.inputs.name = name;
      const range = h('input', { type: 'range', min: '80', max: '360', step: '10', 'aria-label': '크기' });
      range.value = s.size;
      const rangeVal = h('span', { class: 'muted small', text: s.size + 'px' });
      range.addEventListener('input', () => { rangeVal.textContent = range.value + 'px'; });
      range.addEventListener('change', () => set('size', Number(range.value)));
      this.range = range; this.rangeVal = rangeVal;
      const toast = h('div', { class: 'toast' });
      // 한 번 누르면 '정말요?', 3초 안에 한 번 더 누르면 지워요
      const resetBtn = (kind, label, hint) => {
        const b = h('button', { class: 'btn danger', type: 'button' }, '지우기');
        let armed = null;
        b.addEventListener('click', async () => {
          if (!armed) { b.textContent = '한 번 더 누르면 지워져요'; armed = setTimeout(() => { armed = null; b.textContent = '지우기'; }, 3000); return; }
          clearTimeout(armed); armed = null; b.disabled = true;
          const r = await api.resetData(kind);
          b.disabled = false; b.textContent = '지우기';
          toast.textContent = r && r.ok ? label + ' 완료!' : '다시 시도해 주세요.';
        });
        return h('div', { class: 'field' }, h('span', {}, label, h('small', { text: hint })), b);
      };
      content.replaceChildren(...[
        h('h2', {}, '인형'),
        h('label', { class: 'field' }, h('span', {}, '인형 이름'), name),
        MOBILE ? null : sel('size', '크기', [['100', '작게 100px'], ['160', '보통 160px'], ['240', '크게 240px'], ['320', '아주 크게 320px']]),
        MOBILE ? null : h('div', { class: 'field' }, h('span', {}, '크기 직접 조절', rangeVal), range),
        sel('artStyle', '그림 스타일', [['plush', '봉제 인형'], ['flat', '평면 스티커']], '바꾸면 창이 잠깐 새로 그려져요'),
        h('h2', {}, '움직임'),
        MOBILE ? null : sw('locked', '위치 고정', '끌어서 옮길 수 없고 제자리에 있어요'),
        sw('animation', '애니메이션'),
        ...(MOBILE ? [] : [h('h2', {}, '화면'),
        sw('alwaysOnTop', '항상 위에 표시'),
        sw('clickThrough', '클릭 통과 모드', '인형을 눌러도 뒤 프로그램이 눌려요. Ctrl+Alt+P 또는 트레이에서 해제'),
        sw('hideOnFullscreen', '전체 화면에선 덜 튀게', '항상 위 단계를 낮춰 전체 화면 창에 가려지게 해요. 완전히 숨기려면 Ctrl+Alt+H')]),
        h('h2', {}, '말과 소리'),
        sel('bubbleFreq', '말풍선 빈도', [['off', '끄기'], ['low', '가끔 (10~15분)'], ['normal', '보통 (4~7분)'], ['high', '자주 (1~3분)']]),
        sw('sound', '효과음'),
        h('h2', {}, '원한일기'),
        sw('diaryStoreBody', '일기 본문 저장', MOBILE ? '끄면 감정과 날짜만 기록돼요. 모든 기록은 이 휴대폰에만 있어요' : '끄면 감정과 날짜만 기록돼요. 모든 기록은 이 컴퓨터에만 있어요'),
        h('h2', {}, '기타'),
        today && today.admin ? sw('adminView', '관리자 보기', '도감과 옷장에서 잠긴 항목의 이름·설명·해금 조건을 보여 줘요') : null,
        MOBILE ? null : sw('autoLaunch', '컴퓨터 시작 시 자동 실행'),
        h('div', { class: 'field' }, h('span', {}, '작업 동반 모드'), h('button', { class: 'btn', type: 'button', onclick: () => api.openPopup('focus') }, '열기')),
        MOBILE ? null : h('div', { class: 'field' }, h('span', {}, '데이터', h('small', { text: '저장 파일(JSON)로 백업하거나 다른 컴퓨터에서 불러와요' })),
          h('div', { class: 'row' },
            h('button', { class: 'btn', type: 'button', onclick: async () => { const r = await api.exportData(); toast.textContent = r.ok ? '내보냈어요.' : ''; } }, '내보내기'),
            h('button', { class: 'btn', type: 'button', onclick: async () => { const r = await api.importData(); toast.textContent = r.ok ? '불러왔어요.' : (r.msg || ''); } }, '불러오기'))),
        ...(MOBILE ? (() => {
          // 휴대폰: 기록이 브라우저 안에만 있어서, 백업 파일을 받아 두는 게 안전해요
          const lastTxt = () => { const t = api.lastBackup && api.lastBackup(); if (!t) return '아직 백업한 적이 없어요'; const d = new Date(t); return '마지막 백업: ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; };
          const last = h('small', { text: lastTxt() });
          return [h('h2', {}, '백업'),
            h('p', { class: 'small muted', style: 'margin:0 0 6px' }, '키운 기록은 이 휴대폰의 브라우저 안에만 있어요. 브라우저 기록을 지우거나 기기를 바꾸면 사라질 수 있으니, 가끔 백업 파일을 받아 두세요.'),
            h('div', { class: 'field' }, h('span', {}, '백업 파일', last),
              h('div', { class: 'row' },
                h('button', { class: 'btn primary', type: 'button', onclick: async () => {
                  const r = await api.exportData();
                  toast.textContent = r.ok ? (r.how === 'share' ? '백업 파일을 보냈어요. 파일 앱이나 나에게 보내기 등에 보관해 두세요.' : r.how === 'download' ? '백업 파일을 내려받았어요. (' + r.name + ')' : '백업 글을 보관해 두세요.') : (r.msg || '');
                  last.textContent = lastTxt();
                } }, '백업 받기'),
                h('button', { class: 'btn', type: 'button', onclick: async () => { const r = await api.importData(); toast.textContent = r.ok ? '백업을 불러왔어요.' : (r.msg || ''); } }, '불러오기')))];
        })() : []),
        toast,
        h('h2', {}, '초기화'),
        h('p', { class: 'small muted', style: 'margin:0 0 6px' }, (MOBILE ? '지운 것은 되돌릴 수 없어요. 필요하면 먼저 위의 백업 받기로 백업해 두세요. 버튼을 한 번 더 눌러야 지워져요.' : '지운 것은 되돌릴 수 없어요. 필요하면 먼저 위의 내보내기로 백업해 두세요. 버튼을 한 번 더 눌러야 지워져요.')),
        resetBtn('outfit', '입은 옷 모두 벗기기', '옷과 해금 기록은 그대로예요'),
        resetBtn('unlock', '해금·도감 처음으로', '받은 옷, 도감, 구슬, 해금에 쓰인 기록을 처음 상태로'),
        resetBtn('diary', '원한일기 모두 지우기', '바친 원한 기록과 월말 정산이 비워져요'),
        resetBtn('all', '인형을 처음부터 다시 키우기', '상태·옷·도감·일기·사진을 모두 지워요 (설정은 그대로)'),
        ...(MOBILE ? [] : [h('h2', {}, '단축키'),
        h('div', { class: 'keys' },
          h('div', {}, h('kbd', {}, 'Ctrl+Alt+P'), ' 클릭 통과 모드 켜기/끄기'),
          h('div', {}, h('kbd', {}, 'Ctrl+Alt+H'), ' 인형 숨기기/보이기'),
          h('div', {}, h('kbd', {}, 'Ctrl+Alt+D'), ' 원한일기 바로 열기')),
        h('div', { style: 'margin-top:16px' }, h('button', { class: 'btn danger block', type: 'button', onclick: () => api.quit() }, '프로그램 종료'))])
      ].filter(Boolean));
    },
    update() {
      const s = S.settings;
      for (const k in this.inputs) {
        const el = this.inputs[k];
        if (document.activeElement === el) continue;
        if (el.type === 'checkbox') el.checked = !!s[k]; else el.value = String(s[k]);
      }
      if (document.activeElement !== this.range) { this.range.value = s.size; this.rangeVal.textContent = s.size + 'px'; }
    }
  };

  // 작은 효과음 (설정에서 켰을 때만)
  let audio = null;
  function sound(kind) {
    if (!S.settings.sound) return;
    try {
      audio = audio || new AudioContext();
      const notes = { squish: [300 + Math.random() * 120], bonk: [140, 90], chime: [880, 1175, 1568] }[kind] || [500];
      notes.forEach((f, i) => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = kind === 'bonk' ? 'square' : 'sine'; o.frequency.value = f;
        const t0 = audio.currentTime + i * 0.08;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
        o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + 0.22);
      });
    } catch (_) {}
  }
  // 말랑한 소리: 걸러 낸 잡음 + 낮게 미끄러지는 음으로 '뽀직/뾰옹' 느낌을 만들어요
  let sq = null;
  function squishSound(kind, amount = 1) {
    try {
      sq = sq || new AudioContext();
      const t0 = sq.currentTime;
      const out = sq.createGain(); out.gain.value = 0.9; out.connect(sq.destination);
      if (kind === 'press' || kind === 'stretch') {
        const len = kind === 'press' ? 0.22 : 0.12;
        const buf = sq.createBuffer(1, Math.floor(sq.sampleRate * len), sq.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
        const src = sq.createBufferSource(); src.buffer = buf;
        const bp = sq.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 6;
        const f0 = kind === 'press' ? 900 + Math.random() * 300 : 500 + amount * 400;
        bp.frequency.setValueAtTime(f0, t0); bp.frequency.exponentialRampToValueAtTime(f0 * 0.35, t0 + len);
        const g = sq.createGain(); g.gain.setValueAtTime(kind === 'press' ? 0.5 : 0.18, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
        src.connect(bp).connect(g).connect(out); src.start(t0);
        if (kind === 'press') {
          const o = sq.createOscillator(), og = sq.createGain(); o.type = 'sine';
          o.frequency.setValueAtTime(220, t0); o.frequency.exponentialRampToValueAtTime(90, t0 + 0.2);
          og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
          o.connect(og).connect(out); o.start(t0); o.stop(t0 + 0.26);
        }
      } else if (kind === 'release') {
        // 놓을 때: 통통 튀는 '뾰옹'
        const o = sq.createOscillator(), og = sq.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(160, t0); o.frequency.exponentialRampToValueAtTime(420 + Math.random() * 80, t0 + 0.09); o.frequency.exponentialRampToValueAtTime(260, t0 + 0.28);
        const lfo = sq.createOscillator(), lg = sq.createGain(); lfo.frequency.value = 18; lg.gain.value = 25; lfo.connect(lg).connect(o.frequency);
        og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.25, t0 + 0.015); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
        o.connect(og).connect(out); o.start(t0); lfo.start(t0); o.stop(t0 + 0.34); lfo.stop(t0 + 0.34);
      }
    } catch (_) {}
  }
  // 못 박는 소리: 쇠끼리 부딪치는 '깡' + 나무에 박히는 '둥' + 짧은 잡음
  let hm = null;
  // 포춘쿠키가 바삭! 부서지는 소리: 짧은 잡음 조각들이 우수수 (+ 손끝 흔들 때 달그락)
  function crunchSound(kind) {
    try {
      hm = hm || new AudioContext();
      const t0 = hm.currentTime;
      const out = hm.createGain(); out.gain.value = 0.9; out.connect(hm.destination);
      const burst = (at, len, freq, q, vol) => {
        const buf = hm.createBuffer(1, Math.max(1, Math.floor(hm.sampleRate * len)), hm.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.2);
        const src = hm.createBufferSource(); src.buffer = buf;
        const bp = hm.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
        const g = hm.createGain(); g.gain.value = vol;
        src.connect(bp).connect(g).connect(out); src.start(t0 + at);
      };
      if (kind === 'shake') { for (let i = 0; i < 2; i++) burst(i * 0.07, 0.03, 2200 + Math.random() * 800, 3, 0.25); return; }
      // 첫 '빠각' + 잘게 부서지는 '바삭바삭'
      burst(0, 0.06, 1500, 0.8, 1.2);
      burst(0.005, 0.09, 600, 1.2, 0.7);
      for (let i = 0; i < 14; i++) burst(0.03 + i * 0.022 + Math.random() * 0.02, 0.012 + Math.random() * 0.025, 1800 + Math.random() * 3500, 2 + Math.random() * 3, 0.55 - i * 0.025);
      // 부스러기가 떨어지는 작은 소리
      for (let i = 0; i < 6; i++) burst(0.4 + i * 0.06 + Math.random() * 0.05, 0.01, 4000 + Math.random() * 2500, 4, 0.18);
    } catch (_) { /* 소리를 못 내도 괜찮아요 */ }
  }
  function hammerSound(final) {
    try {
      hm = hm || new AudioContext();
      const t0 = hm.currentTime;
      const out = hm.createGain(); out.gain.value = final ? 1 : 0.85; out.connect(hm.destination);
      // 쇳소리 (서로 어긋난 높은 음들이 빨리 사라짐)
      for (const [f, g, d] of [[2093, 0.16, 0.35], [3380, 0.1, 0.25], [5210, 0.06, 0.16], [1290, 0.08, 0.3]]) {
        const o = hm.createOscillator(), gg = hm.createGain(); o.type = 'sine'; o.frequency.value = f * (0.98 + Math.random() * 0.04);
        gg.gain.setValueAtTime(g, t0); gg.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        o.connect(gg).connect(out); o.start(t0); o.stop(t0 + d + 0.02);
      }
      // 부딪치는 순간의 짧은 잡음
      const len = 0.05, buf = hm.createBuffer(1, Math.floor(hm.sampleRate * len), hm.sampleRate), dd = buf.getChannelData(0);
      for (let i = 0; i < dd.length; i++) dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / dd.length, 3);
      const ns = hm.createBufferSource(); ns.buffer = buf;
      const hp = hm.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
      const ng = hm.createGain(); ng.gain.value = 0.7;
      ns.connect(hp).connect(ng).connect(out); ns.start(t0);
      // 나무에 울리는 낮은 '둥'
      const w = hm.createOscillator(), wg = hm.createGain(); w.type = 'sine';
      w.frequency.setValueAtTime(final ? 140 : 180, t0); w.frequency.exponentialRampToValueAtTime(final ? 45 : 70, t0 + 0.16);
      wg.gain.setValueAtTime(final ? 0.7 : 0.45, t0); wg.gain.exponentialRampToValueAtTime(0.0001, t0 + (final ? 0.35 : 0.18));
      w.connect(wg).connect(out); w.start(t0); w.stop(t0 + 0.4);
      const wn = hm.createBufferSource(); wn.buffer = buf;
      const bp = hm.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 2;
      const wng = hm.createGain(); wng.gain.value = 0.5;
      wn.connect(bp).connect(wng).connect(out); wn.start(t0);
    } catch (_) {}
  }
  function pop(layer, src, x, y, cls) {
    const el = h('img', { class: 'pop ' + (cls || ''), src: url(src), alt: '' });
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.style.setProperty('--dx', (Math.random() * 80 - 40) + 'px');
    el.addEventListener('animationend', () => el.remove());
    layer.appendChild(el);
  }

  // ================= 말랑 주무르기 (스퀴시) =================
  // 누른 자리가 찰흙처럼 꾸욱 들어갔다가 천천히 원래대로 돌아와요 (격자 변형)
  function loadImg(src) { return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
  async function dollCanvas(scale, face, ids) {
    const ch = D.character;
    const pad = 0.25; // 머리 장식·소품이 넘칠 자리
    const W = Math.round(ch.width * scale * (1 + pad * 2)), H = Math.round(ch.height * scale * (1 + pad));
    const ox = ch.width * scale * pad, oy = ch.height * scale * pad;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const layers = [{ src: ch.base, x: 0, y: 0, w: ch.width, z: 20 }, { src: ch.faces[face] || ch.faces.default, x: 0, y: 0, w: ch.width, z: 40 }];
    for (const id of ids) { const it = D.items.items.find((i) => i.id === id); if (it) layers.push(...it.layers); }
    layers.sort((a, b) => (a.z || 50) - (b.z || 50));
    const imgs = await Promise.all(layers.map((l) => loadImg(url(l.src))));
    layers.forEach((l, i) => {
      const im = imgs[i]; if (!im) return;
      const w = l.w * scale, hh = im.naturalHeight * (l.w / im.naturalWidth) * scale;
      g.save();
      if ((l.z || 50) > 40 && S.settings.artStyle !== 'flat') { g.shadowColor = 'rgba(70,40,70,.3)'; g.shadowOffsetX = 1.5; g.shadowOffsetY = 3; g.shadowBlur = 3; }
      g.translate(ox + l.x * scale + w / 2, oy + l.y * scale + hh / 2);
      if (l.rot) g.rotate(l.rot * Math.PI / 180);
      g.drawImage(im, -w / 2, -hh / 2, w, hh); g.restore();
    });
    return { cv, ox, oy };
  }

  // 잡은 자리가 마우스를 따라 쭈욱 늘어나고, 놓으면 말랑하게 출렁이며 돌아와요 (격자 변형)
  views.squishy = {
    async mount() {
      this.gaugeFill = h('div', { class: 'fill', style: 'width:0%;background:linear-gradient(90deg,#ef6c9c,#f2cd5c)' });
      this.count = h('span', { class: 'muted small' });
      this.canvas = h('canvas', { class: 'clay', 'aria-hidden': 'true' });
      this.fx = h('div', { class: 'fxl', 'aria-hidden': 'true' });
      this.stage = h('div', { class: 'squish-stage', role: 'img', 'aria-label': '잡아당기면 쭈욱 늘어나는 저주인형' }, this.canvas, this.fx);
      this.soundOn = true;
      const sndBtn = h('button', { class: 'tab', type: 'button', 'aria-pressed': 'true', onclick: () => { this.soundOn = !this.soundOn; sndBtn.textContent = this.soundOn ? '소리 켬' : '소리 끔'; sndBtn.setAttribute('aria-pressed', String(this.soundOn)); } }, '소리 켬');
      content.replaceChildren(
        h('div', { class: 'row' }, h('b', {}, '잡고 쭈욱 늘려 보세요'), h('span', { class: 'spacer' }), sndBtn),
        h('div', { class: 'row', style: 'margin-top:4px' }, this.count),
        h('div', { class: 'track', style: 'margin:8px 0 10px' }, this.gaugeFill),
        this.stage,
        this.msg = h('div', { class: 'toast', style: 'text-align:center' }));
      this.stress = 0; this.grab = null;
      const ids = Object.values(S.equipped).filter((id) => S.items[id]);
      const sc = 0.62;
      this.faces = {};
      for (const f of ['default', 'angry', 'tired', 'happy', 'surprised']) this.faces[f] = await dollCanvas(sc, f, ids);
      this.face = 'default';
      const src = this.faces.default.cv;
      this.canvas.width = src.width; this.canvas.height = src.height;
      this.ctx = this.canvas.getContext('2d');
      this.CELL = 12;
      this.bind();
      const tick = (now) => { this.step(now); this.draw(); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      this.paint();
    },
    setFace(f) { this.face = f; },
    bind() {
      const st = this.stage, cv = this.canvas;
      const toLocal = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
      let holdingId = null, lastSnd = 0;
      st.addEventListener('pointerdown', (e) => {
        st.setPointerCapture(e.pointerId); holdingId = e.pointerId;
        const p = toLocal(e);
        // 이미 출렁이는 중이면 지금 모양에서 이어서 잡아요
        const g = this.grab;
        this.grab = { ox: p.x, oy: p.y, tx: 0, ty: 0, dx: g ? 0 : 0, dy: 0, vx: 0, vy: 0, holding: true, px: p.x, py: p.y };
        this.setFace('surprised');
        if (this.soundOn) squishSound('press');
      });
      st.addEventListener('pointermove', (e) => {
        const g = this.grab;
        if (!g || !g.holding || e.pointerId !== holdingId) return;
        const p = toLocal(e);
        let tx = p.x - g.ox, ty = p.y - g.oy;
        // 멀리 당길수록 점점 덜 늘어나요 (말랑한 저항감)
        const L = cv.width * 0.42, m = Math.hypot(tx, ty);
        if (m > 0) { const f = L * Math.tanh(m / L) / m; tx *= f; ty *= f; }
        g.tx = tx; g.ty = ty;
        const amt = Math.min(1, Math.hypot(tx, ty) / L);
        if (amt > 0.25) this.setFace(amt > 0.6 ? 'angry' : 'tired');
        if (this.soundOn && performance.now() - lastSnd > 110 && Math.hypot(p.x - g.px, p.y - g.py) > 4) { lastSnd = performance.now(); squishSound('stretch', amt); }
        g.px = p.x; g.py = p.y;
      });
      const release = (e) => {
        const g = this.grab;
        if (!g || !g.holding || (e && e.pointerId !== holdingId)) return;
        g.holding = false; holdingId = null;
        const pulled = Math.hypot(g.dx, g.dy);
        if (this.soundOn) squishSound('release');
        this.setFace('happy');
        clearTimeout(this.faceT); this.faceT = setTimeout(() => this.setFace('default'), 1400);
        if (pulled > 6) {
          this.stress = Math.min(100, this.stress + 2 + Math.min(4, pulled / 20));
          for (let i = 0; i < 2; i++) pop(this.fx, 'effects/heart.svg', st.clientWidth / 2 + (Math.random() * 120 - 60), st.clientHeight * 0.35);
          api.action('squish');
        }
        if (this.stress >= 100 && !this.done) {
          this.done = true; sound('chime');
          this.msg.textContent = '스트레스가 쭈욱 늘어나서 날아갔어요!';
          for (let i = 0; i < 10; i++) setTimeout(() => pop(this.fx, i % 2 ? 'effects/star.svg' : 'effects/heart.svg', 40 + Math.random() * (st.clientWidth - 80), st.clientHeight * 0.5), i * 80);
          setTimeout(() => { this.stress = 0; this.done = false; this.msg.textContent = ''; }, 3500);
        }
        this.paint();
      };
      st.addEventListener('pointerup', release);
      st.addEventListener('pointercancel', release);
    },
    step(now) {
      const dt = Math.min(0.04, (now - (this.last || now)) / 1000); this.last = now;
      const g = this.grab; if (!g) return;
      if (g.holding) {
        // 손을 부드럽게 따라와요
        const k = Math.min(1, dt * 12);
        g.dx += (g.tx - g.dx) * k; g.dy += (g.ty - g.dy) * k; g.vx = 0; g.vy = 0;
      } else {
        // 놓으면 스프링처럼 말랑하게 출렁이며 제자리로
        const K = 110, C = 8.5;
        g.vx += (-K * g.dx - C * g.vx) * dt; g.vy += (-K * g.dy - C * g.vy) * dt;
        g.dx += g.vx * dt; g.dy += g.vy * dt;
        if (Math.hypot(g.dx, g.dy) < 0.25 && Math.hypot(g.vx, g.vy) < 2) this.grab = null;
      }
    },
    // 잡은 자리 둘레가 함께 끌려가요 (멀어질수록 덜 끌려감)
    weight(x, y) {
      const g = this.grab, R = this.canvas.width * 0.3;
      return Math.exp(-((x - g.ox) * (x - g.ox) + (y - g.oy) * (y - g.oy)) / (R * R));
    },
    warp(x, y) { const w = this.weight(x, y); return [x + this.grab.dx * w, y + this.grab.dy * w]; },
    draw() {
      if (!this.ctx) return;
      let g = this.ctx; const src = this.faces[this.face].cv, W = src.width, H = src.height, C = this.CELL;
      g.clearRect(0, 0, W, H);
      const gr = this.grab;
      if (!gr || Math.hypot(gr.dx, gr.dy) < 0.3) { g.drawImage(src, 0, 0); return; }
      const R = W * 0.3, reach = R * 2.6;
      // 변형된 그림은 따로 그린 뒤 여러 번 겹쳐 얹어서 조각 사이 이음새가 비치지 않게 해요
      if (!this.buf || this.buf.width !== W) { this.buf = document.createElement('canvas'); this.buf.width = W; this.buf.height = H; this.bctx = this.buf.getContext('2d'); }
      const main = g; g = this.bctx; g.clearRect(0, 0, W, H);
      for (let y0 = 0; y0 < H; y0 += C) {
        for (let x0 = 0; x0 < W; x0 += C) {
          const cx = x0 + C / 2, cy = y0 + C / 2;
          if (Math.hypot(cx - gr.ox, cy - gr.oy) > reach) { g.drawImage(src, x0, y0, C, C, x0, y0, C, C); continue; }
          const x1 = x0 + C, y1 = y0 + C;
          const p00 = this.warp(x0, y0), p10 = this.warp(x1, y0), p01 = this.warp(x0, y1), p11 = this.warp(x1, y1);
          this.tri(g, src, [x0, y0, x1, y0, x0, y1], [...p00, ...p10, ...p01]);
          this.tri(g, src, [x1, y0, x1, y1, x0, y1], [...p10, ...p11, ...p01]);
        }
      }
      for (let i = 0; i < 3; i++) main.drawImage(this.buf, 0, 0);
    },
    // 삼각형 하나를 원본에서 떼어 변형된 자리에 그리기
    tri(g, img, s, d) {
      const [sx0, sy0, sx1, sy1, sx2, sy2] = s, [dx0, dy0, dx1, dy1, dx2, dy2] = d;
      g.save();
      const mx = (dx0 + dx1 + dx2) / 3, my = (dy0 + dy1 + dy2) / 3, e = 1.8;
      const grow = (x, y) => { const vx = x - mx, vy = y - my, l = Math.hypot(vx, vy) || 1; return [x + vx / l * e, y + vy / l * e]; };
      const a = grow(dx0, dy0), b = grow(dx1, dy1), c = grow(dx2, dy2);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.closePath(); g.clip();
      const den = sx0 * (sy1 - sy2) + sx1 * (sy2 - sy0) + sx2 * (sy0 - sy1);
      if (!den) { g.restore(); return; }
      const m11 = (dx0 * (sy1 - sy2) + dx1 * (sy2 - sy0) + dx2 * (sy0 - sy1)) / den;
      const m12 = (dy0 * (sy1 - sy2) + dy1 * (sy2 - sy0) + dy2 * (sy0 - sy1)) / den;
      const m21 = (dx0 * (sx2 - sx1) + dx1 * (sx0 - sx2) + dx2 * (sx1 - sx0)) / den;
      const m22 = (dy0 * (sx2 - sx1) + dy1 * (sx0 - sx2) + dy2 * (sx1 - sx0)) / den;
      const tx = (dx0 * (sx1 * sy2 - sx2 * sy1) + dx1 * (sx2 * sy0 - sx0 * sy2) + dx2 * (sx0 * sy1 - sx1 * sy0)) / den;
      const ty = (dy0 * (sx1 * sy2 - sx2 * sy1) + dy1 * (sx2 * sy0 - sx0 * sy2) + dy2 * (sx0 * sy1 - sx1 * sy0)) / den;
      g.transform(m11, m12, m21, m22, tx, ty);
      g.drawImage(img, 0, 0);
      g.restore();
    },
    paint() {
      this.gaugeFill.style.width = this.stress + '%';
      this.count.textContent = '지금까지 ' + (S.pet.counters.squishes || 0) + '번 주물렀어요';
    },
    update() { if (this.gaugeFill) this.paint(); }
  };

  // ================= 부적 못 박기 =================
  views.nailtree = {
    mount() { this.write(); },
    update() {},
    write(prev) {
      const name = h('input', { type: 'text', maxlength: '20', placeholder: '누구?', 'aria-label': '부적에 쓸 이름' });
      const why = h('textarea', { maxlength: '80', placeholder: '왜? (예: 회의를 또 잡아서)', 'aria-label': '부적에 쓸 이유' });
      if (prev) { name.value = prev.name; why.value = prev.why; }
      const pName = h('div', { class: 'tname' }); const pWhy = h('div', { class: 'twhy' });
      const sync = () => { pName.textContent = name.value || '이름'; pWhy.textContent = why.value || '이유'; go.disabled = !name.value.trim(); };
      const go = h('button', { class: 'btn primary block', type: 'button', onclick: () => this.nail({ name: name.value.trim(), why: why.value.trim() }) }, '나무에 붙이기');
      name.addEventListener('input', sync); why.addEventListener('input', sync);
      content.replaceChildren(
        h('div', { class: 'nail-write' },
          h('div', { class: 'tslip', 'aria-hidden': 'true' }, h('img', { class: 'tbow', src: url('effects/bow.svg'), alt: '' }), h('span', { class: 'br1', text: '「' }), pName, pWhy, h('span', { class: 'br2', text: '」' })),
          h('div', { class: 'nail-form' },
            h('label', { class: 'lbl' }, '이름', name),
            h('label', { class: 'lbl' }, '이유', why),
            h('div', { class: 'note-dark' }, '부적에 적은 글은 저장하지 않아요. 박고 나면 사라져요.'),
            go)));
      sync();
      setTimeout(() => name.focus(), 50);
    },
    nail(t) {
      const HITS = 10;
      let hits = 0;
      const pName = h('div', { class: 'tname', text: t.name }); const pWhy = h('div', { class: 'twhy', text: t.why });
      const slip = h('div', { class: 'tslip on-tree' }, h('span', { class: 'br1', text: '「' }), pName, pWhy, h('span', { class: 'br2', text: '」' }));
      const nailEl = h('img', { class: 'nail-in', src: url('items/nail.png'), alt: '' });
      const hammer = h('img', { class: 'hammer-cur', src: url('items/hammer.png'), alt: '' });
      const fx = h('div', { class: 'fxl', 'aria-hidden': 'true' });
      const label = h('div', { class: 'hitlabel' }, '못을 ' + HITS + '번 내려치세요');
      if (this.soundOn === undefined) this.soundOn = true;
      const sndBtn = h('button', { class: 'tab', type: 'button', 'aria-pressed': String(this.soundOn), onclick: () => { this.soundOn = !this.soundOn; sndBtn.textContent = this.soundOn ? '소리 켬' : '소리 끔'; sndBtn.setAttribute('aria-pressed', String(this.soundOn)); } }, this.soundOn ? '소리 켬' : '소리 끔');
      const scene = h('button', { class: 'tree-scene', type: 'button', 'aria-label': '망치로 못 박기' },
        h('img', { class: 'tree-bg', src: url('props/nail_tree_bg.png'), alt: '' }), slip, nailEl, hammer, fx);
      const after = h('div', { class: 'after' });
      content.replaceChildren(h('div', { class: 'row' }, h('span', { class: 'spacer' }), label, h('span', { class: 'spacer' }), sndBtn), scene, after);
      const setDepth = () => { nailEl.style.setProperty('--d', String(hits / HITS)); };
      setDepth();
      scene.addEventListener('pointermove', (e) => {
        const r = scene.getBoundingClientRect();
        hammer.style.left = (e.clientX - r.left - 10) + 'px'; hammer.style.top = (e.clientY - r.top - 50) + 'px';
      });
      scene.addEventListener('click', () => {
        if (hits >= HITS) return;
        hits++;
        const nr = nailEl.getBoundingClientRect(), r = scene.getBoundingClientRect();
        hammer.style.left = (nr.left - r.left - 46) + 'px'; hammer.style.top = (nr.top - r.top - 40) + 'px';
        hammer.classList.remove('swing'); void hammer.offsetWidth; hammer.classList.add('swing');
        scene.classList.remove('shake'); void scene.offsetWidth; scene.classList.add('shake');
        if (this.soundOn) hammerSound(hits === HITS);
        setDepth();
        const bx = nr.left - r.left + 10, by = nr.top - r.top + 10;
        for (let i = 0; i < 4; i++) pop(fx, 'effects/star.svg', bx, by, 'spark');
        const bang = h('div', { class: 'bang', text: hits < HITS ? '쾅!' : '쾅!!!' }); bang.style.left = (bx + 20) + 'px'; bang.style.top = (by - 40) + 'px';
        bang.addEventListener('animationend', () => bang.remove()); fx.appendChild(bang);
        label.textContent = hits < HITS ? '좋아요! ' + (HITS - hits) + '번 남았어요' : '봉인 완료!';
        if (hits === HITS) {
          slip.classList.add('sealed'); sound('chime');
          api.action('nailDone');
          setTimeout(() => {
            after.replaceChildren(
              h('p', { style: 'text-align:center;margin:10px 0' }, '원한이 나무에 꽁꽁 박혔어요. 이제 잊어버려요.'),
              h('div', { class: 'presets' },
                h('button', { class: 'btn primary', type: 'button', onclick: () => this.write() }, '새 부적 쓰기'),
                h('button', { class: 'btn', type: 'button', onclick: () => api.closeSelf() }, '닫기')));
          }, 700);
        }
      });
    }
  };

  // ================= 둥글게 저주 의식 =================
  // 의식용 노래: 직접 만든 곡을 Web Audio로 실시간 합성해요 (낮은 드론 + 북 + 방울 + 읊조리는 목소리)
  class RitualMusic {
    constructor() { this.ctx = null; this.on = true; this.vol = 0.7; }
    level() { return this.on ? 0.8 * this.vol : 0; }
    start(bpm, bars, onBar) {
      this.stop();
      const ctx = this.ctx = new AudioContext();
      const master = ctx.createGain(); master.gain.value = this.level();
      const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination);
      this.master = master;
      const t0 = ctx.currentTime + 0.15, beat = 60 / bpm, step = beat / 4;
      this.t0 = t0; this.barLen = beat * 4; this.bars = bars;
      // 드론 (라 + 미)
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 3;
      const dg = ctx.createGain(); dg.gain.setValueAtTime(0.0001, t0); dg.gain.exponentialRampToValueAtTime(0.09, t0 + 2);
      lp.connect(dg).connect(master);
      const lfo = ctx.createOscillator(), lfg = ctx.createGain(); lfo.frequency.value = 0.15; lfg.gain.value = 220; lfo.connect(lfg).connect(lp.frequency); lfo.start(t0);
      this.nodes = [lfo];
      for (const f of [55, 110, 164.8]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = Math.random() * 8 - 4; o.connect(lp); o.start(t0); this.nodes.push(o); }
      const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
      const drum = (time, big) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.setValueAtTime(big ? 130 : 180, time); o.frequency.exponentialRampToValueAtTime(big ? 48 : 70, time + 0.3);
        g.gain.setValueAtTime(big ? 0.9 : 0.45, time); g.gain.exponentialRampToValueAtTime(0.0001, time + (big ? 0.5 : 0.25));
        o.connect(g).connect(master); o.start(time); o.stop(time + 0.55);
      };
      const bell = (time, f = 1318) => {
        for (const [mul, gv] of [[1, 0.09], [2.76, 0.04], [5.4, 0.02]]) {
          const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * mul;
          g.gain.setValueAtTime(gv, time); g.gain.exponentialRampToValueAtTime(0.0001, time + 1.8);
          o.connect(g).connect(master); o.start(time); o.stop(time + 1.9);
        }
      };
      const voice = (time, midi, dur, gain = 0.07) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(midi);
        const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 5.2; vg.gain.setValueAtTime(0, time); vg.gain.linearRampToValueAtTime(mtof(midi) * 0.012, time + dur * 0.6); vib.connect(vg).connect(o.frequency);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, time); g.gain.exponentialRampToValueAtTime(gain, time + 0.05); g.gain.setValueAtTime(gain, time + dur * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
        for (const [f, q] of [[780, 6], [1150, 7], [2500, 9]]) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; o.connect(b).connect(g); }
        g.connect(master); o.start(time); vib.start(time); o.stop(time + dur + 0.05); vib.stop(time + dur + 0.05);
      };
      const PHRASE = [
        [57, 57, 60, 57, 58, 57, 55, 57],
        [57, 57, 60, 62, 64, 62, 60, 58],
        [57, 57, 60, 57, 58, 57, 55, 53],
        [52, null, 52, null, 57, null, 57, null]
      ];
      for (let bar = 0; bar < bars; bar++) {
        const bt = t0 + bar * this.barLen;
        const curse = bar % 4 === 3;
        const last = bar === bars - 1;
        bell(bt, curse ? 1568 : 1318);
        if (curse) bell(bt + beat * 2, 1760);
        for (let s = 0; s < 16; s++) {
          const time = bt + s * step;
          if (curse) { if (s % 2 === 0) drum(time, s % 8 === 0); }
          else { if (s === 0 || s === 8) drum(time, true); if (s === 6 || s === 14) drum(time, false); }
        }
        PHRASE[bar % 4].forEach((m, i) => { if (m != null) { voice(bt + i * beat / 2, m, beat / 2 * (curse ? 1.6 : 1.05), curse ? 0.09 : 0.065); voice(bt + i * beat / 2, m - 12, beat / 2 * 1.05, 0.04); } });
        if (last) { bell(bt + beat * 3, 1318); bell(bt + beat * 3.5, 1975); }
      }
      const end = t0 + bars * this.barLen;
      dg.gain.setValueAtTime(0.09, end - 0.5); dg.gain.exponentialRampToValueAtTime(0.0001, end + 1.2);
      // 마디마다 화면에 알려 줘요
      this.timers = [];
      for (let bar = 0; bar <= bars; bar++) this.timers.push(setTimeout(() => onBar(bar), (t0 - ctx.currentTime + bar * this.barLen) * 1000));
    }
    // 눈이 빛나는 순간의 서늘한 화음
    sting(final) {
      const ctx = this.ctx; if (!ctx) return;
      const t = ctx.currentTime;
      for (const [f, ty] of [[220, 'sawtooth'], [233.1, 'sawtooth'], [329.6, 'sine'], [880, 'sine'], [932.3, 'sine']]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
        o.type = ty; o.frequency.setValueAtTime(f * (final ? 1 : 1), t); o.frequency.linearRampToValueAtTime(f * 0.985, t + 1.4);
        lp.type = 'lowpass'; lp.frequency.value = 2400;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(final ? 0.09 : 0.06, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + (final ? 2 : 1.3));
        o.connect(lp).connect(g).connect(this.master); o.start(t); o.stop(t + 2.1);
      }
    }
    setOn(v) { this.on = v; if (this.master) this.master.gain.value = this.level(); }
    creep(seconds) {
      const lv = this.level(); if (!lv) return;
      const ctx = new AudioContext(); this.burnCtx = ctx;
      const out = ctx.createGain(); out.gain.value = lv; out.connect(ctx.destination);
      const t0 = ctx.currentTime;
      for (const f of [110, 116.5, 174.6]) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 1); g.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
        o.connect(g).connect(out); o.start(t0); o.stop(t0 + seconds + 0.1);
      }
      for (let k = 0; k < 10; k++) {
        const tt = t0 + 0.8 + k * 0.42 + Math.random() * 0.1;
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(900 + Math.random() * 300, tt); o.frequency.exponentialRampToValueAtTime(320, tt + 0.08);
        g.gain.setValueAtTime(0.18, tt); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.12);
        o.connect(g).connect(out); o.start(tt); o.stop(tt + 0.14);
      }
      setTimeout(() => ctx.close().catch(() => {}), seconds * 1000 + 400);
    }
    laugh() {
      const lv = this.level(); if (!lv) return;
      const ctx = new AudioContext(); this.burnCtx = ctx;
      const out = ctx.createGain(); out.gain.value = lv; out.connect(ctx.destination);
      const t0 = ctx.currentTime;
      // 낮게 깔리는 우웅
      const d = ctx.createOscillator(), dg = ctx.createGain(); d.type = 'sawtooth'; d.frequency.value = 41;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
      dg.gain.setValueAtTime(0.0001, t0); dg.gain.exponentialRampToValueAtTime(0.4, t0 + 1.2); dg.gain.exponentialRampToValueAtTime(0.0001, t0 + 5);
      d.connect(lp).connect(dg).connect(out); d.start(t0); d.stop(t0 + 5.1);
      // 흐흐흐흐 웃음 (모음 필터를 거친 낮은 목소리)
      for (let k = 0; k < 5; k++) {
        const tt = t0 + 0.9 + k * 0.32, f = 95 - k * 5;
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 1.15, tt); o.frequency.exponentialRampToValueAtTime(f, tt + 0.22);
        for (const [bf, q] of [[600, 5], [1000, 6]]) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = bf; b.Q.value = q; o.connect(b).connect(g); }
        g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.5, tt + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.26);
        g.connect(out); o.start(tt); o.stop(tt + 0.3);
      }
      setTimeout(() => ctx.close().catch(() => {}), 5400);
    }
    setVolume(v) { this.vol = Math.max(0, Math.min(1, v)); if (this.master) this.master.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.05); }
    // 불타는 소리: 타닥타닥 + 낮게 우르르
    burn(seconds) {
      const lv = this.level(); if (!lv) return;
      const ctx = new AudioContext(); this.burnCtx = ctx;
      const out = ctx.createGain(); out.gain.value = lv; out.connect(ctx.destination);
      const t0 = ctx.currentTime;
      const nb = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate), d = nb.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const rum = ctx.createBufferSource(); rum.buffer = nb;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
      const rg = ctx.createGain(); rg.gain.setValueAtTime(0.0001, t0); rg.gain.exponentialRampToValueAtTime(0.9, t0 + 0.6); rg.gain.setValueAtTime(0.9, t0 + seconds - 1.2); rg.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
      rum.connect(lp).connect(rg).connect(out); rum.start(t0);
      const cb = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate), c = cb.getChannelData(0);
      for (let i = 0; i < c.length; i++) c[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / c.length, 4);
      for (let k = 0; k < seconds * 22; k++) {
        const tt = t0 + 0.3 + Math.random() * (seconds - 0.8);
        const s = ctx.createBufferSource(); s.buffer = cb; s.playbackRate.value = 0.6 + Math.random() * 1.2;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500 + Math.random() * 3000; bp.Q.value = 1.5;
        const g = ctx.createGain(); g.gain.value = 0.25 + Math.random() * 0.5;
        s.connect(bp).connect(g).connect(out); s.start(tt);
      }
      setTimeout(() => ctx.close().catch(() => {}), seconds * 1000 + 500);
    }
    // 장작이 툭 떨어지는 소리
    thud() {
      const lv = this.level(); if (!lv) return;
      const ctx = new AudioContext(), t = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle';
      o.frequency.setValueAtTime(150, t + 0.42); o.frequency.exponentialRampToValueAtTime(55, t + 0.62);
      g.gain.setValueAtTime(0.0001, t); g.gain.setValueAtTime(0.0001, t + 0.41); g.gain.exponentialRampToValueAtTime(0.9 * lv, t + 0.43); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.75);
      setTimeout(() => ctx.close().catch(() => {}), 1000);
    }
    // 물약이 보글보글
    blub(seconds) {
      const lv = this.level(); if (!lv) return;
      const ctx = new AudioContext(); this.blubCtx = ctx;
      const out = ctx.createGain(); out.gain.value = lv; out.connect(ctx.destination);
      const t0 = ctx.currentTime;
      for (let k = 0; k < seconds * 6; k++) {
        const tt = t0 + Math.random() * seconds, f = 260 + Math.random() * 380;
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(f, tt); o.frequency.exponentialRampToValueAtTime(f * 2.2, tt + 0.07);
        g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.22, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.09);
        o.connect(g).connect(out); o.start(tt); o.stop(tt + 0.1);
      }
      setTimeout(() => ctx.close().catch(() => {}), seconds * 1000 + 300);
    }
    stop() {
      (this.timers || []).forEach(clearTimeout); this.timers = [];
      if (this.blubCtx) { this.blubCtx.close().catch(() => {}); this.blubCtx = null; }
      if (this.burnCtx) { this.burnCtx.close().catch(() => {}); this.burnCtx = null; }
      if (this.ctx) { const c = this.ctx; this.ctx = null; c.close().catch(() => {}); }
    }
  }

  // 제물대 3종: 그림, 무대에서의 너비, 바닥 높이, 얼굴(사진) 자리, 묶인 몸 자리, 끝맺음 연출
  const TARGETS = {
    maiden: { name: '아이언 메이든', img: 'props/iron_maiden.png', w: 0.44, base: 0.45, face: { l: 40.3, t: 20.87, w: 21.21 }, end: 'tears', eyes: [[46.97, 28.14], [54.85, 28.14]] },
    // 제단: 머리만 내민 보따리를 제단 위에 올려요. 사진은 흰 얼굴 모양 그대로 들어가요
    altar: { name: '제단', img: 'props/altar.png', w: 0.46, base: 0, bound: { img: 'props/sack.png', l: 33, t: 18.9, w: 34, rot: 0, ratio: '448 / 564', face: { l: 28.13, t: 2.3, w: 43.53, mask: 'props/sack_face.png', ratio: '195 / 143' } }, end: 'satan' },
    // 화형대: 기둥에 묶인 제물만 따로 떼어 두어서, 불타면 제물만 재가 되고 기둥은 남아요
    stake: { name: '화형대', img: 'props/stake.png', w: 0.4, base: 0.6, bound: { img: 'props/stake_figure.png', l: 34.92, t: 9.4, w: 30.16, rot: 0, ratio: '260 / 634', face: { l: 20.77, t: 0.79, w: 58.46, mask: 'props/stake_face.png', ratio: '152 / 140' } }, end: 'burn' },
    // 사탄의 솥단지: 눈 감은 솥 → 장작을 넣으면 실눈 → 활활 끓으면 눈을 번쩍, 머리는 점점 잠겨요
    cauldron: { name: '사탄의 솥단지', img: 'props/cauldron.png', w: 0.46, base: 0.3, end: 'boil',
      states: [
        { img: 'props/cauldron.png', face: { l: 36.5, t: 19.69, w: 26, mask: 'props/cauldron_face0.png', ratio: '156 / 132' } },
        { img: 'props/cauldron_lit.png', face: { l: 36.5, t: 26.25, w: 26, mask: 'props/cauldron_face1.png', ratio: '156 / 103' } },
        { img: 'props/cauldron_boil.png', face: { l: 38.33, t: 34.38, w: 23.67, mask: 'props/cauldron_face2.png', ratio: '142 / 46' } }],
      fire: { l: 15, t: 60.3, w: 70 }, logs: { l: 15, t: 84.2, w: 70 } }
  };

  views.ritual = {
    mount() {
      this.music = new RitualMusic();
      this.music.setVolume((S.settings.ritualVolume ?? 70) / 100);
      this.photo = { src: null, z: 1.2, x: 0, y: 0 };
      // 무대
      this.faceImg = h('img', { class: 'r-photo', alt: '' });
      this.face = h('div', { class: 'r-face empty' }, this.faceImg);
      // 아이언 메이든과 초: 누르면 사진을 고르고, 사진은 얼굴 자리에 동그랗게 들어가요
      this.fire = h('div', { class: 'r-fire', 'aria-hidden': 'true' });
      this.ash = h('img', { class: 'r-ash', src: url('effects/ash.svg'), alt: '' });
      this.tears = h('div', { class: 'r-tears', 'aria-hidden': 'true' });
      this.satanShadow = h('div', { class: 'r-satan', 'aria-hidden': 'true' }, h('img', { src: url('props/satan_shadow.svg'), alt: '' }), h('span', { class: 'seye l' }), h('span', { class: 'seye r' }));
      this.sinner = h('div', { class: 'r-sinner' });
      this.hand = h('img', { class: 'r-hand', src: url('props/satan_hand.png'), alt: '' });
      this.dark = h('div', { class: 'r-dark' });
      this.fx = h('div', { class: 'fxl' });
      this.flash = h('div', { class: 'r-flash' });
      this.stage = h('div', { class: 'ritual-stage', role: 'img', 'aria-label': '마법진 위의 아이언 메이든과 둘러싼 저주인형들' },
        h('div', { class: 'r-spot' }), this.circle = h('img', { class: 'r-circle', src: url('items/circle.png'), alt: '' }), this.dark, this.sinner, this.hand, this.fx, this.flash);
      this.dolls = [];
      // 의식용 인형: 촛불 머리띠 + 양손 칼 (스티커 그림 그대로)
      for (let i = 0; i < 6; i++) {
        const shadow = h('div', { class: 'r-shadow', 'aria-hidden': 'true' });
        const el = h('div', { class: 'r-doll' });
        const glow = h('div', { class: 'r-glow', 'aria-hidden': 'true' }, h('span', { class: 'eye' }), h('span', { class: 'eye' }));
        this.stage.appendChild(shadow); this.stage.appendChild(el); this.stage.appendChild(glow);
        const doll = window.Doll.create(el, { character: D.character, overrides: boot.overrides, plush: boot.plush, style: S.settings.artStyle });
        doll.setItems(['candles', 'knives'], D.items.items);
        const knives = el.querySelectorAll('[data-item="knives"]');
        this.dolls.push({ el, glow, shadow, doll, knives });
      }
      // 사진
      const file = h('input', { type: 'file', accept: 'image/*', class: 'sr', id: 'rfile' });
      file.addEventListener('change', () => {
        const f = file.files && file.files[0];
        if (!f) return;
        const rd = new FileReader();
        rd.onload = () => { this.photo = { src: rd.result, z: 1.2, x: 0, y: 0 }; this.paintPhoto(); };
        rd.readAsDataURL(f);
        file.value = '';
      });
      const zoom = h('input', { type: 'range', min: '1', max: '3', step: '0.05', value: '1.2', 'aria-label': '사진 확대' });
      zoom.addEventListener('input', () => { this.photo.z = Number(zoom.value); this.paintPhoto(); });
      this.zoom = zoom;
      // 누르기만 하면 사진 고르기, 사진이 있는 얼굴을 끌면 위치 맞추기
      let drag = null;
      this.sinner.addEventListener('pointerdown', (e) => {
        this.sinner.setPointerCapture(e.pointerId);
        drag = { x: e.clientX, y: e.clientY, ox: this.photo.x, oy: this.photo.y, onFace: !!this.photo.src && e.target.closest('.r-face'), moved: false };
      });
      this.sinner.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        if (drag.onFace && drag.moved) { this.photo.x = drag.ox + dx; this.photo.y = drag.oy + dy; this.paintPhoto(); }
      });
      this.sinner.addEventListener('pointerup', () => { if (drag && !drag.moved && !this.ended && !this.running) file.click(); drag = null; });
      this.startBtn = h('button', { class: 'btn primary', type: 'button', onclick: () => (this.running ? this.stop(true) : this.start()) }, '의식 시작');
      const musicBtn = h('button', { class: 'tab', type: 'button', 'aria-pressed': 'true', onclick: () => { const v = !this.music.on; this.music.setOn(v); musicBtn.textContent = v ? '노래 켬' : '노래 끔'; musicBtn.setAttribute('aria-pressed', String(v)); } }, '노래 켬');
      this.status = h('div', { class: 'hitlabel' });
      this.picker = h('div', { class: 'tabs r-pick', role: 'radiogroup', 'aria-label': '제물대 고르기' });
      content.replaceChildren(
        this.picker, this.status, this.stage,
        h('div', { class: 'r-controls' },
          h('label', { class: 'btn', for: 'rfile' }, '사진 고르기'), file,
          h('button', { class: 'btn', type: 'button', onclick: () => { this.photo = { src: null, z: 1.2, x: 0, y: 0 }; this.paintPhoto(); } }, '사진 빼기'),
          h('label', { class: 'r-zoom small muted' }, '크기', zoom)),
        h('div', { class: 'r-controls' }, this.startBtn, h('span', { class: 'spacer' }), musicBtn, this.volBox()),
        h('div', { class: 'note-dark', style: 'margin-top:6px' }, '사진은 저장하지 않고, 이 창을 닫으면 사라져요.'));
      this.theta = 0; this.mode = 'walk'; this.running = false;
      this.select(S.settings.ritualTarget || 'maiden');
      let last = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (this.mode === 'walk') this.theta += dt * (this.running ? 1.25 : 0.35);
        this.layout(now / 1000);
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
      window.addEventListener('beforeunload', () => this.music.stop());
    },
    update() {},
    // 제물대 바꾸기: 그림과 사진 자리를 새로 짜요
    select(key) {
      if (this.running) return;
      if (!TARGETS[key]) key = 'maiden';
      this.key = key; const T = this.T = TARGETS[key];
      this.picker.replaceChildren(...Object.keys(TARGETS).map((k) => h('button', { class: 'tab', type: 'button', role: 'radio', 'aria-checked': String(k === key), 'aria-selected': String(k === key),
        onclick: () => { this.select(k); api.setSettings({ ritualTarget: k }); } }, h('img', { class: 'pick-ico', src: url(TARGETS[k].img), alt: '' }), TARGETS[k].name)));
      this.status.textContent = T.name + '을(를) 눌러 얼굴 사진을 넣고 의식을 시작하세요';
      const body = this.bodyImg = h('img', { class: 'r-body', src: url(T.img), alt: '' });
      if (T.states) T.face = T.states[0].face;
      if (T.bound) {
        const B = T.bound;
        if (B.front) {
          // 뒤(빼꼼 나온 머리) → 얼굴 사진 → 앞(자루와 주름): 주름이 턱을 덮어요
          const back = h('img', { class: 'r-bound-part', src: url(B.back.src), alt: '' });
          Object.assign(back.style, { left: B.back.l + '%', top: B.back.t + '%', width: B.back.w + '%' });
          const front = this.frontImg = h('img', { class: 'r-bound-part', src: url(B.front.src), alt: '' });
          Object.assign(front.style, { left: '0', top: B.front.t + '%', width: '100%' });
          this.boundEl = h('div', { class: 'r-bound layered' }, back, this.face, front);
        } else {
          this.boundEl = h('div', { class: 'r-bound' }, h('img', { class: 'r-bound-img', src: url(B.img || B.svg), alt: '' }), this.face);
        }
        Object.assign(this.boundEl.style, { left: T.bound.l + '%', top: T.bound.t + '%', width: T.bound.w + '%', aspectRatio: T.bound.ratio, transform: 'rotate(' + T.bound.rot + 'deg)' });
        this.placeFace(T.bound.face);
      } else {
        this.boundEl = null;
        this.placeFace(T.face);
      }
      this.burnable = h('div', { class: 'r-burnable' }, body, this.boundEl || this.face);
      const parts = [this.burnable, this.fire, this.ash, this.tears];
      if (T.end === 'satan') parts.unshift(this.satanShadow);
      this.sinner.replaceChildren(...parts);
      this.sinner.style.width = T.w * 100 + '%';
      this.sinner.style.marginLeft = -T.w * 50 + '%';
      this.sinner.dataset.target = key;
      this.reset();
      this.paintPhoto();
    },
    // 얼굴 사진 자리: 동그라미, 또는 그림 속 얼굴 모양(mask) 그대로
    placeFace(F) {
      const st = this.face.style;
      Object.assign(st, { left: F.l + '%', top: F.t + '%', width: F.w + '%', aspectRatio: F.ratio || '1' });
      this.face.classList.toggle('masked', !!F.mask);
      const m = F.mask ? 'url("' + url(F.mask) + '")' : '';
      st.webkitMaskImage = m; st.maskImage = m;
    },
    volBox() {
      const vol = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(S.settings.ritualVolume ?? 70), 'aria-label': '노래 소리 크기' });
      const val = h('span', { class: 'small muted', text: vol.value + '%' });
      vol.addEventListener('input', () => { val.textContent = vol.value + '%'; this.music.setVolume(Number(vol.value) / 100); });
      vol.addEventListener('change', () => api.setSettings({ ritualVolume: Number(vol.value) }));
      return h('label', { class: 'r-zoom small muted' }, '소리', vol, val);
    },
    // '눌러서 얼굴 사진 넣기' 안내는 의식 전, 사진이 없을 때만 (의식 중에는 안 떠요)
    setTip() {
      const on = !this.running && !this.ended && !this.photo.src;
      this.sinner.title = on ? '눌러서 얼굴 사진 넣기' : '';
      this.sinner.classList.toggle('pickable', !this.running && !this.ended);
    },
    paintPhoto() {
      const p = this.photo;
      this.setTip();
      this.face.classList.toggle('empty', !p.src);
      const rot = this.T && this.T.bound ? -this.T.bound.rot : 0;
      if (p.src) { this.faceImg.src = p.src; this.faceImg.style.transform = 'rotate(' + rot + 'deg) translate(' + p.x + 'px,' + p.y + 'px) scale(' + p.z + ')'; }
      else this.faceImg.removeAttribute('src');
      if (this.zoom) this.zoom.value = String(p.z);
    },
    // 인형들의 자리와 콩콩 뛰는 모습
    layout(time) {
      const W = this.stage.clientWidth, H = this.stage.clientHeight;
      // 마법진의 중심 = 죄인 자리, 마법진 바깥 테두리 = 인형들이 도는 길
      const img = this.circle;
      const aspect = img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.27;
      const cw = W * 0.86, ch = cw * aspect;
      const cx = W / 2, cy = H * 0.72;
      img.style.width = cw + 'px'; img.style.left = (cx - cw / 2) + 'px'; img.style.top = (cy - ch / 2) + 'px';
      const rx = cw / 2 * 0.95, ry = ch / 2 * 0.95;
      this.cx = cx; this.cy = cy;
      const sh = this.sinner.offsetHeight;
      this.sinner.style.top = (cy + ry * (this.T ? this.T.base : 0.45) - sh) + 'px';
      this.sinner.style.zIndex = this.sinner.classList.contains('summon') ? '600' : String(Math.round(cy));
      // 크기는 한 번만 정하고, 움직임은 transform 으로만 (매 프레임 다시 그리지 않아서 덜 버벅여요)
      const hMax = H * 0.21, wMax = hMax * D.character.width / D.character.height;
      if (this.sizedFor !== hMax) {
        this.sizedFor = hMax;
        this.dolls.forEach((d) => {
          d.el.style.width = d.glow.style.width = wMax + 'px'; d.el.style.height = d.glow.style.height = hMax + 'px';
          d.doll.setScale(hMax / D.character.height);
          d.glow.style.setProperty('--es', wMax * 0.26 + 'px');
          d.shadow.style.width = wMax * 0.75 + 'px'; d.shadow.style.height = wMax * 0.75 * 0.25 + 'px';
        });
      }
      this.dolls.forEach((d, i) => {
        const th = this.theta + i * Math.PI * 2 / this.dolls.length;
        const x = cx + rx * Math.cos(th), y = cy + ry * Math.sin(th);
        // 앞쪽(화면 아래)에 있을수록 조금 크게
        const depth = (Math.sin(th) + 1) / 2;
        const hgt = H * (0.15 + depth * 0.06), k = hgt / hMax;
        // 콩콩 뛰기 (1.2초 주기): 웅크림 → 점프 → 착지하며 찌그러짐. 높이 뛸수록 칼을 치켜들어요
        let lift = 0, sx = 1, sy = 1;
        if (this.mode === 'walk') {
          const ph = ((time / 1.2) % 1 + 1) % 1;
          if (ph < 0.12) { const q = ph / 0.12; sx = 1 + 0.08 * q; sy = 1 - 0.1 * q; }
          else if (ph < 0.7) { const q = (ph - 0.12) / 0.58; lift = Math.sin(q * Math.PI); sx = 1 - 0.03 * lift; sy = 1 + 0.05 * lift; }
          else if (ph < 0.85) { const q = (ph - 0.7) / 0.15; const z = Math.sin(q * Math.PI); sx = 1 + 0.1 * z; sy = 1 - 0.12 * z; }
        }
        const up = lift * hgt * 0.22;
        const tx = x - wMax / 2, ty = y - hMax - up;
        d.el.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + (k * sx).toFixed(3) + ',' + (k * sy).toFixed(3) + ')';
        d.el.style.zIndex = String(Math.round(y));
        d.knives.forEach((kn, j) => { kn.style.transformOrigin = j === 0 ? '30% 85%' : '70% 85%'; kn.style.transform = 'rotate(' + ((j === 0 ? 1 : -1) * 28 * lift).toFixed(1) + 'deg)'; });
        const sk = k * (1 - lift * 0.4), sw = wMax * 0.75;
        d.shadow.style.transform = 'translate(' + (x - sw / 2).toFixed(1) + 'px,' + (y - sw * 0.125).toFixed(1) + 'px) scale(' + sk.toFixed(3) + ')';
        d.shadow.style.opacity = String(0.55 - lift * 0.3);
        d.shadow.style.zIndex = String(Math.round(y) - 1);
        d.glow.style.transformOrigin = '50% 100%';
        d.glow.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + k.toFixed(3) + ')';
        d.glow.style.zIndex = String(Math.round(y) + 1);
        d.x = x; d.y = y - hgt * 0.55;
      });
    },
    start() {
      this.reset();
      this.running = true; this.mode = 'walk'; this.setTip();
      this.startBtn.textContent = '멈추기';
      this.sinner.classList.remove('bow');
      this.status.textContent = '둥글게 둥글게…';
      const BARS = 8;
      this.music.start(92, BARS, (bar) => {
        if (!this.running) return;
        if (bar >= BARS) return this.finish();
        if (bar % 4 === 3) this.curse(bar === BARS - 1);
        else { this.mode = 'walk'; this.eyes(false); this.status.textContent = bar < 4 ? '둥글게 둥글게…' : '빙글빙글 돌면서…'; }
      });
    },
    // 걷다가 → 갑자기 멈춰 정면을 보고 → 잠깐 정적 → 눈이 분홍빛으로 번쩍
    curse(final) {
      this.mode = 'curse';
      this.status.textContent = '…';
      this.eyes(false);
      setTimeout(() => {
        if (!this.running) return;
        this.music.sting(final);
        this.dolls.forEach((d, i) => setTimeout(() => { if (this.running) d.glow.classList.add('on'); if (final) d.glow.classList.add('big'); }, i * 70));
        this.status.textContent = final ? '다 같이 저주…!!!' : '저주…';
        this.sinner.classList.remove('hit'); void this.sinner.offsetWidth; this.sinner.classList.add('hit');
      }, 520);
    },
    eyes(on) { this.dolls.forEach((d) => { d.glow.classList.toggle('on', on); if (!on) d.glow.classList.remove('big'); }); },
    finish() {
      this.running = false; this.mode = 'walk'; this.setTip();
      setTimeout(() => this.eyes(false), 900);
      this.startBtn.textContent = '의식 시작';
      this.flash.classList.remove('go'); void this.flash.offsetWidth; this.flash.classList.add('go');
      this.sinner.classList.add('bow');
      this.ended = true; this.setTip();
      const end = this.T.end;
      this.status.textContent = end === 'tears' ? '의식 완료! 아이언 메이든이…' : end === 'satan' ? '의식 완료! 어둠 속에서 무언가가…' : end === 'boil' ? '의식 완료! 솥단지에 장작을 넣어요…' : '의식 완료! 화형대에 불이 붙습니다…';
      setTimeout(() => (end === 'tears' ? this.bloodTears() : end === 'satan' ? this.satanTakes() : end === 'boil' ? this.boil() : this.burn()), 700);
      for (let i = 0; i < 10; i++) setTimeout(() => pop(this.fx, i % 2 ? 'effects/heart.svg' : 'effects/star.svg', 40 + Math.random() * (this.stage.clientWidth - 80), this.stage.clientHeight * 0.6), i * 90);
      api.action('ritualDone', { target: this.key });
    },
    // 의식이 끝나면 아이언 메이든이 통째로 불타 재가 돼요
    burn() {
      if (this.burnt) return;
      this.burnt = true;
      const SEC = 5;
      this.music.burn(SEC);
      this.sinner.classList.add('burning');
      this.sinner.classList.remove('dying');
      this.fire.replaceChildren();
      for (let i = 0; i < 16; i++) {
        const f = h('img', { class: 'r-flame', src: url('effects/flame.svg'), alt: '' });
        f.style.left = (8 + Math.random() * 84) + '%';
        f.style.bottom = (Math.random() * 55) + '%';
        f.style.setProperty('--w', (18 + Math.random() * 22) + '%');
        f.style.animationDelay = (Math.random() * 0.9).toFixed(2) + 's, ' + (Math.random() * 0.5).toFixed(2) + 's';
        this.fire.appendChild(f);
      }
      const r = this.stage.getBoundingClientRect(), sr = this.sinner.getBoundingClientRect();
      const ember = setInterval(() => pop(this.fx, Math.random() < 0.6 ? 'effects/sparkle.svg' : 'effects/star.svg', sr.left - r.left + Math.random() * sr.width, sr.top - r.top + sr.height * (0.2 + Math.random() * 0.6), 'small'), 120);
      setTimeout(() => { if (this.boundEl) this.boundEl.classList.add('crumble'); else this.sinner.classList.add('crumble'); this.sinner.classList.add('dying'); }, 3000);
      setTimeout(() => {
        clearInterval(ember);
        this.sinner.classList.add('ashes');
        this.status.textContent = this.boundEl ? '화형대 위의 제물이 재가 되었어요…' : '불타 사라졌어요… 원한이 재가 되었어요';
      }, 4600);
    },
    // 아이언 메이든: 눈에서 피눈물이 주르륵
    bloodTears() {
      this.music.creep(5);
      this.sinner.classList.add('weeping');
      this.tears.replaceChildren(...this.T.eyes.map(([x, y], i) => {
        const s = h('span', { class: 'tear' }); s.style.left = x + '%'; s.style.top = y + '%'; s.style.animationDelay = (i * 0.25) + 's'; return s;
      }));
      let n = 0;
      this.dripT = setInterval(() => {
        if (n++ > 14) return clearInterval(this.dripT);
        const [x] = this.T.eyes[n % 2];
        const d = h('span', { class: 'drip' }); d.style.left = x + '%'; d.style.animationDelay = (Math.random() * 0.2) + 's';
        d.addEventListener('animationend', () => d.remove());
        this.tears.appendChild(d);
      }, 420);
      setTimeout(() => { this.status.textContent = '아이언 메이든이 피눈물을 흘려요… 원한이 씻겨 내려갔어요'; }, 2200);
    },
    // 화형대: 묶인 몸이 불타 재가 돼요 (기둥은 그을린 채 남아요)
    // 제단: 어둠 속에서 사탄이 나타나 제물을 데려가요
    satanTakes() {
      this.music.laugh();
      this.dark.classList.add('on');
      this.sinner.classList.add('summon');
      const sr = this.stage.getBoundingClientRect(), br = this.boundEl.getBoundingClientRect();
      // 손가락 마디(그림 높이의 70%)가 보따리 가운데에 오게: 손톱이 보따리를 감싸요
      const hx = br.left - sr.left + br.width / 2, hy = br.top - sr.top + br.height * 0.45;
      const ratio = (this.hand.naturalHeight && this.hand.naturalWidth) ? this.hand.naturalHeight / this.hand.naturalWidth : 1.3;
      const grab = ratio * 0.70;
      // 손목 장식(그림 맨 위)이 무대 위로 잘리지 않을 크기까지만
      const hw = Math.min(this.stage.clientWidth * 0.34, (hy - 6) / grab), reach = hw * grab;
      Object.assign(this.hand.style, { width: hw + 'px', left: (hx - hw * 0.5) + 'px', top: (-hw * 1.4) + 'px', transition: 'none' });
      this.hand.classList.add('show');
      setTimeout(() => { this.hand.style.transition = 'top 1.1s cubic-bezier(.3,.1,.3,1)'; this.hand.style.top = (hy - reach) + 'px'; }, 1500);
      setTimeout(() => { this.boundEl.classList.add('grabbed'); this.status.textContent = '붙잡혔어요…'; }, 2700);
      setTimeout(() => {
        const up = this.stage.clientHeight * 1.2;
        this.hand.style.transition = 'top 1.4s cubic-bezier(.6,0,.8,.4)'; this.hand.style.top = (hy - reach - up) + 'px';
        this.boundEl.style.transition = 'transform 1.4s cubic-bezier(.6,0,.8,.4)';
        this.boundEl.style.transform = 'translateY(' + (-up) + 'px) rotate(' + this.T.bound.rot + 'deg)';
      }, 3300);
      setTimeout(() => { this.sinner.classList.remove('summon'); this.dark.classList.remove('on'); this.status.textContent = '사탄이 데려갔어요… 원한도 함께 사라졌어요'; }, 4900);
    },
    // 사탄의 솥단지: 장작 하나 툭 → 불 붙음 → 장작 하나 더 툭 → 활활, 물약이 끓고 죄인이 가라앉아요
    setCauldron(i) {
      const st = this.T.states; if (!st) return;
      this.bodyImg.src = url(st[i].img);
      this.placeFace(st[i].face);
    },
    throwLog(first) {
      const L = this.T.logs;
      const lg = h('img', { class: 'r-log' + (first ? '' : ' extra'), src: url('props/cauldron_logs.png'), alt: '' });
      Object.assign(lg.style, { left: L.l + '%', top: L.t + '%', width: L.w + '%' });
      this.fire.appendChild(lg);
      this.music.thud();
      return lg;
    },
    showCauldronFire(big) {
      const F = this.T.fire;
      if (!this.cfire) this.cfire = h('img', { class: 'r-cfire', src: url('props/cauldron_fire.png'), alt: '' });
      Object.assign(this.cfire.style, { left: F.l + '%', top: F.t + '%', width: F.w + '%' });
      this.cfire.classList.toggle('big', !!big);
      if (!this.cfire.parentNode) this.sinner.appendChild(this.cfire);
    },
    boil() {
      if (this.burnt) return;
      this.burnt = true;
      const T = this.boilT = [];
      const later = (ms, fn) => T.push(setTimeout(() => { if (this.ended) fn(); }, ms));
      this.throwLog(true);
      later(650, () => { this.fire.replaceChildren(); this.showCauldronFire(false); this.setCauldron(1); this.sinner.classList.add('lit'); this.status.textContent = '불이 붙었어요… 솥단지가 실눈을 떠요. 장작 하나 더!'; this.music.burn(5.5); });
      later(1500, () => this.throwLog(false));
      later(2150, () => {
        this.fire.replaceChildren(); this.showCauldronFire(true); this.setCauldron(2); this.sinner.classList.add('boiling');
        this.status.textContent = '활활 타올라요! 솥단지가 눈을 번쩍 떴어요…';
        this.music.blub(3.5);
        const r = this.sinner;
        this.bubT = setInterval(() => {
          const b = h('img', { class: 'r-bubble', src: url('props/cauldron_bubble.png'), alt: '' });
          b.style.left = (30 + Math.random() * 38) + '%'; b.style.setProperty('--s', (6 + Math.random() * 7).toFixed(1) + '%');
          b.style.setProperty('--dx', ((Math.random() - 0.5) * 40).toFixed(0) + 'px');
          b.addEventListener('animationend', () => b.remove());
          r.appendChild(b);
        }, 260);
      });
      later(3400, () => { this.sinner.classList.add('sunk'); });
      later(5600, () => { clearInterval(this.bubT); this.status.textContent = '푹 고아졌어요… 원한이 보글보글 녹아내렸어요'; });
    },
    reset() {
      this.ended = false; this.burnt = false;
      if (this.sinner) this.setTip();
      clearInterval(this.dripT); clearInterval(this.bubT); (this.boilT || []).forEach(clearTimeout); this.boilT = [];
      this.sinner.querySelectorAll('.r-bubble').forEach((b) => b.remove());
      this.sinner.classList.remove('lit', 'boiling', 'sunk');
      if (this.cfire) this.cfire.remove();
      if (this.T && this.T.states) this.setCauldron(0);
      this.sinner.classList.remove('burning', 'crumble', 'ashes', 'bow', 'weeping', 'summon');
      this.fire.replaceChildren(); this.tears.replaceChildren();
      this.dark.classList.remove('on');
      this.hand.classList.remove('show'); this.hand.style.transition = 'none';
      if (this.boundEl) { this.boundEl.classList.remove('grabbed', 'crumble'); this.boundEl.style.transition = 'none'; this.boundEl.style.transform = 'rotate(' + this.T.bound.rot + 'deg)'; }
    },
    unburn() { this.reset(); },
    stop() {
      this.running = false; this.mode = 'walk'; this.music.stop(); this.eyes(false); this.setTip();
      this.startBtn.textContent = '의식 시작';
      this.status.textContent = '의식을 멈췄어요';
    }
  };

  // ================= 오늘의 저주 쿠키 =================
  // 하루에 한 번 포춘쿠키를 깨면 귀여운 저주 쪽지 → 미운 상대에게 접어서 불태워 날려 보내요
  views.fortune = {
    mount() { this.render(); },
    update() { if (!this.busy) this.render(); },
    render() {
      const f = S.fortune && S.fortune.date === localDayStr() ? S.fortune : null;
      if (!f) return this.renderCookie();
      if (!f.sent) return this.renderSlip(f);
      return this.renderSent(f, this.lastTarget);
    },
    stars(lv) { return '★'.repeat(lv) + '☆'.repeat(3 - lv); },
    renderCookie() {
      const half = (side) => h('img', { class: 'ck-half ' + side, src: url('props/fortune_cookie.png'), alt: '' });
      const stage = h('div', { class: 'ck-stage' }, h('div', { class: 'ck-cookie bob' }, h('img', { class: 'ck-whole', src: url('props/fortune_cookie.png'), alt: '' }), half('l'), half('r')), h('div', { class: 'ck-crumbs' }));
      const go = async () => {
        if (this.busy) return; this.busy = true; btn.disabled = true;
        const ck = stage.querySelector('.ck-cookie');
        ck.classList.remove('bob'); ck.classList.add('wiggle');
        crunchSound('shake'); setTimeout(() => crunchSound('shake'), 320);
        await wait(650);
        ck.classList.add('crack');
        crunchSound('crack');
        const cr = stage.querySelector('.ck-crumbs');
        for (let i = 0; i < 10; i++) { const c = h('i'); c.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px'); c.style.setProperty('--dy', (Math.random() * 60 + 30) + 'px'); c.style.left = (45 + Math.random() * 10) + '%'; cr.appendChild(c); }
        await api.action('fortune');
        await wait(700);
        this.busy = false; this.fresh = true; this.render();
      };
      stage.addEventListener('click', go);
      const btn = h('button', { class: 'btn primary block', type: 'button', onclick: go }, '쿠키 깨기 (바삭!)');
      content.replaceChildren(
        h('p', { class: 'ck-lead' }, '오늘의 저주 쿠키가 구워졌어요.', h('br'), '깨 보면 귀여운 저주가 들어 있어요.'),
        stage, btn,
        h('p', { class: 'muted small', style: 'text-align:center;margin-top:8px' }, '하루에 한 번만 깰 수 있어요.'));
    },
    renderSlip(f) {
      const name = h('input', { type: 'text', maxlength: '20', placeholder: '미운 사람 이름 (비워 둬도 돼요)', 'aria-label': '저주를 보낼 상대' });
      const slip = h('div', { class: 'ck-slip' + (this.fresh ? ' unroll' : '') },
        h('div', { class: 'sl-label', text: '오늘의 저주' + (f.event ? ' · ' + f.event : '') }),
        h('div', { class: 'sl-text', text: f.text }),
        h('div', { class: 'sl-stars', title: '저주 세기', text: this.stars(f.level) }));
      this.fresh = false;
      const fx = h('div', { class: 'ck-fx', 'aria-hidden': 'true' });
      const stage = h('div', { class: 'ck-stage slip' }, h('div', { class: 'ck-cookie open' }, h('img', { class: 'ck-half l', src: url('props/fortune_cookie.png'), alt: '' }), h('img', { class: 'ck-half r', src: url('props/fortune_cookie.png'), alt: '' })), slip, fx);
      const send = h('button', { class: 'btn primary block', type: 'button' }, '접어서 불태워 보내기');
      send.addEventListener('click', async () => {
        if (this.busy) return; this.busy = true; send.disabled = true; name.disabled = true;
        const target = name.value.trim();
        // 1) 반으로, 또 반으로 접고  2) 불이 붙고  3) 재가 되어 훨훨 날아가요
        slip.classList.add('fold');
        await wait(900);
        slip.classList.add('burn');
        for (let i = 0; i < 7; i++) { const fl = h('img', { class: 'ck-flame', src: url('effects/flame.svg'), alt: '' }); fl.style.left = (38 + Math.random() * 24) + '%'; fl.style.animationDelay = (Math.random() * 0.4).toFixed(2) + 's'; fx.appendChild(fl); }
        await wait(1300);
        for (let i = 0; i < 14; i++) { const a = h('i', { class: 'ck-ash' }); a.style.setProperty('--dx', (60 + Math.random() * 160) + 'px'); a.style.setProperty('--dy', (-120 - Math.random() * 160) + 'px'); a.style.animationDelay = (Math.random() * 0.5).toFixed(2) + 's'; fx.appendChild(a); }
        slip.classList.add('gone');
        const res = await api.action('fortuneSend', { target });
        await wait(1200);
        this.busy = false; this.lastTarget = (res && res.target) || target || ''; this.render();
      });
      content.replaceChildren(stage,
        h('label', { class: 'field ck-target' }, h('span', {}, '누구에게 보낼까요?', h('small', { text: '이름은 저장하지 않아요. 보내면 사라져요.' })), name),
        send);
    },
    renderSent(f, target) {
      const who = target || '그 사람';
      content.replaceChildren(
        h('div', { class: 'ck-done' },
          h('img', { class: 'ck-done-ash', src: url('effects/ash.svg'), alt: '' }),
          h('p', { class: 'ck-done-big' }, target ? h('b', { text: "'" + who + "'" }) : '미운 사람', '에게 저주가 날아갔어요!'),
          h('p', { class: 'ck-done-text' }, '오늘의 저주: ', h('b', { text: f.text }), ' ', h('span', { class: 'sl-stars', text: this.stars(f.level) })),
          h('div', { class: 'fc-reward', text: '구슬 +' + (f.coins || 0) + ' · 저주력 +' + (f.curse || 0) })),
        h('p', { class: 'muted small', style: 'text-align:center;margin-top:12px' }, '내일 새 쿠키가 구워져요.'),
        today && today.admin ? h('button', { class: 'btn block admin-only', type: 'button', onclick: async () => { await api.action('fortuneReset'); this.lastTarget = ''; this.render(); } }, '관리자: 새 쿠키 다시 굽기') : null);
    }
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // 사진을 가운데 정사각형으로 잘라 작게 줄여요 (저장 파일이 커지지 않게)
  function squarePhoto(file, size) {
    return new Promise((resolve) => {
      const fr = new FileReader();
      fr.onload = () => {
        const im = new Image();
        im.onload = () => {
          const c = document.createElement('canvas'); c.width = c.height = size;
          const g = c.getContext('2d'); const m = Math.min(im.width, im.height);
          g.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, size, size);
          resolve(c.toDataURL('image/jpeg', 0.85));
        };
        im.onerror = () => resolve(null);
        im.src = fr.result;
      };
      fr.onerror = () => resolve(null);
      fr.readAsDataURL(file);
    });
  }
  function localDayStr() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  const v = views[view] || views.status;
  v.mount();
  api.onState((ns) => { S = ns.save; today = ns.today; focus = ns.focus; v.update(); });
  api.onFocus((f) => {
    const changed = f.status !== focus.status;
    focus = f;
    if (view === 'focus') { if (changed) v.update(); else v.tick(); }
  });
})();
