# Deadwood Signal

**A pixel zombie survivor created by Georgia Rachel.**

**[Play Deadwood Signal](https://georgiarachel07.github.io/pixel-zombie-survivor/)** · Free in your browser.

Play in a modern desktop or mobile browser. Move with **WASD / arrows**, dash with **Space**, order your class skill with **E**, switch squad stance with **Q**, stabilize a nearby portal with **F**, and pause with **Escape**. Touch devices have a movement stick and dash button. Weapons aim and fire automatically. Music starts only after a click; toggle it with **Music: off**.

## Run locally

Requires Node.js 18 or later. No package installation or build step is needed.

```sh
npm start
```

Open `http://127.0.0.1:4173`. ES modules require an HTTP server; opening `index.html` directly from the filesystem will not work.

```sh
npm test
npm run check
```

## Play

- Nine heroes (each fights through their squad): Soldier, Warrior, Archer, Rogue, Mage, Paladin, Ninja, Farmer and Arbalist. Farmer unlocks at 250 lifetime gold, Arbalist at 750.
- Six distinct stages: open Forest, Dungeon catacombs, foggy Graveyard, Volcanic Fortress, Abandoned Military Base, and the Ruined City (road grid, wrecked cars, collapsed buildings and houses, with a spawn-safe central intersection).
- Graveyard tombstones are destructible; grave risings have a one-second warning every 18 seconds. Lava hurts both sides and has safe narrow bridges. Barrels in the base explode and can chain-react. Locked portals use keys (start with two; enemies and boss chests drop more) and transfer the survivor to another combat zone or an active boss arena.
- Standard: survive 20 minutes. Quick: survive 10 minutes with double XP and gold. Speedrun: kill 1,000 enemies before a 15-minute countdown expires.
- **Loot & gear (v2.3):** zombies drop potions (Health Tonic, Grand Elixir, Haste, Iron Skin, Lodestone, Berserker) and Tier 1–3 armor and helmets that add armor, damage reduction, max HP and regen. Better tiers become more common as the run goes on, and tanks drop more. Duplicate or lower-tier gear is salvaged for gold. Equipped gear, active potion timers, keys and the last pickup show in compact slots under the HP bar.
- **Portals:** holding a key forms a portal beside you. It glows **[F]** in range, an edge-of-screen arrow points to the nearest portal, and spending a key plays a warp sequence before transit. The route runs Forest → Dungeon → Graveyard → Volcano → Base → Ruined City → Forest.
- **Ambient critters:** PixelFX bats, birds, butterflies, flying skulls and eyeballs per stage. Skulls and eyeballs telegraph, then swoop for light damage. Dash through them to pop them for XP.
- **Expedition (v3.3, default mode) — a Shape of Dreams-style roguelike run.** Each sector has a **star chart**: pick your path one node at a time — **Horde** and **Elite** arenas, a **Rift Forge** (spend Rift Shards to upgrade weapons or refine Essences), a **Healing Shrine** (restore, bless, or a cursed bargain), a **Scrap Merchant**, a **Rift Altar** (blood or shards for power) and **Medical Camp** rescues (a voxel field hospital with guards and patients — hold until the evac flare for potions, a free upgrade and even a new squadmate). Clear a node, walk into the **Rift beacon**, choose the next. The last node is the **Sector Boss**; only its death opens a portal at the arena's centre, and stepping in plays a short cutscene before a new random biome (now including **Rift-Frozen Woods** and the **Starry Anomaly**). After four sectors: **Complete the Extraction** or **Enter the Rift Loop** (back to sector 1, much stronger enemies, no level cap). The classic timed modes (Standard / Quick / Speedrun) are still there.
- **Essences [TAB]:** gems that drop from elites and bosses, or come from merchants and altars. Each weapon has **3 sockets**; rearrange any time. Power, Quicksilver, Fury, Titan, Blood Garnet, Storm Core (chain lightning), Venom Pearl, Echo Prism, Overclock Heart — Common to Legendary.
- **Levelling never pauses (v3.3):** a level-up slides a 3-card dock out on the left; click or press **1 / 2 / 3** while you fight (a new weapon then asks who carries it — **1–4**, auto after 6 s). Level-ups queue. Runs cap at **level 30** (shrine blessings and Rift loops lift it) and the XP curve turns steep after the early levels.
- **Animation (v3.3):** survivors are rigged — legs stride, bodies bob and breathe, and **both hands grip and move with each class weapon** (rifle recoil, Greatsword wind-up and sweep, bow draw-and-release, dagger slashes, staff cast, spear and pitchfork thrusts, shuriken throws, crossbow kick). Zombies shamble, claw, loll and limp, dig up out of the ground and collapse when killed; bosses breathe, stride, ease through wind-up → strike → recovery, squash on impact and surge in phase two. **New infected:** Commuter, Fallen Trooper, Site Worker, Hazmat Husk, Bloater, Screamer, Bone Walker, Scorched, Rimed Dead, and deeper-run mutants (Juggernaut, Sprinter, Toxic).
- **Weather:** lightning now chains through zombies standing in rain puddles. **Codex** (main menu) tracks expeditions, wardens slain, loops and the **data-pads** you find in arenas.
- **Online co-op (v3.2, 2–4 survivors, shared world):** main menu → **ONLINE CO-OP**. One player presses **HOST ONLINE ROOM** and shares the 5-letter room code; friends type it and press **JOIN ONLINE**. Everyone picks a survivor (each brings their own Unit-7 and kennel pets), guests press **I'M READY**, and the host chooses stage + mode and presses **DEPLOY SQUAD**. You all fight the same horde: team XP is shared, but at every level-up each survivor picks their own upgrade (the horde waits; anyone idle for 20 s gets an automatic pick). Revive a downed teammate by standing over them for 2.5 s; anyone can grab loot, rescue civilians or stabilise portals, and the whole squad transits together. Squad bots fill empty slots, and a bot takes over if someone disconnects. Online play can't pause — **Escape** opens a squad menu instead. **LOCAL TABS** runs the same flow between tabs/windows of one browser.
- **v3.1 Story, squad bots & rescues:**
  - **The Ashen Rift:** a prologue (shown before your first run, replayable from the menu), stage intro banners, run-start dispatches, black-box logs on the result screen, and a backstory for every class on the select screen.
  - **Squad bots (Left 4 Dead style):** up to 3 AI survivors of other classes fight with their own signature weapons. They hold formation, kite, engage, focus bosses, path around cover, toss you a potion below 40% HP, loot gear you've outgrown, and revive the downed. If you fall while a bot stands, you go **down** (25 s bleed-out) instead of dying. Press **E** next to a bot when it's quiet to talk; they voice worries, memories, boss warnings and banter. The count is set in Settings → Squad bots.
  - **Rescue missions:** distress calls ("Help! Over here!") with an off-screen marker and a **minimap**. Clear the zombies, press **E** to rescue, and escort the survivor into the green **EVAC** beacon for gold, scrap and a rare reward. Survivors still following when you extract or win are evacuated too.
  - **Evacuation Center hub:** the last safe zone, with sheltered survivors walking the yard. Spend scrap + gold on Walls & Watchtower (armor), Infirmary (HP, healing), Armory (damage), Forge (better gear tiers), Barracks (stronger bots, 3rd bot, bot armor), Kennel Workshop (faster companions) and Radio Tower (more rescues, extra scrap). Higher levels need more sheltered survivors.
  - **Four new pets:**
    - Tactical Hound: tackles fast zombies, barks at bosses and survivors.
    - Scavenger Drone: hauls distant loot, blinds zombies.
    - Medic Fairy: healing aura, emergency medkits below 35% HP.
    - Ember Fox: dashes through crowds leaving burning pixel fire.
- **v3.0 Squad & companions:**
  - You wield your class's signature weapon yourself (v3.0.1 restored this, and the Greatsword). Any weapon you unlock can be wielded by you or mounted on **Unit-7** (your Assistant Robot, always deployed) or on **combat pets** you adopt in the shop's **Pet Kennel**:
    - Scrap Hound: melee speed
    - Rift Cat: gun pierce and crit
    - Iron Tortoise: Shield charges and radius
    - Ember Crow: burn on hit
    - Mini Golem: area, knockback and pickup range
  - Pets level 1–5, a second pet slot can be unlocked, and each pet is a real **voxel model** with idle, run and attack animations. The same data will feed the planned 3D renderer.
  - At level-up you choose which companion wields each new weapon. Evolutions upgrade the mounted gear (twin chainsaws, flaming pitchfork tines, gold-trimmed shield plates).
  - **Q** toggles GUARD (squad stays close) and HUNT (companions chase nearby zombies).
  - New **Aegis Shield** weapon (best on an Iron Tortoise): orbiting plates block (and from Lv3 reflect) projectiles, and stored charges absorb hits and knock zombies back.
  - **v3.0.1 hotfix:** the Warrior and his **Greatsword** are fully restored (a wide 150° heavy sweep, up to 180° evolved, with heavy knockback and a metallic PixelFX trail), class skills cast from the survivor again, and a regression test now guards every weapon, passive, potion and gear tier.
  - New **Overdrive Oil** (companions attack 50% faster) and **Capacitor Cell** (refill shield charges) potions. Smashed crates, ruins and rubble can drop potions.
- **v2.4:**
  - **Bosses** have new detailed pixel-zombie designs with wind-up and attack poses. Every attack is telegraphed on the ground for at least 0.6 s, so it can be dodged: Panzer claw lunge (red lane) and flame cone, Margwa slam shockwave, Thief blink-strike (X marker), Megaton toxic shockwave, George spotlight slam. Impacts use PixelFX ground-slam, quake, hit-spark and blunt-hit.
  - **Weather:** rain starts and stops at random on outdoor stages (Forest, Graveyard, City, Base). Graveyard and City can turn stormy with lightning. You get PixelFX rain, puddles that ripple and splash, and darker, cooler lighting. It's visual only.
  - **Procedural props:** rocks, trees, stones and ruins are scattered with a per-run seed, plus walk-over grass, flowers, pebbles, bones and cracks. Props never block spawn-safe zones or seal off parts of the map.
  - **Chain Saw:** now has a pixel model with scrolling teeth, sparks and exhaust. While you own the Chain Saw, the Robot Sword assistant alternates its blade with a mounted chainsaw grind that causes bleeding.
  - **Critters by biome:** butterflies and birds only on outdoor grassland; bats, flying skulls and eyeballs in dark, ruined or underground stages.
  - **Extras inspired by Munch Manor (MIT), written fresh for this game:**
    - A loading screen with a chomping zombie.
    - A **Field Journal** of zombie and boss cards that unlock on first encounter.
    - A **Settings** panel (music/SFX volume, screen shake, reduced effects, weather).
    - **Difficulty** levels: Easy / Normal / Hard / Nightmare, scaling health, damage, spawns and gold.
    - **Installable / offline** play (web app manifest + service worker).
- Collect XP gems and choose one of three upgrades. Weapons and passive items level to five. Carry up to six weapons.
- Boss chests evolve a max-level weapon with its matching passive; recipes are in the in-game Field Guide.
- Gold is banked on death, victory, or extraction from the pause screen. The shop permanently upgrades health, damage, movement speed, pickup radius, and armor. Save data lives in localStorage on the current browser/device; it does not synchronize across devices.
- Original procedural minor-key chiptune music (menu, stage and boss themes with crossfades) and synthesized effects use the Web Audio API. No external audio samples or copyrighted recordings are bundled.

## Timed bosses

Bosses spawn at **02:00, 04:00, 06:00, 08:00, 10:00**, then repeat every two minutes in every mode. The clock uses elapsed simulation time, independently of difficulty pace and Speedrun's countdown. At each signal, regular hordes disperse and stop spawning for six seconds. Boss HP bars and a distinct faster, darker boss score activate for the encounter.

The rotation is Panzersoldat → Margwa → Pentagon Thief → Megaton → George A. Romero. All defeated bosses guarantee a gold-containing evolution chest **and a reward bundle**: a reward chest that spills Tier 2 gear (Tier 3 from the third encounter or after a phase-two kill), a rare potion, a second potion, a key and gold, plus an XP burst worth about one level. Megaton grants both after its last half is defeated. If a previous boss survives to the next signal, both encounters remain active and have separate health bars. Survival missions require the final timed boss to be defeated; Speedrun still fails when its countdown expires.

| Boss | Mechanics |
|---|---|
| Panzersoldat | Armor, claw drag, telegraphed directional flame cone |
| Margwa | Three heads; only glowing-mouth windows accept damage |
| Pentagon Thief | Steals the primary weapon and tries to escape in 12 seconds |
| Megaton | Radioactive blasts; Bomber and Blaster split phase |
| George A. Romero | Scaling HP, enrage on hit, Wunderwaffe reward |

These are unofficial fan-inspired boss names. The project is not affiliated with or endorsed by the owners of any referenced franchise. Artwork, music, and implementation are original; no franchise assets are included.

## Class skills and combat

Every class has a distinct original pixel sprite, visible equipment, and direction-aware held weapon animation. Weapons rotate independently of body facing to the precise target angle. Greatswords sweep through wide arc hitboxes; daggers cross-slash; holy swords and pitchforks thrust into narrow world-space hitboxes. Hits apply directional knockback and chainsaw/dagger hits bleed over time.

| Class | Starter | Signature skill (E) | Base cooldown |
|---|---|---|---|
| Soldier | Assault Rifle | Tactical Airdrop: delayed crushing supply crate; collectible 6s rapid-fire buff | 22s |
| Warrior | Greatsword | Whirlwind Strike: full-circle damage and knockback | 15s |
| Archer | Longbow | Arrow Rain: area volley after 1s | 18s |
| Rogue | Dual Daggers | Shadow Dash: teleport through enemies, 1.5s immunity, bleeding trail | 14s |
| Paladin | Holy Sword + Holy Circle | Divine Aegis: 4s immunity and expanding damage aura | 24s |
| Mage | Fireball / Arcane Staff | Supernova: expanding incendiary ring | 20s |
| Ninja | Shuriken | Shadow Clones: two movement/attack-mirroring clones for 6s | 24s |
| Farmer | Pitchfork | Harvest Bounty: marked enemies guarantee 3x gold and XP at death | 18s |
| Arbalist | Heavy Crossbow | Ballista Bolt: giant armor-piercing screen-crossing bolt | 16s |

Class skills can be ranked up in level-up choices. Hourglass reduces active cooldowns 8% per rank. Compass extends gem pull, Plate reduces damage, Boots boost speed and dodge, Crit Lens increases critical chance and multiplier, and Life Steal Medallion rolls healing on each kill. Battery remains available for damage/evolutions. Added Chain Saw and Necromancy Orb; tornadoes pull enemies, Thunderbolts select among high-HP on-screen targets, and robot companions fire lasers. **Robot Sword** (a blade-arm bot that dashes in and carves directional arcs) and **Robot Gun** (a hovering turret with recoil, muzzle flash and slug bursts) are level-up skills that evolve with Plate Armor and Hourglass respectively.

## Architecture

Native ES modules, HTML5 Canvas 2D, fixed 60 Hz simulation with catch-up limits. `Player.js`, `EnemyManager.js`, `WeaponSystem.js`, `UI.js`, and `FXManager.js` separate the main systems. `SpatialHash.js` uses typed-array linked cell lists for targeting and collision queries. Enemy, projectile, pickup, particle and floating-text pools have fixed capacities. Structured-stage navigation uses a shared breadth-first flow field, invalidated by destroyed cover and stabilized portals. BossDirector.js owns exact timed signals, ClassSkills.js owns skill cooldowns and timed effects, Combat.js owns geometric hit tests, and WeaponVisuals.js owns rotated equipment animation. Sprites are drawn once into cached small canvases. Rendering culls off-screen enemies and pickups.

The enemy pool holds **1,800 simultaneous enemies**. This is a capacity, not a promise of 60 FPS on every device. Actual performance depends on browser, hardware, visible entities and active effects. Live PixelFX simulations are capped at six concurrent instances (priority effects evict the oldest). v2.3 effects are pre-rendered once into frame caches and replayed with `drawImage`, so frequent effects (robot swings, muzzle flashes, critters, loot beams, potions) stay cheap. `AmbientManager.js` pools critters; `Weather.js` runs rain/storms; `PetManager.js`, `RobotManager.js` and `VoxelModels.js` own the squad, weapon mounts and voxel art; `BotManager.js` (AI squadmates), `RescueManager.js` (distress/evac), `StoryManager.js` + `story.js` (narrative); `BossMoves.js` owns telegraphed boss attacks; obstacles live in a 128 px spatial grid so collision stays cheap as props increase; `src/net/` owns online co-op: `PeerLink.js` (PeerJS-cloud signaling + WebRTC data channels, and a BroadcastChannel link for local tabs), `NetCodec.js` (binary snapshots ~20/s and guest input frames) and `OnlineSession.js` (lobby, host-authoritative simulation, guest prediction/interpolation, level-up sync, disconnects). The host's game runs every survivor's arsenal and companions; guests move their own survivor locally and render the host's world. (`ProgressionMap.js` + `Expedition.js` run the v3.3 roguelike structure; `ZombieModels.js` and `Anim.js` hold the procedural animation. (`Multiplayer.js` is the retired v2.3 presence-co-op transport, kept for its tests.) `Audio.js` runs menu, stage and boss tracks on separate buses with 1.6-second crossfades.

## PixelFX

`FXManager.js` directly imports the actual [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx) core and effects. `createFx`, `createFrame`, `clearFrame` and `composite` update and render live procedural explosions, lightning, holy rings, tornadoes, bullet impacts and disintegration. v2.3 adds critters (bat, bird, butterfly, flying skull, eyeball), chest-open, loot-beam, potion, collect-burst, sword-slash, SMG muzzle, warp-in/out, haste, rage and the arcane portal. v3.0 adds impacts/shield-block and scifi/force-field for the Aegis Shield. v2.4 adds weather/rain, impacts/ground-slam, hit-spark, blunt-hit and nature/quake. These are baked into cached frames at idle time. Vendored modules allow the game to run without a CDN dependency. Source licenses and notices remain in `vendor/pixelfx/`.

## Hosting

This project is a static website. On GitHub: **Settings → Pages → Deploy from a branch → main → / (root)**. It can also be served on any static host. No API keys, database, accounts, payments or backend are required. Optional Google Fonts have system-font fallbacks. Solo play needs no third-party network calls. Online co-op uses the free public PeerJS matchmaking server (`0.peerjs.com`) only to introduce players, then a direct WebRTC connection between browsers (public Google STUN and PeerJS TURN relays help through routers). As with any peer-to-peer game, players in the same room can see each other's IP address.

## Credits

Creator: **Georgia Rachel**. Original game sprites and procedural music. PixelFX: Patch contributors, MIT; included effects/core also acknowledge Hugo Duprez / Sprite Fusion and rehan-remade / Hollow Crown where applicable. See `THIRD_PARTY_NOTICES.md`.

Development history uses actual creation dates. Project status and verification notes are maintained in `PROJECT_MEMORY.md`.

