'use strict';

const fs = require('fs');
const path = require('path');

/**
 * ZAV LIVE DUNGEON — Persistent Trigger, Gift, Milestone & Effect Manager (V1.7.0.0)
 * Semua perubahan dari Admin Dashboard divalidasi server dan disimpan permanen ke data/triggers.json.
 */

const DATA_DIR = path.join(__dirname, '..', 'data');
const CONFIG_PATH = path.join(DATA_DIR, 'triggers.json');

const EFFECT_CATALOG = [
  { id: 'heal', label: 'Heal HP Party/Player', category: 'buff', params: ['value'], defaultVal: 60 },
  { id: 'shield', label: 'Shield / Pelindung', category: 'buff', params: ['value', 'durationSec'], defaultVal: 50, defaultDur: 10 },
  { id: 'damage_boost', label: 'Damage Boost', category: 'buff', params: ['multiplier', 'durationSec'], defaultMult: 1.5, defaultDur: 15 },
  { id: 'speed_boost', label: 'Speed Boost', category: 'buff', params: ['multiplier', 'durationSec'], defaultMult: 1.4, defaultDur: 12 },
  { id: 'buff_op', label: 'OP Mode (Invincible)', category: 'buff', params: ['durationSec'], defaultDur: 6 },
  { id: 'add_life', label: 'Add Life (+Nyawa)', category: 'buff', params: ['count'], defaultCount: 1 },
  { id: 'weapon', label: 'Berikan Senjata / Buff ATK', category: 'item', params: ['value'], defaultVal: 15 },
  { id: 'gift_coins', label: 'Tambah Koin', category: 'economy', params: ['value'], defaultVal: 50 },
  { id: 'gift_item', label: 'Kirim Item ke Inventory', category: 'economy', params: ['itemId', 'count'], defaultCount: 1 },
  { id: 'freeze', label: 'Freeze Pemain', category: 'nerf', params: ['durationSec'], defaultDur: 4 },
  { id: 'nerf_slow', label: 'Slow / Perlambat', category: 'nerf', params: ['multiplier', 'durationSec'], defaultMult: 0.55, defaultDur: 8 },
  { id: 'summon_monster', label: 'Summon Monster (Proximity ≤5m)', category: 'spawn', params: ['count', 'hp', 'damage', 'monsterKind'], defaultCount: 1, defaultHp: 120, defaultDmg: 14 },
  { id: 'boss_summon', label: 'Boss Event Summon (Max 3/Sesi)', category: 'spawn', params: ['hp', 'damage'], defaultHp: 1200, defaultDmg: 35 }
];

const EFFECT_IDS = new Set(EFFECT_CATALOG.map((e) => e.id));

function buildDefaultConfig() {
  return {
    version: 'V1.7.0.0',
    milestones: {
      like: {
        target: 1000,
        enabled: true,
        actions: [{ effect: 'heal', value: 40, durationSec: 0, multiplier: 1, count: 1 }]
      },
      follow: {
        target: 50,
        enabled: true,
        actions: [{ effect: 'summon_monster', count: 1, hp: 110, damage: 12, monsterKind: 'skeleton_warrior' }]
      },
      share: {
        target: 30,
        enabled: true,
        actions: [
          { effect: 'shield', value: 45, durationSec: 10 },
          { effect: 'damage_boost', multiplier: 1.4, durationSec: 12 }
        ]
      }
    },
    gifts: [
      {
        id: 'gift_rose',
        name: 'Rose',
        label: 'Heal Ringan + Koin',
        enabled: true,
        cooldownSec: 2,
        maxUses: 0,
        usesCount: 0,
        lastUsedAt: 0,
        actions: [
          { effect: 'heal', value: 35 },
          { effect: 'gift_coins', value: 15 }
        ]
      },
      {
        id: 'gift_tiktok',
        name: 'TikTok',
        label: 'Summon Skeleton Dekat Pemain',
        enabled: true,
        cooldownSec: 3,
        maxUses: 0,
        usesCount: 0,
        lastUsedAt: 0,
        actions: [
          { effect: 'summon_monster', count: 1, hp: 120, damage: 14, monsterKind: 'skeleton_warrior' }
        ]
      },
      {
        id: 'gift_doughnut',
        name: 'Doughnut',
        label: 'Shield + Damage Boost',
        enabled: true,
        cooldownSec: 5,
        maxUses: 0,
        usesCount: 0,
        lastUsedAt: 0,
        actions: [
          { effect: 'shield', value: 60, durationSec: 12 },
          { effect: 'damage_boost', multiplier: 1.5, durationSec: 12 }
        ]
      },
      {
        id: 'gift_icecream',
        name: 'Ice Cream Cone',
        label: 'Freeze Pemain 4 Detik',
        enabled: true,
        cooldownSec: 6,
        maxUses: 0,
        usesCount: 0,
        lastUsedAt: 0,
        actions: [{ effect: 'freeze', durationSec: 4 }]
      },
      {
        id: 'gift_lion',
        name: 'Lion',
        label: 'Boss Event Summon!',
        enabled: true,
        cooldownSec: 15,
        maxUses: 3,
        usesCount: 0,
        lastUsedAt: 0,
        actions: [{ effect: 'boss_summon', hp: 1400, damage: 38 }]
      }
    ],
    customTriggers: []
  };
}

function sanitizeAction(a) {
  if (!a || typeof a !== 'object') return null;
  const effect = String(a.effect || '').trim().toLowerCase();
  if (!EFFECT_IDS.has(effect)) return null;
  const out = { effect };
  if (Number.isFinite(Number(a.value))) out.value = Math.max(0, Math.min(100000, Number(a.value)));
  if (Number.isFinite(Number(a.durationSec))) out.durationSec = Math.max(0, Math.min(600, Number(a.durationSec)));
  if (Number.isFinite(Number(a.multiplier))) out.multiplier = Math.max(0.1, Math.min(10, Number(a.multiplier)));
  if (Number.isFinite(Number(a.count))) out.count = Math.max(1, Math.min(20, Math.round(Number(a.count))));
  if (Number.isFinite(Number(a.hp))) out.hp = Math.max(10, Math.min(100000, Math.round(Number(a.hp))));
  if (Number.isFinite(Number(a.damage))) out.damage = Math.max(1, Math.min(10000, Math.round(Number(a.damage))));
  if (a.monsterKind) out.monsterKind = String(a.monsterKind).slice(0, 40);
  if (a.itemId) out.itemId = String(a.itemId).slice(0, 48);
  return out;
}

function sanitizeTriggerEntry(entry, fallbackPrefix = 'trg') {
  if (!entry || typeof entry !== 'object') return null;
  const name = String(entry.name || '').trim().slice(0, 64);
  if (!name) return null;
  const actions = Array.isArray(entry.actions) ? entry.actions.map(sanitizeAction).filter(Boolean) : [];
  const rawId = String(entry.id || `${fallbackPrefix}_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`).slice(0, 64);
  return {
    id: rawId,
    name,
    label: String(entry.label || '').trim().slice(0, 120),
    triggerType: entry.triggerType === 'milestone' || entry.triggerType === 'custom' ? entry.triggerType : 'gift',
    triggerKey: String(entry.triggerKey || name).trim().slice(0, 64),
    enabled: entry.enabled !== false,
    cooldownSec: Math.max(0, Math.min(600, Number(entry.cooldownSec) || 0)),
    maxUses: Math.max(0, Math.min(10000, Math.round(Number(entry.maxUses) || 0))),
    usesCount: Math.max(0, Math.round(Number(entry.usesCount) || 0)),
    lastUsedAt: Number(entry.lastUsedAt) || 0,
    actions
  };
}

class TriggerConfigManager {
  constructor() {
    this.config = buildDefaultConfig();
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      if (fs.existsSync(CONFIG_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          const def = buildDefaultConfig();
          this.config = {
            version: 'V1.7.0.0',
            milestones: {
              like: { ...def.milestones.like, ...(parsed.milestones?.like || {}) },
              follow: { ...def.milestones.follow, ...(parsed.milestones?.follow || {}) },
              share: { ...def.milestones.share, ...(parsed.milestones?.share || {}) }
            },
            gifts: Array.isArray(parsed.gifts) ? parsed.gifts.map((g) => sanitizeTriggerEntry(g, 'gift')).filter(Boolean) : def.gifts,
            customTriggers: Array.isArray(parsed.customTriggers) ? parsed.customTriggers.map((t) => sanitizeTriggerEntry(t, 'custom')).filter(Boolean) : []
          };
          for (const k of ['like', 'follow', 'share']) {
            const ms = this.config.milestones[k];
            ms.target = Math.max(1, Math.min(10000000, Math.round(Number(ms.target) || def.milestones[k].target)));
            ms.enabled = ms.enabled !== false;
            ms.actions = Array.isArray(ms.actions) ? ms.actions.map(sanitizeAction).filter(Boolean) : def.milestones[k].actions;
          }
          return this.config;
        }
      }
      this.save();
    } catch (e) {
      console.error('[TriggerConfig] Load error, using defaults:', e.message);
      this.config = buildDefaultConfig();
    }
    return this.config;
  }

  save() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = CONFIG_PATH + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.config, null, 2), 'utf8');
    fs.renameSync(tmp, CONFIG_PATH);
    return this.config;
  }

  getAll() {
    return {
      effects: EFFECT_CATALOG,
      milestones: this.config.milestones,
      gifts: this.config.gifts,
      customTriggers: this.config.customTriggers
    };
  }

  replaceAll(payload) {
    if (!payload || typeof payload !== 'object') return this.getAll();
    if (payload.milestones && typeof payload.milestones === 'object') {
      for (const k of ['like', 'follow', 'share']) {
        if (payload.milestones[k]) {
          const m = payload.milestones[k];
          this.config.milestones[k] = {
            target: Math.max(1, Math.min(10000000, Math.round(Number(m.target) || this.config.milestones[k].target))),
            enabled: m.enabled !== false,
            actions: Array.isArray(m.actions) ? m.actions.map(sanitizeAction).filter(Boolean) : this.config.milestones[k].actions
          };
        }
      }
    }
    if (Array.isArray(payload.gifts)) {
      this.config.gifts = payload.gifts.map((g) => sanitizeTriggerEntry(g, 'gift')).filter(Boolean);
    }
    if (Array.isArray(payload.customTriggers)) {
      this.config.customTriggers = payload.customTriggers.map((t) => sanitizeTriggerEntry(t, 'custom')).filter(Boolean);
    }
    this.save();
    return this.getAll();
  }

  upsert(bucket, rawEntry) {
    const target = bucket === 'customTriggers' ? 'customTriggers' : 'gifts';
    const entry = sanitizeTriggerEntry(rawEntry, target === 'gifts' ? 'gift' : 'custom');
    if (!entry) return { ok: false, message: 'Nama trigger tidak valid.' };
    if (target === 'customTriggers') entry.triggerType = rawEntry.triggerType || 'custom';
    const list = this.config[target];
    const idx = list.findIndex((x) => x.id === entry.id || x.name.toLowerCase() === entry.name.toLowerCase());
    if (idx >= 0) {
      entry.usesCount = list[idx].usesCount || 0;
      list[idx] = entry;
    } else {
      list.push(entry);
    }
    this.save();
    return { ok: true, entry, data: this.getAll() };
  }

  delete(bucket, id) {
    const target = bucket === 'customTriggers' ? 'customTriggers' : 'gifts';
    const before = this.config[target].length;
    this.config[target] = this.config[target].filter((x) => x.id !== id);
    this.save();
    return { ok: this.config[target].length < before, data: this.getAll() };
  }

  toggle(bucket, id, enabled) {
    const target = bucket === 'customTriggers' ? 'customTriggers' : 'gifts';
    const item = this.config[target].find((x) => x.id === id);
    if (!item) return { ok: false, message: 'Trigger tidak ditemukan.' };
    item.enabled = enabled !== undefined ? Boolean(enabled) : !item.enabled;
    this.save();
    return { ok: true, item, data: this.getAll() };
  }

  resetDefaults() {
    this.config = buildDefaultConfig();
    this.save();
    return this.getAll();
  }

  /**
   * Cari dan validasi trigger yang cocok dengan nama Gift (termasuk cooldown & maxUses).
   */
  matchAndConsumeGift(giftName, now = Date.now()) {
    const key = String(giftName || '').trim().toLowerCase();
    const candidates = [
      ...this.config.gifts.filter((g) => g.enabled && (g.name.toLowerCase() === key || (g.triggerKey || '').toLowerCase() === key)),
      ...this.config.customTriggers.filter((t) => t.enabled && t.triggerType === 'gift' && ((t.triggerKey || '').toLowerCase() === key || t.name.toLowerCase() === key))
    ];
    const allowed = [];
    for (const c of candidates) {
      if (c.maxUses > 0 && c.usesCount >= c.maxUses) continue;
      if (c.cooldownSec > 0 && now - (c.lastUsedAt || 0) < c.cooldownSec * 1000) continue;
      c.lastUsedAt = now;
      c.usesCount = (c.usesCount || 0) + 1;
      allowed.push(c);
    }
    return allowed;
  }
}

module.exports = {
  EFFECT_CATALOG,
  TriggerConfigManager,
  sanitizeAction,
  sanitizeTriggerEntry,
  CONFIG_PATH
};
