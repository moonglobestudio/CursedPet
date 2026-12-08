'use strict';
// 인형 그리기: 본체 PNG 위에 얼굴, 옷, 소품 PNG를 차례로 겹칩니다.
// 모든 좌표는 원본 인형 이미지(character.json의 width x height) 기준입니다.
(function () {
  const ASSET_BASE = '../../../assets/';

  // 그림 주소: 사용자 교체 그림 > 봉제 인형 스타일 그림 > 원본
  function makeUrl(overrides, plushList, style) {
    const plush = new Set(style === 'flat' ? [] : plushList || []);
    return (rel) => {
      if (!rel) return '';
      if (/^data:image\//.test(rel)) return rel; // 사진(내 컴퓨터에만 저장된 것)
      if (overrides && overrides[rel]) return overrides[rel];
      if (plush.has(rel)) return ASSET_BASE + 'plush/' + rel;
      return ASSET_BASE + rel;
    };
  }

  function img(src, l, cls) {
    const el = document.createElement('img');
    el.src = src;
    el.alt = '';
    el.draggable = false;
    el.className = 'layer' + (cls ? ' ' + cls : '');
    el.style.left = l.x + 'px';
    el.style.top = l.y + 'px';
    el.style.width = l.w + 'px';
    el.style.zIndex = l.z == null ? 50 : l.z;
    if (l.rot) el.style.transform = 'rotate(' + l.rot + 'deg)';
    return el;
  }

  // container 안에 인형 무대를 만들고 조작 핸들을 돌려줍니다.
  function create(container, opts) {
    const ch = opts.character;
    const url = makeUrl(opts.overrides, opts.plush, opts.style);
    const stage = document.createElement('div');
    stage.className = 'doll-stage';
    stage.style.position = 'absolute';
    stage.style.left = '0';
    stage.style.top = '0';
    stage.style.width = ch.width + 'px';
    stage.style.height = ch.height + 'px';
    stage.style.transformOrigin = '0 0';
    container.appendChild(stage);

    const base = img(url(ch.base), { x: 0, y: 0, w: ch.width, z: 20 }, 'base');
    const face = img(url(ch.faces.default), { x: 0, y: 0, w: ch.width, z: 40 }, 'face');
    stage.appendChild(base);
    stage.appendChild(face);

    let itemEls = [];
    let poseEl = null, poseEls = [], poseTimer = null, poseName = null, photoSrc = null, photoAdj = { z: 1, x: 0, y: 0 }, photoKey = '', lastItems = null;
    const extras = {};
    let currentFace = 'default';

    return {
      stage,
      url,
      setScale(s) { stage.style.transform = 'scale(' + s + ')'; },
      setFace(name) {
        if (name === currentFace) return;
        const src = ch.faces[name] || ch.faces.default;
        currentFace = ch.faces[name] ? name : 'default';
        face.src = url(src);
      },
      get face() { return currentFace; },
      // equipped: 아이템 id 목록, items: items.json의 items 배열
      // 아이언 메이든 몸통 같은 '사진 칸'이 있는 옷에 넣을 동그란 사진
      setPhoto(src, adj) {
        const a = adj ? { z: +adj.z || 1, x: +adj.x || 0, y: +adj.y || 0 } : { z: 1, x: 0, y: 0 };
        const key = (src || '') + '|' + a.z + '|' + a.x + '|' + a.y;
        if (key === photoKey) return;
        photoKey = key; photoSrc = src || null; photoAdj = a;
        if (lastItems) this.setItems(lastItems[0], lastItems[1]);
      },
      setItems(ids, items) {
        lastItems = [ids, items];
        itemEls.forEach((e) => e.remove());
        itemEls = [];
        for (const id of ids) {
          const it = items.find((i) => i.id === id);
          if (!it) continue;
          for (const l of it.layers || []) {
            const el = img(url(l.src), l, l.glow ? 'glow' : '');
            el.dataset.item = id;
            el.dataset.slot = it.slot;
            if ((opts.keepSlots || []).includes(it.slot)) el.classList.add('keep');
            stage.appendChild(el);
            itemEls.push(el);
          }
          if (it.photo && photoSrc) {
            const p = it.photo, z = ((it.layers || [])[0] || {}).z || 50;
            // 동그란 창(넘치는 부분은 가려요) 안에서 사진을 확대·이동
            const win = document.createElement('div');
            win.className = 'layer photo';
            Object.assign(win.style, { left: p.x + 'px', top: p.y + 'px', width: p.w + 'px', height: p.w + 'px', zIndex: z + 1, borderRadius: '50%', overflow: 'hidden', boxShadow: '0 0 0 ' + Math.max(2, p.w * 0.035) + 'px #1c1416', background: '#1c1416' });
            const ph = document.createElement('img');
            ph.src = photoSrc; ph.alt = ''; ph.draggable = false;
            Object.assign(ph.style, { width: '100%', height: '100%', objectFit: 'cover', display: 'block', transformOrigin: '50% 50%', transform: 'translate(' + photoAdj.x + '%,' + photoAdj.y + '%) scale(' + photoAdj.z + ')' });
            win.appendChild(ph);
            win.dataset.item = id; win.dataset.slot = it.slot;
            stage.appendChild(win);
            itemEls.push(win);
          }
        }
      },
      addExtra(key, l, cls) {
        this.removeExtra(key);
        const el = img(url(l.src), l, cls);
        stage.appendChild(el);
        extras[key] = el;
        return el;
      },
      removeExtra(key) {
        if (extras[key]) { extras[key].remove(); delete extras[key]; }
      },
      hasExtra(key) { return !!extras[key]; },
      // 시트 모션: 본체·얼굴·옷 대신 프레임 PNG를 차례로 보여 줍니다.
      setPose(name, pose) {
        if (name === poseName) return;
        this.clearPose();
        if (!pose || !pose.frames || !pose.frames.length) return;
        poseName = name;
        stage.classList.add('posing');
        let i = 0;
        const show = () => {
          const f = pose.frames[i];
          // 한 프레임이 여러 겹(뒤 소품 → 몸 → 옷 → 팔 → 앞 소품)일 수 있어요
          const srcs = f.layers || [f.src];
          if (!poseEls.length) {
            srcs.forEach((src, k) => { const el = img(url(src), Object.assign({}, f, { z: 19 + k }), 'pose'); stage.appendChild(el); poseEls.push(el); });
            poseEl = poseEls[0];
          } else {
            srcs.forEach((src, k) => { const el = poseEls[k]; if (!el) return; el.src = url(src); el.style.left = f.x + 'px'; el.style.top = f.y + 'px'; el.style.width = f.w + 'px'; });
          }
        };
        show();
        if (pose.frames.length > 1) {
          poseTimer = setInterval(() => {
            if (i === pose.frames.length - 1 && pose.loop === false) { clearInterval(poseTimer); return; }
            i = (i + 1) % pose.frames.length;
            show();
          }, 1000 / (pose.fps || 4));
        }
      },
      clearPose() {
        clearInterval(poseTimer);
        poseTimer = null;
        poseName = null;
        poseEls.forEach((el) => el.remove()); poseEls = []; poseEl = null;
        stage.classList.remove('posing');
      },
      get pose() { return poseName; }
    };
  }

  window.Doll = { create, makeUrl, ASSET_BASE };
})();
