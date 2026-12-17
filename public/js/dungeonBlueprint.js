/**
 * ZAV LIVE DUNGEON — Expanded Blueprint Data (V1.2.0.0)
 * Synchronized with server/dungeon/mapData.js!
 * Grid cell size = 4m. Lorong diperlebar menjadi 12m, ruangan diperluas drastis,
 * ada cabang Secret Crypt & jalur alternatif, serta atmosfer lebih gelap & misterius.
 */

export const TILE_SIZE = 4;

export const MAPS = {
  spawn_hub: {
    id: 'spawn_hub',
    name: 'MAP 01 — Tefern Safe Hub & Entrance',
    subtitle: 'Safe Zone • Tefern Tavern & Shop • Gerbang Lantai 1',
    bgColor: 0x0c111b,
    fogColor: 0x0c111b,
    fogNear: 26,
    fogFar: 112,
    ambientIntensity: 1.28,
    sunColor: 0xcbd5e1,
    sunIntensity: 0.85,
    defaultCamera: { pos: [0, 38, 42], target: [2, 0, -2] },
    spawnPoint: { x: -4, y: 1.7, z: 12 },
    rooms: [
      { id: 'spawn_circle', label: '1. Spawn Point (Safe Circle)', x: -4, z: 12, w: 12, d: 12, camY: 16, floor: 'stone_clean' },
      { id: 'the_bar', label: '2. Tefern (Tavern / Shop & Bank)', x: -16, z: -4, w: 20, d: 16, camY: 22, floor: 'wood' },
      { id: 'path_mid', label: 'Player Path → Entrance', x: 8, z: 4, w: 20, d: 10, camY: 16, floor: 'dirt' },
      { id: 'dungeon_entrance', label: '3. Dungeon Entrance (Turun ke Lt.1)', x: 24, z: -10, w: 16, d: 16, camY: 18, floor: 'stone_clean' }
    ],
    terrainRects: [
      { x: 0, z: 0, w: 72, d: 56, tile: 'floor_dirt_large' },
      { x: -30, z: -20, w: 12, d: 12, tile: 'floor_dirt_large_rocky' },
      { x: 30, z: -20, w: 12, d: 12, tile: 'floor_dirt_large_rocky' },
      { x: 30, z: 20, w: 12, d: 12, tile: 'floor_dirt_large_rocky' },
      { x: -30, z: 20, w: 12, d: 12, tile: 'floor_dirt_large_rocky' },
      { x: -4, z: 12, w: 12, d: 12, tile: 'floor_tile_large' },
      { x: 4, z: 8, w: 8, d: 8, tile: 'floor_tile_large' },
      { x: 10, z: 4, w: 8, d: 8, tile: 'floor_tile_large' },
      { x: 16, z: 0, w: 8, d: 8, tile: 'floor_tile_large' },
      { x: 20, z: -4, w: 8, d: 8, tile: 'floor_tile_large' },
      { x: 24, z: -10, w: 16, d: 16, tile: 'floor_tile_large' }
    ],
    walledRooms: [
      {
        id: 'the_bar',
        x: -16,
        z: -4,
        w: 20,
        d: 16,
        floorTile: 'floor_wood_large',
        wallScaleY: 1.4,
        doors: [
          { side: 'south', offset: 0 },
          { side: 'east', offset: 4 }
        ]
      }
    ],
    props: [
      { asset: 'table_long_tablecloth', x: -18, y: 0, z: -9, rotY: 0 },
      { asset: 'table_long_tablecloth', x: -13, y: 0, z: -9, rotY: 0 },
      { asset: 'table_long_tablecloth', x: -9, y: 0, z: -6, rotY: Math.PI / 2 },
      { asset: 'stool', x: -19, y: 0, z: -7.2, rotY: 0 },
      { asset: 'stool', x: -17, y: 0, z: -7.2, rotY: 0 },
      { asset: 'stool', x: -15, y: 0, z: -7.2, rotY: 0 },
      { asset: 'stool', x: -13, y: 0, z: -7.2, rotY: 0 },
      { asset: 'stool', x: -11, y: 0, z: -6, rotY: Math.PI / 2 },
      { asset: 'keg_decorated', x: -22.5, y: 0, z: -9.5, rotY: Math.PI / 2 },
      { asset: 'keg', x: -20, y: 0, z: -10.5, rotY: 0 },
      { asset: 'shelf_large', x: -15.5, y: 0, z: -11.1, rotY: 0 },
      { asset: 'bottle_A_brown', x: -18, y: 1.0, z: -9, rotY: 0 },
      { asset: 'bottle_B_green', x: -13, y: 1.0, z: -9, rotY: 0.4 },
      { asset: 'candle_triple', x: -16, y: 1.0, z: -9, rotY: 0 },
      { asset: 'table_medium_decorated_A', x: -19, y: 0, z: -2, rotY: 0.2 },
      { asset: 'chair', x: -21, y: 0, z: -2, rotY: Math.PI / 2 },
      { asset: 'chair', x: -17, y: 0, z: -2, rotY: -Math.PI / 2 },
      { asset: 'chair', x: -19, y: 0, z: -4, rotY: 0 },
      { asset: 'table_medium_decorated_A', x: -12, y: 0, z: -1, rotY: 0 },
      { asset: 'chair', x: -14, y: 0, z: -1, rotY: Math.PI / 2 },
      { asset: 'chair', x: -10, y: 0, z: -1, rotY: -Math.PI / 2 },
      { asset: 'chair', x: -12, y: 0, z: -3, rotY: 0 },
      { asset: 'chest_gold', x: -23, y: 0, z: -1, rotY: Math.PI / 2 },
      { asset: 'barrel_large_decorated', x: -27.5, y: 0, z: 2, rotY: 0 },
      { asset: 'barrel_small_stack', x: -27.5, y: 0, z: 0, rotY: 0.4 },
      { asset: 'crates_stacked', x: -27.5, y: 0, z: -3, rotY: 0.2 },
      { asset: 'torch_lit', x: -19, y: 0, z: 5.2, rotY: 0 },
      { asset: 'torch_lit', x: -13, y: 0, z: 5.2, rotY: 0 },
      { asset: 'torch_lit', x: -4.8, y: 0, z: -2, rotY: Math.PI / 2 },
      { asset: 'torch_lit', x: -4.8, y: 0, z: 2, rotY: Math.PI / 2 },
      { asset: 'barrier', x: 4, y: 0, z: 16, rotY: -0.3 },
      { asset: 'barrier', x: 9, y: 0, z: 13.5, rotY: -0.45 },
      { asset: 'barrier', x: 14, y: 0, z: 10.5, rotY: -0.5 },
      { asset: 'barrier', x: 19, y: 0, z: 7, rotY: -0.6 },
      { asset: 'barrier', x: 24, y: 0, z: 3, rotY: -0.7 },
      { asset: 'torch_lit', x: 4, y: 0, z: 3, rotY: 0 },
      { asset: 'torch_lit', x: 11, y: 0, z: -1, rotY: 0 },
      { asset: 'torch_lit', x: 17, y: 0, z: -6, rotY: 0 },
      { asset: 'banner_blue', x: 14, y: 0, z: 2, rotY: 0.4 },
      { asset: 'wall_arched', x: 24, y: 0, z: -16, rotY: 0, scale: [1.6, 1.9, 1.6] },
      { asset: 'wall', x: 18, y: 0, z: -16, rotY: 0, scale: [1.5, 1.8, 1.4] },
      { asset: 'wall', x: 30, y: 0, z: -16, rotY: 0, scale: [1.5, 1.8, 1.4] },
      { asset: 'pillar_decorated', x: 20.5, y: 0, z: -14.8, rotY: 0, scale: [1.2, 1.5, 1.2] },
      { asset: 'pillar_decorated', x: 27.5, y: 0, z: -14.8, rotY: 0, scale: [1.2, 1.5, 1.2] },
      { asset: 'stairs_wide', x: 24, y: -0.6, z: -13.2, rotY: 0, scale: [1.2, 1.0, 1.2] },
      { asset: 'torch_lit', x: 20.5, y: 0, z: -11.5, rotY: 0, scale: [1.3, 1.3, 1.3] },
      { asset: 'torch_lit', x: 27.5, y: 0, z: -11.5, rotY: 0, scale: [1.3, 1.3, 1.3] },
      { asset: 'banner_shield_red', x: 20.5, y: 3.4, z: -14.2, rotY: 0 },
      { asset: 'banner_shield_red', x: 27.5, y: 3.4, z: -14.2, rotY: 0 },
      { asset: 'rubble_large', x: 31, y: 0, z: -12, rotY: 0.4, scale: [1.8, 1.8, 1.8] },
      { asset: 'rubble_large', x: 16, y: 0, z: -14, rotY: -0.3, scale: [1.6, 1.6, 1.6] },
      { asset: 'rubble_large', x: -32, y: 0, z: 10, rotY: 0.8, scale: [2.0, 2.0, 2.0] },
      { asset: 'rubble_large', x: 26, y: 0, z: 16, rotY: 1.1, scale: [2.0, 2.0, 2.0] }
    ],
    markers: [
      { kind: 'spawn_ring', x: -4, z: 12, radius: 4.0, color: 0x38bdf8, label: 'SPAWN POINT (SAFE)' },
      { kind: 'shop_ring', x: -16, z: -5, radius: 3.2, color: 0x22c55e, label: 'TEFERN SHOP & BANK' },
      { kind: 'portal', x: 24, z: -13.5, radius: 2.8, color: 0xf59e0b, label: 'MASUK LANTAI 1', targetMap: 'floor_1' }
    ],
    lights: [
      { x: -16, y: 5.5, z: -4, color: 0xffb347, intensity: 40, dist: 28 },
      { x: -24, y: 3.0, z: -4, color: 0xff6b35, intensity: 28, dist: 16 },
      { x: -4, y: 4.0, z: 12, color: 0x38bdf8, intensity: 24, dist: 18 },
      { x: 12, y: 4.0, z: 2, color: 0xffb347, intensity: 24, dist: 20 },
      { x: 24, y: 5.5, z: -12, color: 0xf59e0b, intensity: 48, dist: 28 }
    ]
  },

  floor_1: {
    id: 'floor_1',
    name: 'LANTAI 1 — The Sunken Vault (EXPANDED)',
    subtitle: 'Lorong 12m • Cabang Secret Crypt • Boss Arena 56m×48m • Atmosfer Gelap',
    bgColor: 0x05070d,
    fogColor: 0x060912,
    fogNear: 18,
    fogFar: 92,
    ambientIntensity: 0.72,   // Lebih gelap & atmosferik, tetap jelas melihat monster/loot!
    sunColor: 0x64748b,
    sunIntensity: 0.42,
    defaultCamera: { pos: [12, 130, 108], target: [8, 0, -4] },
    spawnPoint: { x: -32, y: 1.7, z: -64 },
    rooms: [
      { id: 'entrance_hall', label: '1. Entrance Hall (36×24)', x: -32, z: -64, w: 36, d: 24, camY: 34 },
      { id: 'guard_barracks', label: '2. Guard Barracks (28×24)', x: -72, z: -32, w: 28, d: 24, camY: 30 },
      { id: 'collapsed_shaft', label: '3. Collapsed Shaft (28×20)', x: -72, z: -6, w: 28, d: 20, camY: 28 },
      { id: 'storeroom', label: '4. Storeroom / Armory (28×24)', x: 8, z: -32, w: 28, d: 24, camY: 30 },
      { id: 'hall_of_statues', label: '5. Hall of Statues Hub (32×28)', x: -32, z: 4, w: 32, d: 28, camY: 34 },
      { id: 'puzzle_room', label: '6. Puzzle Room (32×24)', x: -72, z: 16, w: 32, d: 24, camY: 32 },
      { id: 'oubliette', label: '7. Oubliette / Cells (36×28)', x: 44, z: -40, w: 36, d: 28, camY: 34 },
      { id: 'secret_crypt', label: '★ Hidden Secret Crypt (16×16)', x: 24, z: -40, w: 16, d: 16, camY: 24 },
      { id: 'trap_corridor', label: '8. Trap Corridor (48×12)', x: 8, z: 4, w: 48, d: 12, camY: 26 },
      { id: 'checkpoint', label: '9. Checkpoint Rest Chamber (28×24)', x: 44, z: 4, w: 28, d: 24, camY: 30 },
      { id: 'treasure_vault', label: '11. Treasure Room Vault (32×24)', x: 88, z: 4, w: 32, d: 24, camY: 32 },
      { id: 'boss_room', label: '12. Boss Arena — Sunken Throne (56×48)', x: 44, z: 60, w: 56, d: 48, camY: 56 }
    ],
    // Sinkron 1:1 dengan server dungeon/mapData.js FLOOR_1_ZONES!
    floorZones: [
      { x: -32, z: -64, w: 36, d: 24, tile: 'floor_tile_large' },
      { x: -32, z: -32, w: 12, d: 48, tile: 'floor_tile_large' },
      { x: -72, z: -32, w: 28, d: 24, tile: 'floor_wood_large_dark' },
      { x: -48, z: -32, w: 20, d: 12, tile: 'floor_tile_large' },
      { x: -72, z: -6, w: 28, d: 20, tile: 'floor_tile_large_rocks' },
      { x: -72, z: -18, w: 12, d: 12, tile: 'floor_tile_small_broken_A' },
      { x: 8, z: -32, w: 28, d: 24, tile: 'floor_wood_large' },
      { x: -16, z: -32, w: 20, d: 12, tile: 'floor_tile_large' },
      { x: -32, z: 4, w: 32, d: 28, tile: 'floor_tile_small_decorated' },
      { x: -72, z: 16, w: 32, d: 24, tile: 'floor_tile_small_decorated' },
      { x: -52, z: 8, w: 16, d: 12, tile: 'floor_tile_large' },
      { x: -72, z: 4, w: 12, d: 16, tile: 'floor_tile_small_broken_A' },
      { x: 8, z: 4, w: 56, d: 12, tile: 'floor_tile_big_grate' },
      { x: 44, z: 4, w: 28, d: 24, tile: 'floor_tile_large' },
      { x: 44, z: -40, w: 36, d: 28, tile: 'floor_tile_small_broken_A' },
      { x: 44, z: -18, w: 12, d: 20, tile: 'floor_tile_large' },
      { x: 24, z: -40, w: 16, d: 16, tile: 'floor_tile_small_decorated' },
      { x: 88, z: 4, w: 32, d: 24, tile: 'floor_tile_small_decorated' },
      { x: 66, z: 4, w: 20, d: 12, tile: 'floor_tile_large' },
      { x: 44, z: 26, w: 16, d: 20, tile: 'floor_tile_large' },
      { x: 44, z: 60, w: 56, d: 48, tile: 'floor_tile_large' }
    ],
    wallScaleY: 2.0, // Dinding tinggi ~8 meter — megah & tidak sumpek!
    props: [
      // (1) Entrance Hall
      { asset: 'stairs_wide', x: -32, y: 0, z: -74, rotY: Math.PI, scale: [1.8, 1.3, 1.3] },
      { asset: 'pillar_decorated', x: -40, y: 0, z: -69, rotY: 0, scale: [1.3, 1.9, 1.3] },
      { asset: 'pillar_decorated', x: -24, y: 0, z: -69, rotY: 0, scale: [1.3, 1.9, 1.3] },
      { asset: 'pillar_decorated', x: -40, y: 0, z: -58, rotY: 0, scale: [1.3, 1.9, 1.3] },
      { asset: 'pillar_decorated', x: -24, y: 0, z: -58, rotY: 0, scale: [1.3, 1.9, 1.3] },
      { asset: 'torch_lit', x: -38, y: 0, z: -64, rotY: 0, scale: [1.2, 1.2, 1.2] },
      { asset: 'torch_lit', x: -26, y: 0, z: -64, rotY: 0, scale: [1.2, 1.2, 1.2] },
      { asset: 'banner_blue', x: -48, y: 0.5, z: -64, rotY: Math.PI / 2 },
      { asset: 'banner_blue', x: -16, y: 0.5, z: -64, rotY: -Math.PI / 2 },

      // (2) Guard Barracks
      { asset: 'bed_frame', x: -80, y: 0, z: -38, rotY: 0 },
      { asset: 'bed_decorated', x: -75, y: 0, z: -38, rotY: 0 },
      { asset: 'bed_frame', x: -70, y: 0, z: -38, rotY: 0 },
      { asset: 'bed_decorated', x: -65, y: 0, z: -38, rotY: 0 },
      { asset: 'table_long', x: -72, y: 0, z: -28, rotY: 0 },
      { asset: 'sword_shield', x: -84, y: 1.8, z: -32, rotY: Math.PI / 2 },
      { asset: 'torch_lit', x: -63, y: 0, z: -36, rotY: 0 },

      // (3) Collapsed Shaft
      { asset: 'rubble_large', x: -78, y: 0, z: -9, rotY: 0.4, scale: [1.9, 1.9, 1.9] },
      { asset: 'rubble_half', x: -66, y: 0, z: -2, rotY: 1.1, scale: [1.7, 1.7, 1.7] },
      { asset: 'torch_lit', x: -64, y: 0, z: -9, rotY: 0 },

      // (4) Storeroom / Armory
      { asset: 'shelf_large', x: 0, y: 0, z: -41, rotY: 0 },
      { asset: 'shelf_large', x: 6, y: 0, z: -41, rotY: 0 },
      { asset: 'shelf_large', x: 12, y: 0, z: -41, rotY: 0 },
      { asset: 'crates_stacked', x: 16, y: 0, z: -28, rotY: 0.3 },
      { asset: 'barrel_large_decorated', x: 17, y: 0, z: -24, rotY: 0 },
      { asset: 'chest', x: 8, y: 0, z: -24, rotY: Math.PI },
      { asset: 'torch_lit', x: 8, y: 0, z: -32, rotY: 0 },

      // (5) Hall of Statues Hub
      { asset: 'pillar_decorated', x: -40, y: 0, z: -4, rotY: 0, scale: [1.4, 2.0, 1.4] },
      { asset: 'pillar_decorated', x: -24, y: 0, z: -4, rotY: 0, scale: [1.4, 2.0, 1.4] },
      { asset: 'pillar_decorated', x: -40, y: 0, z: 12, rotY: 0, scale: [1.4, 2.0, 1.4] },
      { asset: 'pillar_decorated', x: -24, y: 0, z: 12, rotY: 0, scale: [1.4, 2.0, 1.4] },
      { asset: 'torch_lit', x: -38, y: 0, z: 4, rotY: 0 },
      { asset: 'torch_lit', x: -26, y: 0, z: 4, rotY: 0 },
      { asset: 'banner_triple_red', x: -32, y: 1.5, z: 16.5, rotY: Math.PI },

      // (6) Puzzle Room
      { asset: 'column', x: -80, y: 0, z: 10, rotY: 0, scale: [1.4, 1.9, 1.4] },
      { asset: 'column', x: -64, y: 0, z: 10, rotY: 0, scale: [1.4, 1.9, 1.4] },
      { asset: 'column', x: -80, y: 0, z: 22, rotY: 0, scale: [1.4, 1.9, 1.4] },
      { asset: 'column', x: -64, y: 0, z: 22, rotY: 0, scale: [1.4, 1.9, 1.4] },
      { asset: 'chest_gold', x: -72, y: 0, z: 16, rotY: Math.PI / 2 },
      { asset: 'candle_triple', x: -76, y: 0, z: 12, rotY: 0 },
      { asset: 'candle_triple', x: -68, y: 0, z: 12, rotY: 0 },

      // (7) Oubliette / Cells
      { asset: 'wall_gated', x: 34, y: 0, z: -40, rotY: 0 },
      { asset: 'wall_gated', x: 38, y: 0, z: -40, rotY: 0 },
      { asset: 'wall_gated', x: 50, y: 0, z: -40, rotY: 0 },
      { asset: 'wall_gated', x: 54, y: 0, z: -40, rotY: 0 },
      { asset: 'bed_floor', x: 34, y: 0, z: -48, rotY: 0 },
      { asset: 'bed_floor', x: 54, y: 0, z: -48, rotY: 0 },
      { asset: 'torch_lit', x: 44, y: 0, z: -32, rotY: 0 },

      // Secret Crypt
      { asset: 'chest_gold', x: 24, y: 0, z: -44, rotY: 0, scale: [1.2, 1.2, 1.2] },
      { asset: 'candle_triple', x: 20, y: 0, z: -40, rotY: 0 },
      { asset: 'candle_triple', x: 28, y: 0, z: -40, rotY: 0 },

      // (8) Trap Corridor (48m panjang!)
      { asset: 'floor_tile_big_spikes', x: -10, y: 0.04, z: 4, rotY: 0 },
      { asset: 'floor_tile_big_spikes', x: 2, y: 0.04, z: 4, rotY: 0 },
      { asset: 'floor_tile_big_spikes', x: 14, y: 0.04, z: 4, rotY: 0 },
      { asset: 'floor_tile_big_spikes', x: 24, y: 0.04, z: 4, rotY: 0 },
      { asset: 'torch_lit', x: -8, y: 0, z: -1, rotY: 0 },
      { asset: 'torch_lit', x: 8, y: 0, z: -1, rotY: 0 },
      { asset: 'torch_lit', x: 22, y: 0, z: -1, rotY: 0 },
      { asset: 'banner_red', x: -2, y: 0.5, z: 9.2, rotY: Math.PI },
      { asset: 'banner_red', x: 14, y: 0.5, z: 9.2, rotY: Math.PI },

      // (9) Checkpoint
      { asset: 'pillar_decorated', x: 36, y: 0, z: -2, rotY: 0, scale: [1.2, 1.7, 1.2] },
      { asset: 'pillar_decorated', x: 52, y: 0, z: -2, rotY: 0, scale: [1.2, 1.7, 1.2] },
      { asset: 'torch_lit', x: 38, y: 0, z: 10, rotY: 0 },
      { asset: 'torch_lit', x: 50, y: 0, z: 10, rotY: 0 },

      // (11) Treasure Vault
      { asset: 'chest_gold', x: 88, y: 0, z: -2, rotY: 0, scale: [1.2, 1.2, 1.2] },
      { asset: 'chest_gold', x: 96, y: 0, z: 2, rotY: -0.5 },
      { asset: 'chest_gold', x: 96, y: 0, z: 8, rotY: -2.4 },
      { asset: 'coin_stack_large', x: 86, y: 0, z: 4, rotY: 0, scale: [1.8, 1.8, 1.8] },
      { asset: 'coin_stack_large', x: 90, y: 0, z: 4, rotY: 0.7, scale: [1.8, 1.8, 1.8] },
      { asset: 'sword_shield_gold', x: 102, y: 2.0, z: 4, rotY: -Math.PI / 2, scale: [1.6, 1.6, 1.6] },
      { asset: 'torch_lit', x: 80, y: 0, z: -2, rotY: 0 },
      { asset: 'torch_lit', x: 80, y: 0, z: 10, rotY: 0 },

      // (12) Boss Arena — MEGA 56m x 48m!
      { asset: 'pillar_decorated', x: 26, y: 0, z: 46, rotY: 0, scale: [1.7, 2.5, 1.7] },
      { asset: 'pillar_decorated', x: 62, y: 0, z: 46, rotY: 0, scale: [1.7, 2.5, 1.7] },
      { asset: 'pillar_decorated', x: 26, y: 0, z: 74, rotY: 0, scale: [1.7, 2.5, 1.7] },
      { asset: 'pillar_decorated', x: 62, y: 0, z: 74, rotY: 0, scale: [1.7, 2.5, 1.7] },
      { asset: 'column', x: 20, y: 0, z: 60, rotY: 0, scale: [1.5, 2.3, 1.5] },
      { asset: 'column', x: 68, y: 0, z: 60, rotY: 0, scale: [1.5, 2.3, 1.5] },
      { asset: 'torch_lit', x: 32, y: 0, z: 50, rotY: 0, scale: [1.7, 1.7, 1.7] },
      { asset: 'torch_lit', x: 56, y: 0, z: 50, rotY: 0, scale: [1.7, 1.7, 1.7] },
      { asset: 'torch_lit', x: 32, y: 0, z: 70, rotY: 0, scale: [1.7, 1.7, 1.7] },
      { asset: 'torch_lit', x: 56, y: 0, z: 70, rotY: 0, scale: [1.7, 1.7, 1.7] },
      { asset: 'banner_triple_red', x: 44, y: 1.5, z: 82.5, rotY: Math.PI, scale: [2.0, 2.0, 2.0] },
      { asset: 'stairs_wide', x: 44, y: 0, z: 74, rotY: 0, scale: [2.2, 1.0, 1.3] }
    ],
    markers: [
      { kind: 'portal', x: -32, z: -72, radius: 2.8, color: 0x38bdf8, label: 'KEMBALI KE TEFERN', targetMap: 'spawn_hub' },
      { kind: 'shrine', x: -32, z: 4, radius: 3.0, color: 0x818cf8, label: 'HALL OF STATUES HUB' },
      { kind: 'shrine', x: 44, z: 4, radius: 2.8, color: 0x22c55e, label: 'CHECKPOINT FINAL' },
      { kind: 'shrine', x: 24, z: -40, radius: 2.2, color: 0xc084fc, label: 'SECRET CRYPT' },
      { kind: 'boss_ring', x: 44, z: 60, radius: 13.5, color: 0xef4444, label: 'THE SUNKEN THRONE' }
    ],
    lights: [
      { x: -32, y: 7, z: -64, color: 0xffb347, intensity: 46, dist: 38 },
      { x: -72, y: 6, z: -32, color: 0xff9f43, intensity: 36, dist: 32 },
      { x: 8, y: 6, z: -32, color: 0xffb347, intensity: 36, dist: 32 },
      { x: -32, y: 8, z: 4, color: 0x818cf8, intensity: 48, dist: 40 },
      { x: -72, y: 7, z: 16, color: 0x38bdf8, intensity: 42, dist: 36 },
      { x: 44, y: 7, z: -40, color: 0x64748b, intensity: 32, dist: 34 },
      { x: 24, y: 6, z: -40, color: 0xc084fc, intensity: 38, dist: 24 },
      { x: 8, y: 6, z: 4, color: 0xf97316, intensity: 42, dist: 38 },
      { x: 44, y: 7, z: 4, color: 0x34d399, intensity: 42, dist: 34 },
      { x: 88, y: 7, z: 4, color: 0xfacc15, intensity: 58, dist: 36 },
      { x: 44, y: 12, z: 60, color: 0xef4444, intensity: 90, dist: 65 }
    ]
  }
};


// === V1.7.0.0: 30x Branching Labyrinth Wings (Synced 1:1 with dungeon/mapData.js) ===
export function buildBranchingLabyrinthWings() {
  const wings = [];
  const wingSpecs = [
    { id: 'north_catacomb', label: 'North Catacombs', startX: -32, startZ: -76, dirX: 0, dirZ: -1, arms: 6, armLen: 160, branchLen: 120, tile: 'floor_tile_large' },
    { id: 'west_gallery', label: 'West Iron Galleries', startX: -86, startZ: -32, dirX: -1, dirZ: 0, arms: 6, armLen: 160, branchLen: 120, tile: 'floor_tile_large_rocks' },
    { id: 'east_sewer', label: 'East Bone Sewers', startX: 104, startZ: 4, dirX: 1, dirZ: 0, arms: 6, armLen: 160, branchLen: 120, tile: 'floor_tile_big_grate' },
    { id: 'south_abyss', label: 'South Abyssal Passages', startX: -72, startZ: 28, dirX: 0, dirZ: 1, arms: 5, armLen: 150, branchLen: 110, tile: 'floor_tile_small_broken_A' },
    { id: 'reliquary_loop', label: 'Deep Reliquary Loops', startX: 44, startZ: -54, dirX: 0, dirZ: -1, arms: 5, armLen: 150, branchLen: 110, tile: 'floor_tile_small_decorated' },
    { id: 'twin_bridges', label: 'Twin Bridge Halls', startX: -32, startZ: 18, dirX: 0, dirZ: 1, arms: 5, armLen: 150, branchLen: 110, tile: 'floor_tile_large' }
  ];
  for (const sp of wingSpecs) {
    let cx = sp.startX, cz = sp.startZ;
    for (let i = 0; i < sp.arms; i++) {
      const horiz = sp.dirX !== 0;
      const w = horiz ? sp.armLen : 12;
      const d = horiz ? 12 : sp.armLen;
      const mx = cx + sp.dirX * (sp.armLen / 2);
      const mz = cz + sp.dirZ * (sp.armLen / 2);
      wings.push({ id: `${sp.id}_main_${i}`, label: `${sp.label} #${i + 1}`, x: mx, z: mz, w, d, tile: sp.tile, kind: 'corridor', isWing: true });
      const ex = cx + sp.dirX * sp.armLen;
      const ez = cz + sp.dirZ * sp.armLen;
      wings.push({ id: `${sp.id}_hub_${i}`, label: `${sp.label} Junction ${i + 1}`, x: ex, z: ez, w: 24, d: 24, tile: 'floor_tile_small_decorated', kind: 'room', isWing: true });
      const bLen = sp.branchLen;
      const bx = horiz ? ex : ex + (i % 2 === 0 ? bLen / 2 : -bLen / 2);
      const bz = horiz ? ez + (i % 2 === 0 ? bLen / 2 : -bLen / 2) : ez;
      wings.push({ id: `${sp.id}_br_${i}`, label: `${sp.label} Branch ${i + 1}`, x: bx, z: bz, w: horiz ? 12 : bLen, d: horiz ? bLen : 12, tile: sp.tile, kind: 'corridor', isWing: true });
      cx = ex; cz = ez;
    }
  }
  return wings;
}

export const WING_ZONES = buildBranchingLabyrinthWings();
if (MAPS.floor_1 && Array.isArray(MAPS.floor_1.floorZones)) {
  MAPS.floor_1.floorZones = [...MAPS.floor_1.floorZones, ...WING_ZONES];
}

export const SOLID_OBSTACLES = {
  spawn_hub: [
    { minX: -26.6, maxX: -5.4, minZ: -12.6, maxZ: -11.4 },
    { minX: -26.6, maxX: -25.4, minZ: -12.6, maxZ: 4.6 },
    { minX: -26.6, maxX: -18.0, minZ: 3.4, maxZ: 4.6 },
    { minX: -14.0, maxX: -5.4, minZ: 3.4, maxZ: 4.6 },
    { minX: -6.6, maxX: -5.4, minZ: -12.6, maxZ: -2.0 },
    { minX: -6.6, maxX: -5.4, minZ: 2.0, maxZ: 4.6 },
    { minX: -20.2, maxX: -11.0, minZ: -10.2, maxZ: -8.0 },
    { minX: -24.0, maxX: -22.0, minZ: -2.0, maxZ: 0.0 },
    { minX: -28.6, maxX: -26.4, minZ: -4.2, maxZ: 3.0 },
    { minX: 19.6, maxX: 21.4, minZ: -15.8, maxZ: -13.8 },
    { minX: 26.6, maxX: 28.4, minZ: -15.8, maxZ: -13.8 },
    { minX: 15.0, maxX: 19.5, minZ: -16.8, maxZ: -15.2 },
    { minX: 28.5, maxX: 32.5, minZ: -16.8, maxZ: -15.2 }
  ],
  floor_1: [
    { minX: -41.1, maxX: -38.9, minZ: -70.1, maxZ: -67.9 },
    { minX: -25.1, maxX: -22.9, minZ: -70.1, maxZ: -67.9 },
    { minX: -41.1, maxX: -38.9, minZ: -59.1, maxZ: -56.9 },
    { minX: -25.1, maxX: -22.9, minZ: -59.1, maxZ: -56.9 },
    { minX: -41.2, maxX: -38.8, minZ: -5.2, maxZ: -2.8 },
    { minX: -25.2, maxX: -22.8, minZ: -5.2, maxZ: -2.8 },
    { minX: -41.2, maxX: -38.8, minZ: 10.8, maxZ: 13.2 },
    { minX: -25.2, maxX: -22.8, minZ: 10.8, maxZ: 13.2 },
    { minX: -81.2, maxX: -78.8, minZ: 8.8, maxZ: 11.2 },
    { minX: -65.2, maxX: -62.8, minZ: 8.8, maxZ: 11.2 },
    { minX: -81.2, maxX: -78.8, minZ: 20.8, maxZ: 23.2 },
    { minX: -65.2, maxX: -62.8, minZ: 20.8, maxZ: 23.2 },
    { minX: -80.2, maxX: -75.8, minZ: -11.2, maxZ: -6.8 },
    { minX: -68.0, maxX: -64.0, minZ: -3.8, maxZ: -0.2 },
    { minX: 34.9, maxX: 37.1, minZ: -3.1, maxZ: -0.9 },
    { minX: 50.9, maxX: 53.1, minZ: -3.1, maxZ: -0.9 },
    { minX: 32.0, maxX: 40.0, minZ: -40.8, maxZ: -39.2 },
    { minX: 48.0, maxX: 56.0, minZ: -40.8, maxZ: -39.2 }
  ]
};

function _hitsObstacle(mapId, x, z, radius = 0.55) {
  const list = SOLID_OBSTACLES[mapId] || [];
  for (const b of list) {
    if (x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ) return true;
  }
  return false;
}

function _onWalkable(mapId, x, z, pad = 1.0) {
  if (mapId === 'spawn_hub') {
    return x >= -36 + pad && x <= 36 - pad && z >= -28 + pad && z <= 28 - pad;
  }
  const zones = MAPS.floor_1?.floorZones || [];
  for (const zf of zones) {
    const hw = zf.w / 2 - pad, hd = zf.d / 2 - pad;
    if (x >= zf.x - hw && x <= zf.x + hw && z >= zf.z - hd && z <= zf.z + hd) return true;
  }
  return false;
}

export function resolveClientCollision(mapId, prevX, prevZ, nextX, nextZ, radius = 0.55) {
  if (_onWalkable(mapId, nextX, nextZ, radius) && !_hitsObstacle(mapId, nextX, nextZ, radius)) {
    return { x: nextX, z: nextZ, collided: false };
  }
  if (_onWalkable(mapId, nextX, prevZ, radius) && !_hitsObstacle(mapId, nextX, prevZ, radius)) {
    return { x: nextX, z: prevZ, collided: true };
  }
  if (_onWalkable(mapId, prevX, nextZ, radius) && !_hitsObstacle(mapId, prevX, nextZ, radius)) {
    return { x: prevX, z: nextZ, collided: true };
  }
  return { x: prevX, z: prevZ, collided: true };
}
