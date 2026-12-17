const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const express = require('express');
const { WebSocketServer } = require('ws');
const TikTokBridge = require('./tiktok');
const { DungeonEngine, MAX_PLAYERS: DUNGEON_MAX_PLAYERS } = require('./dungeon/engine');
const { TriggerConfigManager } = require('./dungeon/triggerConfig');
const { resolveCollision } = require('./dungeon/mapData');
const triggerCfg = new TriggerConfigManager();
const { AiDirector } = require('./dungeon/aiDirector');
const aiDirector = new AiDirector();
const SKILL_MULTIPLIERS = { atk: 1.0, s1: 1.6, s2: 2.1, ult: 3.0 };
const { LiveNpcManager } = require('./dungeon/npcManager');
const { RARITY, getShopItems } = require('./dungeon/catalog');

const PORT = Number(process.env.PORT || 8787);
const ACCOUNTS_PATH = path.join(__dirname, 'data', 'accounts.json');
const CONFIG_PATH = path.join(__dirname, 'war-config.json');
const VERSION_PATH = path.join(__dirname, 'VERSION.json');

function writeJsonAtomic(filePath, value) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(value, null, 2), 'utf8');
    fs.renameSync(tempPath, filePath);
  } catch (err) {
    try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch (_) {}
    throw err;
  }
}

function backupUnreadableJson(filePath, label) {
  try {
    if (!fs.existsSync(filePath)) return;
    const backupPath = `${filePath}.corrupt-${Date.now()}.bak`;
    fs.copyFileSync(filePath, backupPath);
    console.error(`[${label}] File JSON tidak valid. Salinan disimpan di ${backupPath}`);
  } catch (backupErr) {
    console.error(`[${label}] Gagal membuat backup file:`, backupErr.message);
  }
}

function loadVersionInfo() {
  try {
    if (fs.existsSync(VERSION_PATH)) {
      return JSON.parse(fs.readFileSync(VERSION_PATH, 'utf8'));
    }
  } catch (_) {}
  return { version: 'V1.7.0.6', semver: '1.7.0', build: 6 };
}

const VERSION_INFO = loadVersionInfo();
const APP_VERSION = VERSION_INFO.version || 'V1.7.0.6';

const DEFAULT_GIFT_RULES = [
  // 19 Support Human (Bot, Buff, Summon, Senjata)
  { giftName: 'Rose', side: 'human', action: 'heal_all', label: 'Heal +35%', icon: '/assets/gifts/rose.webp', enabled: true },
  { giftName: 'TikTok', side: 'human', action: 'summon_monster', label: 'Summon Monster', icon: '/assets/gifts/tiktok.webp', enabled: true },
  { giftName: 'Heart', side: 'human', action: 'heal_all', label: 'Heal +35%', icon: '/assets/gifts/heart.webp', enabled: true },
  { giftName: 'Finger Heart', side: 'human', action: 'damage_boost', label: 'DMG 2x (30s)', icon: '/assets/gifts/finger-heart.webp', enabled: true },
  { giftName: 'Friendship Necklace', side: 'human', action: 'add_life', label: '+1 Nyawa', icon: '/assets/gifts/friendship-necklace.webp', enabled: true },
  { giftName: 'Rosa', side: 'human', action: 'heal_all', label: 'Heal +35%', icon: '/assets/gifts/rosa.webp', enabled: true },
  { giftName: 'Perfume', side: 'human', action: 'summon_guard', label: 'Titan Guard', icon: '/assets/gifts/perfume.webp', enabled: true },
  { giftName: 'Doughnut', side: 'human', action: 'upgrade_weapon', label: 'Gacha T3+', icon: '/assets/gifts/doughnut.webp', enabled: true },
  { giftName: 'Star', side: 'human', action: 'damage_boost', label: 'DMG 2x (30s)', icon: '/assets/gifts/star.webp', enabled: true },
  { giftName: 'Paper Crane', side: 'human', action: 'summon_monster', label: 'Summon Monster', icon: '/assets/gifts/paper-crane.webp', enabled: true },
  { giftName: 'Hand Hearts', side: 'human', action: 'summon_sniper', label: 'Valkyrie', icon: '/assets/gifts/hand-hearts.webp', enabled: true },
  { giftName: 'Confetti', side: 'human', action: 'upgrade_weapon', label: 'Gacha T3+', icon: '/assets/gifts/confetti.webp', enabled: true },
  { giftName: 'Sunglasses', side: 'human', action: 'shield_squad', label: 'Shield 10s', icon: '/assets/gifts/sunglasses.webp', enabled: true },
  { giftName: 'Corgi', side: 'human', action: 'summon_guard', label: 'Titan Guard', icon: '/assets/gifts/corgi.webp', enabled: true },
  { giftName: 'Coral', side: 'human', action: 'shield_squad', label: 'Shield 10s', icon: '/assets/gifts/coral.webp', enabled: true },
  { giftName: 'Swan', side: 'human', action: 'summon_sniper', label: 'Valkyrie', icon: '/assets/gifts/swan.webp', enabled: true },
  { giftName: 'Galaxy', side: 'human', action: 'give_op_weapon', label: 'Aether Titan', icon: '/assets/gifts/galaxy.webp', enabled: true },
  { giftName: 'Mishka Bear', side: 'human', action: 'summon_guard', label: 'Titan Guard', icon: '/assets/gifts/mishka-bear.webp', enabled: true },
  { giftName: 'Diamond Ring', side: 'human', action: 'add_life', label: '+1 Nyawa', icon: '/assets/gifts/diamond-ring.webp', enabled: true },
  // 19 Support Monster & Nerf
  { giftName: 'GG', side: 'monster', action: 'spawn_monster_1life', label: 'Monster 1L', icon: '/assets/gifts/gg.webp', enabled: true },
  { giftName: 'Ice Cream Cone', side: 'monster', action: 'spawn_swarm', label: '4x Alien', icon: '/assets/gifts/ice-cream.webp', enabled: true },
  { giftName: 'Cap', side: 'monster', action: 'nerf_no_ammo', label: 'No Ammo 10s', icon: '/assets/gifts/cap.webp', enabled: true },
  { giftName: 'Hat and Mustache', side: 'monster', action: 'nerf_freeze', label: 'Freeze 8s', icon: '/assets/gifts/hat-and-mustache.webp', enabled: true },
  { giftName: 'Money Gun', side: 'monster', action: 'nerf_dark_screen', label: 'Layar Gelap', icon: '/assets/gifts/money-gun.webp', enabled: true },
  { giftName: 'Train', side: 'monster', action: 'spawn_armored_rex', label: 'Rex 45K', icon: '/assets/gifts/train.webp', enabled: true },
  { giftName: 'Disco Ball', side: 'monster', action: 'enrage_monsters', label: 'Enrage +40%', icon: '/assets/gifts/disco-ball.webp', enabled: true },
  { giftName: 'Fireworks', side: 'monster', action: 'spawn_sky_demon', label: 'Sky Demon', icon: '/assets/gifts/fireworks.webp', enabled: true },
  { giftName: 'Chasing the Dream', side: 'monster', action: 'spawn_phantom_wing', label: 'Phantom 55K', icon: '/assets/gifts/chasing-the-dream.webp', enabled: true },
  { giftName: 'Whale Diving', side: 'monster', action: 'spawn_void_golem', label: 'Golem 95K', icon: '/assets/gifts/whale-diving.webp', enabled: true },
  { giftName: 'Motorcycle', side: 'monster', action: 'spawn_armored_rex', label: 'Rex 45K', icon: '/assets/gifts/motorcycle.webp', enabled: true },
  { giftName: 'Private Jet', side: 'monster', action: 'spawn_sky_demon', label: 'Sky Demon', icon: '/assets/gifts/private-jet.webp', enabled: true },
  { giftName: 'Unicorn Fantasy', side: 'monster', action: 'spawn_phantom_wing', label: 'Phantom 55K', icon: '/assets/gifts/unicorn-fantasy.webp', enabled: true },
  { giftName: 'Sports Car', side: 'monster', action: 'spawn_void_golem', label: 'Golem 95K', icon: '/assets/gifts/sports-car.webp', enabled: true },
  { giftName: 'Interstellar', side: 'monster', action: 'enrage_monsters', label: 'Enrage +40%', icon: '/assets/gifts/interstellar.webp', enabled: true },
  { giftName: 'Castle Fantasy', side: 'monster', action: 'spawn_void_golem', label: 'Golem 95K', icon: '/assets/gifts/castle-fantasy.webp', enabled: true },
  { giftName: 'Phoenix', side: 'monster', action: 'spawn_apex_wyvern', label: 'Wyvern 260K', icon: '/assets/gifts/phoenix.webp', enabled: true },
  { giftName: 'Lion', side: 'monster', action: 'spawn_apex_wyvern', label: 'Wyvern 260K', icon: '/assets/gifts/lion.webp', enabled: true },
  { giftName: 'TikTok Universe', side: 'monster', action: 'spawn_boss', label: 'BOSS 1M HP', icon: '/assets/gifts/tiktok-universe.webp', enabled: true }
];

const DEFAULT_CONFIG = {
  roomCode: 'ZAV3D',
  adminLockEnabled: false,
  adminKey: process.env.ADMIN_KEY || crypto.randomBytes(24).toString('hex'),
  matchDurationSec: 900,
  weather: 'cerah',
  runningText: 'TARGET MILESTONE: Bantu Like, Follow & Share untuk dukung Squad Hero & Gift!',
  liveNote: '',
  milestones: {
    likeTarget: 1000,
    followTarget: 50,
    shareTarget: 30
  },
  milestoneActions: {
    like: ['heal_all', 'damage_boost'],
    follow: ['spawn_swarm'],
    share: ['shield_squad', 'spawn_armored_rex']
  },
  limits: {
    maxPlayer: 12,
    aiHumanCount: 6
  },
  hudToggles: {
    showLeaderboard: false,
    showHistory: false,
    showRoomCode: true,
    showGiftLeft: true,
    showGiftRight: true
  },
  tiktokUsername: '',
  giftRules: DEFAULT_GIFT_RULES
};

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      const loadedRules = Array.isArray(parsed.giftRules) && parsed.giftRules.length > 0
        ? parsed.giftRules.map((r) => {
            const def = DEFAULT_GIFT_RULES.find((d) => d.giftName.toLowerCase() === String(r.giftName || '').toLowerCase());
            return {
              ...r,
              icon: (def?.icon && r.icon?.includes('/assets/icons/gift-')) ? def.icon : (r.icon || def?.icon || '/assets/icons/gift-default.svg'),
              side: r.side || def?.side || (/^spawn_|enrage|nerf_/.test(r.action) ? 'monster' : 'human')
            };
          })
        : DEFAULT_GIFT_RULES;
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        milestoneActions: parsed.milestoneActions || DEFAULT_CONFIG.milestoneActions,
    milestones: { ...DEFAULT_CONFIG.milestones, ...(parsed.milestones || {}) },
        limits: { ...DEFAULT_CONFIG.limits, ...(parsed.limits || {}) },
        hudToggles: { ...DEFAULT_CONFIG.hudToggles, ...(parsed.hudToggles || {}) },
        giftRules: loadedRules
      };
    }
  } catch (err) {
    console.error('[CONFIG] Gagal membaca war-config.json:', err.message);
    backupUnreadableJson(CONFIG_PATH, 'CONFIG');
    const fallback = { ...DEFAULT_CONFIG, giftRules: [...DEFAULT_GIFT_RULES] };
    saveConfig(fallback);
    return fallback;
  }
  const fallback = { ...DEFAULT_CONFIG, giftRules: [...DEFAULT_GIFT_RULES] };
  saveConfig(fallback);
  return fallback;
}

function saveConfig(cfg) {
  try {
    writeJsonAtomic(CONFIG_PATH, cfg);
    return true;
  } catch (err) {
    console.error('[CONFIG] Gagal menyimpan war-config.json:', err.message);
    return false;
  }
}

let config = loadConfig();

const WEAPONS = {
  'blaster-a': { id: 'blaster-a', name: 'Pulse Pistol', tier: 1, dmg: 140, fireMs: 280, range: 46, magSize: 12, reloadMs: 1000, color: 0x38bdf8, unlimited: true, icon: '/assets/icons/gift-default.svg' },
  'blaster-b': { id: 'blaster-b', name: 'Tactical SMG', tier: 2, dmg: 110, fireMs: 130, range: 44, magSize: 28, reloadMs: 1150, color: 0x60a5fa, unlimited: true, icon: '/assets/icons/gift-default.svg' },
  'blaster-c': { id: 'blaster-c', name: 'Assault Blaster', tier: 2, dmg: 175, fireMs: 190, range: 50, magSize: 30, reloadMs: 1200, color: 0x818cf8, unlimited: true, icon: '/assets/icons/gift-default.svg' },
  'blaster-e': { id: 'blaster-e', name: 'Plasma Carbine', tier: 3, dmg: 290, fireMs: 145, range: 56, magSize: 35, reloadMs: 1250, color: 0x34d399, unlimited: true, icon: '/assets/icons/gift-default.svg' },
  'blaster-g': { id: 'blaster-g', name: 'Scatter Blaster', tier: 3, dmg: 540, fireMs: 410, range: 38, magSize: 8, reloadMs: 1350, color: 0xfbbf24, unlimited: true, icon: '/assets/icons/gift-default.svg' },
  'blaster-j': { id: 'blaster-j', name: 'Gatling Repeater', tier: 4, dmg: 230, fireMs: 88, range: 54, magSize: 60, reloadMs: 1500, color: 0xf97316, unlimited: true, icon: '/assets/icons/gift-default.svg' },
  'blaster-p': { id: 'blaster-p', name: 'Rail Striker', tier: 4, dmg: 920, fireMs: 520, range: 74, magSize: 8, reloadMs: 1300, color: 0xa855f7, unlimited: true, icon: '/assets/icons/gift-default.svg' },
  'blaster-r': { id: 'blaster-r', name: 'Nova Cannon', tier: 5, dmg: 1450, fireMs: 560, range: 68, magSize: 6, reloadMs: 1400, color: 0xf43f5e, unlimited: true, icon: '/assets/icons/gift-default.svg' },
  'aether-titan': { id: 'aether-titan', name: 'AETHER TITAN (GIFT)', tier: 6, dmg: 850, fireMs: 105, range: 76, magSize: 45, reloadMs: 950, color: 0x22d3ee, unlimited: true, icon: '/assets/icons/gift-default.svg' },
  'titan-cannon': { id: 'titan-cannon', name: 'Titan Cannon', tier: 6, dmg: 650, fireMs: 220, range: 60, magSize: 30, reloadMs: 1100, color: 0xfbbf24, unlimited: true, icon: '/assets/icons/gift-default.svg' },
  'aether-rail': { id: 'aether-rail', name: 'Valkyrie Rail', tier: 6, dmg: 1100, fireMs: 360, range: 78, magSize: 12, reloadMs: 1000, color: 0x38bdf8, unlimited: true, icon: '/assets/icons/gift-default.svg' },
  'omega-cannon': { id: 'omega-cannon', name: 'OMEGA OVERLORD (OP)', tier: 6, dmg: 1150, fireMs: 95, range: 85, magSize: 60, reloadMs: 850, color: 0xff0055, unlimited: true, icon: '/assets/icons/gift-default.svg' }
};

const GACHA_POOL = [
  { id: 'blaster-e', weight: 32 },
  { id: 'blaster-g', weight: 28 },
  { id: 'blaster-j', weight: 20 },
  { id: 'blaster-p', weight: 13 },
  { id: 'blaster-r', weight: 7 }
];

function rollGachaWeapon() {
  const total = GACHA_POOL.reduce((s, item) => s + item.weight, 0);
  let r = Math.random() * total;
  for (const item of GACHA_POOL) {
    r -= item.weight;
    if (r <= 0) return WEAPONS[item.id];
  }
  return WEAPONS['blaster-e'];
}

const BOSS_HP_TIERS = [1000000, 5000000, 10000000];

const MONSTER_TYPES = {
  alien: { kind: 'alien', modelKind: 'alien', name: 'Alien Scout', maxHp: 650, speed: 6.8, dmg: 12, radius: 1.05, scale: 1.0, flyY: 0, score: 30, icon: '/assets/icons/gift-default.svg' },
  dino: { kind: 'dino', modelKind: 'dino', name: 'Raptor Dino', maxHp: 1200, speed: 5.9, dmg: 18, radius: 1.25, scale: 1.15, flyY: 0, score: 55, icon: '/assets/icons/gift-default.svg' },
  demon: { kind: 'demon', modelKind: 'demon', name: 'Abyss Demon', maxHp: 2100, speed: 5.2, dmg: 24, radius: 1.4, scale: 1.3, flyY: 0, score: 85, icon: '/assets/icons/gift-default.svg' },
  'armored-rex': { kind: 'armored-rex', modelKind: 'dino', name: 'Armored Rex', maxHp: 45000, speed: 6.2, dmg: 30, radius: 1.7, scale: 1.65, flyY: 0, score: 450, icon: '/assets/icons/gift-default.svg' },
  'sky-demon': { kind: 'sky-demon', modelKind: 'demon', name: 'Sky Demon', maxHp: 28000, speed: 7.2, dmg: 26, radius: 1.5, scale: 1.35, flyY: 3.6, score: 380, icon: '/assets/icons/gift-default.svg' },
  'phantom-wing': { kind: 'phantom-wing', modelKind: 'dragon-boss', name: 'Phantom Wing', maxHp: 55000, speed: 8.0, dmg: 34, radius: 1.9, scale: 1.2, flyY: 4.3, score: 650, icon: '/assets/icons/gift-default.svg' },
  'void-golem': { kind: 'void-golem', modelKind: 'dino', name: 'Void Golem', maxHp: 95000, speed: 4.6, dmg: 40, radius: 2.2, scale: 2.1, flyY: 0, score: 900, icon: '/assets/icons/gift-default.svg' },
  'apex-wyvern': { kind: 'apex-wyvern', modelKind: 'dragon-boss', name: 'Apex Wyvern', maxHp: 260000, speed: 5.6, dmg: 44, radius: 2.5, scale: 1.9, flyY: 4.8, score: 1800, icon: '/assets/icons/gift-default.svg' },
  'dragon-boss': { kind: 'dragon-boss', modelKind: 'dragon-boss', name: 'DRAGON OVERLORD', maxHp: 1000000, speed: 4.2, dmg: 45, radius: 3.3, scale: 3.0, flyY: 0, score: 15000, isBoss: true, icon: '/assets/icons/gift-default.svg' }
};

const SKILL_CATALOG = [
  { id: 'heal_all', category: 'buff', name: 'Squad Heal +35%', desc: 'Pulihkan 35% HP semua Bot & Player', icon: '/assets/icons/gift-rose.svg' },
  { id: 'damage_boost', category: 'buff', name: 'Damage 2x (30s)', desc: 'Gandakan damage tembakan Bot & Player', icon: '/assets/icons/gift-heart.svg' },
  { id: 'shield_squad', category: 'buff', name: 'Shield Kebal (10s)', desc: 'Kebal serangan monster selama 10 detik', icon: '/assets/icons/gift-sunglasses.svg' },
  { id: 'add_life', category: 'buff', name: '+1 Nyawa Squad', desc: 'Tambah 1 nyawa squad (maksimal 6)', icon: '/assets/icons/gift-doughnut.svg' },
  { id: 'spawn_bot_1life', category: 'summon', name: 'Bot Human (1 Nyawa)', desc: 'Panggil Bot Human cadangan dengan 1 nyawa', icon: '/assets/icons/gift-default.svg' },
  { id: 'summon_guard', category: 'summon', name: 'Titan Guard (45s)', desc: 'Summon unit tank Titan Guard 2500 HP', icon: '/assets/icons/gift-default.svg' },
  { id: 'summon_sniper', category: 'summon', name: 'Cyber Valkyrie (45s)', desc: 'Summon unit sniper Valkyrie 1800 HP', icon: '/assets/icons/gift-default.svg' },
  { id: 'spawn_monster_1life', category: 'summon', name: 'Monster 1 Nyawa', desc: 'Panggil monster cepat bertanda 1 Nyawa', icon: '/assets/icons/gift-default.svg' },
  { id: 'enrage_monsters', category: 'nerf', name: 'Monster Enrage +40%', desc: 'Monster lebih cepat & sakit 20 detik', icon: '/assets/icons/gift-weights.svg' },
  { id: 'nerf_freeze', category: 'nerf', name: 'Nerf: Freeze (8s)', desc: 'Bekukan gerakan Player & Bot selama 8s', icon: '/assets/icons/gift-default.svg' },
  { id: 'nerf_no_ammo', category: 'nerf', name: 'Nerf: No Ammo (10s)', desc: 'Senjata Player & Bot macet tidak bisa menembak', icon: '/assets/icons/gift-default.svg' },
  { id: 'nerf_dark_screen', category: 'nerf', name: 'Nerf: Layar Gelap (10s)', desc: 'Gelapkan layar Player selama 10 detik', icon: '/assets/icons/gift-default.svg' }
];

function buildCatalog() {
  return {
    monsters: Object.values(MONSTER_TYPES).map((m) => ({
      id: m.kind,
      name: m.name,
      maxHp: m.maxHp,
      isBoss: Boolean(m.isBoss),
      flyY: m.flyY || 0,
      icon: m.icon
    })),
    weapons: Object.values(WEAPONS).map((w) => ({
      id: w.id,
      name: w.name,
      tier: w.tier,
      dmg: w.dmg,
      magSize: w.magSize,
      icon: w.icon
    })),
    skills: SKILL_CATALOG
  };
}

const ARENA_LIMIT = 34;
const MAX_LIVES = 6;
const OP_DURATION_MS = 60000;
const BOSS_INTERVAL_SEC = 300;
const WAVE_INTERVAL_SEC = 60;
const MONSTER_SPAWN_INTERVAL_SEC = 10;

const state = {
  matchState: 'LOBBY',
  paused: false,
  timeLeft: config.matchDurationSec,
  elapsedSec: 0,
  spawnTimerSec: 0,
  nextBossAtSec: BOSS_INTERVAL_SEC,
  bossCounter: 0,
  wave: 1,
  activeCam: 'cctv1',
  players: new Map(),
  matchRoster: new Map(),
  aiHumans: [],
  summons: [],
  monsters: [],
  bossHistory: [],
  damageBoostUntil: 0,
  shieldUntil: 0,
  monsterEnrageUntil: 0,
  nerfs: {
    freezeUntil: 0,
    noAmmoUntil: 0,
    darkUntil: 0
  },
  nextEntityId: 1,
  actualLikes: 0,
  actualFollows: 0,
  actualShares: 0,
  recentGifts: [],
  eventLog: []
};

let dungeon = null;
function savePlayerAccountDungeon(player) {
  if (!player || !player.accountKey) return;
  try {
    const accounts = loadAccounts();
    if (!accounts[player.accountKey]) return;
    accounts[player.accountKey].dungeon = dungeon ? dungeon.serializePlayerAccountDungeon(player) : {};
    saveAccounts(accounts);
  } catch (err) {
    console.warn('[AUTH] Gagal simpan data dungeon akun:', err.message);
  }
}

dungeon = new DungeonEngine({
  onLog: (txt) => pushLog(txt),
  onSaveAccount: (player) => savePlayerAccountDungeon(player),
  onBroadcast: (payload) => broadcast(payload)
});

const npcManager = new LiveNpcManager({
  onLog: (txt) => pushLog(txt),
  onBossDamage: (npc, damage) => {
    const result = dungeon.damageBoss(npc, damage);
    if (result.defeated) {
      const partyMembers = dungeon.getPartyMembers(result.partyId, state.players);
      for (const member of partyMembers) {
        member.coins = (member.coins || 0) + result.coinReward;
        dungeon._addItem(member.dungeonInventory, result.rewardItem, 1);
        dungeon._addItem(member.dungeonInventory, 'boss_core', 1);
        savePlayerAccountDungeon(member);
      }
      pushLog(`[NPC BOSS] ${npc.username} membantu mengalahkan Boss! Hadiah party diproses.`);
    }
    return result;
  }
});

function pushLog(text) {
  state.eventLog.unshift({ ts: Date.now(), text });
  if (state.eventLog.length > 30) state.eventLog.pop();
}

function clampArena(v) {
  return Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, v));
}

function randomHeroSpawn() {
  return {
    x: Number(((Math.random() - 0.5) * 56).toFixed(2)),
    z: Number((16 + Math.random() * 16).toFixed(2))
  };
}

function getWaveMaxMonsters(wave = state.wave) {
  return Math.max(10, wave * 10);
}

function getMonsterScaling() {
  const mins = state.elapsedSec / 60;
  return {
    hpMult: 1 + (state.wave - 1) * 0.35 + mins * 0.15,
    dmgMult: 1 + (state.wave - 1) * 0.25 + mins * 0.10,
    speedMult: 1 + Math.min(0.65, (state.wave - 1) * 0.06)
  };
}

function getKillPowerMultiplier(kills = 0) {
  return 1 + kills * 0.15;
}

function getKillAmmoBonus(kills = 0) {
  return Math.min(60, kills * 2);
}

function syncAiHumanCount(targetCount) {
  const count = Math.max(0, Math.min(15, Number(targetCount) || 0));
  const baseBots = state.aiHumans.filter((h) => !h.isOneLife);
  const oneLifeBots = state.aiHumans.filter((h) => h.isOneLife);

  while (baseBots.length > count) {
    baseBots.pop();
  }
  while (baseBots.length < count) {
    const i = baseBots.length;
    const sp = randomHeroSpawn();
    const isSuddenDeath = state.matchState === 'FINAL_BOSS';
    baseBots.push({
      id: `ai_h_${i + 1}`,
      name: `AI-Unit ${i + 1}`,
      role: 'ai',
      x: sp.x,
      z: sp.z,
      yaw: 0,
      hp: 150,
      maxHp: 150,
      lives: isSuddenDeath ? 1 : MAX_LIVES,
      maxLives: MAX_LIVES,
      eliminated: false,
      alive: true,
      respawnAt: 0,
      weaponId: i % 2 === 0 ? 'blaster-c' : 'blaster-b',
      prevWeaponId: null,
      opUntil: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      score: 0,
      lastShotAt: 0,
      moving: false,
      isOneLife: false
    });
  }
  state.aiHumans = [...baseBots, ...oneLifeBots];
}

function spawnAiHumans() { state.aiHumans = []; return; } function _legacySpawnAiHumansDisabled() {
  state.aiHumans = [];
  syncAiHumanCount(config.limits?.aiHumanCount ?? 6);
}

function spawnOneLifeBot(sender = 'ADMIN') { pushLog(`[SYSTEM] Bot Player telah dihapus (V1.8.0.0). Gunakan NPC Viewer Live.`); return null; } function _legacySpawnOneLifeDisabled(sender = 'ADMIN') {
  const sp = randomHeroSpawn();
  const id = `bot1_${state.nextEntityId++}`;
  state.aiHumans.push({
    id,
    name: `BOT-1L #${state.nextEntityId}`,
    role: 'ai',
    x: sp.x,
    z: sp.z,
    yaw: 0,
    hp: 180,
    maxHp: 180,
    lives: 1,
    maxLives: 1,
    eliminated: false,
    alive: true,
    respawnAt: 0,
    weaponId: 'blaster-e',
    prevWeaponId: null,
    opUntil: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    score: 0,
    lastShotAt: 0,
    moving: false,
    isOneLife: true,
    owner: sender
  });
}

function spawnSpecialSummon(kind, durationMs = 45000) {
  const isGuard = kind === 'guard';
  const sp = randomHeroSpawn();
  const id = `sum_${state.nextEntityId++}`;
  state.summons.push({
    id,
    name: isGuard ? 'TITAN GUARD' : 'CYBER VALKYRIE',
    role: 'special',
    x: sp.x,
    z: sp.z,
    yaw: 0,
    hp: isGuard ? 2500 : 1800,
    maxHp: isGuard ? 2500 : 1800,
    alive: true,
    weaponId: isGuard ? 'titan-cannon' : 'aether-rail',
    scale: isGuard ? 1.45 : 1.2,
    kills: 0,
    score: 0,
    lastShotAt: 0,
    moving: false,
    expiresAt: Date.now() + durationMs
  });
}

function spawnMonster(kind, customPos = null, opts = {}) {
  const def = MONSTER_TYPES[kind] || MONSTER_TYPES.alien;
  const { hpMult, dmgMult, speedMult } = getMonsterScaling();
  const x = customPos ? customPos.x : (def.isBoss ? 0 : (Math.random() - 0.5) * 48);
  const z = customPos ? customPos.z : (def.isBoss ? -22 : -14 - Math.random() * 18);

  let scaledHp = Math.round(def.maxHp * hpMult);
  const scaledDmg = Math.round(def.dmg * dmgMult);
  let bossNum = 0;
  let monsterName = opts.oneLife ? `${def.name} (1 Nyawa)` : def.name;
  if (def.isBoss) {
    state.bossCounter += 1;
    bossNum = state.bossCounter;
    monsterName = `${def.name} #${bossNum}`;
    const tierIdx = Math.min(BOSS_HP_TIERS.length - 1, bossNum - 1);
    scaledHp = BOSS_HP_TIERS[tierIdx];
  } else if (opts.oneLife) {
    scaledHp = Math.max(1, Math.round(scaledHp * 0.45));
  }

  const monster = {
    id: `m_${state.nextEntityId++}`,
    kind: def.kind,
    modelKind: def.modelKind || def.kind,
    name: monsterName,
    isBoss: Boolean(def.isBoss),
    bossNum,
    x: clampArena(x),
    y: def.flyY || 0,
    z: clampArena(z),
    yaw: 0,
    hp: scaledHp,
    maxHp: scaledHp,
    speed: def.speed * speedMult * (opts.oneLife ? 1.25 : 1),
    dmg: scaledDmg,
    radius: def.radius,
    scale: def.scale,
    score: def.score,
    moving: false,
    lastAtkAt: 0,
    damagedBy: new Set()
  };
  state.monsters.push(monster);
  return monster;
}

function spawnMonsterBatch(waveNum, maxBatch = null) {
  const waveMax = getWaveMaxMonsters(waveNum);
  const currentNonBoss = state.monsters.filter((m) => !m.isBoss && m.hp > 0).length;
  const roomLeft = waveMax - currentNonBoss;
  if (roomLeft <= 0) return 0;

  const batchSize = maxBatch ? Math.min(roomLeft, maxBatch) : Math.min(roomLeft, Math.max(4, Math.ceil(waveMax * 0.4)));
  const pool = ['alien', 'dino', 'demon'];
  for (let i = 0; i < batchSize; i++) {
    const maxIdx = waveNum >= 2 ? 3 : 2;
    const kind = pool[Math.floor(Math.random() * maxIdx)];
    spawnMonster(kind);
  }
  return batchSize;
}

function spawnFinalBoss(isSuddenDeath = false) {
  const existing = state.monsters.find((m) => m.isBoss && m.hp > 0);
  if (existing) return existing;
  state.matchState = isSuddenDeath ? 'FINAL_BOSS' : 'BOSS_FIGHT';
  state.paused = false;
  const boss = spawnMonster('dragon-boss');
  pushLog(`${boss.name} (${(boss.maxHp / 1000000).toFixed(0)} Juta HP) muncul!`);
  return boss;
}

function enterFinalBossPhase() {
  state.timeLeft = 0;
  state.matchState = 'FINAL_BOSS';
  state.paused = false;

  for (const p of state.players.values()) {
    if (p.role === 'drone') continue;
    if (!p.eliminated && p.lives > 0) {
      p.lives = 1;
      if (!p.alive) {
        const sp = randomHeroSpawn();
        p.x = sp.x;
        p.z = sp.z;
        p.alive = true;
        p.hp = p.maxHp;
      }
    }
  }
  for (const h of state.aiHumans) {
    if (!h.eliminated && h.lives > 0) {
      h.lives = 1;
      if (!h.alive) {
        const sp = randomHeroSpawn();
        h.x = sp.x;
        h.z = sp.z;
        h.alive = true;
        h.hp = h.maxHp;
      }
    }
  }

  const hasBoss = state.monsters.some((m) => m.isBoss && m.hp > 0);
  if (!hasBoss) {
    spawnFinalBoss(true);
  }
  pushLog('FASE FINAL BOSS! Nyawa sisa 1 (Sudden Death) — Kalahkan Bos untuk MENANG!');
}

function recordRosterStats(p) {
  if (!p || p.role === 'drone' || p.role === 'ai' || p.role === 'special') return;
  state.matchRoster.set(p.id, {
    id: p.id,
    name: p.name,
    nameKey: String(p.name || '').trim().toLowerCase(),
    role: p.role,
    kills: p.kills || 0,
    deaths: p.deaths || 0,
    assists: p.assists || 0,
    lives: p.lives ?? MAX_LIVES,
    eliminated: Boolean(p.eliminated),
    score: p.score || 0
  });
}

function resetMatch(startImmediately = false) {
  state.timeLeft = config.matchDurationSec;
  state.elapsedSec = 0;
  state.spawnTimerSec = 0;
  state.nextBossAtSec = BOSS_INTERVAL_SEC;
  state.bossCounter = 0;
  state.wave = 1;
  state.paused = false;
  state.matchHadCombatant = false;
  state.monsters = [];
  state.summons = [];
  state.bossHistory = [];
  state.damageBoostUntil = 0;
  state.shieldUntil = 0;
  state.monsterEnrageUntil = 0;
  state.nerfs = { freezeUntil: 0, noAmmoUntil: 0, darkUntil: 0 };
  state.matchRoster.clear();
  spawnAiHumans();
  for (const p of state.players.values()) {
    if (p.role === 'drone') continue;
    const sp = randomHeroSpawn();
    p.maxHp = 150;
    p.hp = 150;
    p.lives = MAX_LIVES;
    p.maxLives = MAX_LIVES;
    p.eliminated = false;
    p.kills = 0;
    p.deaths = 0;
    p.assists = 0;
    p.score = 0;
    p.opUntil = 0;
    p.weaponId = p.role === 'gift' ? 'blaster-b' : 'blaster-a';
    p.tier = p.role === 'gift' ? 2 : 1;
    p.prevWeaponId = null;
    p.alive = true;
    p.respawnAt = 0;
    p.x = sp.x;
    p.z = sp.z;
    recordRosterStats(p);
  }
  if (startImmediately) {
    state.matchState = 'PLAYING';
    const spawned = spawnMonsterBatch(1, 5);
    pushLog(`Match dimulai! Room TERKUNCI • Wave 1 (${spawned}/${getWaveMaxMonsters(1)} monster)`);
  } else {
    state.matchState = 'LOBBY';
    spawnMonsterBatch(1, 5);
    pushLog('Match di-reset ke Lobby (Room Terbuka)');
  }
}

spawnAiHumans();
spawnMonsterBatch(1, 5);

const app = express();
app.use(express.json());

function ensureAccountsFile() {
  const dir = path.dirname(ACCOUNTS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(ACCOUNTS_PATH)) fs.writeFileSync(ACCOUNTS_PATH, '{}', 'utf8');
}

function loadAccounts() {
  ensureAccountsFile();
  try {
    const raw = fs.readFileSync(ACCOUNTS_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('accounts.json harus berupa object JSON.');
    }
    return parsed;
  } catch (err) {
    console.error('[AUTH] Gagal membaca accounts.json:', err.message);
    backupUnreadableJson(ACCOUNTS_PATH, 'AUTH');
    throw new Error('Data akun tidak dapat dibaca. File asli sudah dicadangkan; hentikan perubahan data dan pulihkan backup terlebih dahulu.');
  }
}

function saveAccounts(accounts) {
  ensureAccountsFile();
  writeJsonAtomic(ACCOUNTS_PATH, accounts);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 32).toString('hex');
}

function registerAccount(rawUsername, rawPassword) {
  const username = String(rawUsername || '').trim();
  const password = String(rawPassword || '');
  if (username.length < 6) {
    return { ok: false, status: 400, message: 'Username minimal 6 karakter!' };
  }
  if (username.length > 24) {
    return { ok: false, status: 400, message: 'Username maksimal 24 karakter!' };
  }
  if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {
    return { ok: false, status: 400, message: 'Username hanya boleh huruf, angka, titik, strip, atau underscore.' };
  }
  if (password.length < 6) {
    return { ok: false, status: 400, message: 'Password minimal 6 karakter!' };
  }
  const key = username.toLowerCase();
  const accounts = loadAccounts();
  if (accounts[key]) {
    return { ok: false, status: 409, message: 'Username sudah terdaftar! Silakan gunakan username lain.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt);
  accounts[key] = {
    username,
    salt,
    hash,
    createdAt: new Date().toISOString(),
    character: {
      class: 'Knight',
      level: 1,
      hp: 150,
      maxHp: 150,
      score: 0,
      kills: 0
    }
  };
  saveAccounts(accounts);
  return {
    ok: true,
    account: {
      username: accounts[key].username,
      createdAt: accounts[key].createdAt,
      character: accounts[key].character
    }
  };
}

function loginAccount(rawUsername, rawPassword) {
  const username = String(rawUsername || '').trim();
  const password = String(rawPassword || '');
  if (username.length < 6 || password.length < 6) {
    return { ok: false, status: 400, message: 'Username dan password minimal 6 karakter!' };
  }
  const key = username.toLowerCase();
  const accounts = loadAccounts();
  const acc = accounts[key];
  if (!acc) {
    return { ok: false, status: 401, message: 'Username tidak ditemukan. Silakan daftar terlebih dahulu.' };
  }
  const expected = Buffer.from(acc.hash, 'hex');
  const actual = Buffer.from(hashPassword(password, acc.salt), 'hex');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return { ok: false, status: 401, message: 'Password salah!' };
  }
  return {
    ok: true,
    account: {
      username: acc.username,
      createdAt: acc.createdAt,
      character: acc.character || { class: 'Knight', level: 1, hp: 150, maxHp: 150, score: 0, kills: 0 }
    }
  };
}

app.post('/api/auth/register', (req, res) => {
  const result = registerAccount(req.body?.username, req.body?.password);
  if (!result.ok) return res.status(result.status || 400).json({ ok: false, message: result.message });
  res.status(201).json(result);
});

app.post('/api/auth/login', (req, res) => {
  const result = loginAccount(req.body?.username, req.body?.password);
  if (!result.ok) return res.status(result.status || 401).json({ ok: false, message: result.message });
  res.json(result);
});


const threeDir = path.join(__dirname, 'node_modules', 'three');
app.use('/vendor/three', express.static(threeDir));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/admin-view', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin-view.html'));
});

app.get('/api/weapons', (_req, res) => {
  res.json(WEAPONS);
});

app.get('/api/version', (_req, res) => {
  res.json({
    ...loadVersionInfo(),
    repo: 'https://github.com/Void-wolf1f/zav-war-3d'
  });
});

app.get('/api/dungeon/state', (_req, res) => {
  res.json(dungeon.getSnapshot());
});

app.get('/api/dungeon/shop', (_req, res) => {
  res.json({ rarity: RARITY, items: getShopItems() });
});

app.get('/api/catalog', (_req, res) => {
  res.json(buildCatalog());
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

function broadcast(payload) {
  if (payload && payload.type === 'state') {
    const __str = JSON.stringify(payload);
    const __now = Date.now();
    if (__str === global.__zavLastState && __now - (global.__zavLastStateAt || 0) < 900) return;
    global.__zavLastState = __str;
    global.__zavLastStateAt = __now;
  }
  const raw = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(raw);
  }
}

const tiktok = new TikTokBridge((evt) => {
  if (evt && (evt.type === 'member' || evt.type === 'chat' || evt.type === 'like' || evt.type === 'gift' || evt.type === 'follow' || evt.type === 'share')) {
    npcManager.registerViewer({ username: evt.user, nickname: evt.nickname || evt.user, avatar: evt.avatar || '', source: evt.type });
  }
  if (evt.type === 'status') {
    broadcast({ type: 'tiktok_status', status: evt.status });
    return;
  }
  if (evt.type === 'like') {
    state.actualLikes = tiktok.likeCount || state.actualLikes + (evt.count || 1);
    checkMilestoneTriggers('like');
  } else if (evt.type === 'follow') {
    state.actualFollows += 1;
    checkMilestoneTriggers('follow');
  } else if (evt.type === 'share') {
    state.actualShares += 1;
    checkMilestoneTriggers('share');
  } else if (evt.type === 'gift') {
    const rule = (config.giftRules || []).find(
      (r) => r.enabled && (r.giftName?.toLowerCase() === evt.giftName?.toLowerCase() || String(r.giftId) === String(evt.giftId))
    );
    const giftIcon = evt.giftPictureUrl || rule?.icon || '/assets/icons/gift-default.svg';
    pushLog(`Gift: ${evt.user} kirim ${evt.giftName} x${evt.repeatCount}`);
    state.recentGifts.unshift({
      user: evt.user,
      giftName: evt.giftName,
      repeatCount: evt.repeatCount,
      icon: giftIcon,
      label: rule?.label || evt.giftName,
      ts: Date.now()
    });
    if (state.recentGifts.length > 10) state.recentGifts.pop();

    const matchedTriggers = triggerCfg.matchAndConsumeGift(evt.giftName);
    if (matchedTriggers.length > 0) {
      for (const trg of matchedTriggers) {
        executeTriggerActions(trg.actions, `${evt.user || 'Viewer'}: ${trg.name}`);
      }
      triggerCfg.save();
    } else if (rule) {
      applyGiftRule(rule, evt);
    }
    broadcast({ type: 'tiktok_event', event: { ...evt, icon: giftIcon } });
  } else if (evt.type === 'chat') {
    broadcast({ type: 'tiktok_event', event: evt });
  }
});

function executeAction(action, sender = 'ADMIN', label = '') {
  const now = Date.now();
  const gName = label || action;

  if (action === 'heal_all') {
    for (const p of state.players.values()) if (p.alive && p.role !== 'drone') p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.35));
    for (const h of state.aiHumans) if (h.alive) h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.35));
    pushLog(`[${sender}: ${gName}] Heal Bot & Squad +35% HP!`);
  } else if (action === 'upgrade_weapon') {
    for (const p of state.players.values()) {
      if (p.role === 'drone' || (p.opUntil && now < p.opUntil)) continue;
      const w = rollGachaWeapon();
      p.weaponId = w.id;
      p.tier = w.tier;
    }
    for (const h of state.aiHumans) {
      if (h.opUntil && now < h.opUntil) continue;
      const w = rollGachaWeapon();
      h.weaponId = w.id;
    }
    pushLog(`[${sender}: ${gName}] Buff Gacha Tier 3+ Squad & Bot!`);
  } else if (action === 'damage_boost') {
    state.damageBoostUntil = Math.max(state.damageBoostUntil, now) + 30000;
    pushLog(`[${sender}: ${gName}] Buff Damage 2x (30s)!`);
  } else if (action === 'add_life') {
    for (const p of state.players.values()) {
      if (p.role !== 'drone' && !p.eliminated && p.lives < MAX_LIVES) p.lives += 1;
    }
    pushLog(`[${sender}: ${gName}] +1 Nyawa Squad!`);
  } else if (action === 'shield_squad') {
    state.shieldUntil = Math.max(state.shieldUntil, now) + 10000;
    pushLog(`[${sender}: ${gName}] Shield Kebal Bot & Squad (10s)!`);
  } else if (action === 'summon_guard') {
    spawnSpecialSummon('guard', 45000);
    pushLog(`[${sender}: ${gName}] Summon TITAN GUARD (45s)!`);
  } else if (action === 'summon_sniper') {
    spawnSpecialSummon('sniper', 45000);
    pushLog(`[${sender}: ${gName}] Summon CYBER VALKYRIE (45s)!`);
  } else if (action === 'spawn_bot_1life') {
    spawnOneLifeBot(sender);
    pushLog(`[${sender}: ${gName}] Spawn Bot Human (1 Nyawa)!`);
  } else if (action === 'give_op_weapon') {
    for (const p of state.players.values()) grantOpWeapon(p, 'aether-titan', 30000);
    for (const h of state.aiHumans) grantOpWeapon(h, 'aether-titan', 30000);
    pushLog(`[${sender}: ${gName}] Senjata Khusus AETHER TITAN (30s)!`);
  } else if (action === 'spawn_monster_1life') {
    spawnMonster('dino', null, { oneLife: true });
    dungeon.triggerProximityGiftMonster('skeleton_warrior', state.players, sender);
    pushLog(`[${sender}: ${gName}] Spawn Monster (1 Nyawa)!`);
  } else if (action === 'spawn_swarm') {
    for (let i = 0; i < 4; i++) spawnMonster('alien');
    dungeon.triggerProximityGiftMonster('skeleton_minion', state.players, sender);
    pushLog(`[${sender}: ${gName}] Spawn 4x Alien Swarm!`);
  } else if (action === 'spawn_armored_rex') {
    spawnMonster('armored-rex');
    pushLog(`[${sender}: ${gName}] Spawn Armored Rex (45K HP)!`);
  } else if (action === 'spawn_sky_demon') {
    spawnMonster('sky-demon');
    pushLog(`[${sender}: ${gName}] Spawn Sky Demon Terbang (28K HP)!`);
  } else if (action === 'spawn_phantom_wing') {
    spawnMonster('phantom-wing');
    pushLog(`[${sender}: ${gName}] Spawn Phantom Wing Terbang (55K HP)!`);
  } else if (action === 'spawn_void_golem') {
    spawnMonster('void-golem');
    pushLog(`[${sender}: ${gName}] Spawn Void Golem Tank (95K HP)!`);
  } else if (action === 'enrage_monsters') {
    state.monsterEnrageUntil = Math.max(state.monsterEnrageUntil, now) + 20000;
    pushLog(`[${sender}: ${gName}] Monster Enrage +40% (20s)!`);
  } else if (action === 'spawn_apex_wyvern') {
    spawnMonster('apex-wyvern');
    pushLog(`[${sender}: ${gName}] Spawn Apex Wyvern Terbang (260K HP)!`);
  } else if (action === 'spawn_boss') {
    const bossEvt = dungeon.triggerBossEvent(state.players, null, sender);
    if (!bossEvt.ok) pushLog(`[BOSS LIMIT] ${bossEvt.message}`);
    spawnFinalBoss(state.matchState === 'FINAL_BOSS');
    pushLog(`[${sender}: ${gName}] Spawn Boss Event!`);
  } else if (action === 'nerf_freeze') {
    state.nerfs.freezeUntil = Math.max(state.nerfs.freezeUntil, now) + 8000;
    pushLog(`[${sender}: ${gName}] NERF: Player & Bot FREEZE (8s)!`);
  } else if (action === 'nerf_no_ammo') {
    state.nerfs.noAmmoUntil = Math.max(state.nerfs.noAmmoUntil, now) + 10000;
    pushLog(`[${sender}: ${gName}] NERF: Peluru Kosong / Macet (10s)!`);
  } else if (action === 'nerf_dark_screen') {
    state.nerfs.darkUntil = Math.max(state.nerfs.darkUntil, now) + 10000;
    pushLog(`[${sender}: ${gName}] NERF: Layar Gelap Player (10s)!`);
  } else if (action === 'clear_nerfs') {
    state.nerfs = { freezeUntil: 0, noAmmoUntil: 0, darkUntil: 0 };
    pushLog(`[${sender}] Semua Nerf dibersihkan!`);
  }
}

function executeMultipleActions(actions, sender = 'SYSTEM', label = '') {
  const list = Array.isArray(actions) ? actions.filter(Boolean) : (actions ? [actions] : []);
  for (const act of list) {
    executeAction(act, sender, label);
  }
}

function checkMilestoneTriggers(kind) {
  const ms = config.milestones || DEFAULT_CONFIG.milestones;
  const ma = config.milestoneActions || DEFAULT_CONFIG.milestoneActions;
  if (!state._msTriggered) state._msTriggered = { like: 0, follow: 0, share: 0 };

  if (kind === 'like' && ms.likeTarget > 0) {
    const tier = Math.floor((state.actualLikes || 0) / ms.likeTarget);
    if (tier > state._msTriggered.like) {
      state._msTriggered.like = tier;
      const trgMs = triggerCfg.config.milestones?.like;
      if (trgMs && trgMs.enabled && Array.isArray(trgMs.actions) && trgMs.actions.length > 0) {
        executeTriggerActions(trgMs.actions, `MILESTONE LIKE ${ms.likeTarget * tier}`);
      } else {
        executeMultipleActions(ma.like, 'MILESTONE', `LIKE ${ms.likeTarget * tier}`);
      }
    }
  } else if (kind === 'follow' && ms.followTarget > 0) {
    const tier = Math.floor((state.actualFollows || 0) / ms.followTarget);
    if (tier > state._msTriggered.follow) {
      state._msTriggered.follow = tier;
      const trgMs = triggerCfg.config.milestones?.follow;
      if (trgMs && trgMs.enabled && Array.isArray(trgMs.actions) && trgMs.actions.length > 0) {
        executeTriggerActions(trgMs.actions, `MILESTONE FOLLOW ${ms.followTarget * tier}`);
      } else {
        executeMultipleActions(ma.follow, 'MILESTONE', `FOLLOW ${ms.followTarget * tier}`);
      }
    }
  } else if (kind === 'share' && ms.shareTarget > 0) {
    const tier = Math.floor((state.actualShares || 0) / ms.shareTarget);
    if (tier > state._msTriggered.share) {
      state._msTriggered.share = tier;
      const trgMs = triggerCfg.config.milestones?.share;
      if (trgMs && trgMs.enabled && Array.isArray(trgMs.actions) && trgMs.actions.length > 0) {
        executeTriggerActions(trgMs.actions, `MILESTONE SHARE ${ms.shareTarget * tier}`);
      } else {
        executeMultipleActions(ma.share, 'MILESTONE', `SHARE ${ms.shareTarget * tier}`);
      }
    }
  }
}

function applyGiftRule(rule, evt) {
  const sender = evt?.user || 'Viewer';
  const gName = evt?.giftName || rule.giftName;
  if (Array.isArray(rule.actions) && rule.actions.length > 0) {
    executeMultipleActions(rule.actions, sender, gName);
  } else {
    executeAction(rule.action, sender, gName);
  }
}

function getSlotCounts() {
  let playerCount = 0;
  let droneActive = false;
  for (const p of state.players.values()) {
    if (p.role === 'drone') droneActive = true;
    else if (p.role !== 'admin') playerCount++;
  }
  const lim = config.limits || DEFAULT_CONFIG.limits;
  const maxPlayer = Math.max(1, Math.min(30, Number(lim.maxPlayer || ((lim.maxHero || 5) + (lim.maxGift || 5))) || 10));
  return {
    players: playerCount,
    connected: state.players.size,
    maxPlayer,
    hero: playerCount,
    gift: 0,
    maxHero: maxPlayer,
    maxGift: 0,
    aiCount: state.aiHumans.length,
    summonCount: state.summons.length,
    droneActive,
    director: aiDirector.getSnapshot()
  };
}

function buildMatchSummary() {
  const roster = Array.from(state.matchRoster.values());
  const leaderboard = [...roster].sort((a, b) => (b.kills - a.kills) || (b.score - a.score));
  const mostKills = leaderboard[0] || null;
  const mostDeaths = [...roster].sort((a, b) => (b.deaths - a.deaths) || (a.lives - b.lives))[0] || null;

  return {
    leaderboard,
    bossHistory: state.bossHistory.slice(0, 6),
    mostKills: mostKills ? { name: mostKills.name, kills: mostKills.kills } : null,
    mostDeaths: mostDeaths && mostDeaths.deaths > 0 ? { name: mostDeaths.name, deaths: mostDeaths.deaths } : null
  };
}

function buildSnapshot() {
  const now = Date.now();
  const boss = state.monsters.find((m) => m.isBoss && m.hp > 0);
  const playersArr = [];
  for (const p of state.players.values()) {
    const opLeftSec = p.opUntil && p.opUntil > now ? Math.ceil((p.opUntil - now) / 1000) : 0;
    const gachaCdSec = p.lastGachaAt ? Math.max(0, Math.ceil((10000 - (now - p.lastGachaAt)) / 1000)) : 0;
    const respawnLeftSec = (!p.alive && !p.eliminated && p.respawnAt > now) ? Math.ceil((p.respawnAt - now) / 1000) : 0;
    playersArr.push({
      id: p.id,
      name: p.name,
      role: p.role,
      mapId: p.mapId || 'spawn_hub',
      x: Number(p.x.toFixed(2)),
      y: Number((p.y || 1.55).toFixed(2)),
      z: Number(p.z.toFixed(2)),
      yaw: Number(p.yaw.toFixed(3)),
      pitch: Number(p.pitch.toFixed(3)),
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      atk: p.atk || 30,
      speedMult: Number((p.speedMult || 1).toFixed(3)),
      triggerBuffs: {
        damage: p.triggerAtkUntil > now ? Math.ceil((p.triggerAtkUntil - now) / 1000) : 0,
        speed: p.triggerSpeedUntil > now ? Math.ceil((p.triggerSpeedUntil - now) / 1000) : 0
      },
      lives: p.lives ?? MAX_LIVES,
      maxLives: MAX_LIVES,
      eliminated: Boolean(p.eliminated),
      alive: p.alive,
      respawnLeftSec,
      gachaCdSec,
      weaponId: p.weaponId,
      tier: p.tier,
      opLeftSec,
      score: p.score,
      kills: p.kills,
      deaths: p.deaths || 0,
      assists: p.assists || 0,
      dmgMult: Number(getKillPowerMultiplier(p.kills).toFixed(2)),
      ammoBonus: getKillAmmoBonus(p.kills || 0),
      moving: p.moving
    });
  }

  return {
    type: 'state',
    version: APP_VERSION,
    matchState: state.matchState,
    roomLocked: state.matchState !== 'LOBBY',
    paused: state.paused,
    timeLeft: Math.max(0, Math.ceil(state.timeLeft)),
    wave: state.wave,
    maxMonsters: getWaveMaxMonsters(state.wave),
    weather: config.weather || 'cerah',
    roomCode: config.roomCode,
    liveNote: config.liveNote || '',
    liveNpcs: npcManager.getSnapshot(),
    npcs: npcManager.getSnapshot(),
    director: aiDirector.getSnapshot(),
    dungeon: dungeon.getSnapshot({ includeStatic: false, includeZones: false }),
    runningText: config.runningText,
    buffs: {
      dmg2x: state.damageBoostUntil > now ? Math.ceil((state.damageBoostUntil - now) / 1000) : 0,
      shield: state.shieldUntil > now ? Math.ceil((state.shieldUntil - now) / 1000) : 0,
      enrage: state.monsterEnrageUntil > now ? Math.ceil((state.monsterEnrageUntil - now) / 1000) : 0
    },
    nerfs: {
      freeze: state.nerfs.freezeUntil > now ? Math.ceil((state.nerfs.freezeUntil - now) / 1000) : 0,
      noAmmo: state.nerfs.noAmmoUntil > now ? Math.ceil((state.nerfs.noAmmoUntil - now) / 1000) : 0,
      darkScreen: state.nerfs.darkUntil > now ? Math.ceil((state.nerfs.darkUntil - now) / 1000) : 0
    },
    milestones: {
      like: state.actualLikes,
      likeTarget: config.milestones.likeTarget,
      follow: state.actualFollows,
      followTarget: config.milestones.followTarget,
      share: state.actualShares,
      shareTarget: config.milestones.shareTarget
    },
    limits: config.limits || DEFAULT_CONFIG.limits,
    hudToggles: config.hudToggles || DEFAULT_CONFIG.hudToggles,
    activeCam: state.activeCam,
    counts: getSlotCounts(),
    boss: boss
      ? { active: true, id: boss.id, name: boss.name, hp: Math.max(0, Math.round(boss.hp)), maxHp: boss.maxHp }
      : { active: false },
    players: playersArr,
    aiHumans: [...state.summons].map((h) => ({
      id: h.id,
      name: h.name,
      role: h.role || 'ai',
      x: Number(h.x.toFixed(2)),
      z: Number(h.z.toFixed(2)),
      yaw: Number(h.yaw.toFixed(3)),
      hp: Math.round(h.hp),
      maxHp: h.maxHp,
      lives: h.lives ?? 1,
      alive: h.alive,
      scale: h.scale || 1,
      weaponId: h.weaponId,
      moving: h.moving,
      expiresIn: h.expiresAt ? Math.max(0, Math.ceil((h.expiresAt - now) / 1000)) : 0
    })),
    monsters: state.monsters.map((m) => ({
      id: m.id,
      kind: m.kind,
      modelKind: m.modelKind,
      name: m.name,
      isBoss: m.isBoss,
      x: Number(m.x.toFixed(2)),
      y: Number((m.y || 0).toFixed(2)),
      z: Number(m.z.toFixed(2)),
      yaw: Number(m.yaw.toFixed(3)),
      hp: Math.max(0, Math.round(m.hp)),
      maxHp: m.maxHp,
      scale: m.scale,
      moving: m.moving
    })),
    summary: buildMatchSummary(),
    tiktok: tiktok.getStatus(),
    giftRules: config.giftRules || [],
    recentGifts: state.recentGifts,
    logs: state.eventLog.slice(0, 10)
  };
}

function grantOpWeapon(shooter, weaponKey = 'omega-cannon', durationMs = OP_DURATION_MS) {
  if (!shooter || shooter.role === 'drone') return;
  if (!shooter.opUntil || Date.now() >= shooter.opUntil) {
    shooter.prevWeaponId = shooter.weaponId;
  }
  const op = WEAPONS[weaponKey] || WEAPONS['omega-cannon'];
  shooter.weaponId = op.id;
  shooter.tier = op.tier;
  shooter.opUntil = Date.now() + durationMs;
}

function handleShot(shooter, ox, oy, oz, dx, dy, dz) {
  const w = WEAPONS[shooter.weaponId] || WEAPONS['blaster-a'];
  const len = Math.hypot(dx, dy, dz) || 1;
  const ndx = dx / len;
  const ndy = dy / len;
  const ndz = dz / len;

  let bestMonster = null;
  let bestDist = w.range;

  for (const m of state.monsters) {
    if (m.hp <= 0) continue;
    const targetY = (m.y || 0) + (m.isBoss ? 2.6 : 1.1 * (m.scale || 1));
    const vx = m.x - ox;
    const vy = targetY - oy;
    const vz = m.z - oz;
    const proj = vx * ndx + vy * ndy + vz * ndz;
    if (proj < 0.5 || proj > bestDist) continue;
    const cx = ox + ndx * proj - m.x;
    const cy = oy + ndy * proj - targetY;
    const cz = oz + ndz * proj - m.z;
    const perpSq = cx * cx + cy * cy + cz * cz;
    const hitRadius = m.radius * (m.isBoss ? 1.25 : 1.2);
    if (perpSq <= hitRadius * hitRadius) {
      bestDist = proj;
      bestMonster = m;
    }
  }

  broadcast({
    type: 'fx',
    fxType: 'shot',
    shooterId: shooter.id,
    x: ox,
    y: oy,
    z: oz,
    tx: ox + ndx * bestDist,
    ty: oy + ndy * bestDist,
    tz: oz + ndz * bestDist,
    color: w.color,
    tier: w.tier,
    hit: Boolean(bestMonster)
  });

  if (bestMonster) {
    bestMonster.damagedBy.add(shooter.id);
    const now = Date.now();
    const globalBoost = state.damageBoostUntil > now ? 2 : 1;
    const finalDmg = Math.round(w.dmg * getKillPowerMultiplier(shooter.kills || 0) * globalBoost * getTriggerAtkMultiplier(shooter, now));
    bestMonster.hp -= finalDmg;
    if (bestMonster.hp <= 0) {
      bestMonster.hp = 0;
      if (typeof shooter.kills === 'number') {
        shooter.kills += 1;
        shooter.maxHp = 150 + shooter.kills * 10;
        shooter.hp = Math.min(shooter.maxHp, shooter.hp + 15);
      }
      if (typeof shooter.score === 'number') shooter.score += bestMonster.score;

      for (const damagerId of bestMonster.damagedBy) {
        if (damagerId === shooter.id) continue;
        const p = state.players.get(damagerId);
        if (p) {
          p.assists = (p.assists || 0) + 1;
          recordRosterStats(p);
        }
      }
      recordRosterStats(shooter);

      broadcast({
        type: 'fx',
        fxType: 'explosion',
        x: bestMonster.x,
        y: (bestMonster.y || 0) + (bestMonster.isBoss ? 2.6 : 1.0),
        z: bestMonster.z,
        isBoss: Boolean(bestMonster.isBoss),
        scale: bestMonster.isBoss ? 3.8 : 1.2
      });

      if (bestMonster.isBoss) {
        state.bossHistory.push({
          bossNum: bestMonster.bossNum || state.bossHistory.length + 1,
          bossName: bestMonster.name,
          killerName: shooter.name,
          killerRole: shooter.role || 'ai',
          timeSec: Math.round(state.elapsedSec)
        });
        grantOpWeapon(shooter, 'omega-cannon', OP_DURATION_MS);
        pushLog(`${bestMonster.name} tumbang oleh ${shooter.name}! Dapat Senjata OP 1 Menit!`);

        if (state.matchState === 'FINAL_BOSS') {
          state.matchState = 'VICTORY';
          pushLog(`VICTORY! ${shooter.name} menumbangkan Bos Terakhir & Squad bertahan!`);
        } else {
          state.matchState = 'PLAYING';
        }
      }
    }
  }
}

let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;
  aiDirector.evaluate({ players: Array.from(state.players.values()), npcs: Array.from(npcManager.npcs.values()), monsters: Array.from(dungeon.monsters.values()), activeBoss: dungeon.activeBoss });
  dungeon.tick(dt, state.players);
  npcManager.tick(dt, dungeon.monsters, dungeon.activeBoss);

  state.summons = state.summons.filter((s) => s.hp > 0 && now < s.expiresAt);
  state.aiHumans = state.aiHumans.filter((h) => !(h.isOneLife && h.eliminated));

  for (const p of state.players.values()) {
    if (p.role === 'drone') continue;
    if (p.opUntil && now >= p.opUntil) {
      p.opUntil = 0;
      const revertId = p.prevWeaponId || (p.role === 'gift' ? 'blaster-b' : 'blaster-a');
      p.weaponId = revertId;
      p.tier = (WEAPONS[revertId] || WEAPONS['blaster-a']).tier;
      p.prevWeaponId = null;
    }
    if (p.triggerSpeedUntil && now >= p.triggerSpeedUntil) {
      p.triggerSpeedUntil = 0;
      p.triggerSpeedMultiplier = 1;
      dungeon.recomputePlayerStats(p);
    }
    if (!p.alive && !p.eliminated && p.lives > 0 && now >= p.respawnAt) {
      const sp = randomHeroSpawn();
      p.alive = true;
      p.hp = p.maxHp;
      p.x = sp.x;
      p.z = sp.z;
    }
  }

  for (const h of state.aiHumans) {
    if (h.opUntil && now >= h.opUntil) {
      h.opUntil = 0;
      h.weaponId = h.prevWeaponId || 'blaster-c';
      h.prevWeaponId = null;
    }
    if (!h.alive && !h.eliminated && h.lives > 0 && now >= h.respawnAt) {
      const sp = randomHeroSpawn();
      h.alive = true;
      h.hp = h.maxHp;
      h.x = sp.x;
      h.z = sp.z;
    }
  }

  const isRunning = !state.paused && (state.matchState === 'PLAYING' || state.matchState === 'BOSS_FIGHT' || state.matchState === 'FINAL_BOSS');
  const isFrozen = state.nerfs.freezeUntil > now;
  const isNoAmmo = state.nerfs.noAmmoUntil > now;

  if (isRunning) {
    if (state.matchState !== 'FINAL_BOSS') {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        enterFinalBossPhase();
      }
    }
    state.elapsedSec += dt;
    state.spawnTimerSec += dt;

    const expectedWave = Math.floor(state.elapsedSec / WAVE_INTERVAL_SEC) + 1;
    if (expectedWave > state.wave) {
      state.wave = expectedWave;
      const spawned = spawnMonsterBatch(state.wave, 5);
      pushLog(`WAVE ${state.wave} DIMULAI! (Max ${getWaveMaxMonsters(state.wave)} monster, +${spawned} muncul)`);
    }

    if (state.spawnTimerSec >= MONSTER_SPAWN_INTERVAL_SEC) {
      state.spawnTimerSec -= MONSTER_SPAWN_INTERVAL_SEC;
      spawnMonsterBatch(state.wave);
    }

    if (state.matchState !== 'FINAL_BOSS' && state.elapsedSec >= state.nextBossAtSec) {
      state.nextBossAtSec += BOSS_INTERVAL_SEC;
      spawnFinalBoss(false);
    }

    state.monsters = state.monsters.filter((m) => m.hp > 0);

    const allAllies = [...state.aiHumans, ...state.summons];
    for (const h of allAllies) {
      if (!h.alive || h.eliminated) continue;
      let nearest = null;
      let minDist = Infinity;
      for (const m of state.monsters) {
        const d = Math.hypot(m.x - h.x, m.z - h.z);
        if (d < minDist) {
          minDist = d;
          nearest = m;
        }
      }
      if (nearest) {
        const dx = nearest.x - h.x;
        const dz = nearest.z - h.z;
        h.yaw = Math.atan2(dx, dz);
        if (!isFrozen && minDist > 16) {
          h.x = clampArena(h.x + (dx / minDist) * 4.5 * dt);
          h.z = clampArena(h.z + (dz / minDist) * 4.5 * dt);
          h.moving = true;
        } else {
          h.moving = false;
        }
        const w = WEAPONS[h.weaponId] || WEAPONS['blaster-c'];
        if (!isNoAmmo && minDist <= w.range && now - h.lastShotAt >= w.fireMs * 1.6) {
          h.lastShotAt = now;
          const dy = (nearest.y || 0) + (nearest.isBoss ? 2.4 : 1.0) - 1.35;
          const dirLen = Math.hypot(dx, dy, dz) || 1;
          handleShot(h, h.x, 1.35, h.z, dx / dirLen, dy / dirLen, dz / dirLen);
        }
      } else {
        h.moving = false;
      }
    }

    const targets = [];
    for (const p of state.players.values()) if (p.alive && !p.eliminated && p.role !== 'drone') targets.push(p);
    for (const h of allAllies) if (h.alive && !h.eliminated) targets.push(h);

    const enrageMult = state.monsterEnrageUntil > now ? 1.4 : 1;
    const isShielded = state.shieldUntil > now;

    for (const m of state.monsters) {
      if (targets.length === 0) {
        m.moving = false;
        continue;
      }
      let nearest = null;
      let minDist = Infinity;
      for (const t of targets) {
        const d = Math.hypot(t.x - m.x, t.z - m.z);
        if (d < minDist) {
          minDist = d;
          nearest = t;
        }
      }
      if (!nearest) {
        m.moving = false;
        continue;
      }
      const dx = nearest.x - m.x;
      const dz = nearest.z - m.z;
      m.yaw = Math.atan2(dx, dz);
      const atkRange = m.isBoss ? 4.8 : 2.6;
      if (minDist > atkRange) {
        m.x = clampArena(m.x + (dx / minDist) * m.speed * enrageMult * dt);
        m.z = clampArena(m.z + (dz / minDist) * m.speed * enrageMult * dt);
        m.moving = true;
      } else {
        m.moving = false;
        if (now - m.lastAtkAt >= (m.isBoss ? 1200 : 950)) {
          m.lastAtkAt = now;
          if (!isShielded) {
            nearest.hp -= Math.round(m.dmg * enrageMult);
          }
          broadcast({
            type: 'fx',
            fxType: 'monster_atk',
            monsterId: m.id,
            targetId: nearest.id,
            x: m.x,
            y: (m.y || 0) + (m.isBoss ? 2.4 : 1.25),
            z: m.z,
            tx: nearest.x,
            ty: 1.2,
            tz: nearest.z,
            isBoss: Boolean(m.isBoss)
          });
          if (nearest.hp <= 0) {
            nearest.hp = 0;
            nearest.alive = false;
            if (nearest.role === 'special') continue;
            nearest.deaths = (nearest.deaths || 0) + 1;
            nearest.lives = Math.max(0, (nearest.lives ?? MAX_LIVES) - 1);
            if (nearest.lives <= 0) {
              nearest.eliminated = true;
              pushLog(`${nearest.name} kehabisan nyawa dan tereliminasi!`);
            } else {
              const delayMs = Math.min(30000, nearest.deaths * 5000);
              nearest.respawnAt = now + delayMs;
              pushLog(`${nearest.name} tumbang! Respawn ${Math.round(delayMs / 1000)}s (Sisa ❤️${nearest.lives})`);
            }
            recordRosterStats(nearest);
          }
        }
      }
    }

    const humanPlayers = Array.from(state.players.values()).filter((p) => p.role !== 'drone');
    const aliveHumanPlayers = humanPlayers.some((p) => !p.eliminated && (p.lives ?? MAX_LIVES) > 0);
    const aliveLegacyBots = state.aiHumans.some((h) => !h.eliminated && h.lives > 0);
    const aliveSmartNpcs = (typeof npcManager !== 'undefined' && npcManager && npcManager.npcs)
      ? Array.from(npcManager.npcs.values()).some((n) => n && n.hp > 0)
      : false;
    const totalCombatants = humanPlayers.length + state.aiHumans.length + ((typeof npcManager !== 'undefined' && npcManager && npcManager.npcs) ? npcManager.npcs.size : 0);
    if (totalCombatants > 0) state.matchHadCombatant = true;
    const anyHumanUnitLeft = aliveHumanPlayers || aliveLegacyBots || aliveSmartNpcs;
    if (state.matchHadCombatant && !anyHumanUnitLeft) {
      state.matchState = 'DEFEAT';
      pushLog('DEFEAT! Semua Hero & NPC kehabisan nyawa!');
    }
  } else {
    for (const m of state.monsters) m.moving = false;
  }

  broadcast(buildSnapshot());
}, 50);

wss.on('connection', (ws) => {
  let clientId = null;
  let isAdmin = false;

  ws.send(JSON.stringify({ type: 'hello', weapons: WEAPONS, catalog: buildCatalog(), state: buildSnapshot() }));

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch (_) {
      return;
    }

    if (msg.type === 'admin_auth') {
      if (config.adminLockEnabled) {
        const provided = String(msg.adminKey || '').trim();
        if (provided !== String(config.adminKey || '')) {
          ws.send(JSON.stringify({ type: 'admin_error', message: 'Admin Key salah!' }));
          return;
        }
      }
      isAdmin = true;
      ws.send(JSON.stringify({ type: 'admin_ok', adminLockEnabled: Boolean(config.adminLockEnabled), weapons: WEAPONS, catalog: buildCatalog(), state: buildSnapshot() }));
      return;
    }

    if (msg.type === 'join') {
      const role = ['admin', 'drone'].includes(msg.role) ? msg.role : 'hero';
      let authedAccount = null;

      if (role === 'admin' || role === 'drone') {
        if (config.adminLockEnabled) {
          const providedKey = String(msg.adminKey || '').trim();
          if (providedKey !== String(config.adminKey || '')) {
            ws.send(JSON.stringify({ type: 'join_error', message: 'Role Admin / Drone butuh Admin Key!' }));
            return;
          }
        }
      } else {
        if (msg.username !== undefined || msg.password !== undefined) {
          const authRes = loginAccount(msg.username, msg.password);
          if (!authRes.ok) {
            ws.send(JSON.stringify({ type: 'join_error', message: authRes.message }));
            return;
          }
          authedAccount = authRes.account;
          msg.name = authedAccount.username;
        }
        const providedCode = String(msg.roomCode || config.roomCode).trim().toUpperCase();
        if (msg.roomCode && providedCode !== config.roomCode.toUpperCase()) {
          ws.send(JSON.stringify({ type: 'join_error', message: 'Room Code salah!' }));
          return;
        }
        if (state.matchState !== 'LOBBY') {
          ws.send(JSON.stringify({ type: 'join_error', message: 'Room terkunci! Match sedang berlangsung.' }));
          return;
        }
        const playerNameKey = String(msg.name || 'PLAYER').slice(0, 16).trim().toLowerCase();
        const prevElim = Array.from(state.matchRoster.values()).find((r) => r.nameKey === playerNameKey && r.eliminated);
        if (prevElim) {
          ws.send(JSON.stringify({ type: 'join_error', message: 'Kamu sudah tereliminasi di match ini!' }));
          return;
        }
        const counts = getSlotCounts();
        if (counts.players >= counts.maxPlayer) {
          ws.send(JSON.stringify({ type: 'join_error', message: `Room penuh (${counts.players}/${counts.maxPlayer})! Siapa cepat dia dapat.` }));
          return;
        }
      }

      clientId = `p_${state.nextEntityId++}`;
      const isDrone = role === 'drone';
      const isSuddenDeath = state.matchState === 'FINAL_BOSS';
      const sp = randomHeroSpawn();
      const player = {
        id: clientId,
        name: isDrone ? 'ADMIN-DRONE' : String(msg.name || role.toUpperCase()).slice(0, 16),
        role,
        x: isDrone ? 0 : sp.x,
        y: isDrone ? 10 : 1.55,
        z: isDrone ? 18 : sp.z,
        yaw: 0,
        pitch: isDrone ? -0.35 : 0,
        hp: 150,
        maxHp: 150,
        lives: isSuddenDeath ? 1 : MAX_LIVES,
        maxLives: MAX_LIVES,
        eliminated: false,
        alive: true,
        respawnAt: 0,
        weaponId: role === 'gift' ? 'blaster-b' : 'blaster-a',
        tier: role === 'gift' ? 2 : 1,
        prevWeaponId: null,
        opUntil: 0,
        score: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        moving: false,
        lastShotAt: 0,
        lastGachaAt: 0
      };
      if (authedAccount) {
        const key = authedAccount.username.toLowerCase();
        player.accountKey = key;
        const allAcc = loadAccounts();
        dungeon.initPlayerDungeonState(player, allAcc[key] || null);
      } else {
        dungeon.initPlayerDungeonState(player, null);
      }
      if (role !== 'drone' && role !== 'admin') {
        player.partyId = dungeon.assignParty(clientId);
      }
      state.players.set(clientId, player);
      recordRosterStats(player);
      pushLog(`${player.name} (${role.toUpperCase()}${player.partyId ? ' • ' + player.partyId : ''}) masuk arena`);
      ws.send(JSON.stringify({ type: 'joined', id: clientId, player, weapons: WEAPONS, dungeon: dungeon.getSnapshot({ includeStatic: true, includeZones: true }), cooldowns: dungeon.getPlayerSkillCooldowns(player) }));
      return;
    }

    if (msg.type === 'dungeon_sync' && clientId) {
      const p = state.players.get(clientId);
      if (p) ws.send(JSON.stringify({ type: 'dungeon_state', player: p, dungeon: dungeon.getSnapshot({ includeStatic: true, includeZones: true }), cooldowns: dungeon.getPlayerSkillCooldowns(p) }));
      return;
    }

    if (msg.type === 'dungeon_move' && clientId) {
      const p = state.players.get(clientId);
      if (!p) return;
      if (msg.mapId === 'spawn_hub' || msg.mapId === 'floor_1') p.mapId = msg.mapId;
      const nx = Number.isFinite(Number(msg.x)) ? Number(msg.x) : p.x;
      const ny = Number.isFinite(Number(msg.y)) ? Number(msg.y) : p.y;
      const nz = Number.isFinite(Number(msg.z)) ? Number(msg.z) : p.z;
      if (p.role === 'drone') {
        p.x = nx; p.y = ny; p.z = nz;
      } else {
        const resCol = resolveCollision(p.mapId || 'spawn_hub', p.x || 0, p.z || 0, nx, nz, 0.55);
        p.x = resCol.x; p.y = ny; p.z = resCol.z;
      }
      if (Number.isFinite(Number(msg.yaw))) p.yaw = Number(msg.yaw);
      if (Number.isFinite(Number(msg.pitch))) p.pitch = Math.max(-1.4, Math.min(1.4, Number(msg.pitch)));
      return;
    }

    if (msg.type === 'dungeon_deposit' && clientId) {
      const p = state.players.get(clientId);
      if (!p) return;
      const res = dungeon.depositAllLoot(p);
      ws.send(JSON.stringify({ type: 'dungeon_tx', action: 'deposit', ...res, player: p, dungeon: dungeon.getSnapshot() }));
      return;
    }

    if (msg.type === 'dungeon_buy' && clientId) {
      const p = state.players.get(clientId);
      if (!p) return;
      const res = dungeon.buyItem(p, msg.itemId, msg.qty || 1);
      ws.send(JSON.stringify({ type: 'dungeon_tx', action: 'buy', ...res, player: p, dungeon: dungeon.getSnapshot() }));
      return;
    }

    if (msg.type === 'dungeon_sell' && clientId) {
      const p = state.players.get(clientId);
      if (!p) return;
      const res = dungeon.sellItem(p, msg.itemId, msg.qty || 1, msg.source || 'stored');
      ws.send(JSON.stringify({ type: 'dungeon_tx', action: 'sell', ...res, player: p, dungeon: dungeon.getSnapshot() }));
      return;
    }

    if (msg.type === 'dungeon_equip' && clientId) {
      const p = state.players.get(clientId);
      if (!p) return;
      const res = dungeon.equipItem(p, msg.itemId);
      ws.send(JSON.stringify({ type: 'dungeon_tx', action: 'equip', ...res, player: p, dungeon: dungeon.getSnapshot() }));
      return;
    }

    if (msg.type === 'dungeon_use' && clientId) {
      const p = state.players.get(clientId);
      if (!p) return;
      const res = dungeon.useConsumable(p, msg.itemId);
      ws.send(JSON.stringify({ type: 'dungeon_tx', action: 'use', ...res, player: p, dungeon: dungeon.getSnapshot() }));
      return;
    }

    if (msg.type === 'dungeon_pickup' && clientId) {
      const p = state.players.get(clientId);
      if (!p) return;
      const res = dungeon.pickupLoot(p, msg.lootId);
      ws.send(JSON.stringify({ type: 'dungeon_tx', action: 'pickup', ...res, player: p, dungeon: dungeon.getSnapshot() }));
      return;
    }

    if (msg.type === 'dungeon_attack_monster' && clientId) {
      const p = state.players.get(clientId);
      if (!p || p.role === 'drone') return;
      const skillKey = ['atk', 's1', 's2', 'ult'].includes(msg.skillKey) ? msg.skillKey : 'atk';
      const cdCheck = dungeon.checkAndConsumeSkillCooldown(p, skillKey);
      if (!cdCheck.ok) {
        ws.send(JSON.stringify({ type: 'dungeon_hit', ok: false, message: `Skill ${skillKey.toUpperCase()} cooldown ${(cdCheck.remainingMs/1000).toFixed(1)}s`, cooldowns: cdCheck.cooldowns }));
        return;
      }
      const skillMult = SKILL_MULTIPLIERS[skillKey] || 1.0;
      const isCrit = Math.random() * 100 < (p.critPct || 5);
      const dmg = Math.round((p.atk || 30) * skillMult * getTriggerAtkMultiplier(p) * (isCrit ? 1.75 : 1));
      let targetId = msg.monsterId;
      if (!targetId) {
        // Auto-target nearest monster within range
        let bestDist = 11;
        for (const m of dungeon.monsters.values()) {
          const d = Math.hypot(m.x - p.x, m.z - p.z);
          if (d < bestDist) { bestDist = d; targetId = m.id; }
        }
      }
      if (!targetId) {
        ws.send(JSON.stringify({ type: 'dungeon_hit', ok: false, message: 'Tidak ada monster dalam jangkauan.' }));
        return;
      }
      const targetMonster = dungeon.monsters.get(targetId);
      if (!targetMonster || p.mapId !== 'floor_1' || Math.hypot(targetMonster.x - p.x, targetMonster.z - p.z) > 11) {
        ws.send(JSON.stringify({ type: 'dungeon_hit', ok: false, message: 'Monster tidak ditemukan atau berada di luar jangkauan.' }));
        return;
      }
      if (skillKey !== 'atk') p.lastSkillAt = Date.now();
      const res = dungeon.damageMonster(p, targetId, dmg);
      if (res.defeated) { p.lastKillAt = Date.now(); savePlayerAccountDungeon(p); }
      ws.send(JSON.stringify({ type: 'dungeon_hit', dmg, isCrit, skillKey, ...res, player: p, dungeon: dungeon.getSnapshot(), cooldowns: cdCheck.cooldowns }));
      return;
    }

    if (msg.type === 'dungeon_portal' && clientId) {
      const p = state.players.get(clientId);
      if (!p) return;
      if (msg.targetMap === 'floor_1') {
        p.mapId = 'floor_1';
        p.x = -32; p.y = 1.7; p.z = -64;
        p.shieldUntil = Math.max(p.shieldUntil || 0, Date.now() + 4000);
      } else {
        p.mapId = 'spawn_hub';
        p.x = -4; p.y = 1.7; p.z = 12;
      }
      ws.send(JSON.stringify({ type: 'dungeon_state', player: p, dungeon: dungeon.getSnapshot() }));
      return;
    }

        if (msg.type === 'dungeon_attack_boss' && clientId) {
      const p = state.players.get(clientId);
      if (!p || p.role === 'drone') return;
      const skillKey = ['atk', 's1', 's2', 'ult'].includes(msg.skillKey) ? msg.skillKey : 'atk';
      const cdCheck = dungeon.checkAndConsumeSkillCooldown(p, skillKey);
      if (!cdCheck.ok) {
        ws.send(JSON.stringify({ type: 'dungeon_boss_hit', ok: false, message: `Skill ${skillKey.toUpperCase()} cooldown ${(cdCheck.remainingMs/1000).toFixed(1)}s`, cooldowns: cdCheck.cooldowns }));
        return;
      }
      const skillMult = SKILL_MULTIPLIERS[skillKey] || 1.0;
      const isCrit = Math.random() * 100 < (p.critPct || 5);
      const dmg = Math.round((p.atk || 30) * skillMult * getTriggerAtkMultiplier(p) * (isCrit ? 1.75 : 1));
      const activeBoss = dungeon.activeBoss;
      if (!activeBoss || p.mapId !== 'floor_1' || Math.hypot(activeBoss.x - p.x, activeBoss.z - p.z) > 12) {
        ws.send(JSON.stringify({ type: 'dungeon_boss_hit', ok: false, message: 'Boss tidak aktif atau berada di luar jangkauan.' }));
        return;
      }
      const res = dungeon.damageBoss(p, dmg);
      if (res.defeated) {
        const party = dungeon.getPartyMembers(res.partyId, state.players);
        for (const member of party) {
          member.coins = (member.coins || 0) + res.coinReward;
          dungeon._addItem(member.dungeonInventory, res.rewardItem, 1);
          dungeon._addItem(member.dungeonInventory, 'boss_core', 1);
          savePlayerAccountDungeon(member);
        }
      }
      ws.send(JSON.stringify({ type: 'dungeon_boss_hit', dmg, isCrit, skillKey, ...res, dungeon: dungeon.getSnapshot(), cooldowns: cdCheck.cooldowns }));
      return;
    }

    if (msg.type === 'input' && clientId) {
      const p = state.players.get(clientId);
      if (!p || !p.alive || p.eliminated) return;
      const now = Date.now();
      if (p.role !== 'drone' && state.nerfs.freezeUntil > now) {
        p.moving = false;
      } else {
        p.x = clampArena(Number(msg.x) || 0);
        p.z = clampArena(Number(msg.z) || 0);
        if (p.role === 'drone' && typeof msg.y === 'number') {
          p.y = Math.max(1.5, Math.min(35, msg.y));
        }
        p.moving = Boolean(msg.moving);
      }
      p.yaw = Number(msg.yaw) || 0;
      p.pitch = Math.max(-1.2, Math.min(1.2, Number(msg.pitch) || 0));
      return;
    }

    if (msg.type === 'shoot' && clientId) {
      const p = state.players.get(clientId);
      if (!p || !p.alive || p.eliminated || p.role === 'drone') return;
      const now = Date.now();
      if (state.nerfs.noAmmoUntil > now) return;
      const w = WEAPONS[p.weaponId] || WEAPONS['blaster-a'];
      if (now - p.lastShotAt < w.fireMs) return;
      p.lastShotAt = now;
      const dir = Array.isArray(msg.dir) ? msg.dir : [0, 0, -1];
      handleShot(p, p.x, 1.45, p.z, Number(dir[0]) || 0, Number(dir[1]) || 0, Number(dir[2]) || -1);
      return;
    }

    if (msg.type === 'gacha' && clientId) {
      const p = state.players.get(clientId);
      if (!p || p.eliminated || p.role === 'drone') return;
      if (p.opUntil && Date.now() < p.opUntil) return;
      const now = Date.now();
      if (now - p.lastGachaAt < 10000) {
        const waitSec = Math.ceil((10000 - (now - p.lastGachaAt)) / 1000);
        ws.send(JSON.stringify({ type: 'gacha_cooldown', waitSec }));
        return;
      }
      p.lastGachaAt = now;
      const w = rollGachaWeapon();
      p.weaponId = w.id;
      p.tier = w.tier;
      pushLog(`${p.name} Gacha: ${w.name} (Tier ${w.tier})`);
      ws.send(JSON.stringify({ type: 'gacha_result', weapon: w }));
      return;
    }

    if (msg.type === 'admin_cmd' && isAdmin) {
      const { action } = msg;
      if (action === 'start_match') {
        if (state.matchState === 'LOBBY' || state.matchState === 'VICTORY' || state.matchState === 'DEFEAT') {
          resetMatch(true);
        } else {
          state.paused = false;
          pushLog('Match dilanjutkan!');
        }
        // Bisa langsung mulai & hidup tanpa TikTok LIVE: otomatis isi 3 Smart NPC bila arena masih kosong
        const humanCount = Array.from(state.players.values()).filter((p) => p.role !== 'drone').length;
        if (humanCount === 0 && npcManager.npcs.size === 0) {
          const starterSquad = [
            { username: 'ZavKnight', nickname: 'ZavKnight', profileId: 'pro' },
            { username: 'ZavTank', nickname: 'ZavTank', profileId: 'tank' },
            { username: 'ZavHealer', nickname: 'ZavHealer', profileId: 'support' }
          ];
          for (const s of starterSquad) {
            const r = npcManager.registerViewer({ ...s, source: 'solo_start', mapId: 'spawn_hub' });
            if (r.ok && r.npc) r.npc.enterDungeonAt = Date.now() + 800;
          }
          state.matchHadCombatant = true;
          pushLog('Mode Solo/Offline aktif: 3 Smart NPC otomatis masuk arena!');
        }
        broadcast(buildSnapshot());
      } else if (action === 'pause_match') {
        state.paused = !state.paused;
        pushLog(state.paused ? 'Match di-PAUSE oleh Admin' : 'Match dilanjutkan!');
      } else if (action === 'reset_match') {
        resetMatch(false);
      } else if (action === 'spawn_boss') {
        spawnFinalBoss(state.matchState === 'FINAL_BOSS');
      } else if (action === 'spawn_wave') {
        if (state.matchState === 'LOBBY') state.matchState = 'PLAYING';
        state.wave += 1;
        state.elapsedSec = Math.max(state.elapsedSec, (state.wave - 1) * WAVE_INTERVAL_SEC);
        const spawned = spawnMonsterBatch(state.wave, 6);
        pushLog(`Wave ${state.wave} dipanggil (+${spawned}, Max ${getWaveMaxMonsters(state.wave)})`);
      } else if (action === 'summon_order') {
        const orders = Array.isArray(msg.orders) ? msg.orders : [];
        let totalExecuted = 0;
        for (const item of orders) {
          const qty = Math.max(1, Math.min(20, Number(item.qty) || 1));
          if (item.category === 'monster') {
            for (let i = 0; i < qty; i++) spawnMonster(item.id);
            totalExecuted += qty;
          } else if (item.category === 'weapon') {
            const w = WEAPONS[item.id];
            if (w) {
              for (const p of state.players.values()) {
                if (p.role === 'drone') continue;
                p.weaponId = w.id;
                p.tier = w.tier;
              }
              for (const h of state.aiHumans) h.weaponId = w.id;
              totalExecuted += 1;
              pushLog(`[ADMIN LACI] Beri senjata ${w.name} ke Squad & Bot!`);
            }
          } else if (item.category === 'skill') {
            for (let i = 0; i < qty; i++) executeAction(item.id, 'ADMIN-LACI', item.name || item.id);
            totalExecuted += qty;
          }
        }
        if (totalExecuted > 0) {
          pushLog(`[LACI SUMMON] ${totalExecuted} order dieksekusi Admin!`);
        }
      } else if (action === 'clear_nerfs') {
        executeAction('clear_nerfs', 'ADMIN');
      } else if (action === 'set_cam') {
        state.activeCam = String(msg.cam || 'cctv1');
      } else if (action === 'set_weather') {
        const allowed = ['cerah', 'berawan', 'kabut', 'hujan'];
        if (allowed.includes(msg.weather)) {
          config.weather = msg.weather;
          saveConfig(config);
          pushLog(`Cuaca diubah ke ${msg.weather.toUpperCase()}`);
        }
      } else if (action === 'set_hud_toggles') {
        config.hudToggles = {
          showLeaderboard: Boolean(msg.showLeaderboard),
          showHistory: Boolean(msg.showHistory),
          showRoomCode: msg.showRoomCode !== undefined ? Boolean(msg.showRoomCode) : Boolean(config.hudToggles?.showRoomCode),
          showGiftLeft: msg.showGiftLeft !== undefined ? Boolean(msg.showGiftLeft) : Boolean(config.hudToggles?.showGiftLeft ?? true),
          showGiftRight: msg.showGiftRight !== undefined ? Boolean(msg.showGiftRight) : Boolean(config.hudToggles?.showGiftRight ?? true)
        };
        saveConfig(config);
      } else if (action === 'set_player_limits') {
        config.limits = {
          maxPlayer: Math.max(1, Math.min(12, Number(msg.maxPlayer || ((Number(msg.maxHero) || 0) + (Number(msg.maxGift) || 0))) || 12)),
          aiHumanCount: Math.max(0, Math.min(15, Number(msg.aiHumanCount) ?? 6))
        };
        saveConfig(config);
        syncAiHumanCount(config.limits.aiHumanCount);
        pushLog(`Slot diubah: Max Player ${config.limits.maxPlayer}, AI ${config.limits.aiHumanCount}`);
      } else if (action === 'set_admin_key') {
        const nextKey = String(msg.adminKey || '').trim().slice(0, 32);
        if (nextKey.length >= 4) {
          config.adminKey = nextKey;
          saveConfig(config);
          pushLog('Admin Key diperbarui');
        }
      } else if (action === 'set_room_code') {
        const nextCode = String(msg.roomCode || '').trim().toUpperCase().slice(0, 12);
        if (nextCode) {
          config.roomCode = nextCode;
          saveConfig(config);
          pushLog(`Room Code diubah ke ${nextCode}`);
        }
      } else if (action === 'set_live_note') {
        config.liveNote = String(msg.liveNote || '').trim().slice(0, 280);
        saveConfig(config);
        pushLog(config.liveNote ? `[CATATAN LIVE] Diperbarui: ${config.liveNote}` : '[CATATAN LIVE] Dihapus.');
      } else if (action === 'kick_ai_npc') {
        const res = npcManager.kickNpc(String(msg.npcId || ''));
        if (!res.ok) pushLog(`[NPC] Gagal kick: ${res.message}`);
      } else if (action === 'spawn_test_npc') {
        npcManager.registerViewer({
          username: msg.username || `Viewer_${Math.floor(Math.random() * 9000) + 1000}`,
          nickname: msg.nickname || '',
          avatar: msg.avatar || '',
          source: 'admin_test',
          profileId: msg.aiType || null
        });
      } else if (action === 'set_running_text') {
        config.runningText = String(msg.runningText || '').slice(0, 220);
        saveConfig(config);
      } else if (action === 'test_milestone') {
        const k = ['like', 'follow', 'share'].includes(msg.kind) ? msg.kind : 'like';
        const ma = config.milestoneActions || DEFAULT_CONFIG.milestoneActions;
        executeMultipleActions(ma[k] || [], 'ADMIN-TEST', `MILESTONE ${k.toUpperCase()}`);
      } else if (action === 'set_milestone_actions') {
        config.milestoneActions = {
          like: Array.isArray(msg.like) ? msg.like.filter(Boolean) : (config.milestoneActions?.like || []),
          follow: Array.isArray(msg.follow) ? msg.follow.filter(Boolean) : (config.milestoneActions?.follow || []),
          share: Array.isArray(msg.share) ? msg.share.filter(Boolean) : (config.milestoneActions?.share || [])
        };
        saveConfig(config);
        pushLog('[MILESTONE] Multi-action Like/Follow/Share diperbarui!');
      } else if (action === 'set_milestones') {
        config.milestones = {
          likeTarget: Math.max(1, Number(msg.likeTarget) || 1000),
          followTarget: Math.max(1, Number(msg.followTarget) || 50),
          shareTarget: Math.max(1, Number(msg.shareTarget) || 30)
        };
        saveConfig(config);
      } else if (action === 'save_gift_rules') {
        config.giftRules = Array.isArray(msg.giftRules) ? msg.giftRules : [];
        saveConfig(config);
      } else if (action === 'reset_gift_rules') {
        config.giftRules = [...DEFAULT_GIFT_RULES];
        saveConfig(config);
        pushLog('38 Gift Rules foto asli diaktifkan kembali!');
      } else if (action === 'test_gift') {
        const rule = (config.giftRules || []).find((r) => r.giftName === msg.giftName);
        if (rule) {
          state.recentGifts.unshift({
            user: 'TEST-ADMIN',
            giftName: rule.giftName,
            repeatCount: 1,
            icon: rule.icon || '/assets/icons/gift-default.svg',
            label: rule.label || rule.action,
            ts: Date.now()
          });
          if (state.recentGifts.length > 10) state.recentGifts.pop();
          applyGiftRule(rule, { user: 'TEST-ADMIN', giftName: rule.giftName });
        }
      } else if (action === 'tiktok_connect') {
        config.tiktokUsername = String(msg.username || '').trim().replace(/^@+/, '');
        saveConfig(config);
        await tiktok.connect(config.tiktokUsername);
      } else if (action === 'tiktok_disconnect') {
        await tiktok.disconnect();
      }
    }
  });

  ws.on('close', () => {
    if (clientId && state.players.has(clientId)) {
      const p = state.players.get(clientId);
      recordRosterStats(p);
      const leaving = state.players.get(clientId);
      if (leaving) savePlayerAccountDungeon(leaving);
      dungeon.removeFromParty(clientId);
      state.players.delete(clientId);
      pushLog(`${p.name} keluar arena`);
    }
  });
});


// === V1.8.1: PERSISTENT GIFT, MILESTONE, EFFECT & CUSTOM TRIGGER API ===
function getTriggerAtkMultiplier(player, now = Date.now()) {
  if (!player || !(player.triggerAtkUntil > now)) return 1;
  return Math.max(1, Math.min(10, Number(player.triggerAtkMultiplier) || 1));
}

function executeTriggerActions(actions, sourceLabel = 'Trigger') {
  const now = Date.now();
  const applied = [];
  const heroes = Array.from(state.players.values()).filter((p) => p && p.role !== 'drone' && p.alive !== false && !p.eliminated);
  let shouldPersistAccounts = false;
  const durationMs = (value, fallback) => Math.max(1, Math.min(600, Number(value) || fallback)) * 1000;

  for (const act of (Array.isArray(actions) ? actions : [])) {
    if (!act || typeof act !== 'object') continue;
    const eff = String(act.effect || '').toLowerCase();
    if (eff === 'heal') {
      const val = Math.max(0, Math.min(100000, Number(act.value) || 40));
      heroes.forEach((p) => { p.hp = Math.min(p.maxHp || 150, (p.hp || 100) + val); });
      applied.push(`heal +${val}`);
    } else if (eff === 'shield') {
      const dur = durationMs(act.durationSec, 10);
      state.shieldUntil = Math.max(state.shieldUntil || 0, now + dur);
      heroes.forEach((p) => { p.shieldUntil = Math.max(p.shieldUntil || 0, now + dur); });
      applied.push(`shield ${Math.round(dur / 1000)}s`);
    } else if (eff === 'damage_boost') {
      const mult = Math.max(1, Math.min(10, Number(act.multiplier) || 1.5));
      const dur = durationMs(act.durationSec, 15);
      heroes.forEach((p) => {
        const active = p.triggerAtkUntil > now;
        const current = active ? Number(p.triggerAtkMultiplier) || 1 : 1;
        p.triggerAtkMultiplier = Math.max(current, mult);
        p.triggerAtkUntil = Math.max(p.triggerAtkUntil || 0, now + dur);
      });
      applied.push(`dmg x${mult} (${Math.round(dur / 1000)}s)`);
    } else if (eff === 'speed_boost' || eff === 'nerf_slow') {
      const fallback = eff === 'speed_boost' ? 1.4 : 0.55;
      const mult = Math.max(0.1, Math.min(3, Number(act.multiplier) || fallback));
      const dur = durationMs(act.durationSec, eff === 'speed_boost' ? 12 : 8);
      heroes.forEach((p) => {
        const active = p.triggerSpeedUntil > now;
        const current = active ? Number(p.triggerSpeedMultiplier) || 1 : 1;
        p.triggerSpeedMultiplier = eff === 'speed_boost'
          ? Math.min(3, current * mult)
          : Math.max(0.1, Math.min(current, mult));
        p.triggerSpeedUntil = Math.max(p.triggerSpeedUntil || 0, now + dur);
        dungeon.recomputePlayerStats(p);
      });
      applied.push(`${eff === 'speed_boost' ? 'speed' : 'slow'} x${mult} (${Math.round(dur / 1000)}s)`);
    } else if (eff === 'buff_op') {
      const dur = durationMs(act.durationSec, 6);
      state.shieldUntil = Math.max(state.shieldUntil || 0, now + dur);
      heroes.forEach((p) => {
        p.opUntil = Math.max(p.opUntil || 0, now + dur);
        p.shieldUntil = Math.max(p.shieldUntil || 0, now + dur);
      });
      applied.push(`op/shield ${Math.round(dur / 1000)}s`);
    } else if (eff === 'add_life') {
      const cnt = Math.max(1, Math.min(MAX_LIVES, Math.round(Number(act.count) || 1)));
      heroes.forEach((p) => { p.lives = Math.min(MAX_LIVES, (p.lives || 3) + cnt); });
      applied.push(`life +${cnt} (max ${MAX_LIVES})`);
    } else if (eff === 'weapon') {
      const bonus = Math.max(0, Math.min(500, Number(act.value) || 15));
      heroes.forEach((p) => { p.atk = Math.min(500, (p.atk || 30) + bonus); });
      applied.push(`weapon +${bonus} ATK`);
    } else if (eff === 'gift_coins') {
      const val = Math.max(0, Math.min(100000, Number(act.value) || 50));
      heroes.forEach((p) => { p.coins = (p.coins || 0) + val; });
      shouldPersistAccounts = true;
      applied.push(`coins +${val}`);
    } else if (eff === 'gift_item' && act.itemId) {
      const cnt = Math.max(1, Math.min(20, Math.round(Number(act.count) || 1)));
      heroes.forEach((p) => { if (dungeon._addItem(p.storedInventory || [], act.itemId, cnt)) shouldPersistAccounts = true; });
      applied.push(`item ${act.itemId} x${cnt}`);
    } else if (eff === 'freeze') {
      const dur = durationMs(act.durationSec, 4);
      state.nerfs.freezeUntil = Math.max(state.nerfs.freezeUntil || 0, now + dur);
      applied.push(`freeze ${Math.round(dur / 1000)}s`);
    } else if (eff === 'summon_monster') {
      const cnt = Math.max(1, Math.min(20, Math.round(Number(act.count) || 1)));
      let spawned = 0;
      for (let i = 0; i < cnt; i++) {
        const result = dungeon.triggerProximityGiftMonster(act.monsterKind || 'skeleton_warrior', state.players, sourceLabel);
        if (result.ok) spawned++;
      }
      applied.push(`summon ${spawned}/${cnt}x ${act.monsterKind || 'skeleton_warrior'}`);
    } else if (eff === 'boss_summon') {
      const result = dungeon.triggerBossEvent(state.players, null, sourceLabel);
      applied.push(result.ok ? 'boss_summon' : `boss_summon failed: ${result.message || 'unavailable'}`);
    }
  }

  if (shouldPersistAccounts) {
    for (const player of heroes) {
      if (player.accountKey) savePlayerAccountDungeon(player);
    }
  }
  pushLog(`[TRIGGER: ${sourceLabel}] ${applied.join(', ') || 'No-op'}`);
  return { ok: true, applied };
}

function requireAdmin(req, res, next) {
  const expected = String(config.adminKey || '');
  if (!expected) return res.status(503).json({ ok: false, message: 'Admin key not configured.' });
  const auth = String(req.headers.authorization || '');
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const provided = String(req.headers['x-admin-key'] || bearer || req.query.adminKey || '').trim();
  if (!provided) return res.status(401).json({ ok: false, message: 'Unauthorized: Admin key required.' });
  try {
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ ok: false, message: 'Forbidden: Invalid admin key.' });
    }
  } catch {
    return res.status(403).json({ ok: false, message: 'Forbidden.' });
  }
  return next();
}

app.get('/api/triggers', requireAdmin, (_req, res) => {
  res.json({ ok: true, ...triggerCfg.getAll() });
});
app.post('/api/triggers/save', requireAdmin, (req, res) => {
  const data = triggerCfg.replaceAll(req.body || {});
  if (state.milestoneTarget) {
    state.milestoneTarget.like = data.milestones.like.target;
    state.milestoneTarget.follow = data.milestones.follow.target;
    state.milestoneTarget.share = data.milestones.share.target;
  }
  res.json({ ok: true, ...data });
});
app.post('/api/triggers/upsert', requireAdmin, (req, res) => {
  const { bucket, entry } = req.body || {};
  res.json(triggerCfg.upsert(bucket || 'gifts', entry));
});
app.post('/api/triggers/delete', requireAdmin, (req, res) => {
  const { bucket, id } = req.body || {};
  res.json(triggerCfg.delete(bucket || 'gifts', id));
});
app.post('/api/triggers/toggle', requireAdmin, (req, res) => {
  const { bucket, id, enabled } = req.body || {};
  res.json(triggerCfg.toggle(bucket || 'gifts', id, enabled));
});
app.post('/api/triggers/reset', requireAdmin, (_req, res) => {
  res.json({ ok: true, ...triggerCfg.resetDefaults() });
});
app.post('/api/triggers/test', requireAdmin, (req, res) => {
  const { actions, label } = req.body || {};
  const result = executeTriggerActions(actions || [], label || 'Admin Test');
  res.json(result);
});


// === V1.8.0.0: AI SPECTATOR / DIRECTOR API ===
app.get('/api/director', requireAdmin, (_req, res) => {
  res.json({ ok: true, ...aiDirector.getSnapshot() });
});
app.post('/api/director/save', requireAdmin, (req, res) => {
  const cfg = aiDirector.updateConfig(req.body || {});
  res.json({ ok: true, config: cfg, activeShot: aiDirector.activeShot });
});
app.post('/api/director/reset', requireAdmin, (_req, res) => {
  const cfg = aiDirector.resetConfig();
  res.json({ ok: true, config: cfg, activeShot: aiDirector.activeShot });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`ZAV LIVE DUNGEON ${APP_VERSION} running on http://localhost:${PORT}`);
  console.log(`Admin Live : http://localhost:${PORT}/admin`);
  console.log(`Admin View : http://localhost:${PORT}/admin-view (no login)`);
  console.log(`Player Web : http://localhost:${PORT}/`);
});
