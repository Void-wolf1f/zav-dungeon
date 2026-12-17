/**
 * ZAV LIVE DUNGEON — Graphics Settings & Mobile Performance Manager (V1.4.0.0)
 * Preset: Low, Medium, High, Custom, Auto Graphics, Performance Mode, FPS Limiter (30/45/60)
 * Tersimpan otomatis di localStorage perangkat pemain.
 */

export const STORAGE_KEY = 'zav_graphics_settings_v1';

export const GRAPHICS_PRESETS = {
  low: {
    id: 'low',
    label: 'Low',
    pixelRatio: 0.75,
    cullDistance: 36,
    fogEnabled: false,
    shadowsEnabled: false,
    maxPointLights: 0,
    maxVisibleMonsters: 16,
    fpsCap: 30,
    antialias: false
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    pixelRatio: 1.0,
    cullDistance: 62,
    fogEnabled: true,
    shadowsEnabled: false,
    maxPointLights: 4,
    maxVisibleMonsters: 30,
    fpsCap: 45,
    antialias: false
  },
  high: {
    id: 'high',
    label: 'High',
    pixelRatio: 1.5,
    cullDistance: 120,
    fogEnabled: true,
    shadowsEnabled: true,
    maxPointLights: 12,
    maxVisibleMonsters: 60,
    fpsCap: 60,
    antialias: true
  }
};

export function detectAutoPreset() {
  const mem = typeof navigator !== 'undefined' && navigator.deviceMemory ? navigator.deviceMemory : 4;
  const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  if (mem <= 3 || cores <= 4) return 'low';
  if (isMobile || mem <= 6) return 'medium';
  return 'high';
}

export function loadGraphicsSettings() {
  const defaults = {
    mode: 'auto',          // 'low' | 'medium' | 'high' | 'custom' | 'auto'
    performanceMode: false,
    fpsCap: 60,            // 30 | 45 | 60
    pixelRatio: 1.0,
    cullDistance: 62,
    fogEnabled: true,
    shadowsEnabled: false,
    maxPointLights: 4,
    maxVisibleMonsters: 30
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return resolveSettings(defaults);
    const parsed = JSON.parse(raw);
    return resolveSettings({ ...defaults, ...parsed });
  } catch (_) {
    return resolveSettings(defaults);
  }
}

export function saveGraphicsSettings(settings) {
  const resolved = resolveSettings(settings);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(resolved));
  } catch (_) {}
  return resolved;
}

export function resolveSettings(raw) {
  let base;
  if (raw.mode === 'auto') {
    base = { ...GRAPHICS_PRESETS[detectAutoPreset()] };
  } else if (GRAPHICS_PRESETS[raw.mode]) {
    base = { ...GRAPHICS_PRESETS[raw.mode] };
  } else {
    base = { ...GRAPHICS_PRESETS.medium };
  }

  const out = {
    mode: raw.mode || 'auto',
    performanceMode: Boolean(raw.performanceMode),
    fpsCap: [30, 45, 60].includes(Number(raw.fpsCap)) ? Number(raw.fpsCap) : base.fpsCap,
    pixelRatio: raw.mode === 'custom' ? Math.max(0.5, Math.min(2.0, Number(raw.pixelRatio) || base.pixelRatio)) : base.pixelRatio,
    cullDistance: raw.mode === 'custom' ? Math.max(20, Math.min(160, Number(raw.cullDistance) || base.cullDistance)) : base.cullDistance,
    fogEnabled: raw.mode === 'custom' ? Boolean(raw.fogEnabled) : base.fogEnabled,
    shadowsEnabled: raw.mode === 'custom' ? Boolean(raw.shadowsEnabled) : base.shadowsEnabled,
    maxPointLights: raw.mode === 'custom' ? Math.max(0, Math.min(16, Number(raw.maxPointLights) || 0)) : base.maxPointLights,
    maxVisibleMonsters: raw.mode === 'custom' ? Math.max(6, Math.min(60, Number(raw.maxVisibleMonsters) || 30)) : base.maxVisibleMonsters
  };

  // Performance Mode overrides heavy visual effects automatically!
  if (out.performanceMode) {
    out.pixelRatio = Math.min(out.pixelRatio, 0.75);
    out.cullDistance = Math.min(out.cullDistance, 38);
    out.fogEnabled = false;
    out.shadowsEnabled = false;
    out.maxPointLights = 0;
    out.maxVisibleMonsters = Math.min(out.maxVisibleMonsters, 16);
    out.fpsCap = Math.min(out.fpsCap, 30);
  }
  return out;
}
