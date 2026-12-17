'use strict';

const { resolveCollision } = require('./mapData');

/**
 * ZAV LIVE DUNGEON — Smart Random NPC & 4-NPC Party Manager (V1.8.0.0)
 * Mempertahankan penuh trigger viewer TikTok Live (maks 20 unik / 15 menit, anti-double, kick Admin).
 * Ditambahkan:
 *  - Randomisasi karakter KONSISTEN selama sesi (6 model Adventurer GLB asli + variasi tint & skala)
 *  - Sistem Party otomatis hingga 4 NPC per party (leader, formasi, regroup, pemilihan leader baru)
 *  - Collision solid (tidak menembus dinding / pilar)
 *  - Kerja sama tempur & penyembuhan antaranggota party
 */

const WINDOW_MS = 15 * 60 * 1000;
const MAX_NPCS_PER_WINDOW = 20;
const MAX_NPC_PARTY_SIZE = 4;

const CHARACTER_MODELS = [
  '/assets/adventurers/characters/Barbarian.glb',
  '/assets/adventurers/characters/Knight.glb',
  '/assets/adventurers/characters/Mage.glb',
  '/assets/adventurers/characters/Ranger.glb',
  '/assets/adventurers/characters/Rogue.glb',
  '/assets/adventurers/characters/Rogue_Hooded.glb'
];

const OUTFIT_TINTS = [0x38bdf8, 0x22c55e, 0xfacc15, 0xa855f7, 0xf97316, 0xec4899, 0x14b8a6, 0xe2e8f0];

const AI_PROFILES = {
  cerdas: { id: 'cerdas', label: 'Cerdas', color: '#38bdf8', maxHp: 170, atk: 26, speed: 5.0, retreatHpPct: 0.4, dodgeRadius: 5.5, atkCooldownMs: 1150, desc: 'Menghindar bahaya, mundur saat HP <40%, fokus musuh HP terendah.' },
  bodoh: { id: 'bodoh', label: 'Bodoh', color: '#f97316', maxHp: 130, atk: 16, speed: 3.6, retreatHpPct: 0.0, dodgeRadius: 0, atkCooldownMs: 1700, desc: 'Suka nyasar, lambat bereaksi, tapi tetap ikut party kalau diajak.' },
  pro: { id: 'pro', label: 'Pro', color: '#facc15', maxHp: 210, atk: 42, speed: 5.9, retreatHpPct: 0.25, dodgeRadius: 7.0, atkCooldownMs: 850, desc: 'Kiting optimal, prioritas Boss/Elite, DPS paling tinggi.' },
  lincah: { id: 'lincah', label: 'Lincah', color: '#a855f7', maxHp: 145, atk: 28, speed: 7.2, retreatHpPct: 0.3, dodgeRadius: 6.5, atkCooldownMs: 950, desc: 'Lari paling cepat, suka memutari & flank musuh.' },
  tank: { id: 'tank', label: 'Tank', color: '#64748b', maxHp: 320, atk: 20, speed: 3.9, retreatHpPct: 0.1, dodgeRadius: 2.0, atkCooldownMs: 1350, desc: 'HP tebal, tahan pukul di garis depan melindungi party.' },
  support: { id: 'support', label: 'Support', color: '#22c55e', maxHp: 160, atk: 18, speed: 4.8, retreatHpPct: 0.45, dodgeRadius: 5.0, atkCooldownMs: 1300, desc: 'Mendekati rekan party terluka dan memberi heal berkala.' }
};

const AI_ORDER = Object.keys(AI_PROFILES);

class LiveNpcManager {
  constructor(opts = {}) {
    this.onLog = typeof opts.onLog === 'function' ? opts.onLog : () => {};
    this.onBossDamage = typeof opts.onBossDamage === 'function' ? opts.onBossDamage : null;
    this.npcs = new Map();
    this.parties = new Map(); // partyId -> { id, leaderId, memberIds: [] }
    this.seenHistory = [];
    this.nextId = 1;
    this.nextPartyId = 1;
    this.profileCursor = 0;
    this.lastAiEvalAt = 0;
  }

  _pruneWindow(now = Date.now()) {
    const cutoff = now - WINDOW_MS;
    this.seenHistory = this.seenHistory.filter((entry) => entry.joinedAt >= cutoff);
  }

  _pickProfile(forcedId = null) {
    if (forcedId && AI_PROFILES[forcedId]) return AI_PROFILES[forcedId];
    const id = AI_ORDER[this.profileCursor % AI_ORDER.length];
    this.profileCursor += 1;
    return AI_PROFILES[id];
  }

  _assignConsistentLook(seedIdx) {
    return {
      modelUrl: CHARACTER_MODELS[seedIdx % CHARACTER_MODELS.length],
      tintHex: OUTFIT_TINTS[seedIdx % OUTFIT_TINTS.length],
      scale: Number((0.94 + ((seedIdx * 37) % 15) / 100).toFixed(2))
    };
  }

  registerViewer({ username, nickname, avatar = '', source = 'join', profileId = null, mapId = 'spawn_hub' } = {}) {
    const now = Date.now();
    this._pruneWindow(now);

    const rawName = String(username || nickname || '').trim().replace(/^@+/, '').slice(0, 22);
    if (!rawName) return { ok: false, reason: 'Username kosong.' };

    const key = rawName.toLowerCase();
    if (this.seenHistory.some((h) => h.key === key)) {
      return { ok: false, reason: 'Username sudah ada / duplikat dalam 15 menit terakhir.' };
    }
    if (this.seenHistory.length >= MAX_NPCS_PER_WINDOW) {
      return { ok: false, reason: `Kuota ${MAX_NPCS_PER_WINDOW} NPC dalam 15 menit sudah penuh.` };
    }

    const profile = this._pickProfile(profileId);
    const idNum = this.nextId++;
    const id = `npc_${idNum}`;
    const look = this._assignConsistentLook(idNum + Math.floor(Math.random() * 100));
    const angle = Math.random() * Math.PI * 2;
    const baseSpawn = mapId === 'floor_1' ? { x: -32, z: -64 } : { x: -4, z: 12 };

    const npc = {
      id,
      userKey: key,
      username: rawName,
      displayName: String(nickname || rawName).slice(0, 20),
      avatar: String(avatar || ''),
      source,
      mapId,
      modelUrl: look.modelUrl,
      tintHex: look.tintHex,
      scale: look.scale,
      aiType: profile.id,
      aiLabel: profile.label,
      aiColor: profile.color,
      aiDesc: profile.desc,
      hp: profile.maxHp,
      maxHp: profile.maxHp,
      atk: profile.atk,
      speed: profile.speed,
      x: Number((baseSpawn.x + Math.cos(angle) * 4).toFixed(2)),
      y: 0,
      z: Number((baseSpawn.z + Math.sin(angle) * 4).toFixed(2)),
      yaw: 0,
      partyId: null,
      isLeader: false,
      state: 'IDLE',
      kills: 0,
      enterDungeonAt: now + 3500 + Math.floor(Math.random() * 4500),
      retreatingToHub: false,
      joinedAt: now,
      lastAtkAt: 0,
      lastHealAt: 0,
      wanderTarget: null,
      pauseUntil: 0,
      orbitDir: Math.random() > 0.5 ? 1 : -1
    };

    this.npcs.set(id, npc);
    this.seenHistory.push({ key, username: rawName, joinedAt: now });
    this._rebalanceParties();
    this.onLog(`[NPC LIVE] ${npc.username} bergabung (${npc.aiLabel}, ${npc.partyId || 'solo'})`);
    return { ok: true, npc };
  }

  _rebalanceParties() {
    // 1. Bersihkan anggota yang sudah mati / di-kick dan pilih leader baru bila perlu
    for (const [pid, party] of this.parties.entries()) {
      party.memberIds = party.memberIds.filter((mid) => {
        const m = this.npcs.get(mid);
        return m && m.hp > 0;
      });
      if (party.memberIds.length === 0) {
        this.parties.delete(pid);
        continue;
      }
      if (!party.memberIds.includes(party.leaderId)) {
        party.leaderId = party.memberIds[0];
        this.onLog(`[NPC PARTY] Leader baru ${pid}: ${this.npcs.get(party.leaderId)?.username}`);
      }
      party.memberIds.forEach((mid) => {
        const m = this.npcs.get(mid);
        if (m) { m.partyId = pid; m.isLeader = (mid === party.leaderId); }
      });
    }

    // 2. Masukkan NPC tanpa party ke party terdekat yang belum penuh (< 4 anggota)
    const unpartied = Array.from(this.npcs.values()).filter((n) => n.hp > 0 && !n.partyId);
    for (const npc of unpartied) {
      if (npc.partyId) continue;
      let joined = false;
      for (const party of this.parties.values()) {
        if (party.memberIds.length < MAX_NPC_PARTY_SIZE) {
          const leader = this.npcs.get(party.leaderId);
          if (leader && leader.mapId === npc.mapId && Math.hypot(leader.x - npc.x, leader.z - npc.z) < 28) {
            party.memberIds.push(npc.id);
            npc.partyId = party.id;
            npc.isLeader = false;
            joined = true;
            break;
          }
        }
      }
      // 3. Jika belum masuk party dan ada >= 2 NPC solo berdekatan, bentuk party baru!
      if (!joined) {
        const nearbySolos = unpartied.filter((o) => o.id !== npc.id && !o.partyId && o.mapId === npc.mapId && Math.hypot(o.x - npc.x, o.z - npc.z) < 28);
        if (nearbySolos.length >= 1) {
          const pid = `npc_party_${this.nextPartyId++}`;
          const members = [npc, ...nearbySolos.slice(0, MAX_NPC_PARTY_SIZE - 1)];
          const party = { id: pid, leaderId: npc.id, memberIds: members.map((m) => m.id) };
          this.parties.set(pid, party);
          members.forEach((m, idx) => { m.partyId = pid; m.isLeader = (idx === 0); });
          this.onLog(`[NPC PARTY] Terbentuk ${pid} dengan ${members.length} anggota!`);
        }
      }
    }
  }

  kickNpc(id) {
    const npc = this.npcs.get(id);
    if (!npc) return { ok: false, message: 'NPC tidak ditemukan.' };
    this.npcs.delete(id);
    this._rebalanceParties();
    this.onLog(`[NPC KICK] Admin mengeluarkan AI Player ${npc.username} (${npc.aiLabel}).`);
    return { ok: true, kicked: npc.username };
  }

  damageNpc(id, dmg) {
    const npc = this.npcs.get(id);
    if (!npc) return false;
    npc.hp = Math.max(0, npc.hp - Math.max(0, Number(dmg) || 0));
    if (npc.hp <= 0) {
      this.npcs.delete(id);
      this._rebalanceParties();
      this.onLog(`[NPC DEFEAT] ${npc.username} gugur dan dikeluarkan dari party aktif.`);
      return true;
    }
    return false;
  }

  _moveWithCollision(npc, nx, nz) {
    const res = resolveCollision(npc.mapId || 'spawn_hub', npc.x, npc.z, nx, nz, 0.55);
    const dx = res.x - npc.x;
    const dz = res.z - npc.z;
    if (Math.abs(dx) + Math.abs(dz) > 0.01) npc.yaw = Math.atan2(dx, dz);
    npc.x = res.x;
    npc.z = res.z;
    return res.collided;
  }

  tick(dtSec, monstersMap = null, activeBoss = null) {
    const now = Date.now();
    this._pruneWindow(now);
    // Evaluasi formasi/party terkontrol (bukan setiap frame!)
    if (now - this.lastAiEvalAt >= 600) {
      this.lastAiEvalAt = now;
      this._rebalanceParties();
    }

    const npcList = Array.from(this.npcs.values()).filter((n) => n.hp > 0);
    const mons = monstersMap && monstersMap.size > 0 ? Array.from(monstersMap.values()) : [];

    for (const npc of npcList) {
      const prof = AI_PROFILES[npc.aiType] || AI_PROFILES.cerdas;
      const hpRatio = npc.hp / Math.max(1, npc.maxHp);
      const party = npc.partyId ? this.parties.get(npc.partyId) : null;
      const leader = party ? this.npcs.get(party.leaderId) : null;

      // SUPPORT: heal rekan party terluka
      if (npc.aiType === 'support' && now - npc.lastHealAt >= 4500) {
        const mates = party ? party.memberIds.map((id) => this.npcs.get(id)).filter(Boolean) : npcList;
        const injured = mates.find((o) => o.id !== npc.id && o.hp > 0 && o.hp < o.maxHp);
        if (injured) {
          injured.hp = Math.min(injured.maxHp, injured.hp + 20);
          npc.lastHealAt = now;
          npc.state = 'HEAL';
        }
      }

      // Cari target (Boss atau Monster terdekat di map yang sama)
      let target = null;
      if (activeBoss && npc.mapId === 'floor_1' && (npc.aiType === 'pro' || npc.aiType === 'tank')) {
        target = activeBoss;
      } else if (mons.length > 0 && npc.mapId === 'floor_1') {
        const sorted = [...mons].sort((a, b) => Math.hypot(a.x - npc.x, a.z - npc.z) - Math.hypot(b.x - npc.x, b.z - npc.z));
        // Variasi target: cerdas fokus HP terendah di dekatnya, lainnya terdekat (atau tersebar)
        if (npc.aiType === 'cerdas') {
          target = sorted.slice(0, 3).sort((a, b) => a.hp - b.hp)[0];
        } else if (party && sorted.length > 1) {
          const slotIdx = party.memberIds.indexOf(npc.id);
          target = sorted[slotIdx % Math.min(2, sorted.length)];
        } else {
          target = sorted[0];
        }
      }

      // Jika dalam party dan bukan leader serta jauh dari leader (> 11m), regroup dulu!
      if (leader && !npc.isLeader) {
        const dLead = Math.hypot(leader.x - npc.x, leader.z - npc.z);
        if (dLead > 11 || (!target && dLead > 4.2)) {
          const slot = Math.max(1, party.memberIds.indexOf(npc.id));
          const formAng = (slot * Math.PI * 2) / MAX_NPC_PARTY_SIZE;
          const fx = leader.x + Math.cos(formAng) * 3.0;
          const fz = leader.z + Math.sin(formAng) * 3.0;
          const dx = fx - npc.x, dz = fz - npc.z;
          const d = Math.hypot(dx, dz) || 1;
          this._moveWithCollision(npc, npc.x + (dx / d) * prof.speed * dtSec, npc.z + (dz / d) * prof.speed * dtSec);
          npc.state = dLead > 11 ? 'REGROUP' : 'FOLLOW';
          continue;
        }
      }

      // LOGIKA MASUK DUNGEON OTOMATIS DARI TEFERN (spawn_hub -> floor_1)
      if (npc.mapId === 'spawn_hub') {
        if (npc.hp < npc.maxHp) {
          npc.hp = Math.min(npc.maxHp, npc.hp + npc.maxHp * 0.14 * dtSec);
          npc.state = 'HEAL_HUB';
          continue;
        }
        if (now >= (npc.enterDungeonAt || 0) && mons.length > 0) {
          const px = 24, pz = -13.5; // Portal Tefern -> Lantai 1
          const dx = px - npc.x, dz = pz - npc.z;
          const distP = Math.hypot(dx, dz) || 1;
          if (distP > 3.2) {
            this._moveWithCollision(npc, npc.x + (dx / distP) * prof.speed * dtSec, npc.z + (dz / distP) * prof.speed * dtSec);
            npc.state = 'ENTER_DUNGEON';
          } else {
            npc.mapId = 'floor_1';
            const ang = Math.random() * Math.PI * 2;
            npc.x = Number((-32 + Math.cos(ang) * 3.5).toFixed(2));
            npc.z = Number((-64 + Math.sin(ang) * 3.5).toFixed(2));
            npc.wanderTarget = null;
            npc.retreatingToHub = false;
            npc.state = 'HUNT';
            this.onLog(`[NPC DUNGEON] ${npc.username} (${npc.aiLabel}) memasuki Lantai 1 untuk memburu monster!`);
          }
          continue;
        }
      }

      // RETREAT KE TEFERN BILA HP KRITIS DI DALAM DUNGEON
      if (npc.mapId === 'floor_1' && hpRatio < prof.retreatHpPct && prof.retreatHpPct > 0) {
        const sx = -32, sz = -64; // Safe Entrance Hall Lantai 1
        const dx = sx - npc.x, dz = sz - npc.z;
        const dSafe = Math.hypot(dx, dz) || 1;
        if (dSafe > 5.0) {
          this._moveWithCollision(npc, npc.x + (dx / dSafe) * prof.speed * 1.15 * dtSec, npc.z + (dz / dSafe) * prof.speed * 1.15 * dtSec);
          npc.state = 'RETREAT';
        } else {
          npc.mapId = 'spawn_hub';
          npc.x = -4; npc.z = 12;
          npc.enterDungeonAt = now + 4000;
          npc.state = 'HEAL_HUB';
          this.onLog(`[NPC RETREAT] ${npc.username} mundur ke Tefern untuk memulihkan HP.`);
        }
        continue;
      }

      if (!target) {
        // Patrol / eksplorasi dengan collision solid
        if (now < npc.pauseUntil) { npc.state = 'IDLE'; continue; }
        if (!npc.wanderTarget || Math.hypot(npc.wanderTarget.x - npc.x, npc.wanderTarget.z - npc.z) < 1.5) {
          const cx = npc.mapId === 'floor_1' ? -32 : -4;
          const cz = npc.mapId === 'floor_1' ? -44 : 12;
          npc.wanderTarget = { x: cx + (Math.random() * 2 - 1) * 20, z: cz + (Math.random() * 2 - 1) * 16 };
        }
        const dx = npc.wanderTarget.x - npc.x, dz = npc.wanderTarget.z - npc.z;
        const d = Math.hypot(dx, dz) || 1;
        const hit = this._moveWithCollision(npc, npc.x + (dx / d) * prof.speed * 0.78 * dtSec, npc.z + (dz / d) * prof.speed * 0.78 * dtSec);
        if (hit) npc.wanderTarget = null;
        npc.state = npc.mapId === 'floor_1' ? 'HUNT' : 'PATROL';
        continue;
      }

      const dx = target.x - npc.x, dz = target.z - npc.z;
      const dist = Math.hypot(dx, dz) || 1;
      if (hpRatio < prof.retreatHpPct) {
        this._moveWithCollision(npc, npc.x - (dx / dist) * prof.speed * dtSec, npc.z - (dz / dist) * prof.speed * dtSec);
        npc.state = 'RETREAT';
        continue;
      }
      if (npc.aiType === 'lincah' && dist < 8) {
        this._moveWithCollision(npc, npc.x + (-dz / dist) * npc.orbitDir * prof.speed * dtSec, npc.z + (dx / dist) * npc.orbitDir * prof.speed * dtSec);
        npc.state = 'FLANK';
      } else if (npc.aiType === 'pro' && dist < 4.5) {
        this._moveWithCollision(npc, npc.x - (dx / dist) * prof.speed * 0.65 * dtSec, npc.z - (dz / dist) * prof.speed * 0.65 * dtSec);
        npc.state = 'KITE';
      } else if (dist > 2.6) {
        this._moveWithCollision(npc, npc.x + (dx / dist) * prof.speed * dtSec, npc.z + (dz / dist) * prof.speed * dtSec);
        npc.state = 'CHASE';
      } else {
        npc.state = 'ATTACK';
      }

      if (dist <= 5.5 && now - npc.lastAtkAt >= prof.atkCooldownMs) {
        npc.lastAtkAt = now;
        if (target === activeBoss && this.onBossDamage) {
          this.onBossDamage(npc, npc.atk);
        } else if (typeof target.hp === 'number') {
          target.hp = Math.max(0, target.hp - npc.atk);
          if (target.hp <= 0 && monstersMap && target.id && monstersMap.has(target.id)) {
            monstersMap.delete(target.id);
            npc.kills = (npc.kills || 0) + 1;
            this.onLog(`[NPC KILL] ${npc.username} (${npc.aiLabel}) mengalahkan ${target.name || 'Monster'}! (Total kill: ${npc.kills})`);
          }
        }
      }
    }
  }

  getSnapshot() {
    this._pruneWindow();
    return {
      activeCount: this.npcs.size,
      windowCount: this.seenHistory.length,
      maxPerWindow: MAX_NPCS_PER_WINDOW,
      windowMinutes: 15,
      parties: Array.from(this.parties.values()).map((p) => ({ ...p, size: p.memberIds.length })),
      profiles: AI_ORDER.map((id) => ({ id, label: AI_PROFILES[id].label, color: AI_PROFILES[id].color })),
      npcs: Array.from(this.npcs.values()).map((n) => ({
        id: n.id,
        username: n.username,
        displayName: n.displayName,
        avatar: n.avatar,
        mapId: n.mapId,
        x: n.x,
        y: n.y,
        z: n.z,
        yaw: n.yaw,
        modelUrl: n.modelUrl,
        tintHex: n.tintHex,
        scale: n.scale,
        partyId: n.partyId,
        isLeader: n.isLeader,
        aiType: n.aiType,
        aiLabel: n.aiLabel,
        aiColor: n.aiColor,
        hp: Math.round(n.hp),
        maxHp: n.maxHp,
        state: n.state,
        source: n.source
      }))
    };
  }
}

module.exports = {
  LiveNpcManager,
  AI_PROFILES,
  CHARACTER_MODELS,
  MAX_NPCS_PER_WINDOW,
  MAX_NPC_PARTY_SIZE,
  WINDOW_MS
};
