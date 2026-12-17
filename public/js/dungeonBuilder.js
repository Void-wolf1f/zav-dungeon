import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TILE_SIZE, MAPS } from './dungeonBlueprint.js';

/**
 * ZAV LIVE DUNGEON — Modular GLTF Dungeon Builder
 * - Cache setiap file .gltf agar hanya didownload 1x (super ringan!)
 * - Auto-wall perimeter generator: hanya memasang dinding di tepi luar grid
 *   sehingga semua pintu/koridor yang tersambung tidak pernah tertutup dinding.
 */
export class DungeonBuilder {
  constructor(baseAssetUrl = '/assets/dungeon/') {
    this.baseAssetUrl = baseAssetUrl;
    this.loader = new GLTFLoader();
    this.cache = new Map();
    this.animatedRings = [];
  }

  loadAsset(name) {
    if (!this.cache.has(name)) {
      const url = `${this.baseAssetUrl}${name}.gltf`;
      const p = new Promise((resolve) => {
        this.loader.load(
          url,
          (gltf) => resolve(gltf.scene),
          undefined,
          (err) => {
            console.warn('[DungeonBuilder] Gagal load aset:', url, err);
            resolve(null);
          }
        );
      });
      this.cache.set(name, p);
    }
    return this.cache.get(name);
  }

  async preloadAssets(names, onProgress) {
    const unique = Array.from(new Set(names));
    let done = 0;
    await Promise.all(
      unique.map(async (n) => {
        await this.loadAsset(n);
        done += 1;
        if (onProgress) onProgress(done, unique.length, n);
      })
    );
  }

  cloneProp(template, x, y, z, rotY = 0, scale = null) {
    if (!template) return null;
    const obj = template.clone(true);
    obj.position.set(x, y, z);
    obj.rotation.y = rotY;
    if (Array.isArray(scale)) {
      obj.scale.set(scale[0], scale[1], scale[2]);
    } else if (typeof scale === 'number') {
      obj.scale.setScalar(scale);
    }
    return obj;
  }

  createRingMarker(m) {
    const g = new THREE.Group();
    g.position.set(m.x, 0.08, m.z);

    const outer = new THREE.Mesh(
      new THREE.RingGeometry(m.radius - 0.35, m.radius, 48),
      new THREE.MeshBasicMaterial({ color: m.color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    outer.rotation.x = -Math.PI / 2;
    g.add(outer);

    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(m.radius - 0.45, 48),
      new THREE.MeshBasicMaterial({ color: m.color, side: THREE.DoubleSide, transparent: true, opacity: 0.14 })
    );
    inner.rotation.x = -Math.PI / 2;
    g.add(inner);

    // Floating sprite label
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(10,14,22,0.82)';
    ctx.strokeStyle = '#' + m.color.toString(16).padStart(6, '0');
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(16, 14, 480, 68, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.label || '', 256, 48);

    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.scale.set(9.5, 1.8, 1);
    sprite.position.set(0, 3.6, 0);
    g.add(sprite);

    this.animatedRings.push({ ring: outer, inner, baseOpacity: 0.85 });
    return g;
  }

  /**
   * Membangun peta lengkap (spawn_hub atau floor_1) ke dalam THREE.Group.
   */
  async buildMap(mapId, onProgress) {
    const def = MAPS[mapId] || MAPS.spawn_hub;
    this.animatedRings = [];

    // Kumpulkan semua nama aset yang dibutuhkan map ini
    const assetNames = new Set(['wall', 'wall_doorway', 'floor_tile_large']);
    for (const r of def.terrainRects || []) assetNames.add(r.tile);
    for (const w of def.walledRooms || []) assetNames.add(w.floorTile);
    for (const z of def.floorZones || []) assetNames.add(z.tile);
    for (const p of def.props || []) assetNames.add(p.asset);

    await this.preloadAssets(assetNames, onProgress);

    const root = new THREE.Group();
    root.name = `map_${def.id}`;
    const stats = { tiles: 0, walls: 0, props: 0, lights: 0 };

    // 1. Jika map bertipe outdoor/terrain (Spawn Hub)
    if (def.terrainRects) {
      for (const rect of def.terrainRects) {
        const tpl = await this.loadAsset(rect.tile);
        const cols = Math.max(1, Math.round(rect.w / TILE_SIZE));
        const rows = Math.max(1, Math.round(rect.d / TILE_SIZE));
        const startX = rect.x - (cols * TILE_SIZE) / 2 + TILE_SIZE / 2;
        const startZ = rect.z - (rows * TILE_SIZE) / 2 + TILE_SIZE / 2;
        for (let ix = 0; ix < cols; ix++) {
          for (let iz = 0; iz < rows; iz++) {
            const tile = this.cloneProp(tpl, startX + ix * TILE_SIZE, 0, startZ + iz * TILE_SIZE);
            if (tile) {
              root.add(tile);
              stats.tiles += 1;
            }
          }
        }
      }
    }

    // 2. Ruangan bertembok terpisah (contoh: The Bar di Spawn Hub)
    if (def.walledRooms) {
      const wallTpl = await this.loadAsset('wall');
      const doorTpl = await this.loadAsset('wall_doorway');
      for (const room of def.walledRooms) {
        const floorTpl = await this.loadAsset(room.floorTile);
        const cols = Math.max(1, Math.round(room.w / TILE_SIZE));
        const rows = Math.max(1, Math.round(room.d / TILE_SIZE));
        const startX = room.x - (cols * TILE_SIZE) / 2 + TILE_SIZE / 2;
        const startZ = room.z - (rows * TILE_SIZE) / 2 + TILE_SIZE / 2;
        const wallSy = room.wallScaleY || 1.4;

        const isDoor = (side, worldPos) => {
          return (room.doors || []).some((d) => {
            if (d.side !== side) return false;
            const ref = side === 'north' || side === 'south' ? room.x + d.offset : room.z + d.offset;
            return Math.abs(worldPos - ref) < TILE_SIZE * 0.6;
          });
        };

        for (let ix = 0; ix < cols; ix++) {
          for (let iz = 0; iz < rows; iz++) {
            const wx = startX + ix * TILE_SIZE;
            const wz = startZ + iz * TILE_SIZE;
            const fObj = this.cloneProp(floorTpl, wx, 0.03, wz);
            if (fObj) {
              root.add(fObj);
              stats.tiles += 1;
            }
            if (iz === 0) {
              const tpl = isDoor('north', wx) ? doorTpl : wallTpl;
              const wObj = this.cloneProp(tpl, wx, 0, wz - TILE_SIZE / 2, 0, [1, wallSy, 1]);
              if (wObj) { root.add(wObj); stats.walls += 1; }
            }
            if (iz === rows - 1) {
              const tpl = isDoor('south', wx) ? doorTpl : wallTpl;
              const wObj = this.cloneProp(tpl, wx, 0, wz + TILE_SIZE / 2, Math.PI, [1, wallSy, 1]);
              if (wObj) { root.add(wObj); stats.walls += 1; }
            }
            if (ix === 0) {
              const tpl = isDoor('west', wz) ? doorTpl : wallTpl;
              const wObj = this.cloneProp(tpl, wx - TILE_SIZE / 2, 0, wz, Math.PI / 2, [1, wallSy, 1]);
              if (wObj) { root.add(wObj); stats.walls += 1; }
            }
            if (ix === cols - 1) {
              const tpl = isDoor('east', wz) ? doorTpl : wallTpl;
              const wObj = this.cloneProp(tpl, wx + TILE_SIZE / 2, 0, wz, -Math.PI / 2, [1, wallSy, 1]);
              if (wObj) { root.add(wObj); stats.walls += 1; }
            }
          }
        }
      }
    }

    // 3. Auto-Grid Dungeon Interior (Sunken Vault Floor 1) — dinding otomatis hanya di tepi luar!
    if (def.floorZones) {
      const coreZones = def.floorZones.filter((z) => !z.isWing);
      const wingZones = def.floorZones.filter((z) => z.isWing);

      // Lightweight fast rendering for 30x labyrinth wing segments (minimal draw calls & RAM!)
      if (wingZones.length > 0) {
        const wingFloorMat = new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.9, metalness: 0.08 });
        const wingWallMat = new THREE.MeshStandardMaterial({ color: 0x1a1f2b, roughness: 0.92, metalness: 0.05 });
        const wingGroup = new THREE.Group();
        wingGroup.name = 'labyrinth_wings';
        for (const wz of wingZones) {
          const seg = new THREE.Group();
          seg.position.set(wz.x, 0, wz.z);
          const fl = new THREE.Mesh(new THREE.BoxGeometry(wz.w, 0.25, wz.d), wingFloorMat);
          fl.position.y = -0.125;
          seg.add(fl);
          const wallH = 6.5;
          const horiz = wz.w >= wz.d && wz.kind === 'corridor';
          if (wz.kind === 'corridor') {
            if (horiz) {
              const wn = new THREE.Mesh(new THREE.BoxGeometry(wz.w, wallH, 0.7), wingWallMat);
              wn.position.set(0, wallH / 2, -wz.d / 2);
              const ws = new THREE.Mesh(new THREE.BoxGeometry(wz.w, wallH, 0.7), wingWallMat);
              ws.position.set(0, wallH / 2, wz.d / 2);
              seg.add(wn, ws);
            } else {
              const ww = new THREE.Mesh(new THREE.BoxGeometry(0.7, wallH, wz.d), wingWallMat);
              ww.position.set(-wz.w / 2, wallH / 2, 0);
              const we = new THREE.Mesh(new THREE.BoxGeometry(0.7, wallH, wz.d), wingWallMat);
              we.position.set(wz.w / 2, wallH / 2, 0);
              seg.add(ww, we);
            }
          }
          wingGroup.add(seg);
          stats.tiles += 1;
        }
        root.add(wingGroup);
      }

      const cells = new Map(); // "gx,gz" -> tileName
      for (const z of coreZones) {
        const cols = Math.max(1, Math.round(z.w / TILE_SIZE));
        const rows = Math.max(1, Math.round(z.d / TILE_SIZE));
        const startX = z.x - (cols * TILE_SIZE) / 2 + TILE_SIZE / 2;
        const startZ = z.z - (rows * TILE_SIZE) / 2 + TILE_SIZE / 2;
        for (let ix = 0; ix < cols; ix++) {
          for (let iz = 0; iz < rows; iz++) {
            const wx = startX + ix * TILE_SIZE;
            const wz = startZ + iz * TILE_SIZE;
            const gx = Math.round(wx / TILE_SIZE);
            const gz = Math.round(wz / TILE_SIZE);
            cells.set(`${gx},${gz}`, z.tile);
          }
        }
      }

      const wallTpl = await this.loadAsset('wall');
      const wallSy = def.wallScaleY || 1.7;

      for (const [key, tileName] of cells.entries()) {
        const [gx, gz] = key.split(',').map(Number);
        const wx = gx * TILE_SIZE;
        const wz = gz * TILE_SIZE;
        const floorTpl = await this.loadAsset(tileName);
        const fObj = this.cloneProp(floorTpl, wx, 0, wz);
        if (fObj) {
          root.add(fObj);
          stats.tiles += 1;
        }

        // Cek 4 arah tetangga; jika kosong, pasang dinding!
        const neighbors = [
          { dx: 0, dz: -1, ox: 0, oz: -TILE_SIZE / 2, rot: 0 },
          { dx: 0, dz: 1, ox: 0, oz: TILE_SIZE / 2, rot: Math.PI },
          { dx: -1, dz: 0, ox: -TILE_SIZE / 2, oz: 0, rot: Math.PI / 2 },
          { dx: 1, dz: 0, ox: TILE_SIZE / 2, oz: 0, rot: -Math.PI / 2 }
        ];
        for (const n of neighbors) {
          if (!cells.has(`${gx + n.dx},${gz + n.dz}`)) {
            const wObj = this.cloneProp(wallTpl, wx + n.ox, 0, wz + n.oz, n.rot, [1, wallSy, 1]);
            if (wObj) {
              root.add(wObj);
              stats.walls += 1;
            }
          }
        }
      }
    }

    // 4. Props / Furnitur / Obor / Banner / Peti
    for (const p of def.props || []) {
      const tpl = await this.loadAsset(p.asset);
      const obj = this.cloneProp(tpl, p.x, p.y || 0, p.z, p.rotY || 0, p.scale || null);
      if (obj) {
        root.add(obj);
        stats.props += 1;
      }
    }

    // 5. Markers (Spawn Ring, Portal, Checkpoint Shrine, Boss Arena Circle)
    for (const m of def.markers || []) {
      root.add(this.createRingMarker(m));
    }

    // 6. Point Lights (pooled & capped agar performa tetap ringan)
    for (const l of def.lights || []) {
      const pt = new THREE.PointLight(l.color, l.intensity, l.dist, 1.4);
      pt.position.set(l.x, l.y, l.z);
      root.add(pt);
      stats.lights += 1;
    }

    return { root, def, stats };
  }

  updateAnimations(elapsed) {
    for (let i = 0; i < this.animatedRings.length; i++) {
      const item = this.animatedRings[i];
      const pulse = 0.72 + Math.sin(elapsed * 2.2 + i) * 0.22;
      item.ring.material.opacity = pulse;
    }
  }
}
