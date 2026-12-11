// 安裝版（PWA）功能：更新提示、螢幕不休眠、要求保留資料
(() => {
  'use strict';
  const $ = id => document.getElementById(id);

  // ---- 更新提示 ----
  const bar = document.createElement('div');
  bar.id = 'updbar';
  bar.innerHTML = '有新版本，<b>點此更新</b>';
  bar.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:40;display:none;background:#3d63d8;color:#fff;font-size:18px;padding:10px 22px;border-radius:24px;box-shadow:0 4px 18px rgba(0,0,0,.6);cursor:pointer';
  document.body.appendChild(bar);
  let waiting = null, wantReload = false;
  function showUpdate(w) { waiting = w; bar.style.display = 'block'; }
  bar.addEventListener('click', () => {
    if (!waiting) return;
    bar.innerHTML = '更新中…';
    try { window.__wbFlushAutosave && window.__wbFlushAutosave(); } catch (_) {}
    wantReload = true;
    waiting.postMessage('SKIP_WAITING');
  });
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading || !wantReload) return; reloading = true; location.reload(); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing; if (!nw) return;
        nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate(nw); });
      });
      // 開著的時候每 30 分鐘、以及回到畫面時檢查一次新版本
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(err => console.warn('service worker 註冊失敗', err));
  }

  // ---- 螢幕不休眠（Wake Lock）----
  let lock = null;
  async function keepAwake() {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible' || lock) return;
    try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch (_) {}
  }
  keepAwake();
  document.addEventListener('visibilitychange', keepAwake);
  document.addEventListener('pointerdown', keepAwake, { passive: true }); // 有些瀏覽器要碰過畫面才允許
  window.__wbWakeLock = () => !!lock;

  // ---- 要求瀏覽器保留資料 ----
  window.__wbPersist = 'N/A';
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persisted().then(p => p || navigator.storage.persist()).then(p => { window.__wbPersist = p ? '已保留' : '未保留'; }).catch(() => {});
  }
})();

// ---- 全螢幕備援按鈕：不在全螢幕時才出現在右上角 ----
(() => {
  const b = document.createElement('button');
  b.id = 'fsbtn'; b.title = '全螢幕'; b.textContent = '⛶ 全螢幕';
  b.style.cssText = 'position:fixed;top:8px;right:8px;z-index:20;display:none;font:inherit;font-size:15px;height:40px;padding:0 12px;border:0;border-radius:10px;background:rgba(238,238,234,.85);color:#1d1f1d';
  document.body.appendChild(b);
  const isFs = () => document.fullscreenElement || document.webkitFullscreenElement || matchMedia('(display-mode: fullscreen)').matches;
  const sync = () => { b.style.display = isFs() || window.WBApp ? 'none' : 'block'; };
  b.addEventListener('click', () => { const el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen; if (f) { try { const r = f.call(el); r && r.catch && r.catch(() => {}); } catch (_) {} } });
  document.addEventListener('fullscreenchange', sync); document.addEventListener('webkitfullscreenchange', sync);
  matchMedia('(display-mode: fullscreen)').addEventListener?.('change', sync);
  sync();
})();
