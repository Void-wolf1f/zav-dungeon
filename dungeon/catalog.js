'use strict';

/**
 * ZAV LIVE DUNGEON — Item, Equipment, Artifact & Boss Catalog (V1.2.0.0)
 * Semua transaksi ekonomi dan efek gameplay divalidasi langsung di server dari katalog ini.
 */

const RARITY = {
  common: { label: 'Common', color: '#cbd5e1', mult: 1.0 },
  uncommon: { label: 'Uncommon', color: '#4ade80', mult: 1.35 },
  rare: { label: 'Rare', color: '#38bdf8', mult: 1.8 },
  epic: { label: 'Epic', color: '#c084fc', mult: 2.5 },
  legendary: { label: 'Legendary', color: '#facc15', mult: 3.6 }
};

const ITEMS = {
  // === LOOT (diperoleh dari eksplorasi / monster, bisa dijual atau disimpan di Tefern) ===
  bone_shard: {
    id: 'bone_shard',
    name: 'Bone Shard',
    type: 'loot',
    rarity: 'common',
    buyPrice: 0,
    sellPrice: 20,
    desc: 'Pecahan tulang skeleton dari lorong dungeon.'
  },
  rusted_coin_pouch: {
    id: 'rusted_coin_pouch',
    name: 'Rusted Coin Pouch',
    type: 'loot',
    rarity: 'common',
    buyPrice: 0,
    sellPrice: 35,
    desc: 'Kantong koin kuno milik penjaga vault.'
  },
  shadow_essence: {
    id: 'shadow_essence',
    name: 'Shadow Essence',
    type: 'loot',
    rarity: 'uncommon',
    buyPrice: 0,
    sellPrice: 75,
    desc: 'Sari energi gelap dari monster elite.'
  },
  sunken_relic: {
    id: 'sunken_relic',
    name: 'Sunken Relic',
    type: 'loot',
    rarity: 'rare',
    buyPrice: 0,
    sellPrice: 180,
    desc: 'Relik langka dari peti tersembunyi Sunken Vault.'
  },
  boss_core: {
    id: 'boss_core',
    name: 'Boss Core Fragment',
    type: 'loot',
    rarity: 'legendary',
    buyPrice: 0,
    sellPrice: 550,
    desc: 'Inti kekuatan Boss Arena. Sangat berharga di Tefern Shop.'
  },

  // === CONSUMABLES (bisa dibeli di Tefern & dipakai saat eksplorasi) ===
  healing_potion: {
    id: 'healing_potion',
    name: 'Healing Potion',
    type: 'consumable',
    category: 'healing',
    rarity: 'common',
    buyPrice: 45,
    sellPrice: 20,
    effects: { heal: 80 },
    desc: 'Memulihkan +80 HP secara instan.'
  },
  greater_elixir: {
    id: 'greater_elixir',
    name: 'Greater Elixir',
    type: 'consumable',
    category: 'healing',
    rarity: 'rare',
    buyPrice: 130,
    sellPrice: 60,
    effects: { heal: 220, shieldMs: 5000 },
    desc: 'Pulihkan +220 HP dan beri Shield 5 detik.'
  },
  swift_tonic: {
    id: 'swift_tonic',
    name: 'Swift Tonic',
    type: 'consumable',
    category: 'movement',
    rarity: 'uncommon',
    buyPrice: 75,
    sellPrice: 30,
    effects: { speedBuffPct: 30, durationMs: 25000 },
    desc: 'Kecepatan gerak +30% selama 25 detik.'
  },
  smoke_vial: {
    id: 'smoke_vial',
    name: 'Escape Smoke Vial',
    type: 'consumable',
    category: 'survival',
    rarity: 'rare',
    buyPrice: 110,
    sellPrice: 50,
    effects: { escapeToTefern: true },
    desc: 'Teleport darurat kembali ke Safe Zone Tefern beserta loot!'
  },

  // === EQUIPMENT (slot: weapon | armor) ===
  iron_blade: {
    id: 'iron_blade',
    name: 'Iron Adventurer Blade',
    type: 'equipment',
    slot: 'weapon',
    category: 'attack',
    rarity: 'common',
    buyPrice: 120,
    sellPrice: 55,
    stats: { atkBonus: 18 },
    desc: 'Senjata standar penjelajah: +18 ATK.'
  },
  knight_greatsword: {
    id: 'knight_greatsword',
    name: 'Knight Greatsword',
    type: 'equipment',
    slot: 'weapon',
    category: 'attack',
    rarity: 'rare',
    buyPrice: 340,
    sellPrice: 160,
    stats: { atkBonus: 48, critPct: 10 },
    desc: 'Pedang berat ksatria: +48 ATK, +10% Crit.'
  },
  leather_vest: {
    id: 'leather_vest',
    name: 'Reinforced Leather Vest',
    type: 'equipment',
    slot: 'armor',
    category: 'defense',
    rarity: 'common',
    buyPrice: 110,
    sellPrice: 50,
    stats: { maxHpBonus: 50, defPct: 8 },
    desc: 'Pelindung ringan: +50 Max HP, -8% damage masuk.'
  },
  vault_plate: {
    id: 'vault_plate',
    name: 'Vault Guardian Plate',
    type: 'equipment',
    slot: 'armor',
    category: 'defense',
    rarity: 'epic',
    buyPrice: 480,
    sellPrice: 220,
    stats: { maxHpBonus: 140, defPct: 20 },
    desc: 'Armor kuno penjaga vault: +140 Max HP, -20% damage masuk.'
  },

  // === ARTIFACTS (slot: artifact — efek gameplay nyata across 7 kategori) ===
  amulet_of_vigor: {
    id: 'amulet_of_vigor',
    name: 'Amulet of Vigor',
    type: 'artifact',
    slot: 'artifact',
    category: 'healing',
    rarity: 'rare',
    buyPrice: 260,
    sellPrice: 125,
    stats: { regenPerSec: 4, maxHpBonus: 40 },
    desc: 'Regenerasi +4 HP/detik dan +40 Max HP.'
  },
  aegis_sigil: {
    id: 'aegis_sigil',
    name: 'Aegis Sigil',
    type: 'artifact',
    slot: 'artifact',
    category: 'defense',
    rarity: 'rare',
    buyPrice: 290,
    sellPrice: 140,
    stats: { defPct: 16 },
    desc: 'Mengurangi seluruh damage yang diterima sebesar 16%.'
  },
  crimson_fang: {
    id: 'crimson_fang',
    name: 'Crimson Fang',
    type: 'artifact',
    slot: 'artifact',
    category: 'attack',
    rarity: 'epic',
    buyPrice: 420,
    sellPrice: 200,
    stats: { atkPct: 25, critPct: 12 },
    desc: 'Meningkatkan total ATK +25% dan Crit +12%.'
  },
  windrunner_boots: {
    id: 'windrunner_boots',
    name: 'Windrunner Charm',
    type: 'artifact',
    slot: 'artifact',
    category: 'movement',
    rarity: 'uncommon',
    buyPrice: 210,
    sellPrice: 95,
    stats: { speedPct: 20 },
    desc: 'Meningkatkan kecepatan gerak eksplorasi +20%.'
  },
  lantern_of_greed: {
    id: 'lantern_of_greed',
    name: 'Lantern of Discovery',
    type: 'artifact',
    slot: 'artifact',
    category: 'exploration',
    rarity: 'rare',
    buyPrice: 280,
    sellPrice: 130,
    stats: { lootBonusPct: 40, coinBonusPct: 35 },
    desc: 'Peluang drop loot langka +40% dan koin +35%.'
  },
  phoenix_ember: {
    id: 'phoenix_ember',
    name: 'Phoenix Ember',
    type: 'artifact',
    slot: 'artifact',
    category: 'survival',
    rarity: 'legendary',
    buyPrice: 750,
    sellPrice: 360,
    stats: { reviveOnce: true, maxHpBonus: 60 },
    desc: 'Mencegah 1x kematian per sesi dengan bangkit di 50% HP!'
  },
  sunken_crown: {
    id: 'sunken_crown',
    name: 'Crown of the Sunken',
    type: 'artifact',
    slot: 'artifact',
    category: 'special',
    rarity: 'legendary',
    buyPrice: 900,
    sellPrice: 440,
    stats: { atkPct: 30, defPct: 12, speedPct: 12, lifeStealPct: 10 },
    desc: 'Special Ability: +30% ATK, +12% DEF/Speed, dan Lifesteal 10%!'
  }
};

// Daftar Boss Unik (Maksimal 3 Boss Event per sesi!)
const BOSS_ARCHETYPES = [
  {
    id: 'boss_stone_warden',
    name: 'Stone Warden',
    title: 'Boss #1 — Penjaga Gerbang',
    modelKind: 'void-golem',
    maxHp: 3500,
    atk: 38,
    speed: 4.4,
    aoeRadius: 8.5,
    aoeCooldownMs: 6500,
    aoeTelegraphMs: 1400,
    phases: [
      { threshold: 1.0, name: 'Phase 1: Shield Stance', speedMult: 1.0, atkMult: 1.0, special: 'ground_slam' },
      { threshold: 0.55, name: 'Phase 2: Cracked Fury', speedMult: 1.25, atkMult: 1.35, special: 'shockwave_ring' }
    ],
    guaranteedDrop: 'aegis_sigil',
    coinReward: 320
  },
  {
    id: 'boss_crypt_sovereign',
    name: 'Crypt Sovereign',
    title: 'Boss #2 — Raja Tengkorak',
    modelKind: 'demon',
    maxHp: 5200,
    atk: 52,
    speed: 5.5,
    aoeRadius: 10.0,
    aoeCooldownMs: 5500,
    aoeTelegraphMs: 1200,
    phases: [
      { threshold: 1.0, name: 'Phase 1: Bone Volley', speedMult: 1.0, atkMult: 1.0, special: 'bone_storm' },
      { threshold: 0.6, name: 'Phase 2: Raise Dead', speedMult: 1.2, atkMult: 1.3, special: 'summon_minions' },
      { threshold: 0.25, name: 'Phase 3: Dread Nova', speedMult: 1.4, atkMult: 1.6, special: 'dread_nova' }
    ],
    guaranteedDrop: 'crimson_fang',
    coinReward: 500
  },
  {
    id: 'boss_sunken_overlord',
    name: 'Sunken Overlord',
    title: 'Boss #3 — Penguasa Vault',
    modelKind: 'dragon-boss',
    maxHp: 7800,
    atk: 68,
    speed: 6.2,
    aoeRadius: 12.0,
    aoeCooldownMs: 4800,
    aoeTelegraphMs: 1100,
    phases: [
      { threshold: 1.0, name: 'Phase 1: Abyssal Breath', speedMult: 1.0, atkMult: 1.0, special: 'flame_cone' },
      { threshold: 0.65, name: 'Phase 2: Vault Quake', speedMult: 1.25, atkMult: 1.35, special: 'summon_minions' },
      { threshold: 0.3, name: 'Phase 3: Final Eclipse', speedMult: 1.5, atkMult: 1.75, special: 'eclipse_burst' }
    ],
    guaranteedDrop: 'sunken_crown',
    coinReward: 850
  }
];

function getShopItems() {
  return Object.values(ITEMS).filter((it) => it.buyPrice > 0);
}

function getItemById(id) {
  return ITEMS[id] || null;
}

module.exports = {
  RARITY,
  ITEMS,
  BOSS_ARCHETYPES,
  getShopItems,
  getItemById
};
