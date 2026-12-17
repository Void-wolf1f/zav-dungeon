'use strict';

/**
 * ZAV LIVE DUNGEON — Core Gameplay Expansion Engine (V1.2.0.0)
 * Menangani:
 *  - Multiplayer Party System: 12 Pemain Max (4 Party x 3 Pemain)
 *  - Monster & Loot Respawn per Zona: 250 detik setelah pemain terakhir keluar dari zona
 *  - Variasi Sesi (15-20 menit): Elite random, secret loot, variasi distribusi
 *  - TikTok Gift Proximity Spawn: radius <= 5m dari pemain acak di dungeon (bukan safe zone)
 *  - Boss Event System: MAKSIMAL 3 Boss per sesi + teleportasi 1 party (3 pemain) ke Boss Arena
 *  - Pemisahan Inventory: storedInventory (aman di Tefern) vs dungeonInventory (hilang saat mati!)
 *  - Tefern Shop & Artifact Economy dengan validasi server penuh
 */

const { ITEMS, BOSS_ARCHETYPES, getItemById, getShopItems } = require('./catalog');
const {
  FLOOR_1_ZONES,
  BOSS_ARENA,
  getZoneAt,
  isInsideSafeZone,
  isInsideTefernShop,
  randomPointInZone,
  findValidSpawnAround,
  resolveCollision,
  CORRIDOR_STATS
} = require('./mapData');

const MAX_PLAYERS = 12;
const MAX_PARTIES = 4;
const MAX_PARTY_SIZE = 3;
const ZONE_RESPAWN_MS = 250 * 1000; // 250 detik setelah pemain keluar dari area terkait
const MAX_BOSSES_PER_SESSION = 3;
const MAX_ACTIVE_MONSTERS = 45;

const DUNGEON_MONSTER_KINDS = ['skeleton_minion', 'skeleton_warrior', 'skeleton_rogue', 'skeleton_mage', 'goblin_scout', 'slime'];

class DungeonEngine {
  constructor(opts = {}) {
    this.onLog = typeof opts.onLog === 'function' ? opts.onLog : () => {};
    this.onSaveAccount = typeof opts.onSaveAccount === 'function' ? opts.onSaveAccount : () => {};
    this.onBroadcast = typeof opts.onBroadcast === 'function' ? opts.onBroadcast : () => {};

    this.nextMonsterId = 1;
    this.nextLootId = 1;

    this.resetSession();
  }

  resetSession() {
    this.sessionSeed = Math.floor(Math.random() * 900000) + 100000;
    this.sessionStartedAt = Date.now();
    this.bossesSpawned = 0;
    this.bossesDefeated = 0;
    this.activeBoss = null; // { id, archetype, hp, maxHp, x, z, phaseIdx, nextAoeAt, telegraphUntil, partyId, ... }
    this.bossHistory = [];

    this.parties = [1, 2, 3, 4].map((num) => ({ id: `party_${num}`, name: `Party ${num}`, memberIds: [] }));
    this.monsters = new Map();
    this.playerCooldowns = new Map(); // accountKey -> { atk, s1, s2, ult } (end timestamps)
    this.skillCooldownMs = { atk: 450, s1: 3500, s2: 6000, ult: 12000 }; // id -> monster
    this.lootDrops = new Map(); // id -> drop

    // Status timer 250 detik PER ZONA
    this.zones = new Map();
    for (const z of FLOOR_1_ZONES) {
      if (z.kind === 'boss_arena' || (z.monsterCap === 0 && z.lootCap === 0)) continue;
      this.zones.set(z.id, {
        id: z.id,
        label: z.label,
        def: z,
        playersPresent: 0,
        emptySince: null,
        respawnAt: null,
        initialized: false,
        eliteRolled: (this.sessionSeed + z.x * 7 + z.z * 13) % 5 === 0
      });
    }

    // Populasi awal dungeon dengan variasi sesuai sessionSeed
    for (const zoneState of this.zones.values()) {
      this._populateZone(zoneState);
    }
    this.onLog(`[DUNGEON] Sesi baru dimulai (seed #${this.sessionSeed}). ${this.monsters.size} monster & ${this.lootDrops.size} loot aktif.`);
  }

  // ================== PARTY SYSTEM (4 x 3 = 12) ==================
  assignParty(playerId) {
    // Cek jika sudah ada di party
    const existing = this.parties.find((pt) => pt.memberIds.includes(playerId));
    if (existing) return existing.id;

    // Pilih party dengan anggota paling sedikit (< 3)
    const sorted = [...this.parties].filter((pt) => pt.memberIds.length < MAX_PARTY_SIZE)
      .sort((a, b) => a.memberIds.length - b.memberIds.length);
    if (sorted.length === 0) return null;
    sorted[0].memberIds.push(playerId);
    return sorted[0].id;
  }

  removeFromParty(playerId) {
    for (const pt of this.parties) {
      const idx = pt.memberIds.indexOf(playerId);
      if (idx !== -1) pt.memberIds.splice(idx, 1);
    }
  }

  getPartyMembers(partyId, playersMap) {
    const pt = this.parties.find((p) => p.id === partyId);
    if (!pt) return [];
    return pt.memberIds.map((id) => playersMap.get(id)).filter(Boolean);
  }

  // ================== ACCOUNT / INVENTORY / STATS ==================
  initPlayerDungeonState(player, accountData = null) {
    const saved = accountData?.dungeon || {};
    player.coins = Math.max(0, Math.floor(Number(saved.coins ?? 120)));
    player.storedInventory = Array.isArray(saved.storedInventory) ? saved.storedInventory.map((i) => ({ ...i })) : [];
    player.dungeonInventory = []; // Selalu kosong di awal masuk; hanya aman setelah disimpan di Tefern
    player.equipped = {
      weapon: saved.equipped?.weapon || null,
      armor: saved.equipped?.armor || null,
      artifact: saved.equipped?.artifact || null
    };
    player.mapId = 'spawn_hub';
    player.x = -4;
    player.y = 1.7;
    player.z = 12;
    player.reviveAvailable = false;
    player.speedBuffUntil = 0;
    player.speedBuffPct = 0;
    player.shieldUntil = 0;
    this.recomputePlayerStats(player);
    player.hp = player.maxHp;
    return player;
  }

  serializePlayerAccountDungeon(player) {
    return {
      coins: Math.max(0, Math.floor(player.coins || 0)),
      storedInventory: (player.storedInventory || []).map((i) => ({ itemId: i.itemId, qty: i.qty })),
      equipped: { ...(player.equipped || { weapon: null, armor: null, artifact: null }) }
    };
  }

  recomputePlayerStats(player) {
    let baseAtk = 30;
    let baseMaxHp = 150;
    let atkPct = 0;
    let defPct = 0;
    let speedPct = 0;
    let critPct = 5;
    let regenPerSec = 0;
    let lootBonusPct = 0;
    let coinBonusPct = 0;
    let lifeStealPct = 0;
    let reviveOnce = false;

    const eq = player.equipped || {};
    for (const slot of ['weapon', 'armor', 'artifact']) {
      const id = eq[slot];
      if (!id) continue;
      const item = getItemById(id);
      if (!item || !item.stats) continue;
      baseAtk += item.stats.atkBonus || 0;
      baseMaxHp += item.stats.maxHpBonus || 0;
      atkPct += item.stats.atkPct || 0;
      defPct += item.stats.defPct || 0;
      speedPct += item.stats.speedPct || 0;
      critPct += item.stats.critPct || 0;
      regenPerSec += item.stats.regenPerSec || 0;
      lootBonusPct += item.stats.lootBonusPct || 0;
      coinBonusPct += item.stats.coinBonusPct || 0;
      lifeStealPct += item.stats.lifeStealPct || 0;
      if (item.stats.reviveOnce) reviveOnce = true;
    }

    const now = Date.now();
    if (player.speedBuffUntil && now < player.speedBuffUntil) {
      speedPct += player.speedBuffPct || 0;
    }
    if (player.triggerSpeedUntil && now < player.triggerSpeedUntil) {
      const triggerMult = Math.max(0.1, Math.min(3, Number(player.triggerSpeedMultiplier) || 1));
      speedPct = ((1 + speedPct / 100) * triggerMult - 1) * 100;
    }

    player.atk = Math.round(baseAtk * (1 + atkPct / 100));
    player.maxHp = Math.round(baseMaxHp);
    if (player.hp > player.maxHp) player.hp = player.maxHp;
    player.defPct = Math.min(65, defPct);
    player.speedMult = 1 + speedPct / 100;
    player.critPct = Math.min(75, critPct);
    player.regenPerSec = regenPerSec;
    player.lootBonusPct = lootBonusPct;
    player.coinBonusPct = coinBonusPct;
    player.lifeStealPct = lifeStealPct;
    if (reviveOnce && !player._reviveUsed) player.reviveAvailable = true;
  }

  _addItem(list, itemId, qty = 1) {
    const cleanQty = Math.floor(Number(qty));
    if (cleanQty <= 0 || !getItemById(itemId)) return false;
    const found = list.find((e) => e.itemId === itemId);
    if (found) found.qty += cleanQty;
    else list.push({ itemId, qty: cleanQty });
    return true;
  }

  _removeItem(list, itemId, qty = 1) {
    const cleanQty = Math.floor(Number(qty));
    if (cleanQty <= 0) return false;
    const idx = list.findIndex((e) => e.itemId === itemId);
    if (idx === -1 || list[idx].qty < cleanQty) return false;
    list[idx].qty -= cleanQty;
    if (list[idx].qty <= 0) list.splice(idx, 1);
    return true;
  }

  // ================== LOOT RISK & DEATH PENALTY ==================
  handlePlayerDeath(player) {
    // Cek artefak survival Phoenix Ember (1x per sesi)
    if (player.reviveAvailable && !player._reviveUsed) {
      player._reviveUsed = true;
      player.reviveAvailable = false;
      player.hp = Math.round(player.maxHp * 0.5);
      player.shieldUntil = Date.now() + 3000;
      this.onLog(`[SURVIVAL] ${player.name} diselamatkan oleh Phoenix Ember!`);
      return { revived: true, lostCount: 0 };
    }

    const lostCount = (player.dungeonInventory || []).reduce((sum, i) => sum + i.qty, 0);
    // DEATH PENALTY: Hapus SELURUH dungeonInventory, PERTAHANKAN storedInventory!
    player.dungeonInventory = [];
    player.mapId = 'spawn_hub';
    player.x = -4;
    player.y = 1.7;
    player.z = 12;
    player.hp = player.maxHp;
    this.onLog(`[DEATH] ${player.name} gugur! ${lostCount} item Dungeon Inventory hilang. Stored Inventory tetap aman.`);
    return { revived: false, lostCount };
  }

  // ================== TEFERN SHOP & BANKING ==================
  depositAllLoot(player) {
    if (!isInsideTefernShop(player.mapId, player.x, player.z) && !isInsideSafeZone(player.mapId, player.x, player.z)) {
      return { ok: false, message: 'Harus berada di Safe Zone Tefern untuk menyimpan loot!' };
    }
    const items = [...(player.dungeonInventory || [])];
    if (items.length === 0) return { ok: false, message: 'Dungeon Inventory kosong.' };
    for (const it of items) {
      this._addItem(player.storedInventory, it.itemId, it.qty);
    }
    player.dungeonInventory = [];
    this.onSaveAccount(player);
    return { ok: true, deposited: items.reduce((s, i) => s + i.qty, 0) };
  }

  buyItem(player, itemId, qty = 1) {
    if (!isInsideSafeZone(player.mapId, player.x, player.z)) {
      return { ok: false, message: 'Tefern Shop hanya bisa diakses di Safe Zone Tefern!' };
    }
    const item = getItemById(itemId);
    const cleanQty = Math.floor(Number(qty));
    if (!item || item.buyPrice <= 0 || cleanQty <= 0 || cleanQty > 99) {
      return { ok: false, message: 'Item atau jumlah tidak valid!' };
    }
    const totalCost = item.buyPrice * cleanQty;
    if ((player.coins || 0) < totalCost) {
      return { ok: false, message: `Koin tidak cukup! Butuh ${totalCost} koin.` };
    }
    player.coins -= totalCost;
    this._addItem(player.storedInventory, itemId, cleanQty);
    this.onSaveAccount(player);
    return { ok: true, itemId, qty: cleanQty, totalCost, coins: player.coins };
  }

  sellItem(player, itemId, qty = 1, source = 'stored') {
    if (!isInsideSafeZone(player.mapId, player.x, player.z)) {
      return { ok: false, message: 'Penjualan hanya bisa dilakukan di Tefern Shop!' };
    }
    const item = getItemById(itemId);
    const cleanQty = Math.floor(Number(qty));
    if (!item || item.sellPrice <= 0 || cleanQty <= 0) {
      return { ok: false, message: 'Item tidak dapat dijual.' };
    }
    const targetList = source === 'dungeon' ? player.dungeonInventory : player.storedInventory;
    if (!this._removeItem(targetList, itemId, cleanQty)) {
      return { ok: false, message: 'Jumlah item tidak mencukupi!' };
    }
    const gain = item.sellPrice * cleanQty;
    player.coins = (player.coins || 0) + gain;
    this.onSaveAccount(player);
    return { ok: true, itemId, qty: cleanQty, gain, coins: player.coins };
  }

  equipItem(player, itemId) {
    const item = getItemById(itemId);
    if (!item || !item.slot) {
      return { ok: false, message: 'Item ini tidak bisa dipasang!' };
    }
    const ownedInStored = player.storedInventory.some((i) => i.itemId === itemId && i.qty > 0);
    if (!ownedInStored) {
      return { ok: false, message: 'Item harus berada di Stored Inventory (simpan dulu di Tefern)!' };
    }
    player.equipped[item.slot] = itemId;
    this.recomputePlayerStats(player);
    this.onSaveAccount(player);
    return { ok: true, slot: item.slot, itemId, stats: { atk: player.atk, maxHp: player.maxHp, defPct: player.defPct } };
  }

  useConsumable(player, itemId) {
    const item = getItemById(itemId);
    if (!item || item.type !== 'consumable') {
      return { ok: false, message: 'Item bukan consumable!' };
    }
    // Cek dungeonInventory dulu, baru storedInventory
    const removed = this._removeItem(player.dungeonInventory, itemId, 1) || this._removeItem(player.storedInventory, itemId, 1);
    if (!removed) return { ok: false, message: 'Item tidak tersedia di inventory!' };

    const eff = item.effects || {};
    if (eff.heal) {
      player.hp = Math.min(player.maxHp, player.hp + eff.heal);
    }
    if (eff.shieldMs) {
      player.shieldUntil = Math.max(player.shieldUntil || 0, Date.now()) + eff.shieldMs;
    }
    if (eff.speedBuffPct && eff.durationMs) {
      player.speedBuffPct = eff.speedBuffPct;
      player.speedBuffUntil = Date.now() + eff.durationMs;
      this.recomputePlayerStats(player);
    }
    if (eff.escapeToTefern) {
      player.mapId = 'spawn_hub';
      player.x = -4;
      player.y = 1.7;
      player.z = 12;
      this.depositAllLoot(player);
    }
    this.onSaveAccount(player);
    return { ok: true, itemId, hp: player.hp, mapId: player.mapId };
  }

  // ================== ZONE RESPAWN (250s AFTER EXIT) ==================
  _populateZone(zoneState) {
    const def = zoneState.def;
    const existingMonsters = Array.from(this.monsters.values()).filter((m) => m.zoneId === def.id);
    const toSpawnM = Math.max(0, def.monsterCap - existingMonsters.length);
    for (let i = 0; i < toSpawnM; i++) {
      const pt = randomPointInZone(def, 2.8);
      const isElite = zoneState.eliteRolled && i === 0;
      const kind = DUNGEON_MONSTER_KINDS[Math.floor(Math.random() * DUNGEON_MONSTER_KINDS.length)];
      this.spawnDungeonMonster(def.id, kind, pt.x, pt.z, { elite: isElite });
    }

    const existingLoot = Array.from(this.lootDrops.values()).filter((l) => l.zoneId === def.id);
    const toSpawnL = Math.max(0, def.lootCap - existingLoot.length);
    for (let i = 0; i < toSpawnL; i++) {
      const pt = randomPointInZone(def, 2.6);
      const roll = Math.random();
      let itemId = 'bone_shard';
      if (def.kind === 'vault' || def.kind === 'secret') {
        itemId = roll > 0.55 ? 'sunken_relic' : 'shadow_essence';
      } else if (roll > 0.85) itemId = 'sunken_relic';
      else if (roll > 0.55) itemId = 'shadow_essence';
      else if (roll > 0.28) itemId = 'rusted_coin_pouch';
      this._spawnLoot(def.id, itemId, pt.x, pt.z);
    }

    zoneState.initialized = true;
    zoneState.respawnAt = null;
  }

  spawnDungeonMonster(zoneId, kind, x, z, opts = {}) {
    // Hard safe-spawn radius around Lantai 1 entrance (-32, -64) so players never die on spawn
    if (opts.source !== 'boss_minion' && Math.hypot((Number(x) || 0) - (-32), (Number(z) || 0) - (-64)) < 22) {
      return null;
    }
    if (this.monsters.size >= MAX_ACTIVE_MONSTERS && opts.source !== 'boss_minion') {
      return null;
    }
    const id = `dm_${this.nextMonsterId++}`;
    const isElite = Boolean(opts.elite);
    const maxHp = isElite ? 520 : (kind === 'skeleton_warrior' ? 210 : 140);
    const mon = {
      id,
      zoneId,
      kind,
      name: isElite ? `Elite ${kind.replace('_', ' ')}` : kind.replace('_', ' '),
      elite: isElite,
      source: opts.source || 'zone',
      x,
      z,
      hp: maxHp,
      maxHp,
      atk: isElite ? 30 : 14,
      speed: isElite ? 5.2 : 4.1,
      lastAtkAt: 0
    };
    this.monsters.set(id, mon);
    return mon;
  }

  _spawnLoot(zoneId, itemId, x, z) {
    const id = `loot_${this.nextLootId++}`;
    const drop = { id, zoneId, itemId, qty: 1, x, z, createdAt: Date.now() };
    this.lootDrops.set(id, drop);
    return drop;
  }

  pickupLoot(player, lootId) {
    const drop = this.lootDrops.get(lootId);
    if (!drop) return { ok: false, message: 'Loot sudah diambil.' };
    if (!player || player.alive === false || player.eliminated || player.mapId !== 'floor_1') {
      return { ok: false, message: 'Kamu harus hidup dan berada di dungeon untuk mengambil loot.' };
    }
    if (Math.hypot(player.x - drop.x, player.z - drop.z) > 4.5) {
      return { ok: false, message: 'Terlalu jauh dari loot!' };
    }
    this.lootDrops.delete(lootId);
    this._addItem(player.dungeonInventory, drop.itemId, drop.qty);
    return { ok: true, itemId: drop.itemId, qty: drop.qty };
  }

  damageMonster(player, monsterId, rawDmg) {
    const mon = this.monsters.get(monsterId);
    if (!mon) return { ok: false, message: 'Monster tidak ditemukan.' };
    const dmg = Math.max(1, Math.round(rawDmg));
    mon.hp = Math.max(0, mon.hp - dmg);

    if (player && player.lifeStealPct > 0) {
      player.hp = Math.min(player.maxHp, player.hp + Math.round(dmg * (player.lifeStealPct / 100)));
    }

    if (mon.hp <= 0) {
      this.monsters.delete(monsterId);
      const coinGain = Math.round((mon.elite ? 55 : 22) * (1 + ((player && player.coinBonusPct) || 0) / 100));
      if (player) {
        player.coins = (player.coins || 0) + coinGain;
        player.kills = (player.kills || 0) + 1;
      }
      const dropItem = mon.elite ? 'shadow_essence' : (Math.random() < 0.35 + ((player && player.lootBonusPct) || 0) / 200 ? 'rusted_coin_pouch' : 'bone_shard');
      const drop = this._spawnLoot(mon.zoneId, dropItem, mon.x, mon.z);
      this.onLog(`[KILL] ${player ? player.name : 'Player'} mengalahkan ${mon.name} (+${coinGain} koin, drop ${dropItem}).`);
      return { ok: true, defeated: true, monsterId, monsterName: mon.name, coinGain, drop };
    }
    return { ok: true, defeated: false, monsterId, monsterName: mon.name, hp: mon.hp, maxHp: mon.maxHp };
  }

    // ================== TIKTOK GIFT PROXIMITY SPAWN (<= 5m) ==================
  triggerProximityGiftMonster(kind, playersMap, sender = 'Viewer') {
    const candidates = Array.from(playersMap.values()).filter(
      (p) => p && p.role !== 'drone' && p.role !== 'admin' && p.alive !== false && p.mapId === 'floor_1' && !isInsideSafeZone(p.mapId, p.x, p.z)
    );
    if (candidates.length === 0) {
      return { ok: false, reason: 'Tidak ada pemain aktif di dalam dungeon (safe zone diabaikan).' };
    }
    const target = candidates[Math.floor(Math.random() * candidates.length)];
    const spot = findValidSpawnAround(target.mapId, target.x, target.z, 2.0, 5.0);
    if (!spot) {
      return { ok: false, reason: 'Tidak ditemukan posisi spawn valid dalam radius 5m.' };
    }
    const zInfo = getZoneAt(target.mapId, spot.x, spot.z);
    const mon = this.spawnDungeonMonster(zInfo ? zInfo.id : 'proximity', kind || 'skeleton_warrior', spot.x, spot.z, { source: 'gift_proximity' });
    if (!mon) return { ok: false, reason: 'Batas monster aktif tercapai atau posisi spawn tidak valid.' };
    this.onLog(`[GIFT 5m] ${sender} memunculkan ${mon.name} berjarak ${spot.dist}m dari ${target.name}!`);
    return { ok: true, monster: mon, targetPlayer: target.name, distance: spot.dist };
  }

  // ================== BOSS EVENT SYSTEM (MAX 3 PER SESSION) ==================
  triggerBossEvent(playersMap, preferredPartyId = null, sender = 'GIFT') {
    if (this.bossesSpawned >= MAX_BOSSES_PER_SESSION) {
      return { ok: false, message: `Batas maksimal ${MAX_BOSSES_PER_SESSION} Boss per sesi sudah tercapai!` };
    }
    if (this.activeBoss) {
      return { ok: false, message: `Boss ${this.activeBoss.name} sedang bertarung di Boss Arena!` };
    }

    // Pilih party target (party yg punya anggota aktif)
    const activeParties = this.parties.filter((pt) => this.getPartyMembers(pt.id, playersMap).length > 0);
    if (activeParties.length === 0) {
      return { ok: false, message: 'Tidak ada party aktif untuk dipindahkan ke Boss Arena.' };
    }
    const party = (preferredPartyId && activeParties.find((p) => p.id === preferredPartyId))
      || activeParties[Math.floor(Math.random() * activeParties.length)];
    const members = this.getPartyMembers(party.id, playersMap);

    // Teleport seluruh anggota party (maks 3) ke Boss Arena
    members.forEach((m, idx) => {
      const sp = BOSS_ARENA.partySpawns[idx % BOSS_ARENA.partySpawns.length];
      m.mapId = 'floor_1';
      m.x = sp.x;
      m.y = sp.y;
      m.z = sp.z;
    });

    const archetype = BOSS_ARCHETYPES[this.bossesSpawned % BOSS_ARCHETYPES.length];
    this.bossesSpawned += 1;

    this.activeBoss = {
      id: `boss_${this.bossesSpawned}`,
      archetypeId: archetype.id,
      name: archetype.name,
      title: archetype.title,
      modelKind: archetype.modelKind,
      hp: archetype.maxHp,
      maxHp: archetype.maxHp,
      atk: archetype.atk,
      speed: archetype.speed,
      aoeRadius: archetype.aoeRadius,
      aoeCooldownMs: archetype.aoeCooldownMs,
      aoeTelegraphMs: archetype.aoeTelegraphMs,
      phases: archetype.phases,
      phaseIdx: 0,
      phaseName: archetype.phases[0].name,
      special: archetype.phases[0].special,
      nextAoeAt: Date.now() + 3500,
      telegraphUntil: 0,
      telegraphPos: null,
      x: BOSS_ARENA.spawnBoss.x,
      z: BOSS_ARENA.spawnBoss.z,
      partyId: party.id,
      guaranteedDrop: archetype.guaranteedDrop,
      coinReward: archetype.coinReward,
      spawnedBy: sender,
      spawnedAt: Date.now()
    };

    this.onLog(`[BOSS ${this.bossesSpawned}/${MAX_BOSSES_PER_SESSION}] ${sender} memanggil ${archetype.name}! ${party.name} (${members.length} player) diteleportasi ke Boss Arena!`);
    return { ok: true, boss: this.activeBoss, partyId: party.id, teleported: members.map((m) => m.name) };
  }

  damageBoss(player, rawDmg) {
    if (!this.activeBoss) return { ok: false };
    const boss = this.activeBoss;
    const dmg = Math.max(1, Math.round(rawDmg));
    boss.hp = Math.max(0, boss.hp - dmg);

    // Lifesteal dari artefak special
    if (player && player.lifeStealPct > 0) {
      player.hp = Math.min(player.maxHp, player.hp + Math.round(dmg * (player.lifeStealPct / 100)));
    }

    // Cek pergantian fase Boss
    const hpRatio = boss.hp / boss.maxHp;
    for (let i = boss.phases.length - 1; i >= 0; i--) {
      if (hpRatio <= boss.phases[i].threshold && i > boss.phaseIdx) {
        boss.phaseIdx = i;
        boss.phaseName = boss.phases[i].name;
        boss.special = boss.phases[i].special;
        this.onLog(`[BOSS FASE] ${boss.name} memasuki ${boss.phaseName}!`);
        if (boss.special === 'summon_minions') {
          for (let k = 0; k < 2; k++) {
            this.spawnDungeonMonster('boss_room', 'skeleton_minion', boss.x + (k === 0 ? -5 : 5), boss.z - 4, { source: 'boss_minion' });
          }
        }
        break;
      }
    }

    if (boss.hp <= 0) {
      this.bossesDefeated += 1;
      const defeated = { ...boss };
      this.bossHistory.push({ name: defeated.name, partyId: defeated.partyId, defeatedAt: Date.now() });
      this.activeBoss = null;
      this.onLog(`[BOSS DEFEATED] ${defeated.name} berhasil dikalahkan! Drop langka: ${defeated.guaranteedDrop} + ${defeated.coinReward} koin.`);
      return { ok: true, defeated: true, rewardItem: defeated.guaranteedDrop, coinReward: defeated.coinReward, partyId: defeated.partyId };
    }
    return { ok: true, defeated: false, hp: boss.hp, maxHp: boss.maxHp, phaseName: boss.phaseName };
  }

  // ================== MAIN TICK (TIMER ZONA 250s, REGEN, BOSS AI) ==================
  tick(dtSec, playersMap) {
    const now = Date.now();

    // 1. Hitung jumlah player di tiap zona & update timer 250 detik
    const counts = new Map();
    for (const p of playersMap.values()) {
      if (!p || p.role === 'drone' || p.role === 'admin' || p.alive === false) continue;
      // Passive regen dari artefak
      if (p.regenPerSec > 0 && p.hp < p.maxHp) {
        p.hp = Math.min(p.maxHp, p.hp + p.regenPerSec * dtSec);
      }
      if (p.mapId === 'floor_1') {
        const zInfo = getZoneAt('floor_1', p.x, p.z);
        if (zInfo && this.zones.has(zInfo.id)) {
          counts.set(zInfo.id, (counts.get(zInfo.id) || 0) + 1);
        }
      }
    }

    for (const zState of this.zones.values()) {
      const prev = zState.playersPresent;
      const curr = counts.get(zState.id) || 0;
      zState.playersPresent = curr;

      // Timer 250 detik dimulai TEPAT ketika pemain terakhir keluar dari zona tersebut!
      if (prev > 0 && curr === 0) {
        zState.emptySince = now;
        zState.respawnAt = now + ZONE_RESPAWN_MS;
      } else if (curr > 0) {
        zState.emptySince = null;
        zState.respawnAt = null;
      } else if (zState.respawnAt && now >= zState.respawnAt) {
        this._populateZone(zState);
        this.onLog(`[RESPAWN 250s] Zona ${zState.label} terisi ulang (monster & loot baru).`);
      }
    }

    // 1.5. Monster Movement & Chase AI (LOD: penuh <= 28m dari player, patrol ringan jika jauh)
    const activeDungeonPlayers = Array.from(playersMap.values()).filter(
      (p) => p && p.role !== 'drone' && p.role !== 'admin' && p.alive !== false && p.mapId === 'floor_1'
    );
    const activeCheckPlayers = activeDungeonPlayers.length > 0
      ? activeDungeonPlayers
      : Array.from(playersMap.values()).filter((p) => p && p.role !== 'drone' && p.alive !== false && p.mapId === 'floor_1');

    for (const m of this.monsters.values()) {
      let nearest = null;
      let bestDist = 28;
      for (const p of activeCheckPlayers) {
        const d = Math.hypot(p.x - m.x, p.z - m.z);
        if (d < bestDist) { bestDist = d; nearest = p; }
      }
      if (nearest) {
        const dx = nearest.x - m.x;
        const dz = nearest.z - m.z;
        const dist = Math.hypot(dx, dz) || 1;
        if (dist > 2.2) {
          const nx = m.x + (dx / dist) * (m.speed || 4.0) * dtSec;
          const nz = m.z + (dz / dist) * (m.speed || 4.0) * dtSec;
          const res = resolveCollision('floor_1', m.x, m.z, nx, nz, 0.6);
          m.x = res.x; m.z = res.z;
          m._anim = 'run';
        } else if (now - (m.lastAtkAt || 0) >= 1400) {
          m.lastAtkAt = now;
          if (now >= (nearest.shieldUntil || 0)) {
            const taken = Math.max(1, Math.round((m.atk || 14) * (1 - (nearest.defPct || 0) / 100)));
            nearest.hp = Math.max(0, (nearest.hp || 150) - taken);
            if (nearest.hp <= 0) this.handlePlayerDeath(nearest);
          }
        }
      } else {
        // Patrol pelan agar dungeon terasa hidup
        m._patrolAng = (m._patrolAng !== undefined ? m._patrolAng : Math.random() * Math.PI * 2) + dtSec * 0.4;
        const pnx = m.x + Math.cos(m._patrolAng) * 0.85 * dtSec;
        const pnz = m.z + Math.sin(m._patrolAng) * 0.85 * dtSec;
        const pres = resolveCollision('floor_1', m.x, m.z, pnx, pnz, 0.6);
        if (pres.collided) m._patrolAng += Math.PI * 0.7;
        m.x = pres.x; m.z = pres.z;
        m._anim = 'walk';
      }
    }

        // 2. Boss AI (Phase movement & AoE Telegraph)
    if (this.activeBoss) {
      const b = this.activeBoss;
      const partyMembers = this.getPartyMembers(b.partyId, playersMap).filter((p) => p.alive !== false && p.mapId === 'floor_1');
      if (partyMembers.length > 0) {
        // Target terdekat
        partyMembers.sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z));
        const tgt = partyMembers[0];
        const phase = b.phases[b.phaseIdx] || b.phases[0];
        const dx = tgt.x - b.x;
        const dz = tgt.z - b.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 3.2 && !b.telegraphUntil) {
          b.x += (dx / dist) * b.speed * phase.speedMult * dtSec;
          b.z += (dz / dist) * b.speed * phase.speedMult * dtSec;
        }

        // AoE Attack dengan Telegraph Warning
        if (!b.telegraphUntil && now >= b.nextAoeAt) {
          b.telegraphUntil = now + b.aoeTelegraphMs;
          b.telegraphPos = { x: tgt.x, z: tgt.z, radius: b.aoeRadius };
        } else if (b.telegraphUntil && now >= b.telegraphUntil) {
          const tp = b.telegraphPos;
          const aoeDmg = Math.round(b.atk * phase.atkMult);
          for (const m of partyMembers) {
            if (Math.hypot(m.x - tp.x, m.z - tp.z) <= tp.radius) {
              if (now >= (m.shieldUntil || 0)) {
                const taken = Math.max(1, Math.round(aoeDmg * (1 - (m.defPct || 0) / 100)));
                m.hp = Math.max(0, m.hp - taken);
                if (m.hp <= 0) this.handlePlayerDeath(m);
              }
            }
          }
          b.telegraphUntil = 0;
          b.telegraphPos = null;
          b.nextAoeAt = now + b.aoeCooldownMs;
        }
      }
    }
  }


  _cdKey(player) {
    return String(player?.accountUsername || player?.username || player?.name || player?.id || 'anon').toLowerCase();
  }

  checkAndConsumeSkillCooldown(player, skillKey = 'atk', now = Date.now()) {
    const k = this.skillCooldownMs[skillKey] ? skillKey : 'atk';
    const key = this._cdKey(player);
    let rec = this.playerCooldowns.get(key);
    if (!rec) { rec = { atk: 0, s1: 0, s2: 0, ult: 0 }; this.playerCooldowns.set(key, rec); }
    const until = rec[k] || 0;
    if (now < until) {
      return { ok: false, skillKey: k, remainingMs: until - now, cooldowns: this.getPlayerSkillCooldowns(player, now) };
    }
    rec[k] = now + this.skillCooldownMs[k];
    return { ok: true, skillKey: k, cdMs: this.skillCooldownMs[k], cooldowns: this.getPlayerSkillCooldowns(player, now) };
  }

  getPlayerSkillCooldowns(player, now = Date.now()) {
    const rec = this.playerCooldowns.get(this._cdKey(player)) || {};
    return {
      atk: Math.max(0, (rec.atk || 0) - now),
      s1: Math.max(0, (rec.s1 || 0) - now),
      s2: Math.max(0, (rec.s2 || 0) - now),
      ult: Math.max(0, (rec.ult || 0) - now)
    };
  }

  getSnapshot(opts = {}) {
    const includeStatic = opts.includeStatic === true;
    const includeZones = opts.includeZones === true;
    const now = Date.now();
    const base = {
      sessionSeed: this.sessionSeed,
      maxPlayers: MAX_PLAYERS,
      maxParties: MAX_PARTIES,
      maxPartySize: MAX_PARTY_SIZE,
      bossesSpawned: this.bossesSpawned,
      bossesDefeated: this.bossesDefeated,
      maxBossesPerSession: MAX_BOSSES_PER_SESSION,
      corridorStats: CORRIDOR_STATS,
      activeBoss: this.activeBoss ? {
        id: this.activeBoss.id,
        name: this.activeBoss.name,
        title: this.activeBoss.title,
        hp: this.activeBoss.hp,
        maxHp: this.activeBoss.maxHp,
        phaseName: this.activeBoss.phaseName,
        partyId: this.activeBoss.partyId,
        x: Number(this.activeBoss.x.toFixed(1)),
        z: Number(this.activeBoss.z.toFixed(1)),
        telegraphPos: this.activeBoss.telegraphPos
      } : null,
      parties: this.parties.map((p) => ({ id: p.id, name: p.name, count: p.memberIds.length, memberIds: [...p.memberIds] })),
      monstersCount: this.monsters.size,
      lootCount: this.lootDrops.size,
      monsters: Array.from(this.monsters.values()).slice(0, 60).map((m) => ({
        id: m.id,
        zoneId: m.zoneId,
        kind: m.kind,
        name: m.name,
        elite: m.elite,
        hp: Math.round(m.hp),
        maxHp: m.maxHp,
        x: Number(m.x.toFixed(2)),
        z: Number(m.z.toFixed(2)),
        atk: m.atk,
        lastAtkAt: m.lastAtkAt || 0, anim: m._anim || 'idle'
      })),
      lootDrops: Array.from(this.lootDrops.values()).slice(0, 60).map((l) => ({
        id: l.id,
        itemId: l.itemId,
        qty: l.qty,
        x: Number(l.x.toFixed(1)),
        z: Number(l.z.toFixed(1))
      })),
    };
    if (includeZones) {
      base.zones = Array.from(this.zones.values()).map((z) => ({
        id: z.id,
        label: z.label,
        playersPresent: z.playersPresent,
        respawnInSec: z.respawnAt ? Math.max(0, Math.ceil((z.respawnAt - now) / 1000)) : null,
        eliteActive: z.eliteRolled
      }));
    }
    if (includeStatic) {
      base.shopItems = getShopItems();
      base.catalog = ITEMS;
    }
    return base;
  }
}

module.exports = {
  DungeonEngine,
  MAX_PLAYERS,
  MAX_PARTIES,
  MAX_PARTY_SIZE,
  ZONE_RESPAWN_MS,
  MAX_BOSSES_PER_SESSION
};
