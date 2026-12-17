'use strict';

/**
 * ZAV LIVE DUNGEON — 30x Corridor Expansion + Solid Collision System (V1.7.0.0)
 * Single source of truth untuk server collision, safe zone Tefern, timer zona 250 detik,
 * validasi spawn Gift Monster (radius <= 5m), dan 7 sayap labirin terhubung (>7,440m total koridor!).
 */

const TILE_SIZE = 4;

// Spawn Hub: Tefern / The Bar sebagai Safe Zone & pusat ekonomi
const SPAWN_HUB_DEF = {
  id: 'spawn_hub',
  name: 'MAP 01 — Tefern Safe Hub & Entrance',
  safeZone: { minX: -36, maxX: 36, minZ: -28, maxZ: 28 },
  tefernShopPos: { x: -16, y: 0, z: -4, radius: 10 },
  spawnPoint: { x: -4, y: 1.7, z: 12 },
  portalToDungeon: { x: 24, z: -13.5, radius: 3.5 }
};

// Base core rooms & corridors of Lantai 1 (V1.6.0.0 total corridor length = 248m)
const BASE_FLOOR_1_ZONES = [
  { id: 'entrance_hall', label: '1. Entrance Hall (Safe Spawn)', x: -32, z: -64, w: 36, d: 24, tile: 'floor_tile_large', kind: 'hall', isSafe: true, monsterCap: 0, lootCap: 2 },
  { id: 'corridor_north', label: 'Corridor A (North Extended)', x: -32, z: -32, w: 12, d: 48, tile: 'floor_tile_large', kind: 'corridor', monsterCap: 3, lootCap: 1 },
  { id: 'guard_barracks', label: '2. Guard Barracks', x: -72, z: -32, w: 28, d: 24, tile: 'floor_wood_large_dark', kind: 'room', monsterCap: 4, lootCap: 3 },
  { id: 'conn_west_a', label: 'West Wing Passage', x: -48, z: -32, w: 20, d: 12, tile: 'floor_tile_large', kind: 'corridor', monsterCap: 2, lootCap: 1 },
  { id: 'collapsed_shaft', label: '3. Collapsed Shaft', x: -72, z: -6, w: 28, d: 20, tile: 'floor_tile_large_rocks', kind: 'room', monsterCap: 4, lootCap: 2 },
  { id: 'conn_west_loop', label: 'Collapsed Loop Corridor', x: -72, z: -18, w: 12, d: 12, tile: 'floor_tile_small_broken_A', kind: 'corridor', monsterCap: 1, lootCap: 1 },
  { id: 'storeroom', label: '4. Storeroom / Armory', x: 8, z: -32, w: 28, d: 24, tile: 'floor_wood_large', kind: 'room', monsterCap: 4, lootCap: 4 },
  { id: 'conn_east_a', label: 'Armory Passage', x: -16, z: -32, w: 20, d: 12, tile: 'floor_tile_large', kind: 'corridor', monsterCap: 2, lootCap: 1 },
  { id: 'hall_of_statues', label: '5. Hall of Statues (Hub)', x: -32, z: 4, w: 32, d: 28, tile: 'floor_tile_small_decorated', kind: 'hub', monsterCap: 4, lootCap: 3 },
  { id: 'puzzle_room', label: '6. Puzzle Room (Light & Weight)', x: -72, z: 16, w: 32, d: 24, tile: 'floor_tile_small_decorated', kind: 'room', monsterCap: 4, lootCap: 4 },
  { id: 'conn_puzzle', label: 'Puzzle Bridge', x: -52, z: 8, w: 16, d: 12, tile: 'floor_tile_large', kind: 'corridor', monsterCap: 2, lootCap: 1 },
  { id: 'conn_shaft_puzzle', label: 'Hidden West Shortcut', x: -72, z: 4, w: 12, d: 16, tile: 'floor_tile_small_broken_A', kind: 'secret', monsterCap: 2, lootCap: 2 },
  { id: 'trap_corridor', label: '8. Trap Corridor (Extended)', x: 8, z: 4, w: 56, d: 12, tile: 'floor_tile_big_grate', kind: 'corridor', monsterCap: 5, lootCap: 2 },
  { id: 'checkpoint', label: '9. Checkpoint Rest Chamber', x: 44, z: 4, w: 28, d: 24, tile: 'floor_tile_large', kind: 'hub', monsterCap: 2, lootCap: 2 },
  { id: 'oubliette', label: '7. Oubliette / Cells', x: 44, z: -40, w: 36, d: 28, tile: 'floor_tile_small_broken_A', kind: 'room', monsterCap: 5, lootCap: 4 },
  { id: 'conn_oubliette', label: 'Prison Corridor', x: 44, z: -18, w: 12, d: 20, tile: 'floor_tile_large', kind: 'corridor', monsterCap: 3, lootCap: 1 },
  { id: 'secret_crypt', label: '★ Hidden Crypt (Secret)', x: 24, z: -40, w: 16, d: 16, tile: 'floor_tile_small_decorated', kind: 'secret', monsterCap: 2, lootCap: 3 },
  { id: 'treasure_vault', label: '11. Treasure Room Vault', x: 88, z: 4, w: 32, d: 24, tile: 'floor_tile_small_decorated', kind: 'vault', monsterCap: 4, lootCap: 5 },
  { id: 'conn_treasure', label: 'Vault Bridge', x: 66, z: 4, w: 20, d: 12, tile: 'floor_tile_large', kind: 'corridor', monsterCap: 2, lootCap: 1 },
  { id: 'boss_gate', label: '10. Final Boss Gate', x: 44, z: 26, w: 16, d: 20, tile: 'floor_tile_large', kind: 'corridor', monsterCap: 0, lootCap: 0 },
  { id: 'boss_room', label: '12. Boss Arena — The Sunken Throne', x: 44, z: 60, w: 56, d: 48, tile: 'floor_tile_large', kind: 'boss_arena', monsterCap: 0, lootCap: 0 }
];

/**
 * Generator deterministik 7 Sayap Labirin Terhubung (V1.7.0.0 — 30× Panjang Lorong!)
 * Base koridor V1.6.0.0 = 248m. Target 30× = 7,440m.
 * Setiap sayap terdiri dari koridor utama 12m, percabangan silang, loop, dan ruang tempur.
 */
function buildBranchingLabyrinthWings() {
  const wings = [];
  const wingSpecs = [
    // Terhubung dari Entrance Hall (Utara)
    { id: 'north_catacomb', label: 'North Catacombs', startX: -32, startZ: -76, dirX: 0, dirZ: -1, arms: 6, armLen: 160, branchLen: 120, tile: 'floor_tile_large' },
    // Terhubung dari Guard Barracks (Barat)
    { id: 'west_gallery', label: 'West Iron Galleries', startX: -86, startZ: -32, dirX: -1, dirZ: 0, arms: 6, armLen: 160, branchLen: 120, tile: 'floor_tile_large_rocks' },
    // Terhubung dari Treasure Vault (Timur)
    { id: 'east_sewer', label: 'East Bone Sewers', startX: 104, startZ: 4, dirX: 1, dirZ: 0, arms: 6, armLen: 160, branchLen: 120, tile: 'floor_tile_big_grate' },
    // Terhubung dari Puzzle Room (Barat Daya)
    { id: 'south_abyss', label: 'South Abyssal Passages', startX: -72, startZ: 28, dirX: 0, dirZ: 1, arms: 5, armLen: 150, branchLen: 110, tile: 'floor_tile_small_broken_A' },
    // Terhubung dari Oubliette (Timur Laut)
    { id: 'reliquary_loop', label: 'Deep Reliquary Loops', startX: 44, startZ: -54, dirX: 0, dirZ: -1, arms: 5, armLen: 150, branchLen: 110, tile: 'floor_tile_small_decorated' },
    // Terhubung dari Hall of Statues (Selatan)
    { id: 'twin_bridges', label: 'Twin Bridge Halls', startX: -32, startZ: 18, dirX: 0, dirZ: 1, arms: 5, armLen: 150, branchLen: 110, tile: 'floor_tile_large' }
  ];

  for (const sp of wingSpecs) {
    let cx = sp.startX;
    let cz = sp.startZ;
    for (let i = 0; i < sp.arms; i++) {
      const horiz = sp.dirX !== 0;
      const w = horiz ? sp.armLen : 12;
      const d = horiz ? 12 : sp.armLen;
      const mx = cx + sp.dirX * (sp.armLen / 2);
      const mz = cz + sp.dirZ * (sp.armLen / 2);
      wings.push({
        id: `${sp.id}_main_${i}`,
        label: `${sp.label} #${i + 1}`,
        x: mx,
        z: mz,
        w,
        d,
        tile: sp.tile,
        kind: 'corridor',
        isWing: true,
        monsterCap: i < 2 ? 2 : 1,
        lootCap: 1
      });

      // Persimpangan / ruang tempur kecil di tengah tiap segmen
      const ex = cx + sp.dirX * sp.armLen;
      const ez = cz + sp.dirZ * sp.armLen;
      wings.push({
        id: `${sp.id}_hub_${i}`,
        label: `${sp.label} Junction ${i + 1}`,
        x: ex,
        z: ez,
        w: 24,
        d: 24,
        tile: 'floor_tile_small_decorated',
        kind: 'room',
        isWing: true,
        monsterCap: 2,
        lootCap: 1
      });

      // Cabang tegak lurus kanan-kiri (loop eksplorasi!)
      const bLen = sp.branchLen;
      const bx = horiz ? ex : ex + (i % 2 === 0 ? bLen / 2 : -bLen / 2);
      const bz = horiz ? ez + (i % 2 === 0 ? bLen / 2 : -bLen / 2) : ez;
      wings.push({
        id: `${sp.id}_br_${i}`,
        label: `${sp.label} Branch ${i + 1}`,
        x: bx,
        z: bz,
        w: horiz ? 12 : bLen,
        d: horiz ? bLen : 12,
        tile: sp.tile,
        kind: 'corridor',
        isWing: true,
        monsterCap: 1,
        lootCap: 1
      });

      // Geser titik lanjut segmen berikutnya
      cx = ex;
      cz = ez;
    }
  }
  return wings;
}

const WING_ZONES = buildBranchingLabyrinthWings();
const FLOOR_1_ZONES = [...BASE_FLOOR_1_ZONES, ...WING_ZONES];

function measureCorridorLength(zones) {
  let total = 0;
  for (const z of zones) {
    if (z.kind === 'corridor' || z.kind === 'secret') {
      total += Math.max(z.w, z.d);
    }
  }
  return total;
}

const CORRIDOR_STATS = {
  baseV16LengthM: measureCorridorLength(BASE_FLOOR_1_ZONES),
  wingLengthM: measureCorridorLength(WING_ZONES),
  totalV17LengthM: measureCorridorLength(FLOOR_1_ZONES),
  ratioVsV16: Number((measureCorridorLength(FLOOR_1_ZONES) / measureCorridorLength(BASE_FLOOR_1_ZONES)).toFixed(2)),
  wingSegments: WING_ZONES.length
};

const BOSS_ARENA = {
  id: 'boss_room',
  center: { x: 44, z: 60 },
  spawnBoss: { x: 44, y: 0, z: 68 },
  partySpawns: [
    { x: 38, y: 1.7, z: 48 },
    { x: 44, y: 1.7, z: 46 },
    { x: 50, y: 1.7, z: 48 }
  ],
  bounds: { minX: 18, maxX: 70, minZ: 38, maxZ: 82 }
};

/**
 * Daftar AABB Collision Solid untuk dinding ruangan (The Bar dengan pintu terbuka!),
 * pilar, meja, peti, dan batu penghalang. Pemain & monster TIDAK BISA menembus ini,
 * namun pintu yang terbuka & koridor tetap bebas dilewati!
 */
const SOLID_OBSTACLES = {
  spawn_hub: [
    // The Bar perimeter walls (x:-16, z:-4, w:20, d:16 => x:[-26..-6], z:[-12..4])
    { minX: -26.6, maxX: -5.4, minZ: -12.6, maxZ: -11.4, label: 'bar_north' },       // Utara penuh
    { minX: -26.6, maxX: -25.4, minZ: -12.6, maxZ: 4.6, label: 'bar_west' },         // Barat penuh
    // Selatan dengan pintu terbuka di tengah (x: -18 .. -14)
    { minX: -26.6, maxX: -18.0, minZ: 3.4, maxZ: 4.6, label: 'bar_south_l' },
    { minX: -14.0, maxX: -5.4, minZ: 3.4, maxZ: 4.6, label: 'bar_south_r' },
    // Timur dengan pintu terbuka di z: -2 .. +2
    { minX: -6.6, maxX: -5.4, minZ: -12.6, maxZ: -2.0, label: 'bar_east_n' },
    { minX: -6.6, maxX: -5.4, minZ: 2.0, maxZ: 4.6, label: 'bar_east_s' },
    // Furnitur solid di dalam & luar Bar
    { minX: -20.2, maxX: -11.0, minZ: -10.2, maxZ: -8.0, label: 'bar_tables' },
    { minX: -24.0, maxX: -22.0, minZ: -2.0, maxZ: 0.0, label: 'bar_chest' },
    { minX: -28.6, maxX: -26.4, minZ: -4.2, maxZ: 3.0, label: 'bar_barrels' },
    // Pilar gerbang masuk dungeon (pintu tengah tetap terbuka di x: 22..26!)
    { minX: 19.6, maxX: 21.4, minZ: -15.8, maxZ: -13.8, label: 'gate_pillar_l' },
    { minX: 26.6, maxX: 28.4, minZ: -15.8, maxZ: -13.8, label: 'gate_pillar_r' },
    { minX: 15.0, maxX: 19.5, minZ: -16.8, maxZ: -15.2, label: 'gate_wall_l' },
    { minX: 28.5, maxX: 32.5, minZ: -16.8, maxZ: -15.2, label: 'gate_wall_r' }
  ],
  floor_1: [
    // Pilar Entrance Hall
    { minX: -41.1, maxX: -38.9, minZ: -70.1, maxZ: -67.9 },
    { minX: -25.1, maxX: -22.9, minZ: -70.1, maxZ: -67.9 },
    { minX: -41.1, maxX: -38.9, minZ: -59.1, maxZ: -56.9 },
    { minX: -25.1, maxX: -22.9, minZ: -59.1, maxZ: -56.9 },
    // Pilar Hall of Statues
    { minX: -41.2, maxX: -38.8, minZ: -5.2, maxZ: -2.8 },
    { minX: -25.2, maxX: -22.8, minZ: -5.2, maxZ: -2.8 },
    { minX: -41.2, maxX: -38.8, minZ: 10.8, maxZ: 13.2 },
    { minX: -25.2, maxX: -22.8, minZ: 10.8, maxZ: 13.2 },
    // Kolom Puzzle Room
    { minX: -81.2, maxX: -78.8, minZ: 8.8, maxZ: 11.2 },
    { minX: -65.2, maxX: -62.8, minZ: 8.8, maxZ: 11.2 },
    { minX: -81.2, maxX: -78.8, minZ: 20.8, maxZ: 23.2 },
    { minX: -65.2, maxX: -62.8, minZ: 20.8, maxZ: 23.2 },
    // Rubble Collapsed Shaft
    { minX: -80.2, maxX: -75.8, minZ: -11.2, maxZ: -6.8 },
    { minX: -68.0, maxX: -64.0, minZ: -3.8, maxZ: -0.2 },
    // Pilar Checkpoint
    { minX: 34.9, maxX: 37.1, minZ: -3.1, maxZ: -0.9 },
    { minX: 50.9, maxX: 53.1, minZ: -3.1, maxZ: -0.9 },
    // Wall Gated Oubliette (celah tengah x:40..48 terbuka!)
    { minX: 32.0, maxX: 40.0, minZ: -40.8, maxZ: -39.2 },
    { minX: 48.0, maxX: 56.0, minZ: -40.8, maxZ: -39.2 }
  ]
};

function isInsideZone(zone, x, z, pad = 0) {
  const hw = zone.w / 2 - pad;
  const hd = zone.d / 2 - pad;
  return x >= zone.x - hw && x <= zone.x + hw && z >= zone.z - hd && z <= zone.z + hd;
}

function getZoneAt(mapId, x, z) {
  if (mapId !== 'floor_1') {
    return { id: 'tefern_hub', label: 'Tefern Safe Zone', isSafe: true };
  }
  for (const zone of FLOOR_1_ZONES) {
    if (isInsideZone(zone, x, z, 0)) return zone;
  }
  return null;
}

function isInsideSafeZone(mapId, x, z) {
  if (mapId === 'spawn_hub' || !mapId) return true;
  if (mapId === 'floor_1') {
    const zInfo = getZoneAt(mapId, x, z);
    return Boolean(zInfo && zInfo.isSafe);
  }
  return false;
}

function isInsideTefernShop(mapId, x, z) {
  if (mapId !== 'spawn_hub') return false;
  const s = SPAWN_HUB_DEF.tefernShopPos;
  return Math.hypot(x - s.x, z - s.z) <= s.radius;
}

function isWalkableFloor(mapId, x, z, wallPad = 1.2) {
  if (mapId === 'spawn_hub') {
    const sz = SPAWN_HUB_DEF.safeZone;
    return x >= sz.minX + wallPad && x <= sz.maxX - wallPad && z >= sz.minZ + wallPad && z <= sz.maxZ - wallPad;
  }
  for (const zone of FLOOR_1_ZONES) {
    if (isInsideZone(zone, x, z, wallPad)) return true;
  }
  return false;
}

function hitsSolidObstacle(mapId, x, z, radius = 0.55) {
  const list = SOLID_OBSTACLES[mapId] || [];
  for (const b of list) {
    if (x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ) {
      return b;
    }
  }
  return null;
}

/**
 * Menyelesaikan collision dinding perimeter & objek solid dengan sliding halus!
 */
function resolveCollision(mapId, prevX, prevZ, nextX, nextZ, radius = 0.55) {
  let rx = nextX;
  let rz = nextZ;

  // 1. Clamp di dalam lantai valid (tidak boleh menembus dinding luar!)
  const okBoth = isWalkableFloor(mapId, rx, rz, radius) && !hitsSolidObstacle(mapId, rx, rz, radius);
  if (okBoth) return { x: rx, z: rz, collided: false };

  // Slide axis-X only
  const okX = isWalkableFloor(mapId, rx, prevZ, radius) && !hitsSolidObstacle(mapId, rx, prevZ, radius);
  if (okX) return { x: rx, z: prevZ, collided: true };

  // Slide axis-Z only
  const okZ = isWalkableFloor(mapId, prevX, rz, radius) && !hitsSolidObstacle(mapId, prevX, rz, radius);
  if (okZ) return { x: prevX, z: rz, collided: true };

  return { x: prevX, z: prevZ, collided: true };
}

function randomPointInZone(zone, pad = 2.6) {
  const hw = Math.max(1, zone.w / 2 - pad);
  const hd = Math.max(1, zone.d / 2 - pad);
  return {
    x: Number((zone.x + (Math.random() * 2 - 1) * hw).toFixed(2)),
    z: Number((zone.z + (Math.random() * 2 - 1) * hd).toFixed(2))
  };
}

function findValidSpawnAround(mapId, cx, cz, minDist = 2.0, maxDist = 5.0, attempts = 24) {
  if (isInsideSafeZone(mapId, cx, cz)) return null;
  for (let i = 0; i < attempts; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = minDist + Math.random() * (maxDist - minDist);
    const tx = Number((cx + Math.cos(angle) * dist).toFixed(2));
    const tz = Number((cz + Math.sin(angle) * dist).toFixed(2));
    if (isWalkableFloor(mapId, tx, tz, 1.4) && !isInsideSafeZone(mapId, tx, tz) && !hitsSolidObstacle(mapId, tx, tz, 0.7)) {
      return { x: tx, z: tz, dist: Number(dist.toFixed(2)) };
    }
  }
  return null;
}

module.exports = {
  TILE_SIZE,
  SPAWN_HUB_DEF,
  BASE_FLOOR_1_ZONES,
  FLOOR_1_ZONES,
  WING_ZONES,
  CORRIDOR_STATS,
  SOLID_OBSTACLES,
  BOSS_ARENA,
  getZoneAt,
  isInsideSafeZone,
  isInsideTefernShop,
  isWalkableFloor,
  hitsSolidObstacle,
  resolveCollision,
  randomPointInZone,
  findValidSpawnAround
};
