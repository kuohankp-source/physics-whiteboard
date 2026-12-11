// 效能面板＋自動壓力測試
// 開啟：連點左上角 5 下（2 秒內）、網址加 ?debug=1、或 Ctrl+Shift+P
(() => {
  'use strict';
  const API = () => window.__wbApi, WB = () => window.__wb;
  const T0 = performance.now();
  const LSget = (k, d) => { try { const v = localStorage.getItem('wb_perf_' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
  const LSset = (k, v) => { try { localStorage.setItem('wb_perf_' + k, JSON.stringify(v)); } catch (_) {} };
  const z = n => String(n).padStart(2, '0');
  const hms = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}:${z(Math.floor(s / 60) % 60)}:${z(s % 60)}`; };
  const r1 = v => v == null || isNaN(v) ? null : Math.round(v * 10) / 10;

  // ================= 量測 =================
  const S = { last: { page: null, undo: null, save: null }, lat: [], longCount: 0, fps: null, visible: false, test: null };
  const afterPaint = cb => requestAnimationFrame(() => setTimeout(cb, 0));
  window.__wbPerf = {
    begin(k) { const t = performance.now(); afterPaint(() => timing(k, performance.now() - t)); },
    set(k, v) { timing(k, v); },
  };
  function timing(k, v) {
    S.last[k] = v;
    if (S.test && k === 'page') S.test.pageTimes.push(v);
    if (k === 'page' && v > 500) logEvent(`換頁超過 500ms（${Math.round(v)} ms）`);
  }

  // 筆跡延遲：pointer 事件的 timeStamp 到下一個畫面畫完
  let latStart = null;
  function onInput(e) {
    if (!e.target || e.target.id !== 'cv' || latStart != null) return;
    latStart = e.timeStamp;
    afterPaint(() => { const d = performance.now() - latStart; latStart = null; if (d >= 0 && d < 5000) { S.lat.push(d); if (S.lat.length > 30) S.lat.shift(); } });
  }
  addEventListener('pointermove', onInput, { capture: true, passive: true });
  addEventListener('pointerdown', onInput, { capture: true, passive: true });

  // 長任務
  try {
    new PerformanceObserver(list => {
      for (const en of list.getEntries()) { S.longCount++; if (en.duration > 200) logEvent(`長任務 ${Math.round(en.duration)} ms`); }
    }).observe({ type: 'longtask', buffered: true });
    S.longOK = true;
  } catch (_) { S.longOK = false; }

  // 錯誤
  addEventListener('error', e => logEvent('程式錯誤：' + (e.message || '未知')));
  addEventListener('unhandledrejection', e => logEvent('程式錯誤（Promise）：' + ((e.reason && e.reason.message) || String(e.reason))));

  // FPS：面板開著、測試中、或記錄前取樣時才跑
  let fpsUsers = 0, fpsFrames = 0, fpsT = 0, fpsRaf = 0;
  function fpsLoop(t) { fpsFrames++; if (t - fpsT >= 1000) { S.fps = fpsFrames * 1000 / (t - fpsT); fpsFrames = 0; fpsT = t; if (S.test && performance.now() - S.test.t0 > 3000) S.test.fpsMin = Math.min(S.test.fpsMin, S.fps); } fpsRaf = requestAnimationFrame(fpsLoop); }
  function fpsOn() { if (fpsUsers++ === 0) { fpsFrames = 0; fpsT = performance.now(); fpsRaf = requestAnimationFrame(fpsLoop); } }
  function fpsOff() { if (--fpsUsers <= 0) { fpsUsers = 0; cancelAnimationFrame(fpsRaf); } }
  const sampleFps = () => new Promise(res => { fpsOn(); setTimeout(() => { fpsOff(); res(); }, 1100); });

  // 文件統計（點數有快取，不會每秒重算整份文件）
  const ptCache = new WeakMap();
  const isInk = el => el.localName === 'polyline' && !el.getAttribute('groupid');
  function ptsOf(el) {
    const a = el.getAttribute('points') || ''; const c = ptCache.get(el);
    if (c && c[0] === a.length) return c[1];
    const n = a.trim() ? a.trim().split(/\s+/).length : 0; ptCache.set(el, [a.length, n]); return n;
  }
  function stats() {
    const wb = WB(); const d = wb && wb.doc; if (!d) return {};
    let strokes = 0, points = 0, curStrokes = 0, curObjs = 0;
    d.pages.forEach((p, i) => {
      for (const el of p.children) {
        if (isInk(el)) { strokes++; points += ptsOf(el); if (i === wb.cur) curStrokes++; }
        else if (i === wb.cur) curObjs++;
      }
    });
    const m = performance.memory;
    const lat = S.lat.length ? S.lat : null;
    return {
      runtime: performance.now() - T0, pages: d.pages.length, loaded: d.pages.length, strokes, points, curStrokes, curObjs,
      mem: m ? m.usedJSHeapSize / 1048576 : null, memLimit: m ? m.jsHeapSizeLimit / 1048576 : null,
      fps: S.fps, latAvg: lat ? lat.reduce((a, b) => a + b, 0) / lat.length : null, latMax: lat ? Math.max(...lat) : null,
      page: S.last.page, undo: S.last.undo, save: S.last.save, longCount: S.longOK ? S.longCount : null,
    };
  }
  function deviceInfo() {
    const n = navigator, cv = document.getElementById('cv');
    return [
      ['版本', (API() && API().version) || '—'], ['瀏覽器', n.userAgent],
      ['記憶體（裝置）', n.deviceMemory ? n.deviceMemory + ' GB' : 'N/A'], ['CPU 核心', n.hardwareConcurrency || 'N/A'],
      ['螢幕', `${screen.width}×${screen.height}，視窗 ${innerWidth}×${innerHeight}，縮放 ${devicePixelRatio}`],
      ['畫布實際尺寸', cv ? `${cv.width}×${cv.height}` : 'N/A'],
      ['顯示模式', matchMedia('(display-mode: fullscreen)').matches ? '全螢幕 App' : matchMedia('(display-mode: standalone)').matches ? '獨立視窗 App' : '瀏覽器'],
      ['螢幕不休眠', window.__wbWakeLock ? (window.__wbWakeLock() ? '開啟' : '未開啟') : 'N/A'], ['資料保留', window.__wbPersist || 'N/A'],
    ];
  }

  // ================= 紀錄（IndexedDB）=================
  let dbP = null;
  const db = () => dbP || (dbP = new Promise((res, rej) => { const r = indexedDB.open('wb-perf', 1); r.onupgradeneeded = () => r.result.createObjectStore('log', { autoIncrement: true }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = (mode, fn) => db().then(d => new Promise((res, rej) => { const t = d.transaction('log', mode), st = t.objectStore('log'); const q = fn(st); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); })).catch(() => undefined);
  const COLS = ['時間', '測試名稱', '紀錄類型', '事件說明', '執行時間', '總頁數', '已載入頁數', '總筆劃數', '總點數', '目前頁筆劃數', '目前頁物件數', '記憶體用量 MB', '記憶體上限 MB', 'FPS', '筆跡延遲平均 ms', '筆跡延遲最大 ms', '上次換頁 ms', '上次復原 ms', '上次存檔 ms', '長任務累計次數'];
  function nowStr() { const d = new Date(); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; }
  function testName() { const n = LSget('name', ''); return S.test ? (n ? n + '｜' : '') + S.test.label : n; }
  function row(type, note) {
    const s = stats();
    return [nowStr(), testName(), type, note || '', hms(s.runtime), s.pages, s.loaded, s.strokes, s.points, s.curStrokes, s.curObjs,
      r1(s.mem), r1(s.memLimit), r1(s.fps), r1(s.latAvg), r1(s.latMax), r1(s.page), r1(s.undo), r1(s.save), s.longCount];
  }
  let lastEventAt = 0;
  function logEvent(note) { const t = performance.now(); if (t - lastEventAt < 300) return; lastEventAt = t; tx('readwrite', st => st.add(row('事件', note))); }
  async function logTimed(note) { if (!S.visible && !S.test) await sampleFps(); tx('readwrite', st => st.add(row('定時', note))); }

  let timer = 0;
  function schedule() {
    clearInterval(timer);
    let min = LSget('interval', 5); if (S.test) min = Math.min(min, 1);
    timer = setInterval(() => logTimed(), min * 60000);
  }
  schedule();

  async function exportCsv() {
    const rows = await tx('readonly', st => st.getAll()) || [];
    if (!rows.length) return API().msg('還沒有任何紀錄', 2500);
    const esc = v => { const t = v == null ? 'N/A' : String(v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const csv = '﻿' + [COLS, ...rows].map(r => r.map(esc).join(',')).join('\r\n');
    const d = new Date(), name = `效能紀錄_${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}.csv`;
    API().deliver(new Blob([csv], { type: 'text/csv' }), name, 'CSV', { 'text/csv': ['.csv'] });
  }
  function clearLog() {
    API().modal('<h3>清除所有效能紀錄？</h3><p>清除後無法復原。要保留的話請先匯出 CSV。</p>', [['取消'], ['清除', () => { tx('readwrite', st => st.clear()).then(() => { API().msg('已清除效能紀錄', 2000); refreshCount(); }); }, 1]]);
  }

  // ================= 面板 =================
  const css = document.createElement('style');
  css.textContent = `
#perfPanel{box-sizing:border-box;position:fixed;left:8px;top:66px;z-index:35;width:440px;max-width:calc(100vw - 16px);max-height:calc(100vh - 150px);overflow:auto;display:none;
  background:rgba(18,20,24,.93);color:#e8e8e8;border-radius:12px;padding:10px 12px;font:13px/1.45 "Noto Sans TC","Microsoft JhengHei",sans-serif;box-shadow:0 4px 20px rgba(0,0,0,.6);touch-action:pan-y}
#perfPanel h4{margin:2px 0 6px;font-size:15px;display:flex;justify-content:space-between;align-items:center}
#perfPanel table{border-collapse:collapse;width:100%}
#perfPanel td{padding:1px 6px 1px 0;vertical-align:top}
#perfPanel td:first-child{color:#9aa4b2;white-space:nowrap}
#perfPanel .row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}
#perfPanel button,#perfPanel select,#perfPanel input{font:inherit;font-size:14px;height:34px;border-radius:8px;border:1px solid #556;background:#2a2e36;color:#eee;padding:0 10px}
#perfPanel input[type=text]{flex:1;min-width:120px}
#perfPanel button.pri{background:#3d63d8;border-color:#3d63d8}
#perfPanel button.warn{background:#c62828;border-color:#c62828}
#perfPanel .sec{border-top:1px solid #3a3f48;margin-top:8px;padding-top:6px}
#perfPanel .note{color:#9aa4b2;font-size:12px}
#perfPanel details summary{cursor:pointer;color:#9aa4b2}`;
  document.head.appendChild(css);
  const panel = document.createElement('div');
  panel.id = 'perfPanel';
  panel.innerHTML = `
<h4>效能面板 <button id="pfClose">關閉</button></h4>
<table id="pfTable"></table>
<details><summary>裝置資訊</summary><table id="pfDev"></table></details>
<div class="sec">
  <div class="row">測試名稱／備註 <input type="text" id="pfName" placeholder="例如：實際上課 12/15"></div>
  <div class="row">定時記錄每 <select id="pfInt"><option value="1">1</option><option value="5">5</option><option value="10">10</option></select> 分鐘
    <span class="note" id="pfCount"></span></div>
  <div class="row"><button id="pfMark">記錄一筆</button><button id="pfCsv" class="pri">匯出 CSV</button><button id="pfClear">清除紀錄</button></div>
</div>
<div class="sec" id="pfTest">
  <b>自動壓力測試</b> <span class="note">在副本上執行，不會改到你的檔案</span>
  <div class="row">劇本 <select id="tScen">
    <option value="A">A 閒置</option><option value="B">B 單頁狂寫</option><option value="C">C 來回翻頁</option><option value="D" selected>D 模擬上課</option></select>
    速度 <select id="tSpeed"><option>1</option><option>2</option><option>5</option><option selected>10</option><option>30</option><option>60</option></select> 倍</div>
  <div class="row">素材 <select id="tSrc"><option value="copy">目前白板的副本</option><option value="file">選一個 .ezwrite 檔（副本）</option><option value="blank">空白文件</option></select>
    <input type="file" id="tFile" style="display:none"></div>
  <div class="row" id="tOpts"></div>
  <div class="row"><button id="tStart" class="pri">開始測試</button><button id="tStop" class="warn" style="display:none">停止</button><span id="tStatus" class="note"></span></div>
  <div id="tSummary"></div>
</div>`;
  document.body.appendChild(panel);
  const $ = id => document.getElementById(id);
  const OPTS = {
    A: [['dur', '執行時間（分鐘）', 60]],
    B: [['dur', '執行時間（分鐘）', 30], ['spm', '每分鐘筆數', 30]],
    C: [['flips', '翻頁次數', 200], ['gap', '每幾秒翻一頁', 2]],
    D: [['dur', '執行時間（分鐘）', 180], ['pages', '頁數', 40], ['spp', '每頁筆數', 20]],
  };
  function renderOpts() {
    const sc = $('tScen').value, saved = LSget('opts', {});
    $('tOpts').innerHTML = OPTS[sc].map(([k, label, def]) => `${label} <input type="number" data-k="${k}" min="1" value="${(saved[sc] || {})[k] || def}" style="width:80px">`).join(' ');
  }
  $('tScen').onchange = renderOpts; renderOpts();
  $('pfName').value = LSget('name', '');
  $('pfName').oninput = () => LSset('name', $('pfName').value.trim());
  $('pfInt').value = String(LSget('interval', 5));
  $('pfInt').onchange = () => { LSset('interval', +$('pfInt').value); schedule(); };
  $('pfMark').onclick = () => { logTimed('手動記錄').then(() => setTimeout(refreshCount, 200)); API().msg('已記錄一筆', 1200); };
  $('pfCsv').onclick = exportCsv;
  $('pfClear').onclick = clearLog;
  $('pfClose').onclick = () => toggle(false);
  $('tSrc').onchange = () => { if ($('tSrc').value === 'file') $('tFile').click(); };
  $('tFile').onchange = () => { const f = $('tFile').files[0]; $('tStatus').textContent = f ? '素材：' + f.name : ''; if (!f) $('tSrc').value = 'copy'; };
  $('tStart').onclick = startTest;
  $('tStop').onclick = () => { if (S.test) S.test.stop = '手動停止'; };
  panel.addEventListener('pointerdown', e => e.stopPropagation());

  const fmt = (v, u = '') => v == null || isNaN(v) ? 'N/A' : (Math.round(v * 10) / 10) + u;
  function refresh() {
    const s = stats();
    const rows = [
      ['執行時間', hms(s.runtime)], ['總頁數／已載入', `${s.pages} ／ ${s.loaded}（目前所有頁面都常駐記憶體）`],
      ['全部筆劃／點數', `${s.strokes} ／ ${s.points}`], ['目前頁 筆劃／物件', `${s.curStrokes} ／ ${s.curObjs}`],
      ['記憶體', s.mem == null ? 'N/A' : `${fmt(s.mem)} MB ／ 上限 ${fmt(s.memLimit)} MB`], ['FPS', fmt(s.fps)],
      ['筆跡延遲（近 30 筆）', s.latAvg == null ? 'N/A（寫幾筆後出現）' : `平均 ${fmt(s.latAvg)} ms，最大 ${fmt(s.latMax)} ms`],
      ['上次換頁', fmt(s.page, ' ms')], ['上次復原', fmt(s.undo, ' ms')], ['上次存檔', fmt(s.save, ' ms')],
      ['長任務（>50ms）', s.longCount == null ? 'N/A' : s.longCount + ' 次'],
    ];
    $('pfTable').innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  }
  function refreshCount() { tx('readonly', st => st.count()).then(n => { $('pfCount').textContent = n != null ? `已存 ${n} 筆` : ''; }); }
  let uiTimer = 0;
  function toggle(on) {
    on = on == null ? !S.visible : on; if (on === S.visible) return;
    S.visible = on; panel.style.display = on ? 'block' : 'none';
    if (on) {
      fpsOn(); refresh(); refreshCount(); uiTimer = setInterval(refresh, 1000);
      const esc = v => String(v).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
      $('pfDev').innerHTML = deviceInfo().map(r => `<tr><td>${r[0]}</td><td>${esc(r[1])}</td></tr>`).join('');
    } else { fpsOff(); clearInterval(uiTimer); }
  }

  // 開關方式：左上角連點 5 下（這一區的觸碰不會變成筆跡）
  let taps = [];
  addEventListener('pointerdown', e => {
    if (e.clientX > 60 || e.clientY > 60 || !e.isTrusted) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const t = performance.now(); taps = taps.filter(x => t - x < 2000); taps.push(t);
    if (taps.length >= 5) { taps = []; toggle(); }
  }, { capture: true });
  addEventListener('keydown', e => { if (e.ctrlKey && e.shiftKey && (e.key === 'P' || e.key === 'p')) { e.preventDefault(); toggle(); } });
  if (new URLSearchParams(location.search).get('debug') === '1') toggle(true);

  // ================= 壓力測試 =================
  const PALETTE = ['rgba(255,23,23,1.0)', 'rgba(255,241,118,1.0)', 'rgba(255,255,255,1.0)', 'rgba(118,255,122,1.0)', 'rgba(255,152,0,1.0)', 'rgba(80,170,255,1.0)'];
  const WIDTHS = [2, 3, 3, 4, 6];
  const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
  const frame = () => new Promise(r => requestAnimationFrame(() => r()));
  let pid = 5000;
  function client(p) { const r = API().canvas.getBoundingClientRect(); return [r.left + p[0] * r.width / 1920, r.top + p[1] * r.height / 1080]; }
  function fire(type, id, p) {
    const [x, y] = client(p);
    API().canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, width: 8, height: 8, pressure: .5,
      button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
  }
  // 走跟手寫一樣的路徑：送出 pointerdown／move／up 給畫布
  async function drag(pts) {
    const id = ++pid, k = Math.max(2, Math.round(2 * S.test.speed));
    fire('pointerdown', id, pts[0]);
    for (let i = 1; i < pts.length; i++) { fire('pointermove', id, pts[i]); if (i % k === 0) await frame(); }
    fire('pointerup', id, pts[pts.length - 1]); await frame();
  }
  function curve(n) {
    n = n || Math.round(rnd(20, 200));
    let x = rnd(150, 1700), y = rnd(100, 850), a = rnd(0, 6.28), da = rnd(-.08, .08); const step = rnd(3, 8), pts = [[x, y]];
    for (let i = 1; i < n; i++) {
      da += rnd(-.03, .03); da = Math.max(-.15, Math.min(.15, da)); a += da;
      x += Math.cos(a) * step; y += Math.sin(a) * step;
      if (x < 40 || x > 1880) { a = Math.PI - a; x = Math.max(40, Math.min(1880, x)); }
      if (y < 40 || y > 960) { a = -a; y = Math.max(40, Math.min(960, y)); }
      pts.push([x, y]);
    }
    return pts;
  }
  const line = (a, b, n = 12) => Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * i / (n - 1), a[1] + (b[1] - a[1]) * i / (n - 1)]);
  async function penStroke() { API().setTool('pen'); API().setPen(pick(PALETTE), pick(WIDTHS)); await drag(curve()); S.test.strokes++; }
  async function eraseStroke() { API().eraseMode = 'stroke'; API().setTool('erase'); const y = rnd(150, 850); await drag(line([rnd(100, 600), y], [rnd(1200, 1800), y + rnd(-100, 100)], 40)); API().setTool('pen'); }
  async function addLine() { API().setTool('line'); await drag(line([rnd(200, 900), rnd(150, 850)], [rnd(1000, 1700), rnd(150, 850)])); API().setTool('pen'); }
  async function addShape() { API().setShape(pick(['circle', 'ellipse', 'slope', 'rect'])); API().setTool('shape'); const a = [rnd(200, 1300), rnd(150, 600)]; await drag(line(a, [a[0] + rnd(150, 400), a[1] + rnd(120, 300)])); API().setTool('pen'); }
  async function addImage() {
    const c = document.createElement('canvas'); c.width = 900; c.height = 560; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 900, 560); g.addColorStop(0, '#234'); g.addColorStop(1, '#a52'); x.fillStyle = g; x.fillRect(0, 0, 900, 560);
    x.fillStyle = '#fff'; x.font = 'bold 60px sans-serif'; x.fillText('測試圖片 ' + (S.test.images + 1), 60, 120);
    for (let i = 0; i < 40; i++) { x.strokeStyle = pick(PALETTE); x.beginPath(); x.arc(rnd(0, 900), rnd(150, 560), rnd(10, 80), 0, 7); x.stroke(); }
    await API().testImage(c); S.test.images++;
  }
  async function wait(ms) { const end = performance.now() + ms / S.test.speed; while (performance.now() < end) { if (S.test.stop) return; await new Promise(r => setTimeout(r, Math.min(200, end - performance.now()))); } }
  const timeUp = () => S.test.stop || (S.test.dur && (performance.now() - S.test.t0) * S.test.speed >= S.test.dur);

  const SCEN = {
    async A() { while (!timeUp()) await wait(1000); },
    async B(o) {
      const gap = 60000 / o.spm; let n = 0;
      while (!timeUp()) { n++; if (n % 10 === 0) await eraseStroke(); else if (n % 15 === 0) API().undo(); else await penStroke(); await wait(gap); }
    },
    async C(o) {
      for (let i = 0; i < o.flips && !S.test.stop; i++) { const wb = WB(); API().gotoPage((wb.cur + 1) % wb.doc.pages.length); S.test.flips++; await wait(o.gap * 1000); }
    },
    async D(o) {
      const pages = WB().doc.pages.length, perPage = S.test.dur / pages, gap = perPage / (o.spp + 4);
      for (let p = 0; p < pages && !timeUp(); p++) {
        API().gotoPage(p);
        for (let j = 0; j < o.spp && !timeUp(); j++) {
          await penStroke();
          if (j === 5) await addLine();
          if (j === 10) await addShape();
          if (j === 12 && p % 5 === 0) await addImage();
          if (j === 15 && Math.random() < .3) API().undo();
          if (j === 17 && Math.random() < .3) await eraseStroke();
          await wait(gap);
        }
        if (p % 4 === 3 && p > 0 && !timeUp()) { // 翻回前面的頁面補寫
          API().gotoPage(Math.floor(rnd(0, p))); await wait(gap); await penStroke(); await penStroke(); API().undo(); await wait(gap);
        }
      }
    },
  };

  async function startTest() {
    if (S.test) return;
    const sc = $('tScen').value, speed = +$('tSpeed').value, src = $('tSrc').value, o = {};
    panel.querySelectorAll('#tOpts input').forEach(i => { o[i.dataset.k] = Math.max(1, +i.value || 1); });
    const saved = LSget('opts', {}); saved[sc] = o; LSset('opts', saved);
    $('tStatus').textContent = '準備測試文件…'; $('tSummary').innerHTML = '';
    let d;
    try {
      if (src === 'file') { const f = $('tFile').files[0]; if (!f) { $('tStatus').textContent = '請先選檔案'; return; } d = await API().docFromFile(f); }
      else if (src === 'blank') d = API().blankDoc();
      else d = await API().cloneDoc();
    } catch (err) { $('tStatus').textContent = '讀取失敗：' + err.message; return; }
    API().testSwap(d);
    const want = sc === 'D' ? o.pages : sc === 'C' ? Math.max(2, WB().doc.pages.length) : 1;
    while (WB().doc.pages.length < want) API().addPage(WB().doc.pages.length - 1);
    API().gotoPage(0); API().clearHist();
    S.test = { label: `壓力測試 ${sc} ×${speed}`, sc, speed, dur: o.dur ? o.dur * 60000 : 0, t0: performance.now(), stop: null, pageTimes: [], fpsMin: Infinity, mem: [], strokes: 0, images: 0, flips: 0 };
    const t = S.test, memNow = () => performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null;
    t.memStart = memNow(); fpsOn(); schedule();
    $('tStart').style.display = 'none'; $('tStop').style.display = '';
    logEvent(`測試開始：劇本 ${sc}，${speed} 倍速，${JSON.stringify(o)}`);
    const st = setInterval(() => {
      const m = memNow(); if (m != null) t.mem.push(m);
      const sim = (performance.now() - t.t0) * t.speed;
      $('tStatus').textContent = `執行中：模擬時間 ${hms(sim)}${t.dur ? ' / ' + hms(t.dur) : ''}，實際 ${hms(performance.now() - t.t0)}，筆劃 ${t.strokes}`;
    }, 1000);
    try { await SCEN[sc](o); } catch (err) { t.stop = '錯誤：' + err.message; }
    clearInterval(st); fpsOff();
    const reason = t.stop || (t.dur && (performance.now() - t.t0) * t.speed >= t.dur ? '時間到' : '劇本跑完');
    const s = stats(), memEnd = memNow(); if (memEnd != null) t.mem.push(memEnd);
    const pt = t.pageTimes, avg = pt.length ? pt.reduce((a, b) => a + b, 0) / pt.length : null;
    const sum = [
      ['結束原因', reason], ['實際執行', hms(performance.now() - t.t0)], ['模擬時間', hms((performance.now() - t.t0) * t.speed)],
      ['記憶體 開始 → 結束', t.memStart == null ? 'N/A' : `${fmt(t.memStart)} → ${fmt(memEnd)} MB`],
      ['記憶體最高', t.mem.length ? fmt(Math.max(...t.mem)) + ' MB' : 'N/A'],
      ['換頁耗時 平均／最大', pt.length ? `${fmt(avg)} ／ ${fmt(Math.max(...pt))} ms（${pt.length} 次）` : '沒有換頁'],
      ['FPS 最低', t.fpsMin === Infinity ? 'N/A' : fmt(t.fpsMin)], ['總筆劃數', s.strokes], ['總頁數', s.pages],
    ];
    logEvent(`測試結束（${reason}）：${sum.slice(3).map(r => r[0] + ' ' + r[1]).join('；')}`);
    await logTimed('測試結束');
    S.test = null; schedule();
    $('tStart').style.display = ''; $('tStop').style.display = 'none'; $('tStatus').textContent = '';
    $('tSummary').innerHTML = `<div class="sec"><b>測試摘要：劇本 ${t.sc}，${t.speed} 倍速</b><table>${sum.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>
      <div class="row"><button id="tCsv" class="pri">匯出 CSV</button><button id="tBack">回到我的白板</button></div>
      <div class="note">畫面上現在是測試副本，按「回到我的白板」換回原本的內容。</div></div>`;
    $('tCsv').onclick = exportCsv;
    $('tBack').onclick = () => { API().testSwap(null); $('tSummary').querySelector('.note').textContent = '已回到你的白板。'; $('tBack').remove(); };
    toggle(true); refreshCount();
  }
})();
