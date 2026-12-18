(() => {
  'use strict';

  let deferredInstallPrompt = null;
  let registration = null;
  let updatePending = false;

  const THEME_STORAGE_KEY = 'gudangsembako-theme-v1';
  const THEMES = ['obsidian', 'abyss', 'crimson', 'forest', 'daylight', 'mint', 'sand', 'lavender', 'graphite', 'midnight', 'emerald', 'plum', 'slate', 'noir'];
  const THEME_LABELS = {
    obsidian: 'Obsidian — Hitam, Biru Navy, Maroon',
    abyss: 'Abyss — Hitam, Biru Navy, Sian',
    crimson: 'Crimson — Hitam, Maroon, Tembaga',
    forest: 'Forest — Hitam, Hijau Toska, Emas',
    daylight: 'Daylight — Bersih, Biru, Ungu',
    mint: 'Mint — Segar, Hijau Mint, Toska',
    sand: 'Sand — Hangat, Terakota, Teal',
    lavender: 'Lavender — Lembut, Ungu, Magenta',
    graphite: 'Graphite — Grafit, Perak, Champagne',
    midnight: 'Midnight — Malam, Biru, Emas',
    emerald: 'Emerald — Zamrud, Hijau, Emas',
    plum: 'Plum — Prem, Ungu, Amber',
    slate: 'Slate — Batu, Tembaga, Krem',
    noir: 'Noir — Hitam, Putih, Emas',
  };

  const byId = id => document.getElementById(id);
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = () => /Android/i.test(navigator.userAgent);
  const notify = (message, type = 'info') => window.showToast?.(message, type);

  function currentTheme() {
    const selected = document.documentElement.dataset.theme;
    return THEMES.includes(selected) ? selected : 'obsidian';
  }

  function syncThemeControls() {
    const selected = currentTheme();
    document.querySelectorAll('input[name="gudangsembako-theme"]').forEach(input => {
      input.checked = input.value === selected;
    });
    const trigger = byId('btn-open-theme');
    if (trigger) {
      const label = `Pilih tema warna. Saat ini: ${THEME_LABELS[selected]}`;
      trigger.setAttribute('aria-label', label);
      trigger.title = label;
    }
    const styles = getComputedStyle(document.documentElement);
    const background = styles.getPropertyValue('--site-bg').trim();
    const accent = styles.getPropertyValue('--site-accent').trim();
    const warm = styles.getPropertyValue('--site-warm').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
    const favicon = document.querySelector('link[rel="icon"]');
    if (favicon && background && accent && warm) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${background}"/><path d="M14 25 32 14l18 11v25H14V25Z" fill="none" stroke="${warm}" stroke-width="5" stroke-linejoin="round"/><path d="M25 50V34h14v16" fill="none" stroke="${accent}" stroke-width="5" stroke-linejoin="round"/></svg>`;
      favicon.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    }
  }

  function applyTheme(theme, persist = true) {
    if (!THEMES.includes(theme)) return;
    document.documentElement.dataset.theme = theme;
    if (persist) {
      try { localStorage.setItem(THEME_STORAGE_KEY, theme); } catch {}
    }
    syncThemeControls();
    window.dispatchEvent(new CustomEvent('gudangsembako:themechange', { detail: { theme } }));
  }

  window.openPwaTheme = () => {
    syncThemeControls();
    const dialog = byId('modal-theme');
    if (!dialog) return;
    if (window.openModal) window.openModal(dialog.id);
    else {
      dialog.classList.remove('hidden');
      document.body.classList.add('modal-open');
      dialog.querySelector('input[name="gudangsembako-theme"]')?.focus();
    }
  };

  document.addEventListener('change', event => {
    if (event.target?.matches('input[name="gudangsembako-theme"]')) applyTheme(event.target.value);
  });

  window.addEventListener('storage', event => {
    if (event.key !== THEME_STORAGE_KEY) return;
    applyTheme(THEMES.includes(event.newValue) ? event.newValue : 'obsidian', false);
  });

  syncThemeControls();

  function updateInstallVisibility() {
    const installed = isStandalone();
    byId('btn-install-pwa')?.classList.toggle('hidden', installed);
    byId('pwa-install-card')?.classList.toggle('hidden', installed);
  }

  function showInstallInstructions() {
    const ios = isIos();
    const android = isAndroid();
    byId('pwa-install-ios')?.classList.toggle('hidden', !ios);
    byId('pwa-install-android')?.classList.toggle('hidden', !android || ios);
    byId('pwa-install-desktop')?.classList.toggle('hidden', ios || android);
    const title = byId('pwa-install-title');
    if (title) title.textContent = ios ? 'Pasang di iPhone atau iPad' : android ? 'Pasang di Android' : 'Pasang GudangSembako';
  }

  function showUpdateDialog() {
    const dialog = byId('modal-pwa-update');
    if (!dialog) return;
    if (window.openModal) window.openModal(dialog.id);
    else {
      dialog.classList.remove('hidden');
      document.body.classList.add('modal-open');
    }
    byId('btn-pwa-update-apply')?.focus();
  }

  function hideUpdateDialog() {
    const dialog = byId('modal-pwa-update');
    if (!dialog) return;
    if (window.closeModal) window.closeModal(dialog.id);
    else {
      dialog.classList.add('hidden');
      document.body.classList.toggle('modal-open', document.querySelectorAll('[role="dialog"]:not(.hidden)').length > 0);
    }
  }

  window.openPwaInstall = async () => {
    if (isStandalone()) {
      notify('Aplikasi sudah terpasang di perangkat ini.', 'success');
      return;
    }
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        if (choice.outcome === 'accepted') {
          updateInstallVisibility();
          notify('Aplikasi ditambahkan ke perangkat.', 'success');
          return;
        }
      } catch {
        deferredInstallPrompt = null;
      }
    }
    showInstallInstructions();
    const dialog = byId('modal-pwa-install');
    if (dialog) {
      if (window.openModal) window.openModal(dialog.id);
      else {
        dialog.classList.remove('hidden');
        document.body.classList.add('modal-open');
      }
    }
  };

  window.checkPwaUpdate = async () => {
    if (!('serviceWorker' in navigator)) {
      notify('Browser ini belum mendukung pembaruan PWA.', 'info');
      return;
    }
    try {
      const current = registration || await navigator.serviceWorker.getRegistration();
      if (!current) {
        notify('Aplikasi belum terdaftar. Muat ulang halaman ini.', 'info');
        return;
      }
      registration = current;
      if (current.waiting) {
        showUpdateDialog();
        notify('Versi baru siap dipasang.', 'info');
        return;
      }
      await current.update();
      if (current.waiting) showUpdateDialog();
      else notify('Aplikasi sudah menggunakan versi terbaru.', 'success');
    } catch {
      notify('Pembaruan belum dapat diperiksa. Periksa koneksi internet.', 'error');
    }
  };

  window.dismissPwaUpdate = () => {
    hideUpdateDialog();
  };

  window.applyPwaUpdate = async () => {
    const current = registration || await navigator.serviceWorker?.getRegistration();
    const waiting = current?.waiting;
    if (!waiting) {
      notify('Tidak ada versi baru yang menunggu.', 'info');
      return;
    }
    updatePending = true;
    hideUpdateDialog();
    waiting.postMessage({ type: 'SKIP_WAITING' });
  };

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallVisibility();
    notify('GudangSembako berhasil dipasang.', 'success');
  });

  window.addEventListener('offline', () => byId('pwa-offline-banner')?.classList.remove('hidden'));
  window.addEventListener('online', () => {
    byId('pwa-offline-banner')?.classList.add('hidden');
    if (registration) registration.update().catch(() => {});
  });

  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    if (updatePending) window.location.reload();
  });

  updateInstallVisibility();
  if (!navigator.onLine) byId('pwa-offline-banner')?.classList.remove('hidden');

  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', async () => {
      try {
        registration = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
        if (registration.waiting) showUpdateDialog();
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdateDialog();
          });
        });
        await registration.update().catch(() => {});
      } catch {}
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && registration) registration.update().catch(() => {});
    });
  }
})();
