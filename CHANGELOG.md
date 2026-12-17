## V1.8.1 (Stability, Gameplay & Security Hardening)
- **Fix — Player slot accounting:** remove duplicate `players` property so room capacity counts real players; expose total connections separately as `connected`.
- **Fix — Timed trigger effects:** damage boosts no longer permanently multiply base ATK; speed boost/slow now apply through the stat calculation and expire cleanly.
- **Fix — TikTok social events:** forward Follow and Share events; ignore delayed disconnect/error events from stale connections and report stream end.
- **Fix — NPC lifecycle and boss combat:** remove defeated NPCs from the active roster and route NPC boss damage through the authoritative dungeon boss engine.
- **Fix — Dungeon validation:** reject out-of-range monster/boss attacks, require a living dungeon player for loot pickup, and enforce the active monster cap for gift summons.
- **Fix — Data safety:** write configuration/account JSON atomically; back up malformed JSON; fail closed rather than overwriting unreadable account data; persist generated default config.
- **Security — Transitive dependencies:** override vulnerable transitive Axios and ProtobufJS versions while retaining the existing TikTok connector API.
- **Tests:** add Node.js regression tests for trigger sanitization, NPC quota/lifecycle, party limits, loot validation, and gift spawn caps.

## V1.8.0.1 (Security, Integration & Payload Hardening)
- **CRITICAL FIX — `executeTriggerActions()`**: Memperbaiki pemanggilan metode `dungeon.triggerProximityGiftMonster(...)` dan `dungeon.triggerBossEvent(...)` sehingga `summon_monster` dan `boss_summon` tidak lagi `TypeError`.
- **CRITICAL FIX — Integrasi `TriggerConfigManager` ke TikTok LIVE**: Event Gift asli & Milestone (`like`/`follow`/`share`) kini memanggil `triggerCfg.matchAndConsumeGift()` & `triggerCfg.config.milestones` sebagai sumber kebenaran utama (tanpa pemrosesan ganda).
- **CRITICAL FIX — Middleware `requireAdmin` & Hapus Default `ZAVADMIN`**: Seluruh endpoint `/api/triggers/*` dan `/api/director/*` wajib autentikasi `x-admin-key` / `Bearer` (timing-safe compare). Fallback `'ZAVADMIN'` diganti token acak `crypto.randomBytes(24)`.
- **CRITICAL FIX — Server-Authoritative `SKILL_MULTIPLIERS`**: Server mengabaikan `msg.skillMult` dari client dan menghitung damage murni dari `skillKey` (`atk: 1.0`, `s1: 1.6`, `s2: 2.1`, `ult: 3.0`).
- **HIGH FIX — Root `director` & `npcs` di WebSocket Snapshot**: Konsisten tersedia di root payload `state` untuk Preview Live & AI Director.
- **HIGH FIX — Optimasi Payload WebSocket**: Memisahkan `catalog`, `shopItems`, dan `zones` statis dari `dungeon.getSnapshot()` rutin (dikirim penuh saat `joined`, `dungeon_sync`, dan `/api/dungeon/state`).
- **HIGH FIX — Pembersihan Sisa `spawn_bot_1life`**: Menghapus opsi UI Bot Player dari `public/admin.html` & default rules `server.js` (sistem NPC Party tetap utuh).

## V1.8.0.0
- **AI Spectator / AI Director (`dungeon/aiDirector.js`, `server.js`, `public/js/scene3d.js`, `public/admin.html`)**: Sistem kameramen otomatis untuk Preview Live berbasis momentum scoring (Boss Fight, Combat, HP Kritis, Skill/Ultimate, Kill, Party NPC, Eksplorasi), lengkap dengan `minFocusDurationSec`, `switchCooldownSec`, transisi kamera halus, **View Distance nyata** (mengubah `camera.far`, `fog.far`, & culling), serta konfigurasi persisten di `data/director.json`.
- **Hapus Bot Player Legacy (`server.js`)**: Menonaktifkan `spawnAiHumans()` & `spawnOneLifeBot()` agar tidak ada Bot Player yang masuk/memakan slot multiplayer. Sistem NPC Viewer Live tetap dipertahankan penuh.
- **Smart Random NPC (`dungeon/npcManager.js`, `public/js/scene3d.js`)**: Randomisasi karakter **konsisten selama sesi** menggunakan 6 model `.glb` Adventurer asli (`Barbarian`, `Knight`, `Mage`, `Ranger`, `Rogue`, `Rogue_Hooded`) + variasi tint & skala.
- **NPC Party System (maks. 4 NPC/party)**: NPC otomatis membentuk party, menjaga formasi, regroup saat terpencar, memilih leader baru jika leader mati/di-kick, saling menyembuhkan (Support), dan bergerak dengan collision solid (`resolveCollision`).

## V1.7.0.0
- **Persistent Trigger, Gift, Milestone & Effect Manager (`dungeon/triggerConfig.js` + `/api/triggers*`)**: Konfigurasi penuh dari Admin Dashboard tanpa edit source code — Effect Catalog (13 efek), Gift Manager, Milestone Manager (multi-aksi), Custom Trigger (tambah/edit/hapus/aktif-nonaktif/cari/test/reset), tersimpan permanen di `data/triggers.json`.
- **Ekspansi Lorong 30×+ (`dungeon/mapData.js` & `public/js/dungeonBlueprint.js`)**: Total panjang lorong meningkat dari `264m` (V1.6.0.0) menjadi **`9,204m`** (**`34.86×`**) lewat 6 sayap labirin bercabang (99 segmen, koridor 12m, persimpangan & loop) dengan rendering ringan khusus (`dungeonBuilder.js`) agar tetap smooth di HP.
- **Solid Collision (`resolveCollision`)**: Dinding The Bar (pintu selatan & timur tetap terbuka!), gerbang dungeon, pilar, meja, peti, rubble, dan perimeter lantai kini solid di **client** (`public/index.html`) dan **server** (`server.js` & AI monster `dungeon/engine.js`). Drone (`?role=drone`) tetap noclip bebas terbang.
- **Server-Validated Skill Cooldown + Reconnect Persistence**: Cooldown `ATK (0.45s)`, `S1 (3.5s)`, `S2 (6.0s)`, `ULTY (12.0s)` divalidasi server, tersimpan per akun sehingga tidak reset saat reconnect, dan ditampilkan langsung sebagai countdown visual di tombol skill + flash hijau saat `READY`.
- **Interpolasi & Animasi Halus (`public/js/scene3d.js`)**: Interpolasi posisi/rotasi halus (lerp + shortest-angle yaw) untuk hero, pemain lain, dan monster; animasi prosedural `idle`/`walk`/`run`/`hit`/`dead` (termasuk animasi tumbang sebelum entity dihapus).

## V1.6.0.0
- **Entitas & Karakter Langsung Muncul**: Placeholder stylized Knight, monster, player lain, dan Boss langsung tampil seketika saat masuk (tidak menunggu GLTF selesai loading), lalu diganti otomatis dengan model 3D GLB asli. Ditambahkan NPC ambient di Tefern (Shopkeeper & Portal Guardian).
- **VFX & HP Bar 3D**: Ditambahkan ground ring berwarna, floating HP bar sprite di atas setiap monster dan Boss, serta efek VFX slash arc (warna berbeda per skill ATK/S1/S2/ULTY), percikan hit spark, dan floating damage numbers.
- **UI/UX Drone Stealth Terpisah**: Mode `?role=drone` punya HUD & kontrol terbang noclip tersendiri (`▲ NAIK`, `▼ TURUN`, `1x/2x/3x` speed, switch map `Tefern`/`Lt.1 Vault`, drag yaw+pitch), disembunyikan dari seluruh pemain, dan tidak lagi menampilkan HUD combat pemain.
- **Landscape Fullscreen Enforcement**: Ditambahkan overlay rotasi otomatis (`#rotatePrompt`) saat layar HP masih potret + tombol `Masuk Fullscreen Landscape`.
- **AI Monster & Perluasan Lorong**: Monster di `dungeon/engine.js` kini berpatroli, mengejar pemain dalam radius 28m (mengabaikan Drone & Admin), dan menyerang secara melee dengan sinkronisasi `lastAtkAt`. Lorong `Corridor A` diperpanjang (`d: 40 → 48m`) dan `Trap Corridor` diperpanjang (`w: 48 → 56m`).
- **Sinkronisasi Kamera Drone**: `server.js` `dungeon_move` kini menyimpan `yaw` & `pitch` agar Preview Live Admin mengikuti arah kamera Drone secara real-time.

# ZAV LIVE DUNGEON — V1.2.0.0 Gameplay Expansion

## Fitur Baru & Perubahan Utama
- **Perluasan Dungeon & Atmosfer (`public/js/dungeonBlueprint.js`, `dungeon/mapData.js`):**
  - Lorong diperlebar menjadi `12m` dan diperpanjang.
  - Ruangan diperbesar (Boss Arena `56m x 48m`, Entrance Hall `36m x 24m`, Oubliette `36m x 28m`, Treasure Vault `32m x 24m`).
  - Cabang baru: **Hidden Secret Crypt**, **Collapsed Loop Corridor**, dan **Hidden West Shortcut**.
  - Atmosfer gelap & misterius dengan fog tipis dan kontras cahaya obor/shrine yang tetap nyaman dilihat.
- **Sistem Modular Baru (`dungeon/`):**
  - `dungeon/catalog.js`: katalog item, consumable, equipment, artefak (7 kategori efek nyata: healing, defense, attack, movement, exploration, survival, special), rarity, harga beli/jual, dan 3 Boss Archetypes unik.
  - `dungeon/mapData.js`: single source of truth collision, safe zone Tefern, timer zona, dan validasi spawn proximity radius `<= 5m`.
  - `dungeon/engine.js`: `DungeonEngine` (Party 4x3 = 12 pemain, timer respawn zona 250 detik setelah pemain terakhir keluar, TikTok Gift Proximity Spawn <= 5m, Boss Event max 3/sesi + teleportasi party, pemisahan Stored vs Dungeon Inventory, death penalty, Tefern Shop & ekonomi).
- **Integrasi `server.js`:**
  - Kapasitas default dinaikkan ke **12 pemain (4 party x 3 pemain)**.
  - API baru: `GET /api/dungeon/state`, `GET /api/dungeon/shop`.
  - Event WebSocket tervalidasi server: `dungeon_sync`, `dungeon_move`, `dungeon_pickup`, `dungeon_deposit`, `dungeon_buy`, `dungeon_sell`, `dungeon_equip`, `dungeon_use`, `dungeon_attack_boss`.
  - Persistensi akun (`coins`, `storedInventory`, `equipped`) otomatis disimpan ke `data/accounts.json`.
  - Gift monster tertentu memicu `triggerProximityGiftMonster` (radius `<= 5m` di luar safe zone).
  - Gift Boss memicu `triggerBossEvent` dengan batas keras **maksimal 3 Boss per sesi**.

## Instalasi / Update
```bash
unzip -o zav-live-dungeon-V1.2.0.0.zip
cd zav-live-dungeon-V1.2.0.0
npm install --omit=dev --no-audit --no-fund
npm start
```
Akses:
- `http://localhost:8787/` (Login / Daftar Player)
- `http://localhost:8787/admin` (Dasbor Admin Live)
- `http://localhost:8787/admin-view` (Inspeksi 3D Minecraft Fly, tanpa login ID)
