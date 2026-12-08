'use strict';
// 스마트폰 버전: 인형·팝업 화면(iframe)이 바깥 앱(host.js)과 postMessage로 이야기해요.
// 데스크톱의 preload.js(window.api)와 같은 이름의 기능을 그대로 제공해요.
(function () {
  window.__MOBILE__ = true;
  document.documentElement.classList.add('mobile');
  const host = window.parent;
  const pending = new Map();
  const L = { state: [], petdo: [], focus: [], vis: [] };
  let seq = 0;
  const call = (m, ...a) => new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); host.postMessage({ cp: 'call', id, m, a }, '*'); });
  const send = (m, ...a) => host.postMessage({ cp: 'send', m, a }, '*');
  window.addEventListener('message', (e) => {
    if (e.source !== host) return;
    const d = e.data;
    if (!d || !d.cp) return;
    if (d.cp === 'ret') { const r = pending.get(d.id); if (r) { pending.delete(d.id); r(d.v); } }
    else if (d.cp === 'ev') (L[d.ch] || []).forEach((f) => { try { f(d.v); } catch (err) { console.error(err); } });
  });

  // 백업: 글로 복사하거나 파일로 받기 / 붙여넣기나 파일로 불러오기
  function modal(title, build) {
    const wrap = document.createElement('div');
    wrap.className = 'm-modal';
    const box = document.createElement('div');
    box.className = 'm-box';
    const h = document.createElement('b');
    h.textContent = title;
    box.appendChild(h);
    wrap.appendChild(box);
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    build(box, close);
    return close;
  }
  async function exportData() {
    const text = await call('exportText');
    let copied = false;
    try { await navigator.clipboard.writeText(text); copied = true; } catch (_) { /* 복사가 막힌 곳이 있어요 */ }
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = 'cursed-pet-backup.json';
      document.body.appendChild(a); a.click(); a.remove();
    } catch (_) { /* 다운로드가 막힌 곳이 있어요 */ }
    if (!copied) {
      modal('백업 글', (box, close) => {
        const ta = document.createElement('textarea');
        ta.value = text; ta.readOnly = true; ta.rows = 8;
        const p = document.createElement('p'); p.textContent = '아래 글을 길게 눌러 모두 선택해 복사한 뒤, 메모 앱 등에 붙여 넣어 보관하세요.';
        const ok = document.createElement('button'); ok.className = 'btn primary block'; ok.textContent = '닫기'; ok.onclick = close;
        box.append(p, ta, ok);
        setTimeout(() => { ta.focus(); ta.select(); }, 50);
      });
    }
    return { ok: true, copied };
  }
  function importData() {
    return new Promise((resolve) => {
      modal('백업 불러오기', (box, close) => {
        const p = document.createElement('p'); p.textContent = '복사해 둔 백업 글을 붙여 넣거나, 백업 파일을 골라 주세요. 지금 인형은 백업으로 바뀌어요.';
        const ta = document.createElement('textarea'); ta.rows = 6; ta.placeholder = '여기에 붙여 넣기';
        const file = document.createElement('input'); file.type = 'file'; file.accept = '.json,application/json,text/plain';
        file.onchange = () => { const f = file.files && file.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { ta.value = String(r.result || ''); }; r.readAsText(f); };
        const row = document.createElement('div'); row.className = 'row';
        const cancel = document.createElement('button'); cancel.className = 'btn'; cancel.textContent = '취소';
        const ok = document.createElement('button'); ok.className = 'btn primary'; ok.textContent = '불러오기';
        cancel.onclick = () => { close(); resolve({ ok: false }); };
        ok.onclick = async () => { const r = await call('importText', ta.value); if (r && r.ok) { close(); resolve(r); } else p.textContent = (r && r.msg) || '불러오지 못했어요.'; };
        row.append(cancel, ok);
        box.append(p, ta, file, row);
      });
    });
  }

  window.api = {
    getState: () => call('getState'),
    onState: (f) => L.state.push(f),
    onPetDo: (f) => L.petdo.push(f),
    onFocus: (f) => L.focus.push(f),
    onVisibility: (f) => L.vis.push(f),
    setIgnore: () => {},
    moveTo: () => {},
    env: () => call('env'),
    dragEnd: () => call('dragEnd'),
    cursor: async () => ({ x: 0, y: 0 }),
    action: (name, payload) => call('action', String(name), payload || null),
    reportEvent: (id) => call('reportEvent', String(id)),
    openPopup: (view) => send('openPopup', String(view)),
    openMenu: () => send('openPopup', 'menu'),
    closeSelf: () => send('closeSelf'),
    setSettings: (patch) => call('setSettings', patch),
    setMaidenPhoto: (d) => call('setMaidenPhoto', d),
    setMaidenPhotoAdj: (a) => call('setMaidenPhotoAdj', a),
    exportData,
    importData,
    resetData: (k) => call('resetData', k),
    quit: () => send('closeSelf'),
    diaryOffer: (entry) => call('diaryOffer', entry),
    diaryUpdate: (id, text) => call('diaryUpdate', String(id), String(text)),
    diaryDelete: (id) => call('diaryDelete', String(id)),
    focusStart: (kind, min) => call('focusStart', String(kind), Number(min)),
    focusPause: () => call('focusPause'),
    focusResume: () => call('focusResume'),
    focusStop: () => call('focusStop')
  };
})();
