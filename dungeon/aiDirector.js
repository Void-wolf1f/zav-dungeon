'use strict';

const fs = require('fs');
const path = require('path');

/**
 * ZAV LIVE DUNGEON — AI Spectator / AI Director (V1.8.0.0)
 * - Mengamati seluruh pemain manusia, Boss, monster, dan Party NPC.
 * - Menilai momentum gameplay dengan sistem skor & prioritas.
 * - Mematuhi Minimum Focus Duration & Switch Cooldown agar kamera terasa seperti kameramen profesional.
 * - Konfigurasi tersimpan permanen di data/director.json & divalidasi server.
 */

const DATA_DIR = path.join(__dirname, '..', 'data');
const CONFIG_PATH = path.join(DATA_DIR, 'director.json');

const DEFAULT_CONFIG = {
  enabled: true,
  mode: 'auto', // 'auto' | 'manual'
  viewDistance: 130,          // meter (benar-benar memengaruhi camera.far, fog, dan culling!)
  followDistance: 9.5,        // meter
  cameraHeight: 5.2,          // meter
  transitionSpeed: 3.2,       // lerp speed
  minFocusDurationSec: 6.0,   // durasi minimum fokus sebelum boleh pindah
  switchCooldownSec: 3.5,     // cooldown setelah berpindah target
  momentumSensitivity: 1.0,   // 0.3 .. 2.0
  prioritizeHumans: true,
  weights: {
    boss: 150,
    combat: 65,
    lowHp: 75,
    skill: 60,
    kill: 50,
    party: 42,
    npc: 36,
    explore: 18
  }
};

function clamp(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeConfig(raw, base = DEFAULT_CONFIG) {
  if (!raw || typeof raw !== 'object') return JSON.parse(JSON.stringify(base));
  const w = raw.weights && typeof raw.weights === 'object' ? raw.weights : {};
  const bw = base.weights || DEFAULT_CONFIG.weights;
  return {
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : base.enabled,
    mode: raw.mode === 'manual' ? 'manual' : 'auto',
    viewDistance: Math.round(clamp(raw.viewDistance, 30, 320, base.viewDistance)),
    followDistance: Number(clamp(raw.followDistance, 4, 28, base.followDistance).toFixed(1)),
    cameraHeight: Number(clamp(raw.cameraHeight, 2, 24, base.cameraHeight).toFixed(1)),
    transitionSpeed: Number(clamp(raw.transitionSpeed, 0.5, 10, base.transitionSpeed).toFixed(1)),
    minFocusDurationSec: Number(clamp(raw.minFocusDurationSec, 1, 60, base.minFocusDurationSec).toFixed(1)),
    switchCooldownSec: Number(clamp(raw.switchCooldownSec, 0, 30, base.switchCooldownSec).toFixed(1)),
    momentumSensitivity: Number(clamp(raw.momentumSensitivity, 0.3, 2.0, base.momentumSensitivity).toFixed(2)),
    prioritizeHumans: raw.prioritizeHumans !== undefined ? Boolean(raw.prioritizeHumans) : base.prioritizeHumans,
    weights: {
      boss: Math.round(clamp(w.boss, 0, 200, bw.boss)),
      combat: Math.round(clamp(w.combat, 0, 200, bw.combat)),
      lowHp: Math.round(clamp(w.lowHp, 0, 200, bw.lowHp)),
      skill: Math.round(clamp(w.skill, 0, 200, bw.skill)),
      kill: Math.round(clamp(w.kill, 0, 200, bw.kill)),
      party: Math.round(clamp(w.party, 0, 200, bw.party)),
      npc: Math.round(clamp(w.npc, 0, 200, bw.npc)),
      explore: Math.round(clamp(w.explore, 0, 200, bw.explore))
    }
  };
}

class AiDirector {
  constructor() {
    this.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    this.load();
    this.activeShot = {
      targetId: null,
      targetType: 'wide', // 'player' | 'npc' | 'boss' | 'wide'
      targetName: 'Dungeon Wide Shot',
      shotStyle: 'wide_shot', // 'wide_shot' | 'boss_epic' | 'combat_close' | 'cinematic_track' | 'tpp_follow'
      reason: 'Idle dungeon overview',
      score: 0,
      x: 12,
      y: 28,
      z: 24,
      yaw: 0,
      mapId: 'floor_1',
      since: Date.now()
    };
    this.lastSwitchAt = 0;
    this.lastEvalAt = 0;
  }

  load() {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      if (fs.existsSync(CONFIG_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
        this.config = sanitizeConfig(parsed, DEFAULT_CONFIG);
        return this.config;
      }
      this.save();
    } catch (e) {
      console.error('[AiDirector] load error:', e.message);
      this.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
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

  updateConfig(patch) {
    this.config = sanitizeConfig(patch, this.config);
    this.save();
    return this.config;
  }

  resetConfig() {
    this.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    this.save();
    return this.config;
  }

  /**
   * Evaluasi momentum seluruh gameplay pada interval terkontrol (~500ms-1000ms).
   */
  evaluate(ctx = {}, now = Date.now()) {
    if (!this.config.enabled || this.config.mode !== 'auto') return this.activeShot;
    if (now - this.lastEvalAt < 500) return this.activeShot;
    this.lastEvalAt = now;

    const { players = [], npcs = [], monsters = [], activeBoss = null } = ctx;
    const cfg = this.config;
    const W = cfg.weights;
    const sens = cfg.momentumSensitivity || 1.0;

    const candidates = [];

    // 1. Boss Fight Candidate
    if (activeBoss) {
      candidates.push({
        targetId: 'boss_active',
        targetType: 'boss',
        targetName: activeBoss.name || 'BOSS',
        shotStyle: 'boss_epic',
        reason: 'Pertarungan Boss',
        score: W.boss * sens + (activeBoss.telegraphPos ? 25 : 0),
        x: activeBoss.x,
        y: 2.5,
        z: activeBoss.z,
        yaw: 0,
        mapId: 'floor_1'
      });
    }

    // 2. Human Players Candidates
    const humanBonus = cfg.prioritizeHumans ? 18 : 0;
    for (const p of players) {
      if (!p || p.role === 'drone' || p.alive === false || p.eliminated) continue;
      let score = W.explore * sens + humanBonus;
      let reason = 'Eksplorasi';
      let shotStyle = 'tpp_follow';

      const hpRatio = (Number(p.hp) || 1) / Math.max(1, Number(p.maxHp) || 150);
      if (hpRatio < 0.35) {
        score += W.lowHp * sens;
        reason = 'HP Kritis!';
        shotStyle = 'combat_close';
      }

      // Check nearby monster combat
      let nearbyMon = 0;
      for (const m of monsters) {
        if (Math.hypot(m.x - p.x, m.z - p.z) < 12) nearbyMon++;
      }
      if (nearbyMon > 0) {
        score += Math.min(2.0, 1 + (nearbyMon - 1) * 0.35) * W.combat * sens;
        reason = nearbyMon >= 3 ? `Dikepung ${nearbyMon} monster` : 'Bertarung vs monster';
        shotStyle = 'combat_close';
      }

      if (p.lastSkillAt && now - p.lastSkillAt < 4000) {
        score += W.skill * sens;
        reason = 'Aksi Skill / Ultimate';
        shotStyle = 'cinematic_track';
      }
      if (p.lastKillAt && now - p.lastKillAt < 5000) {
        score += W.kill * sens;
        reason = 'Mengalahkan Monster';
      }

      candidates.push({
        targetId: p.id,
        targetType: 'player',
        targetName: p.name || 'PLAYER',
        shotStyle,
        reason,
        score: Math.round(score),
        x: Number(p.x) || 0,
        y: Number(p.y) || 1.7,
        z: Number(p.z) || 0,
        yaw: Number(p.yaw) || 0,
        mapId: p.mapId || 'spawn_hub'
      });
    }

    // 3. Smart NPC & NPC Party Candidates
    for (const n of npcs) {
      if (!n || (n.hp !== undefined && n.hp <= 0)) continue;
      let score = W.npc * sens;
      let reason = `NPC ${n.aiLabel || 'AI'} ${n.state || 'Patrol'}`;
      let shotStyle = 'cinematic_track';
      if (n.partyId) {
        score += W.party * sens * 0.65;
        reason = `Party NPC (${n.partyId})`;
      }
      if (n.state === 'ATTACK' || n.state === 'CHASE' || n.state === 'FLANK' || n.state === 'KITE') {
        score += W.combat * sens * 0.72;
        reason = `NPC ${n.username} bertarung`;
        shotStyle = 'combat_close';
      }
      if (n.maxHp && n.hp / n.maxHp < 0.35) {
        score += W.lowHp * sens * 0.55;
        reason = `NPC ${n.username} kritis`;
      }
      candidates.push({
        targetId: n.id,
        targetType: 'npc',
        targetName: n.username || 'NPC',
        shotStyle,
        reason,
        score: Math.round(score),
        x: Number(n.x) || 0,
        y: 1.7,
        z: Number(n.z) || 0,
        yaw: Number(n.yaw) || 0,
        mapId: n.mapId || 'spawn_hub'
      });
    }

    // Wide fallback shot when nothing active
    if (candidates.length === 0) {
      this.activeShot = {
        targetId: null,
        targetType: 'wide',
        targetName: 'Dungeon Wide Shot',
        shotStyle: 'wide_shot',
        reason: 'Tidak ada aksi aktif — Wide Shot',
        score: 0,
        x: 12,
        y: 28,
        z: 24,
        yaw: 0,
        mapId: 'floor_1',
        since: this.activeShot.since || now
      };
      return this.activeShot;
    }

    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];

    // Keep tracking current target position if still valid
    const currentAlive = candidates.find((c) => c.targetId === this.activeShot.targetId);
    const focusedMs = now - (this.activeShot.since || 0);
    const minFocusMs = cfg.minFocusDurationSec * 1000;
    const cooldownMs = cfg.switchCooldownSec * 1000;
    const canSwitch = !currentAlive || (focusedMs >= minFocusMs && now - this.lastSwitchAt >= cooldownMs);

    if (best.targetId !== this.activeShot.targetId && canSwitch) {
      // Switch only if clearly better OR previous target disappeared
      if (!currentAlive || best.score >= (currentAlive.score + 8)) {
        this.activeShot = { ...best, since: now };
        this.lastSwitchAt = now;
        return this.activeShot;
      }
    }

    // Smoothly update live coordinates of the locked target
    if (currentAlive) {
      this.activeShot = { ...currentAlive, since: this.activeShot.since };
    }
    return this.activeShot;
  }

  getSnapshot() {
    return {
      config: this.config,
      activeShot: this.activeShot
    };
  }
}

module.exports = {
  AiDirector,
  DEFAULT_CONFIG,
  sanitizeConfig,
  CONFIG_PATH
};
