(() => {
    'use strict';

    const STORAGE_KEY = 'gudangsembako-control-v1';
    const THEME_KEY = 'gudangsembako-theme-v1';
    const LANGUAGE_KEY = 'gudangsembako-language-v1';
    const CHANNEL_NAME = 'gudangsembako-control';

    const THEMES = ['obsidian', 'abyss', 'crimson', 'forest', 'daylight', 'mint', 'sand', 'lavender', 'graphite', 'midnight', 'emerald', 'plum', 'slate', 'noir'];
    const MODULE_KEYS = ['dashboard', 'inventory', 'containers', 'stockcard', 'autoorder', 'outstanding', 'assets', 'bincard', 'cloud', 'summary', 'live3d'];

    const DEFAULTS = Object.freeze({
        version: 1,
        identity: {
            warehouseLabel: '',
            announcement: '',
        },
        appearance: {
            defaultTheme: 'obsidian',
            defaultLanguage: 'id',
            density: 'comfortable',
            animations: true,
        },
        modules: Object.fromEntries(MODULE_KEYS.map(key => [key, true])),
        extras: {
            themeButton: true,
            languageButton: true,
            installButton: true,
            refreshButton: true,
            exportAllButton: true,
            scanner: true,
            photoInput: true,
        },
        operator: {
            simpleMode: true,
            scanner: true,
            outstandingTab: true,
            assetsTab: true,
            activityTimeline: true,
            kpiStrip: true,
        },
        storage: {
            debounceMs: 450,
            lazyPanels: true,
        },
        security: {
            idleLockMinutes: 0,
            lockOnHidden: false,
        },
        history: {
            allowEdit: false,
        },
        live3d: {
            quality: 'high',
            autoRotate: false,
            showOperators: true,
            showLabels: true,
            cutaway: true,
            containerPreset: 'auto',
        },
    });

    const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

    function clone(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function normalize(raw) {
        const base = clone(DEFAULTS);
        if (!isPlainObject(raw)) return base;
        const merge = (target, source) => {
            for (const key of Object.keys(target)) {
                const current = target[key];
                const next = source[key];
                if (isPlainObject(current)) {
                    if (isPlainObject(next)) merge(current, next);
                } else if (typeof current === 'boolean') {
                    if (typeof next === 'boolean') target[key] = next;
                } else if (typeof current === 'number') {
                    if (typeof next === 'number' && Number.isFinite(next)) target[key] = next;
                } else if (typeof current === 'string') {
                    if (typeof next === 'string') target[key] = next;
                }
            }
        };
        merge(base, raw);
        if (!THEMES.includes(base.appearance.defaultTheme)) base.appearance.defaultTheme = 'obsidian';
        if (!['compact', 'comfortable', 'spacious'].includes(base.appearance.density)) base.appearance.density = 'comfortable';
        if (!['low', 'medium', 'high'].includes(base.live3d.quality)) base.live3d.quality = 'high';
        if (!['auto', '20', '40'].includes(base.live3d.containerPreset)) base.live3d.containerPreset = 'auto';
        base.storage.debounceMs = Math.min(2000, Math.max(120, Math.round(base.storage.debounceMs)));
        base.security.idleLockMinutes = Math.min(240, Math.max(0, Math.round(base.security.idleLockMinutes)));
        return base;
    }

    let current = null;
    let channel = null;
    try { channel = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL_NAME) : null; } catch { channel = null; }

    function read() {
        if (current) return current;
        let raw = null;
        try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { raw = null; }
        current = normalize(raw);
        return current;
    }

    function persist(next, silent) {
        current = normalize(next);
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(current)); } catch {}
        if (!silent) {
            try { channel?.postMessage({ type: 'update', settings: current }); } catch {}
            window.dispatchEvent(new CustomEvent('gudangsembako:controlchange', { detail: { settings: current } }));
        }
        apply();
    }

    function setPath(target, path, value) {
        const parts = String(path).split('.').filter(Boolean);
        if (!parts.length) return target;
        let cursor = target;
        for (let index = 0; index < parts.length - 1; index += 1) {
            const key = parts[index];
            if (!isPlainObject(cursor[key])) cursor[key] = {};
            cursor = cursor[key];
        }
        cursor[parts[parts.length - 1]] = value;
        return target;
    }

    function getPath(target, path) {
        return String(path).split('.').filter(Boolean).reduce((value, key) => (
            value && typeof value === 'object' ? value[key] : undefined
        ), target);
    }

    function visibility(id, visible) {
        const node = document.getElementById(id);
        if (node) node.classList.toggle('hidden', !visible);
    }

    function ensureBanner() {
        const host = document.getElementById('control-announcement');
        if (host) return host;
        const header = document.querySelector('header');
        if (!header) return null;
        const banner = document.createElement('div');
        banner.id = 'control-announcement';
        banner.className = 'hidden mx-3 mt-2 rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-2 text-center text-[11px] font-bold text-amber-900';
        banner.setAttribute('role', 'status');
        header.insertAdjacentElement('afterend', banner);
        return banner;
    }

    function apply() {
        const settings = read();
        const root = document.documentElement;
        root.dataset.density = settings.appearance.density;
        root.dataset.animations = settings.appearance.animations ? 'on' : 'off';
        document.body?.classList.toggle('operator-simple', settings.operator.simpleMode);

        for (const key of MODULE_KEYS) {
            const enabled = settings.modules[key] !== false;
            visibility(`ctab-${key}`, enabled);
            if (!enabled) visibility(`cpanel-${key}`, false);
        }

        visibility('btn-open-theme', settings.extras.themeButton);
        visibility('btn-language', settings.extras.languageButton);
        visibility('btn-install-pwa', settings.extras.installButton);
        visibility('btn-global-refresh', settings.extras.refreshButton);
        const exportAll = document.querySelector('[data-control-export-all]') || document.querySelector('button[onclick="exportAllWorkbook()"]');
        if (exportAll) exportAll.classList.toggle('hidden', !settings.extras.exportAllButton);

        const scannerButton = document.querySelector('button[onclick="toggleCameraScanner()"]');
        if (scannerButton) scannerButton.classList.toggle('hidden', !(settings.extras.scanner && settings.operator.scanner));
        visibility('ftab-outstanding', settings.operator.outstandingTab);
        visibility('ftab-assets', settings.operator.assetsTab);

        const activeHidden = [...document.querySelectorAll('.tab-strip button[aria-pressed="true"]')]
            .find(button => button.classList.contains('hidden'));
        if (activeHidden) {
            const next = [...document.querySelectorAll('.tab-strip button')].find(button => !button.classList.contains('hidden'));
            next?.click();
        }

        const banner = ensureBanner();
        if (banner) {
            const text = settings.identity.announcement.trim();
            banner.textContent = text;
            banner.classList.toggle('hidden', !text);
        }

        if (!localStorage.getItem(THEME_KEY) && THEMES.includes(settings.appearance.defaultTheme)) {
            root.dataset.theme = settings.appearance.defaultTheme;
            try { localStorage.setItem(THEME_KEY, settings.appearance.defaultTheme); } catch {}
            window.dispatchEvent(new CustomEvent('gudangsembako:themechange', { detail: { theme: settings.appearance.defaultTheme } }));
        }
        if (!localStorage.getItem(LANGUAGE_KEY) && ['id', 'zh'].includes(settings.appearance.defaultLanguage)) {
            try { localStorage.setItem(LANGUAGE_KEY, settings.appearance.defaultLanguage); } catch {}
            window.applyLanguage?.();
        }
        window.applyGudangControlExtras?.(settings);
    }

    function save(patch, silent) {
        const next = clone(read());
        if (typeof patch === 'function') patch(next);
        else if (isPlainObject(patch)) {
            for (const [path, value] of Object.entries(patch)) setPath(next, path, value);
        }
        persist(next, silent);
    }

    function reset() {
        persist(clone(DEFAULTS));
    }

    function exportSettings() {
        return {
            app: 'GudangSembako',
            kind: 'control-settings',
            version: 1,
            exportedAt: new Date().toISOString(),
            settings: clone(read()),
        };
    }

    function importSettings(payload) {
        const candidate = isPlainObject(payload?.settings) ? payload.settings : payload;
        if (!isPlainObject(candidate)) throw new Error('Format pengaturan tidak dikenali.');
        persist(normalize(candidate));
        return read();
    }

    channel?.addEventListener('message', event => {
        if (event.data?.type !== 'update' || !isPlainObject(event.data.settings)) return;
        current = normalize(event.data.settings);
        apply();
    });

    window.addEventListener('storage', event => {
        if (event.key !== STORAGE_KEY) return;
        let next = null;
        try { next = JSON.parse(event.newValue || 'null'); } catch { next = null; }
        current = normalize(next);
        apply();
    });

    window.GudangControl = {
        STORAGE_KEY,
        THEMES,
        MODULE_KEYS,
        DEFAULTS,
        get: () => clone(read()),
        getValue: path => getPath(read(), path),
        set: (path, value) => save({ [path]: value }),
        save,
        reset,
        apply,
        exportSettings,
        importSettings,
        normalize,
    };

    const boot = () => {
        apply();
        window.addEventListener('gudangsembako:controlchange', apply);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
})();
