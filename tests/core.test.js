'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { DungeonEngine, MAX_PLAYERS } = require('../dungeon/engine');
const { LiveNpcManager, MAX_NPCS_PER_WINDOW } = require('../dungeon/npcManager');
const { sanitizeAction, sanitizeTriggerEntry } = require('../dungeon/triggerConfig');

test('trigger action sanitizer rejects unknown effects and clamps values', () => {
  assert.equal(sanitizeAction({ effect: 'run_shell' }), null);
  assert.deepEqual(
    sanitizeAction({ effect: 'damage_boost', multiplier: 99, durationSec: 999 }),
    { effect: 'damage_boost', durationSec: 600, multiplier: 10 }
  );
});

test('trigger entry sanitizer drops invalid actions and bounds entry fields', () => {
  const entry = sanitizeTriggerEntry({
    name: '  Rose  ',
    triggerType: 'gift',
    cooldownSec: 9999,
    actions: [{ effect: 'heal', value: 30 }, { effect: 'not_allowed' }]
  });
  assert.equal(entry.name, 'Rose');
  assert.equal(entry.cooldownSec, 600);
  assert.equal(entry.actions.length, 1);
  assert.equal(entry.actions[0].effect, 'heal');
});

test('NPC duplicate protection and death cleanup keep active count accurate', () => {
  const manager = new LiveNpcManager();
  const created = manager.registerViewer({ username: 'TestViewer', source: 'test' });
  assert.equal(created.ok, true);
  assert.equal(manager.registerViewer({ username: 'testviewer' }).ok, false);
  assert.equal(manager.damageNpc(created.npc.id, 9999), true);
  assert.equal(manager.npcs.size, 0);
  assert.equal(manager.getSnapshot().activeCount, 0);
});

test('NPC viewer quota is bounded', () => {
  const manager = new LiveNpcManager();
  for (let i = 0; i < MAX_NPCS_PER_WINDOW; i++) {
    assert.equal(manager.registerViewer({ username: `Viewer_${i}` }).ok, true);
  }
  assert.equal(manager.registerViewer({ username: 'Viewer_Overflow' }).ok, false);
});

test('dungeon party assignment never exceeds the configured player capacity', () => {
  const engine = new DungeonEngine();
  const assigned = [];
  for (let i = 0; i < MAX_PLAYERS; i++) {
    assigned.push(engine.assignParty(`player_${i}`));
  }
  assert.equal(assigned.every(Boolean), true);
  assert.equal(engine.assignParty('player_overflow'), null);
  assert.equal(engine.parties.every((party) => party.memberIds.length <= 3), true);
});

test('loot pickup requires a living player inside the dungeon map', () => {
  const engine = new DungeonEngine();
  const drop = engine._spawnLoot('test_zone', 'bone_shard', 0, 0);
  const player = { mapId: 'spawn_hub', x: 0, z: 0, alive: true, eliminated: false, dungeonInventory: [] };
  assert.equal(engine.pickupLoot(player, drop.id).ok, false);
  player.mapId = 'floor_1';
  assert.equal(engine.pickupLoot(player, drop.id).ok, true);
  assert.equal(engine.lootDrops.has(drop.id), false);
});

test('gift monster spawns respect the global active-monster cap', () => {
  const engine = new DungeonEngine();
  for (let i = 0; i < 45; i++) {
    engine.monsters.set(`test_${i}`, { id: `test_${i}`, zoneId: 'test', hp: 1 });
  }
  assert.equal(
    engine.spawnDungeonMonster('test', 'skeleton_minion', 100, 100, { source: 'gift_proximity' }),
    null
  );
});

test('TikTok bridge loads the legacy connector API without opening a live connection', () => {
  const TikTokBridge = require('../tiktok');
  const bridge = new TikTokBridge(() => {});
  assert.equal(typeof bridge.connect, 'function');
  assert.equal(typeof bridge.disconnect, 'function');
  assert.equal(bridge.getStatus().sdkAvailable, true);
});
