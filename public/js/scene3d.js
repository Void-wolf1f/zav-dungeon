import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { DungeonBuilder } from './dungeonBuilder.js';
import { MAPS } from './dungeonBlueprint.js';
import { loadGraphicsSettings } from './graphicsSettings.js';

const MONSTER_MODEL_MAP = {
  skeleton_warrior: '/assets/skeletons/characters/Skeleton_Warrior.glb',
  skeleton_minion: '/assets/skeletons/characters/Skeleton_Minion.glb',
  skeleton_rogue: '/assets/skeletons/characters/Skeleton_Rogue.glb',
  skeleton_mage: '/assets/skeletons/characters/Skeleton_Mage.glb',
  goblin_scout: '/assets/monsters/ultimate/Orc.glb',
  slime: '/assets/monsters/ultimate/Green Blob.glb',
  demon: '/assets/monsters/ultimate/Demon.glb',
  blue_demon: '/assets/monsters/ultimate/Blue Demon.glb',
  ghost_skull: '/assets/monsters/ultimate/Ghost Skull.glb',
  golem_elite: '/assets/monsters/ultimate/Goleling Evolved.glb'
};

const ANIM_PACK_URLS = [
  '/assets/adventurers/animations/Rig_Medium_General.glb',
  '/assets/adventurers/animations/Rig_Medium_MovementBasic.glb'
];

const PLAYER_MODEL_URL = '/assets/adventurers/characters/Knight.glb';
const BOSS_MODEL_URL = '/assets/monsters/ultimate/Dragon Evolved.glb';
const HERO_WEAPON_URL = '/assets/adventurers/weapons/sword_2handed.gltf';

const MONSTER_COLOR_MAP = {
  skeleton_warrior: 0xe2e8f0,
  skeleton_minion: 0xcbd5e1,
  skeleton_rogue: 0xa855f7,
  skeleton_mage: 0x38bdf8,
  goblin_scout: 0x22c55e,
  slime: 0x4ade80
};

/**
 * ZAV LIVE DUNGEON — ArenaScene3D (V1.6.0.0)
 * - Immediate visible stylized fallback meshes for Hero, Other Players, Monsters, Boss, and Tefern NPCs
 * - Smooth GLTF swap when Knight / Skeletons / Orc / Slime / Dragon Evolved finish loading
 * - Floating HP bar sprites & glowing ground rings on Monsters and Boss
 * - Real 3D VFX: Slash Arc, Hit Sparks, Floating Damage Numbers
 * - Strict Drone Stealth: invisible to players + dedicated free-fly noclip updateDroneCamera()
 */
function _lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class ArenaScene3D {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.isFps = Boolean(opts.isFps);
    this.isDroneMode = Boolean(opts.isDroneMode);
    this.isSpectator = Boolean(opts.isSpectator);
    this.cameraMode = opts.cameraMode || 'tpp'; // 'tpp' | 'fpp'
    this.localPlayerId = null;
    this.gfx = loadGraphicsSettings();
    this._frustum = new THREE.Frustum();
    this._projScreen = new THREE.Matrix4();
    this._tempSphere = new THREE.Sphere(new THREE.Vector3(), 4.5);
    this._lastCullAt = 0;
    this._visibleEntities = 0;
    this._directorViewDist = 0;
    this._camLookTarget = new THREE.Vector3(0, 0, 0);
    this._npcMarkers = new Map();
    this._totalEntities = 0;
    this.currentMapId = null;
    this.currentMapGroup = null;
    this.currentMapDef = null;
    this.lastStats = null;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.gfx.pixelRatio || 1.0));
    const __cw = Math.max(1, canvas.clientWidth || window.innerWidth);
    const __ch = Math.max(1, canvas.clientHeight || window.innerHeight);
    this.renderer.setSize(__cw, __ch, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090c14);
    this.scene.fog = new THREE.FogExp2(0x090c14, 0.011);

    this.camera = new THREE.PerspectiveCamera(62, __cw / __ch, 0.2, 440);
    this.camera.position.set(0, 36, 40);
    this.camera.lookAt(2, 0, -2);

    // High-contrast Dark Fantasy lighting: cool ambient shadow + warm torch key + cool crypt rim
    this.hemiLight = new THREE.HemisphereLight(0x7c93b8, 0x140e22, 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb870, 1.25);
    this.sunLight.position.set(26, 44, 20);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x60a5fa, 0.55);
    this.rimLight.position.set(-28, 22, -26);
    this.scene.add(this.rimLight);

    // Combat Camera Juice: Shake, Over-the-Shoulder offset & Lock-On
    this._shakeIntensity = 0;
    this._shakeDuration = 0;
    this._shakeTimer = 0;
    this.lockOnTargetId = null;
    this.overShoulderOffset = 1.05;

    // Shared Skeletal Animation Clips Cache (26 real KayKit clips)
    this._animClips = new Map();
    this._animPackPromise = null;
    this._mixers = new Set();

    this.builder = new DungeonBuilder('/assets/dungeon/');
    this.gltfLoader = new GLTFLoader();
    this.modelCache = new Map();

    // Entity & VFX containers
    this.entityGroup = new THREE.Group();
    this.scene.add(this.entityGroup);
    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);
    this.hubNpcGroup = new THREE.Group();
    this.scene.add(this.hubNpcGroup);

    this.playerMarkers = new Map();   // id -> { group, model, isReal, nameSprite }
    this.monsterMeshes = new Map();   // id -> { group, model, ring, hpSprite, hpCtx, hpTex, lastHpRatio, flashUntil, baseScale, lastAtkAt, kind }
    this.lootMeshes = new Map();      // id -> mesh
    this.activeFx = [];               // { obj, kind, age, maxAge, vel?, baseScale? }
    this.bossEntry = null;
    this.aoeTelegraphMesh = null;

    // Shared lightweight geometries
    this.lootGeo = new THREE.OctahedronGeometry(0.45, 0);
    this.lootMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.75, roughness: 0.25 });
    this.ringGeo = new THREE.RingGeometry(0.55, 0.85, 24);
    this.slashGeo = new THREE.RingGeometry(1.1, 2.3, 20, 1, -Math.PI * 0.35, Math.PI * 0.7);
    this.sparkGeo = new THREE.OctahedronGeometry(0.14, 0);

    // Create immediate visible Local Hero group (never invisible while GLTF loads)
    this.localHeroGroup = new THREE.Group();
    this.localHeroPlaceholder = this._createCharacterPlaceholder(0x38bdf8, 0xfacc15);
    this.localHeroRing = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    this.localHeroRing.rotation.x = -Math.PI / 2;
    this.localHeroRing.position.y = 0.06;
    this.localHeroGroup.add(this.localHeroRing);
    this.localHeroGroup.add(this.localHeroPlaceholder);
    this.localHeroWeaponPivot = this._createHeldWeaponPivot(0x38bdf8);
    this.localHeroGroup.add(this.localHeroWeaponPivot);
    this._attackAnimTimer = 0;
    this._attackAnimDur = 0.28;
    this._attackAnimKey = 'atk';
    this.localHeroGroup.visible = !this.isDroneMode && !this.isSpectator && this.cameraMode === 'tpp';
    this.entityGroup.add(this.localHeroGroup);

    // Preload Knight model for local player
    this._loadModel(PLAYER_MODEL_URL).then((tpl) => {
      if (!tpl) return;
      const model = this._cloneRiggedModel(tpl, 1.1);
      if (!model) return;
      this.localHeroGroup.remove(this.localHeroPlaceholder);
      this.localHeroGroup.add(model);
      this.localHeroMesh = model;
      this.localHeroAnim = this._attachMixer(model, 'Idle_A');
    });

    // Ambient NPCs in Tefern Safe Zone (Shopkeeper & Portal Guard)
    this._buildHubNpcs();

    if (opts.autoLoadMap !== false) {
      this.loadMap(opts.initialMap || 'spawn_hub', opts.onProgress);
    }
  }

  _createCharacterPlaceholder(bodyColor = 0x38bdf8, accentColor = 0xfacc15) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.36, 0.78, 4, 8),
      new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45, metalness: 0.15 })
    );
    body.position.y = 0.85;
    g.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.55 })
    );
    head.position.y = 1.55;
    g.add(head);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.1, 0.12),
      new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 0.6 })
    );
    visor.position.set(0, 1.56, 0.23);
    g.add(visor);

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.95, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.25 })
    );
    blade.position.set(0.46, 1.05, 0.25);
    blade.rotation.x = 0.3;
    g.add(blade);
    return g;
  }

  _createHpBarSprite(label = '', color = '#ef4444', widthPx = 128, heightPx = 32) {
    const c = document.createElement('canvas');
    c.width = widthPx;
    c.height = heightPx;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.2, 0.55, 1);
    sprite.renderOrder = 20;
    this._drawHpBar(ctx, tex, 1, label, color, widthPx, heightPx);
    return { sprite, ctx, tex, widthPx, heightPx, color, label };
  }

  _drawHpBar(ctx, tex, ratio, label, color, w, h) {
    ctx.clearRect(0, 0, w, h);
    if (label) {
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(label.slice(0, 16), w / 2, 12);
    }
    const barY = label ? 17 : 10;
    const barH = 10;
    const pad = 8;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(pad, barY, w - pad * 2, barH);
    ctx.fillStyle = color;
    const fillW = Math.max(0, Math.min(1, ratio)) * (w - pad * 2 - 2);
    ctx.fillRect(pad + 1, barY + 1, fillW, barH - 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad, barY, w - pad * 2, barH);
    tex.needsUpdate = true;
  }

  _buildHubNpcs() {
    this.hubNpcGroup.clear();
    const specs = [
      { x: -16, z: -4, label: 'SHOP TEFERN', color: 0xfacc15, accent: 0x38bdf8 },
      { x: 22, z: -13.5, label: 'PORTAL LT.1', color: 0x22c55e, accent: 0x86efac }
    ];
    for (const sp of specs) {
      const g = new THREE.Group();
      const body = this._createCharacterPlaceholder(sp.color, sp.accent);
      g.add(body);
      const ring = new THREE.Mesh(
        this.ringGeo,
        new THREE.MeshBasicMaterial({ color: sp.color, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.scale.setScalar(1.6);
      ring.position.y = 0.06;
      g.add(ring);
      const tag = this._createHpBarSprite(sp.label, '#facc15', 140, 32);
      tag.sprite.position.y = 2.4;
      g.add(tag.sprite);
      g.position.set(sp.x, 0, sp.z);
      this.hubNpcGroup.add(g);
    }
    this.hubNpcGroup.visible = this.currentMapId === 'spawn_hub' || !this.currentMapId;
  }

  _createHeldWeaponPivot(glowColor = 0x38bdf8) {
    const pivot = new THREE.Group();
    pivot.position.set(0.55, 1.05, 0.22);

    // Immediate stylized glowing Dark Fantasy greatsword fallback (never missing on frame 1)
    const fallback = new THREE.Group();
    const hilt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.42, 6),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.7 })
    );
    hilt.position.y = -0.1;
    fallback.add(hilt);

    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.08, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.25 })
    );
    guard.position.y = 0.12;
    fallback.add(guard);

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 1.35, 0.045),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: glowColor, emissiveIntensity: 0.55, metalness: 0.85, roughness: 0.18 })
    );
    blade.position.y = 0.82;
    fallback.add(blade);
    pivot.add(fallback);
    pivot.userData.weaponMesh = fallback;
    pivot.rotation.set(0.45, 0, -0.25);

    // Swap in real KayKit GLTF sword when loaded
    this._loadModel(HERO_WEAPON_URL).then((tpl) => {
      if (!tpl) return;
      const m = this._cloneRiggedModel(tpl, 1.05);
      if (!m) return;
      m.position.set(0, 0.05, 0);
      pivot.remove(fallback);
      pivot.add(m);
      pivot.userData.weaponMesh = m;
    });
    return pivot;
  }

  triggerAttackAnim(skillKey = 'atk') {
    this._attackAnimKey = skillKey || 'atk';
    this._attackAnimDur = skillKey === 'ult' ? 0.48 : skillKey === 's2' ? 0.38 : skillKey === 's1' ? 0.32 : 0.25;
    this._attackAnimTimer = this._attackAnimDur;
    if (this.localHeroAnim) {
      const clip = skillKey === 'ult' ? 'Interact' : 'Throw';
      this._playAnim(this.localHeroAnim, clip, 0.08, true);
    }
  }

  _cloneRiggedModel(tpl, scale = 1.0) {
    if (!tpl) return null;
    let m;
    try {
      m = SkeletonUtils.clone(tpl);
    } catch (_) {
      m = tpl.clone(true);
    }
    m.scale.setScalar(scale);
    m.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) {
        obj.frustumCulled = false;
        obj.castShadow = false;
        obj.receiveShadow = false;
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((mat) => {
            if (mat && mat.transparent && mat.opacity === 0) {
              mat.opacity = 1;
              mat.transparent = false;
            }
          });
        }
      }
    });
    return m;
  }

  _loadAnimPacks() {
    if (this._animPackPromise) return this._animPackPromise;
    this._animPackPromise = Promise.all(
      ANIM_PACK_URLS.map((url) =>
        new Promise((resolve) => {
          this.gltfLoader.load(
            url,
            (gltf) => {
              if (gltf && Array.isArray(gltf.animations)) {
                for (const clip of gltf.animations) {
                  if (clip && clip.name && !this._animClips.has(clip.name)) {
                    this._animClips.set(clip.name, clip);
                  }
                }
              }
              resolve(true);
            },
            undefined,
            () => resolve(false)
          );
        })
      )
    );
    return this._animPackPromise;
  }

  _attachMixer(model, initialClip = 'Idle_A') {
    if (!model) return null;
    const ctrl = { mixer: new THREE.AnimationMixer(model), actions: {}, current: null, currentName: null };
    this._mixers.add(ctrl.mixer);
    const bindClips = () => {
      const wanted = ['Idle_A', 'Idle_B', 'Walking_A', 'Running_A', 'Hit_A', 'Death_A', 'Interact', 'Throw', 'Use_Item'];
      for (const name of wanted) {
        const clip = this._animClips.get(name);
        if (clip && !ctrl.actions[name]) {
          ctrl.actions[name] = ctrl.mixer.clipAction(clip);
        }
      }
      if (ctrl.actions[initialClip] && !ctrl.current) {
        ctrl.current = ctrl.actions[initialClip];
        ctrl.currentName = initialClip;
        ctrl.current.play();
      }
    };
    if (this._animClips.size > 0) bindClips();
    else this._loadAnimPacks().then(bindClips);
    return ctrl;
  }

  _playAnim(ctrl, name, fadeSec = 0.18, loopOnce = false) {
    if (!ctrl || !ctrl.actions || !ctrl.actions[name] || ctrl.currentName === name) return;
    const next = ctrl.actions[name];
    next.reset();
    if (loopOnce) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
    }
    if (ctrl.current) ctrl.current.crossFadeTo(next, fadeSec, true);
    next.play();
    ctrl.current = next;
    ctrl.currentName = name;
  }

  addScreenShake(intensity = 0.45, duration = 0.22) {
    this._shakeIntensity = Math.max(this._shakeIntensity, intensity);
    this._shakeDuration = Math.max(this._shakeDuration, duration);
    this._shakeTimer = this._shakeDuration;
  }

  toggleLockOn() {
    if (this.lockOnTargetId) {
      this.lockOnTargetId = null;
      return null;
    }
    let bestId = null;
    let bestD = 32;
    const hp = this.localHeroGroup.position;
    for (const [id, entry] of this.monsterMeshes.entries()) {
      const d = Math.hypot(entry.targetX - hp.x, entry.targetZ - hp.z);
      if (d < bestD) { bestD = d; bestId = id; }
    }
    this.lockOnTargetId = bestId;
    return bestId;
  }

  _loadModel(url) {
    if (!this.modelCache.has(url)) {
      const p = new Promise((resolve) => {
        this.gltfLoader.load(
          url,
          (gltf) => resolve(gltf.scene),
          undefined,
          () => resolve(null)
        );
      });
      this.modelCache.set(url, p);
    }
    return this.modelCache.get(url);
  }

  setDroneMode(enabled) {
    this.isDroneMode = Boolean(enabled);
    if (this.localHeroGroup) {
      this.localHeroGroup.visible = !this.isDroneMode && !this.isSpectator && this.cameraMode === 'tpp';
    }
  }

  setCameraMode(mode) {
    this.cameraMode = mode === 'fpp' ? 'fpp' : 'tpp';
    if (this.localHeroGroup) {
      this.localHeroGroup.visible = !this.isDroneMode && !this.isSpectator && this.cameraMode === 'tpp';
    }
  }

  getMapList() {
    return Object.values(MAPS).map((m) => ({ id: m.id, name: m.name, subtitle: m.subtitle }));
  }

  getCurrentMapDef() {
    return this.currentMapDef;
  }

  async loadMap(mapId, onProgress) {
    const targetId = MAPS[mapId] ? mapId : 'spawn_hub';
    const { root, def, stats } = await this.builder.buildMap(targetId, onProgress);

    if (this.currentMapGroup) this.scene.remove(this.currentMapGroup);

    this.currentMapId = def.id;
    this.currentMapDef = def;
    this.currentMapGroup = root;
    this.lastStats = stats;

    this.scene.add(root);
    this.scene.background = new THREE.Color(def.bgColor || 0x0b0e16);
    this.scene.fog = new THREE.Fog(def.fogColor || 0x0b0e16, def.fogNear || 24, def.fogFar || 120);
    this.hemiLight.intensity = def.ambientIntensity || 1.3;
    this.sunLight.color.setHex(def.sunColor || 0xcbd5e1);
    this.sunLight.intensity = def.sunIntensity || 0.9;

    if (this.hubNpcGroup) this.hubNpcGroup.visible = def.id === 'spawn_hub';

    if (!this.isFps && def.defaultCamera) {
      const [cx, cy, cz] = def.defaultCamera.pos || [0, 36, 40];
      const [tx, ty, tz] = def.defaultCamera.target || [0, 0, 0];
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(tx, ty, tz);
    }
    this.applyGraphicsSettings(this.gfx);
    this._lastCullAt = 0;
    return { def, stats };
  }

  updateLocalHero(x, y, z, yaw) {
    if (this.isDroneMode) {
      this.localHeroGroup.visible = false;
      return;
    }
    const movingDist = Math.hypot(x - this.localHeroGroup.position.x, z - this.localHeroGroup.position.z);
    this.localHeroGroup.position.x += (x - this.localHeroGroup.position.x) * 0.45;
    this.localHeroGroup.position.z += (z - this.localHeroGroup.position.z) * 0.45;
    this.localHeroGroup.position.y = Math.max(0, y - 1.7) + (movingDist > 0.01 ? Math.abs(Math.sin(performance.now() * 0.014)) * 0.1 : Math.sin(performance.now() * 0.003) * 0.025);
    this.localHeroGroup.rotation.y = _lerpAngle(this.localHeroGroup.rotation.y, yaw + Math.PI, 0.35);
    this.localHeroGroup.visible = this.cameraMode === 'tpp';

    // Skeletal animation blend for Local Hero
    if (this.localHeroAnim && this._attackAnimTimer <= 0) {
      if (movingDist > 0.14) this._playAnim(this.localHeroAnim, 'Running_A', 0.16);
      else if (movingDist > 0.02) this._playAnim(this.localHeroAnim, 'Walking_A', 0.18);
      else this._playAnim(this.localHeroAnim, 'Idle_A', 0.22);
    }

    if (this.cameraMode === 'tpp') {
      const dist = 7.4;
      const height = 4.2;
      const shoulder = this.overShoulderOffset || 0;
      const rightX = Math.cos(yaw) * shoulder;
      const rightZ = -Math.sin(yaw) * shoulder;
      const cx = x + Math.sin(yaw) * dist + rightX;
      const cz = z + Math.cos(yaw) * dist + rightZ;
      const cy = Math.max(1.2, y + height - 1.0); // Camera floor collision clamp
      let sx = 0, sy = 0;
      if (this._shakeTimer > 0 && this._shakeDuration > 0) {
        const k = this._shakeIntensity * (this._shakeTimer / this._shakeDuration);
        sx = (Math.random() - 0.5) * 2 * k;
        sy = (Math.random() - 0.5) * 2 * k;
      }
      this.camera.position.set(cx + sx, cy + sy, cz);
      const locked = this.lockOnTargetId ? this.monsterMeshes.get(this.lockOnTargetId) : null;
      if (locked) {
        this.camera.lookAt(locked.targetX, Math.max(1.0, y), locked.targetZ);
      } else {
        this.camera.lookAt(x + rightX * 0.4, y + 0.35, z + rightZ * 0.4);
      }
    } else {
      this.camera.position.set(x, y, z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = yaw;
      this.camera.rotation.x = -0.05;
    }
  }

  updateDroneCamera(x, y, z, yaw, pitch = -0.25) {
    this.localHeroGroup.visible = false;
    this.camera.position.set(x, y, z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = yaw;
    this.camera.rotation.x = Math.max(-1.4, Math.min(1.4, pitch));
  }

  // === REAL 3D VFX (Dark Fantasy Combat Suite) ===
  spawnBloodFx(x, y, z, count = 8) {
    this.spawnHitSpark(x, y, z, 0xdc2626, count);
    this.addScreenShake(0.22, 0.14);
  }

  spawnMagicFx(x, y, z, color = 0xa855f7) {
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false });
    const ring = new THREE.Mesh(this.ringGeo, mat);
    ring.position.set(x, Math.max(0.15, y - 1.1), z);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.setScalar(1.4);
    this.fxGroup.add(ring);
    this.activeFx.push({ obj: ring, kind: 'slash', age: 0, maxAge: 0.45, baseScale: 1.4 });
  }

  spawnFireFx(x, y, z, count = 10) {
    this.spawnHitSpark(x, y, z, 0xf97316, count);
    this.spawnHitSpark(x, y + 0.3, z, 0xfacc15, Math.max(3, Math.floor(count / 2)));
  }

  spawnLightningFx(x, y, z, height = 14) {
    const geo = new THREE.CylinderGeometry(0.12, 0.32, height, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.95, depthWrite: false });
    const bolt = new THREE.Mesh(geo, mat);
    bolt.position.set(x, y + height * 0.5 - 1.0, z);
    this.fxGroup.add(bolt);
    this.activeFx.push({ obj: bolt, kind: 'dmg', age: 0, maxAge: 0.22 });
    this.addScreenShake(0.38, 0.22);
  }

  spawnSlashFx(x, y, z, yaw, color = 0x38bdf8) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(this.slashGeo, mat);
    mesh.position.set(x, Math.max(0.8, y - 0.55), z);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = yaw + Math.PI / 2;
    this.fxGroup.add(mesh);
    this.activeFx.push({ obj: mesh, kind: 'slash', age: 0, maxAge: 0.28, baseScale: 1.0 });
  }

  spawnHitSpark(x, y, z, color = 0xfacc15, count = 7) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1.0 });
      const sp = new THREE.Mesh(this.sparkGeo, mat);
      sp.position.set(x, Math.max(0.9, y), z);
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 2.6 + Math.random() * 2.8;
      this.fxGroup.add(sp);
      this.activeFx.push({
        obj: sp,
        kind: 'spark',
        age: 0,
        maxAge: 0.36 + Math.random() * 0.14,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 2.0, Math.sin(ang) * spd)
      });
    }
  }

  spawnDamageNumber(x, y, z, text, color = '#facc15') {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 48;
    const ctx = c.getContext('2d');
    ctx.font = '900 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(String(text), 64, 34);
    ctx.fillStyle = color;
    ctx.fillText(String(text), 64, 34);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x + (Math.random() - 0.5) * 0.6, Math.max(2.0, y + 1.1), z + (Math.random() - 0.5) * 0.6);
    sp.scale.set(2.4, 0.9, 1);
    sp.renderOrder = 30;
    this.fxGroup.add(sp);
    this.activeFx.push({ obj: sp, kind: 'dmg', age: 0, maxAge: 0.85, tex });
  }

  flashEntity(id, dmgText = null) {
    const entry = this.monsterMeshes.get(id);
    if (entry) {
      entry.flashUntil = performance.now() + 200;
      const p = entry.group.position;
      this.spawnHitSpark(p.x, 1.3, p.z, 0xfacc15, 7);
      if (dmgText) this.spawnDamageNumber(p.x, 2.2, p.z, dmgText, '#facc15');
    } else if (this.bossEntry && this.bossEntry.group.visible) {
      const p = this.bossEntry.group.position;
      this.spawnHitSpark(p.x, 2.4, p.z, 0xef4444, 10);
      if (dmgText) this.spawnDamageNumber(p.x, 4.2, p.z, dmgText, '#fca5a5');
    }
  }

  syncDungeonEntities(dungeonSnap) {
    if (!dungeonSnap) return;
    const isFloor1 = this.currentMapId === 'floor_1';

    // 1. Dungeon Monsters (styled immediate placeholder + real 3D GLTF swap + HP bar + ground ring)
    const seenM = new Set();
    const monsters = isFloor1 && Array.isArray(dungeonSnap.monsters) ? dungeonSnap.monsters : [];
    for (const m of monsters) {
      seenM.add(m.id);
      let entry = this.monsterMeshes.get(m.id);
      if (!entry) {
        const group = new THREE.Group();
        const baseColor = MONSTER_COLOR_MAP[m.kind] || 0xef4444;
        const placeholder = this._createCharacterPlaceholder(baseColor, m.elite ? 0xfacc15 : 0xef4444);
        const baseScale = m.elite ? 1.45 : 1.05;
        placeholder.scale.setScalar(baseScale);
        group.add(placeholder);

        const ring = new THREE.Mesh(
          this.ringGeo,
          new THREE.MeshBasicMaterial({ color: m.elite ? 0xa855f7 : 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.scale.setScalar(baseScale * 1.15);
        ring.position.y = 0.05;
        group.add(ring);

        const hp = this._createHpBarSprite(m.name || 'Monster', m.elite ? '#a855f7' : '#ef4444');
        hp.sprite.position.y = 2.4 * baseScale;
        group.add(hp.sprite);

        group.position.set(m.x, 0, m.z);
        this.entityGroup.add(group);
        entry = {
          group,
          model: placeholder,
          ring,
          hp,
          targetX: m.x,
          targetZ: m.z,
          targetYaw: 0,
          anim: m.anim || 'idle',
          dyingAt: 0,
          lastHpRatio: 1,
          flashUntil: 0,
          baseScale,
          lastAtkAt: m.lastAtkAt || 0,
          kind: m.kind
        };
        this.monsterMeshes.set(m.id, entry);

        const url = MONSTER_MODEL_MAP[m.kind] || MONSTER_MODEL_MAP.skeleton_warrior;
        this._loadModel(url).then((tpl) => {
          const cur = this.monsterMeshes.get(m.id);
          if (!cur || !tpl) return;
          cur.group.remove(cur.model);
          const model = this._cloneRiggedModel(tpl, cur.baseScale);
          if (!model) return;
          cur.group.add(model);
          cur.model = model;
        });
      }

      const dx = m.x - entry.targetX;
      const dz = m.z - entry.targetZ;
      if (Math.abs(dx) + Math.abs(dz) > 0.03) {
        entry.targetYaw = Math.atan2(dx, dz);
      }
      entry.targetX = m.x;
      entry.targetZ = m.z;
      entry.anim = m.anim || ((Math.abs(dx) + Math.abs(dz) > 0.12) ? 'run' : (Math.abs(dx) + Math.abs(dz) > 0.02 ? 'walk' : 'idle'));

      // Update HP bar sprite when ratio changes
      const ratio = m.maxHp ? Math.max(0, m.hp / m.maxHp) : 1;
      if (Math.abs(ratio - entry.lastHpRatio) > 0.01) {
        entry.lastHpRatio = ratio;
        this._drawHpBar(entry.hp.ctx, entry.hp.tex, ratio, entry.hp.label, entry.hp.color, entry.hp.widthPx, entry.hp.heightPx);
      }

      // Monster attack VFX pulse when server records a fresh attack
      if (m.lastAtkAt && m.lastAtkAt > (entry.lastAtkAt || 0)) {
        entry.lastAtkAt = m.lastAtkAt;
        this.spawnHitSpark(m.x, 1.2, m.z, 0xef4444, 5);
      }
    }
    for (const [id, entry] of this.monsterMeshes.entries()) {
      if (!seenM.has(id) && !entry.dyingAt) {
        entry.dyingAt = performance.now();
        entry.anim = 'dead';
        this.spawnHitSpark(entry.group.position.x, 1.1, entry.group.position.z, 0xfacc15, 8);
      }
    }

    // 2. Loot Drops (glowing golden octahedrons)
    const seenL = new Set();
    const drops = isFloor1 && Array.isArray(dungeonSnap.lootDrops) ? dungeonSnap.lootDrops : [];
    for (const l of drops) {
      seenL.add(l.id);
      let mesh = this.lootMeshes.get(l.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.lootGeo, this.lootMat);
        mesh.position.set(l.x, 0.75, l.z);
        this.entityGroup.add(mesh);
        this.lootMeshes.set(l.id, mesh);
      }
      mesh.position.x = l.x;
      mesh.position.z = l.z;
    }
    for (const [id, mesh] of this.lootMeshes.entries()) {
      if (!seenL.has(id)) {
        this.entityGroup.remove(mesh);
        this.lootMeshes.delete(id);
      }
    }

    // 3. Active Boss (Dragon Evolved GLTF + Ground Ring + HP Bar + AoE Telegraph!)
    const boss = isFloor1 ? dungeonSnap.activeBoss : null;
    if (boss) {
      if (!this.bossEntry) {
        const group = new THREE.Group();
        const temp = this._createCharacterPlaceholder(0xef4444, 0xfacc15);
        temp.scale.setScalar(2.6);
        group.add(temp);

        const ring = new THREE.Mesh(
          this.ringGeo,
          new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.scale.setScalar(4.0);
        ring.position.y = 0.08;
        group.add(ring);

        const hp = this._createHpBarSprite(boss.name || 'BOSS', '#ef4444', 180, 36);
        hp.sprite.scale.set(4.8, 0.96, 1);
        hp.sprite.position.y = 5.4;
        group.add(hp.sprite);

        this.entityGroup.add(group);
        this.bossEntry = { group, model: temp, hp, lastHpRatio: 1 };

        this._loadModel(BOSS_MODEL_URL).then((tpl) => {
          if (!tpl || !this.bossEntry) return;
          this.bossEntry.group.remove(this.bossEntry.model);
          const m = this._cloneRiggedModel(tpl, 2.2);
          if (!m) return;
          this.bossEntry.group.add(m);
          this.bossEntry.model = m;
        });
      }
      this.bossEntry.group.visible = true;
      this.bossEntry.group.position.set(boss.x, 0, boss.z);
      const bRatio = boss.maxHp ? Math.max(0, boss.hp / boss.maxHp) : 1;
      if (Math.abs(bRatio - this.bossEntry.lastHpRatio) > 0.01) {
        this.bossEntry.lastHpRatio = bRatio;
        this._drawHpBar(this.bossEntry.hp.ctx, this.bossEntry.hp.tex, bRatio, boss.name || 'BOSS', '#ef4444', this.bossEntry.hp.widthPx, this.bossEntry.hp.heightPx);
      }

      if (boss.telegraphPos) {
        if (!this.aoeTelegraphMesh) {
          this.aoeTelegraphMesh = new THREE.Mesh(
            new THREE.RingGeometry(0.85, 1.0, 40),
            new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
          );
          this.aoeTelegraphMesh.rotation.x = -Math.PI / 2;
          this.entityGroup.add(this.aoeTelegraphMesh);
        }
        this.aoeTelegraphMesh.visible = true;
        this.aoeTelegraphMesh.position.set(boss.telegraphPos.x, 0.12, boss.telegraphPos.z);
        this.aoeTelegraphMesh.scale.setScalar(boss.telegraphPos.radius || 8);
      } else if (this.aoeTelegraphMesh) {
        this.aoeTelegraphMesh.visible = false;
      }
    } else {
      if (this.bossEntry) this.bossEntry.group.visible = false;
      if (this.aoeTelegraphMesh) this.aoeTelegraphMesh.visible = false;
    }
  }

  applyGraphicsSettings(settings) {
    if (!settings) return;
    this.gfx = { ...settings };
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.gfx.pixelRatio || 1.0));
    this.renderer.shadowMap.enabled = Boolean(this.gfx.shadowsEnabled);
    this.resize();

    if (this.currentMapDef) {
      if (this.gfx.fogEnabled) {
        this.scene.fog = new THREE.Fog(
          this.currentMapDef.fogColor || 0x0b0e16,
          this.currentMapDef.fogNear || 22,
          Math.min(this.currentMapDef.fogFar || 120, this.gfx.cullDistance + 28)
        );
      } else {
        this.scene.fog = null;
      }
    }
    this._applyLightBudget();
    this._lastCullAt = 0;
  }

  _applyLightBudget() {
    if (!this.currentMapGroup) return;
    const cap = Math.max(0, Number(this.gfx.maxPointLights ?? 4));
    const lights = [];
    for (const child of this.currentMapGroup.children) {
      if (child.isPointLight) {
        lights.push({ light: child, dist: child.position.distanceTo(this.camera.position) });
      }
    }
    lights.sort((a, b) => a.dist - b.dist);
    lights.forEach((entry, idx) => {
      entry.light.visible = idx < cap;
    });
  }

  _runCulling() {
    const cullDist = this._directorViewDist > 0 ? this._directorViewDist : (this.isFps ? (this.gfx.cullDistance || 72) : Math.max(120, this.gfx.cullDistance || 120));
    const cullDistSq = cullDist * cullDist;
    const camPos = this.camera.position;

    this.camera.updateMatrixWorld();
    this._projScreen.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projScreen);

    let vis = 0;
    let total = 0;
    if (this.currentMapGroup) {
      for (const child of this.currentMapGroup.children) {
        if (child.isPointLight) continue;
        total += 1;
        const dx = child.position.x - camPos.x;
        const dz = child.position.z - camPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > cullDistSq) {
          child.visible = false;
          continue;
        }
        this._tempSphere.center.copy(child.position);
        const inView = this._frustum.intersectsSphere(this._tempSphere);
        child.visible = inView;
        if (inView) vis += 1;
      }
    }

    const maxMon = this.gfx.maxVisibleMonsters || 35;
    let shownMon = 0;
    for (const entry of this.monsterMeshes.values()) {
      const dx = entry.group.position.x - camPos.x;
      const dz = entry.group.position.z - camPos.z;
      const dSq = dx * dx + dz * dz;
      const show = dSq <= cullDistSq && shownMon < maxMon;
      entry.group.visible = show;
      if (show) shownMon += 1;
    }

    this._visibleEntities = vis + shownMon;
    this._totalEntities = total + this.monsterMeshes.size;
  }

  getPerfStats() {
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      visibleEntities: this._visibleEntities,
      totalEntities: this._totalEntities
    };
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setFpsWeapon(_weaponId) {}
  triggerReload(_durationSec) {}
  triggerFx(_msg) {}


  applyDirectorViewDistance(dist) {
    const d = Math.max(30, Math.min(360, Number(dist) || 130));
    if (Math.abs(d - this._directorViewDist) < 1) return;
    this._directorViewDist = d;
    this.camera.far = Math.max(220, d * 2.2);
    this.camera.updateProjectionMatrix();
    if (this.scene.fog) {
      this.scene.fog.near = Math.max(14, d * 0.28);
      this.scene.fog.far = d;
    }
    this._lastCullAt = 0;
  }

  syncSmartNpcs(npcs = []) {
    const seen = new Set();
    for (const n of npcs) {
      if (!n || (n.hp !== undefined && n.hp <= 0)) continue;
      seen.add(n.id);
      let entry = this._npcMarkers.get(n.id);
      if (!entry) {
        const group = new THREE.Group();
        const tint = Number.isFinite(n.tintHex) ? n.tintHex : 0x22c55e;
        const placeholder = this._createCharacterPlaceholder(tint, 0xfacc15);
        const sc = Number(n.scale) || 1.0;
        placeholder.scale.setScalar(sc);
        group.add(placeholder);

        const ring = new THREE.Mesh(
          this.ringGeo,
          new THREE.MeshBasicMaterial({ color: tint, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05;
        group.add(ring);

        const label = n.partyId ? `${n.username} [${n.partyId.replace('npc_party_', 'P')}]` : n.username;
        const tag = this._createHpBarSprite(label, n.aiColor || '#22c55e', 156, 32);
        tag.sprite.position.y = 2.45 * sc;
        group.add(tag.sprite);

        group.position.set(Number(n.x) || 0, 0, Number(n.z) || 0);
        this.entityGroup.add(group);
        entry = { group, model: placeholder, tag, scale: sc, targetX: Number(n.x) || 0, targetZ: Number(n.z) || 0, targetYaw: Number(n.yaw) || 0 };
        this._npcMarkers.set(n.id, entry);

        const url = n.modelUrl || '/assets/adventurers/characters/Knight.glb';
        this._loadModel(url).then((tpl) => {
          const cur = this._npcMarkers.get(n.id);
          if (!cur || !tpl) return;
          cur.group.remove(cur.model);
          const m = this._cloneRiggedModel(tpl, cur.scale * 1.05);
          if (!m) return;
          cur.group.add(m);
          cur.model = m;
          cur.animCtrl = this._attachMixer(m, 'Idle_A');
        });
      }
      entry.targetX = Number(n.x) || 0;
      entry.targetZ = Number(n.z) || 0;
      if (Number.isFinite(Number(n.yaw))) entry.targetYaw = Number(n.yaw);
      entry.group.visible = !n.mapId || n.mapId === this.currentMapId;
    }
    for (const [id, entry] of this._npcMarkers.entries()) {
      if (!seen.has(id)) {
        this.entityGroup.remove(entry.group);
        this._npcMarkers.delete(id);
      }
    }
  }

  syncState(state) {
    if (!state) return;
    if (state.dungeon) this.syncDungeonEntities(state.dungeon);
    if (state.npcs && Array.isArray(state.npcs.npcs)) this.syncSmartNpcs(state.npcs.npcs);
    else if (Array.isArray(state.npcs)) this.syncSmartNpcs(state.npcs);
    if (!Array.isArray(state.players)) return;
    const seen = new Set();
    for (const p of state.players) {
      // Strictly hide Drone from ALL players and spectators
      if (!p || p.id === this.localPlayerId || p.role === 'drone') continue;
      seen.add(p.id);
      let entry = this.playerMarkers.get(p.id);
      if (!entry) {
        const group = new THREE.Group();
        const isNpc = p.role === 'ai' || String(p.id || '').startsWith('npc_');
        const placeholder = this._createCharacterPlaceholder(isNpc ? 0x22c55e : 0x38bdf8, 0xfacc15);
        group.add(placeholder);

        const ring = new THREE.Mesh(
          this.ringGeo,
          new THREE.MeshBasicMaterial({ color: isNpc ? 0x22c55e : 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05;
        group.add(ring);

        const tag = this._createHpBarSprite(p.name || 'PLAYER', isNpc ? '#22c55e' : '#38bdf8', 136, 30);
        tag.sprite.position.y = 2.35;
        group.add(tag.sprite);
        const rWeapon = this._createHeldWeaponPivot(isNpc ? 0x22c55e : 0xfacc15);
        group.add(rWeapon);

        const initX = Number(p.x) || 0;
        const initY = Math.max(0, (Number(p.y) || 1.7) - 1.7);
        const initZ = Number(p.z) || 0;
        group.position.set(initX, initY, initZ);
        this.entityGroup.add(group);
        entry = { group, model: placeholder, tag, targetX: initX, targetZ: initZ, targetYaw: Number(p.yaw) || 0, speed: 0 };
        this.playerMarkers.set(p.id, entry);

        this._loadModel(PLAYER_MODEL_URL).then((tpl) => {
          const cur = this.playerMarkers.get(p.id);
          if (!cur || !tpl) return;
          cur.group.remove(cur.model);
          const m = this._cloneRiggedModel(tpl, 1.05);
          if (!m) return;
          cur.group.add(m);
          cur.model = m;
          cur.animCtrl = this._attachMixer(m, 'Idle_A');
        });
      }
      const px = Number(p.x) || 0, pz = Number(p.z) || 0;
      const moveD = Math.hypot(px - entry.targetX, pz - entry.targetZ);
      entry.speed = moveD;
      entry.targetX = px; entry.targetZ = pz;
      if (Number.isFinite(Number(p.yaw))) entry.targetYaw = Number(p.yaw) + Math.PI;
      entry.group.position.y = Math.max(0, (Number(p.y) || 1.7) - 1.7);
      entry.group.visible = p.alive !== false && !p.eliminated && (!p.mapId || p.mapId === this.currentMapId);
    }
    for (const [id, entry] of this.playerMarkers.entries()) {
      if (!seen.has(id)) {
        this.entityGroup.remove(entry.group);
        this.playerMarkers.delete(id);
      }
    }
  }

  updateSpectatorCamera(activeCam, state) {
    if (!this.isFps) {
      const dir = state && state.director;
      if (dir && dir.config && dir.config.enabled && dir.config.mode === 'auto' && dir.activeShot) {
        this.applyDirectorViewDistance(dir.config.viewDistance);
        const shot = dir.activeShot;
        const fd = Number(dir.config.followDistance) || 9.5;
        const ch = Number(dir.config.cameraHeight) || 5.2;
        const lerpK = Math.min(0.25, (Number(dir.config.transitionSpeed) || 3.2) * 0.03);
        const tOrbit = performance.now() * 0.00042;
        const swayY = Math.sin(tOrbit * 1.7) * 1.25;
        let goalX = shot.x + Math.sin(tOrbit) * fd;
        let goalY = Math.max(2.2, shot.y + ch + swayY);
        let goalZ = shot.z + Math.cos(tOrbit) * fd;
        if (shot.shotStyle === 'boss_epic') {
          const r = fd + 6.5;
          goalX = shot.x + Math.sin(tOrbit * 1.15) * r;
          goalY = shot.y + ch + 5.2 + Math.sin(tOrbit * 2.0) * 1.6;
          goalZ = shot.z + Math.cos(tOrbit * 1.15) * r;
        } else if (shot.shotStyle === 'combat_close') {
          const r = Math.max(5.5, fd * 0.78);
          const ang = (Number(shot.yaw) || 0) + tOrbit * 1.35;
          goalX = shot.x + Math.sin(ang) * r;
          goalY = Math.max(2.0, shot.y + ch * 0.78 + swayY * 0.6);
          goalZ = shot.z + Math.cos(ang) * r;
        } else if (shot.shotStyle === 'wide_shot') {
          const r = fd * 2.4;
          goalX = shot.x + Math.sin(tOrbit * 0.65) * r;
          goalY = Math.max(22, ch * 3.8 + swayY * 2.0);
          goalZ = shot.z + Math.cos(tOrbit * 0.65) * r;
        }
        this.camera.position.lerp(new THREE.Vector3(goalX, goalY, goalZ), lerpK);
        this._camLookTarget.lerp(new THREE.Vector3(shot.x, Math.max(1.2, shot.y), shot.z), lerpK * 1.4);
        this.camera.lookAt(this._camLookTarget);
        return `AI DIR • ${shot.targetName} (${shot.reason})`;
      }
      const camStr = typeof activeCam === 'string' ? activeCam : (activeCam?.id || activeCam?.mode || 'cctv1');
      if (camStr.startsWith('pov:') && state && Array.isArray(state.players)) {
        const tid = camStr.slice(4);
        const target = state.players.find((p) => p.id === tid);
        if (target) {
          const isDrone = target.role === 'drone';
          if (isDrone) {
            this.camera.position.set(Number(target.x) || 0, Number(target.y) || 10, Number(target.z) || 18);
            this.camera.rotation.order = 'YXZ';
            this.camera.rotation.y = Number(target.yaw) || 0;
            this.camera.rotation.x = Number(target.pitch) || -0.35;
            return `DRONE LIVE • ${target.name}`;
          }
          const yaw = Number(target.yaw) || 0;
          const dist = 6.5;
          this.camera.position.set((Number(target.x) || 0) + Math.sin(yaw) * dist, (Number(target.y) || 1.7) + 3.2, (Number(target.z) || 0) + Math.cos(yaw) * dist);
          this.camera.lookAt(Number(target.x) || 0, (Number(target.y) || 1.7), Number(target.z) || 0);
          return `POV • ${target.name}`;
        }
      }
      if (this.currentMapDef && this.currentMapDef.defaultCamera) {
        if (camStr === 'cctv2') {
          this.camera.position.set(-28, 22, 18);
          this.camera.lookAt(-10, 0, -4);
        } else if (camStr === 'cctv3') {
          this.camera.position.set(34, 24, 16);
          this.camera.lookAt(14, 0, -8);
        } else {
          const [cx, cy, cz] = this.currentMapDef.defaultCamera.pos || [0, 36, 40];
          const [tx, ty, tz] = this.currentMapDef.defaultCamera.target || [0, 0, 0];
          this.camera.position.set(cx, cy, cz);
          this.camera.lookAt(tx, ty, tz);
        }
      }
    }
    return (typeof activeCam === 'string' ? activeCam.toUpperCase() : activeCam?.label) || (this.currentMapDef ? this.currentMapDef.name : 'DUNGEON CAM');
  }

  render(dt = 0.016, elapsed = 0) {
    this.builder.updateAnimations(elapsed);

    // Floating spin for loot drops
    for (const mesh of this.lootMeshes.values()) {
      mesh.rotation.y = elapsed * 2.2;
      mesh.position.y = 0.75 + Math.sin(elapsed * 3.0) * 0.14;
    }

    // Smooth position/rotation interpolation + procedural animations (idle/walk/run/hit/dead)
    const now = performance.now();
    const smoothT = Math.min(1, dt * 10);
    for (const [id, entry] of this.monsterMeshes.entries()) {
      if (entry.dyingAt) {
        const dtDead = (now - entry.dyingAt) / 420;
        entry.model.rotation.x = Math.min(Math.PI / 2, dtDead * (Math.PI / 2));
        entry.model.position.y = -Math.min(0.4, dtDead * 0.4);
        entry.model.scale.setScalar(Math.max(0.1, entry.baseScale * (1 - dtDead * 0.6)));
        if (dtDead >= 1) {
          this.entityGroup.remove(entry.group);
          this.monsterMeshes.delete(id);
        }
        continue;
      }
      entry.group.position.x += (entry.targetX - entry.group.position.x) * smoothT;
      entry.group.position.z += (entry.targetZ - entry.group.position.z) * smoothT;
      entry.model.rotation.y = _lerpAngle(entry.model.rotation.y, entry.targetYaw, smoothT);

      const bobAmp = entry.anim === 'run' ? 0.14 : entry.anim === 'walk' ? 0.07 : 0.025;
      const bobSpd = entry.anim === 'run' ? 11.0 : entry.anim === 'walk' ? 6.0 : 2.2;
      entry.model.position.y = Math.abs(Math.sin(elapsed * bobSpd + entry.targetX)) * bobAmp;
      entry.model.rotation.x = entry.anim === 'run' ? 0.12 : 0;

      if (now < entry.flashUntil) {
        entry.model.scale.setScalar(entry.baseScale * 1.22);
      } else {
        entry.model.scale.setScalar(entry.baseScale);
      }
    }

    // Smooth interpolation for Smart Random NPCs
    for (const entry of this._npcMarkers.values()) {
      entry.group.position.x += (entry.targetX - entry.group.position.x) * smoothT;
      entry.group.position.z += (entry.targetZ - entry.group.position.z) * smoothT;
      entry.model.rotation.y = _lerpAngle(entry.model.rotation.y, entry.targetYaw, smoothT);
      const isMv = Math.hypot(entry.targetX - entry.group.position.x, entry.targetZ - entry.group.position.z) > 0.05;
      if (entry.animCtrl) {
        this._playAnim(entry.animCtrl, isMv ? 'Running_A' : 'Idle_A', 0.18);
        entry.model.position.y = 0;
      } else {
        entry.model.position.y = Math.abs(Math.sin(elapsed * (isMv ? 9.5 : 2.3))) * (isMv ? 0.11 : 0.025);
      }
    }

    // Smooth interpolation & animation for multiplayer players
    for (const entry of this.playerMarkers.values()) {
      entry.group.position.x += (entry.targetX - entry.group.position.x) * smoothT;
      entry.group.position.z += (entry.targetZ - entry.group.position.z) * smoothT;
      entry.model.rotation.y = _lerpAngle(entry.model.rotation.y, entry.targetYaw, smoothT);
      const isMoving = Math.hypot(entry.targetX - entry.group.position.x, entry.targetZ - entry.group.position.z) > 0.06;
      if (entry.animCtrl) {
        this._playAnim(entry.animCtrl, isMoving ? 'Running_A' : 'Idle_A', 0.18);
        entry.model.position.y = 0;
      } else {
        entry.model.position.y = Math.abs(Math.sin(elapsed * (isMoving ? 10 : 2.4))) * (isMoving ? 0.12 : 0.025);
      }
    }

    // Update active 3D VFX
    for (let i = this.activeFx.length - 1; i >= 0; i--) {
      const fx = this.activeFx[i];
      fx.age += dt;
      const t = Math.min(1, fx.age / fx.maxAge);
      if (fx.kind === 'slash') {
        fx.obj.scale.setScalar(0.8 + t * 0.75);
        fx.obj.material.opacity = 1 - t;
      } else if (fx.kind === 'spark') {
        fx.obj.position.addScaledVector(fx.vel, dt);
        fx.vel.y -= 8.5 * dt;
        fx.obj.material.opacity = 1 - t;
      } else if (fx.kind === 'dmg') {
        fx.obj.position.y += dt * 1.5;
        fx.obj.material.opacity = 1 - t * t;
      }
      if (fx.age >= fx.maxAge) {
        this.fxGroup.remove(fx.obj);
        if (fx.tex) fx.tex.dispose();
        if (fx.obj.material) fx.obj.material.dispose();
        this.activeFx.splice(i, 1);
      }
    }

    // Advance bold procedural weapon swing animation for Local Hero
    if (this.localHeroWeaponPivot) {
      if (this._attackAnimTimer > 0) {
        this._attackAnimTimer = Math.max(0, this._attackAnimTimer - dt);
        const prog = 1 - this._attackAnimTimer / Math.max(0.01, this._attackAnimDur);
        const swing = Math.sin(prog * Math.PI);
        if (this._attackAnimKey === 'ult') {
          this.localHeroWeaponPivot.rotation.set(1.2, prog * Math.PI * 2, -0.35);
          this.localHeroWeaponPivot.position.set(Math.sin(prog * Math.PI * 2) * 0.75, 1.15, Math.cos(prog * Math.PI * 2) * 0.55);
        } else if (this._attackAnimKey === 's2') {
          this.localHeroWeaponPivot.rotation.set(-0.6 + swing * 2.2, 0.35, -0.15);
          this.localHeroWeaponPivot.position.set(0.45, 1.25 - swing * 0.3, 0.3 + swing * 0.55);
        } else {
          this.localHeroWeaponPivot.rotation.set(0.45 + swing * 1.45, -swing * 1.4, -0.25 - swing * 0.6);
          this.localHeroWeaponPivot.position.set(0.55 - swing * 0.45, 1.05, 0.22 + swing * 0.62);
        }
      } else {
        const idleBreath = Math.sin(elapsed * 2.6) * 0.05;
        this.localHeroWeaponPivot.rotation.set(0.45 + idleBreath, 0, -0.25);
        this.localHeroWeaponPivot.position.set(0.55, 1.05 + idleBreath * 0.4, 0.22);
      }
    }

    // Advance skeletal AnimationMixers & camera shake timer
    if (this._shakeTimer > 0) this._shakeTimer = Math.max(0, this._shakeTimer - dt);
    if (this._mixers && this._mixers.size > 0) {
      for (const mx of this._mixers) mx.update(dt);
    }

    if (now - this._lastCullAt > 160) {
      this._lastCullAt = now;
      this._runCulling();
      this._applyLightBudget();
    }
    this.renderer.render(this.scene, this.camera);
  }
}
