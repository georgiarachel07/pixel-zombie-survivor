// v3.3 Expedition — a Shape of Dreams-style roguelike run.
// Each sector has a star chart of arena nodes. The squad picks a path one node at a time: hordes, elite
// champions, forges, shrines, merchants, blood altars and medical-camp rescues, ending at the Sector Boss.
// Only the boss's death opens a portal; stepping in plays a short cutscene and drops the squad into a new,
// randomly chosen biome with tougher enemies. After the final sector: extract, or loop the Rift.
import { ProgressionMap } from "./ProgressionMap.js?v=3.3.0";
import { NODE_TYPES, EXPEDITION, BIOME_POOL, BOSS_SCHEDULE, ESSENCES, ESSENCE_RARITY, rollEssence, POTIONS, WEAPONS, HEROES, STAGES } from "./data.js?v=3.3.0";
import { seeded } from "./World.js?v=3.3.0";
import { DATAPADS } from "./story.js?v=3.3.0";
import { drawHero } from "./Sprites.js?v=3.3.0";
import { drawHeldWeapon } from "./WeaponVisuals.js?v=3.3.0";
import { baked, drawBakedFrame } from "./FXManager.js?v=3.3.0";

export const CENTER = { x: 2048, y: 2048 };
export const STATION = { x: 2048, y: 1968 };
export const BEACON = { x: 2048, y: 2128 };
const BOSS_ORDER = ["panzer", "margwa", "george", "thief", "megaton"];
const SOLDIER = HEROES.find((h) => h.id === "soldier");

export class Expedition {
  constructor(game, biome = "forest", rand = Math.random) {
    this.g = game;
    this.rand = rand;
    this.sector = 1;
    this.loop = 0;
    this.sectors = EXPEDITION.sectors;
    this.biome = STAGES[biome] ? biome : "forest";
    this.phase = "chart";
    this.node = null;
    this.objective = null;
    this.cleared = 0;
    this.guards = [];
    this.props = [];
    this.used = {};
    this.cut = 0;
    this.newMap();
    this.applyScaling();
  }
  newMap() {
    this.map = new ProgressionMap((this.rand() * 2 ** 31) >>> 0, { layers: EXPEDITION.layers, sector: this.sector });
  }
  /** How deep the squad is: sectors, loops and nodes cleared all push enemy scaling up. */
  get depth() {
    const done = this.map ? this.map.nodes.filter((n) => n.done).length : 0;
    return this.sector - 1 + this.loop * this.sectors + done * 0.12;
  }
  applyScaling() {
    const d = this.depth,
      L = this.loop;
    this.g.scaling = {
      depth: Math.floor(d),
      hp: 1 + d * 0.32 + L * 1.4,
      bossHp: 1 + d * 0.28 + L * 1.8,
      speed: 1 + Math.min(0.35, d * 0.045 + L * 0.08),
      damage: 1 + d * 0.13 + L * 0.45,
      armor: Math.floor(d / 2) + L * 2,
    };
  }
  /** EnemyManager asks this before running the horde spawner. */
  get spawning() {
    const o = this.objective;
    if (this.phase !== "fight" || !o || !o.spawn) return false;
    if (o.delay > 0) return false;
    if (o.kind === "kills" || o.kind === "elites") return o.kills < o.quota;
    return true;
  }
  get spawnRate() {
    return this.objective?.rate || 1;
  }
  hudLine() {
    const n = this.node,
      t = n ? NODE_TYPES[n.type] : null,
      o = this.objective,
      where = `SECTOR ${this.sector}/${this.sectors}${this.loop ? ` · LOOP ${this.loop}` : ""} · ${STAGES[this.biome]?.name || this.biome}`;
    if (this.phase === "chart") return `${where} · CHART YOUR ROUTE`;
    if (this.phase === "portal") return `${where} · BOSS DOWN · ENTER THE PORTAL`;
    if (this.phase === "cleared") return `${where} · ${t?.name.toUpperCase() || ""} CLEARED · WALK INTO THE RIFT BEACON`;
    if (!o) return where;
    if (o.kind === "kills") return `${where} · ${t.name.toUpperCase()} · ${Math.min(o.kills, o.quota)}/${o.quota}`;
    if (o.kind === "elites") return `${where} · ELITES ${o.elitesLeft} LEFT · ${Math.min(o.kills, o.quota)}/${o.quota}`;
    if (o.kind === "defend") return `${where} · HOLD THE CAMP · EVAC FLARE IN ${Math.ceil(o.time)}s`;
    if (o.kind === "boss") return `${where} · ${o.delay > 0 ? "THE WARDEN APPROACHES" : "DEFEAT THE SECTOR BOSS"}`;
    return where;
  }
  diag() {
    return { phase: this.phase, sector: this.sector, loop: this.loop, biome: this.biome, node: this.node?.type || null, objective: this.objective ? { ...this.objective } : null, depth: +this.depth.toFixed(2), shards: this.g.shards || 0 };
  }

  // ───────────────────────── chart / nodes ─────────────────────────
  openChart() {
    this.phase = "chart";
    this.g.state = "chart";
    this.g.input.clear?.();
    this.g.ui.chart?.();
  }
  choose(id) {
    if (this.phase !== "chart") return false;
    const node = this.map.choose(id);
    if (!node) return false;
    this.enterNode(node);
    return true;
  }
  /** Build a fresh arena for the node and place the squad in it. */
  enterNode(node) {
    const g = this.g,
      first = !this.map.nodes.some((n) => n.done);
    this.node = node;
    this.used = {};
    this.sold = [];
    this.guards = [];
    this.props = [];
    g.world = g.newWorld(this.biome, (this.map.seed + node.id * 7919) >>> 0);
    for (const o of [...g.world.obstacles]) if (o.kind === "portal") g.world.removeObstacle(o);
    g.world.portals.length = 0;
    // clear the last arena
    for (const e of g.enemies.pool) e.active = false;
    g.enemies.count = 0;
    for (const q of g.enemies.projectiles) q.active = false;
    for (const q of g.enemies.pools) q.life = 0;
    for (const c of g.enemies.corpses) c.t = 9;
    for (const q of g.pickups.pool) q.active = false;
    if (g.rescue) {
      g.rescue.civilians.length = 0;
      g.rescue.evac = null;
      g.rescue.timer = Infinity;
    }
    this.placeSquad(CENTER.x, CENTER.y + 40);
    const t = node.type,
      d = this.depth,
      co = g.members?.length > 1 ? 1 + (g.members.length - 1) * 0.5 : 1;
    if (t === "combat") this.objective = { kind: "kills", quota: Math.round((34 + d * 9) * co), kills: 0, spawn: true, rate: 1 + d * 0.06 };
    else if (t === "elite") {
      this.objective = { kind: "elites", quota: Math.round((22 + d * 6) * co), kills: 0, spawn: true, rate: 0.9, elitesLeft: 0, delay: 1.2 };
      this.spawnElites(2 + Math.min(3, Math.floor(d / 1.5)));
    } else if (t === "boss") this.objective = { kind: "boss", spawn: true, rate: 0.45, delay: 2.5, bossSpawned: false };
    else if (t === "rescue") {
      this.objective = { kind: "defend", time: 40 + Math.min(20, d * 3), spawn: true, rate: 1.25 + d * 0.05 };
      this.buildCamp(true);
    } else this.objective = { kind: "event" };
    // a lost data-pad sometimes lies somewhere in a combat arena (Codex collectible)
    if ((t === "combat" || t === "elite" || t === "rescue") && this.rand() < 0.3 && !g.isGuest) {
      const found = g.save?.data?.codex?.pads || [],
        pad = Object.keys(DATAPADS).find((id) => !found.includes(id));
      if (pad) {
        const a = this.rand() * Math.PI * 2,
          pt = g.world.safePoint(CENTER.x + Math.cos(a) * 260, CENTER.y + Math.sin(a) * 200, 8);
        g.pickups.drop(pt.x, pt.y, "datapad", 1, { item: pad });
      }
    }
    this.phase = t === "forge" || t === "shrine" || t === "merchant" || t === "altar" ? "cleared" : "fight";
    if (this.phase === "cleared") {
      // event nodes are "cleared" on arrival: use the station, then walk into the rift beacon
      this.beacon = { ...BEACON };
      this.map.complete();
      this.cleared++;
    } else this.beacon = null;
    g.state = "playing";
    g.accumulator = 0;
    g.ui.overlay.innerHTML = "";
    g.ui.dock?.(true);
    if (first) g.story?.banner(this.biome);
    g.toast(`${NODE_TYPES[t].icon} ${NODE_TYPES[t].name.toUpperCase()} · ${NODE_TYPES[t].desc}`, 3.5);
    g.fx.flash = 0.25;
    g.fx.play?.("warp-in", g.player.x, g.player.y, { priority: true });
    g.audio.effect("portal");
    this.applyScaling();
  }
  placeSquad(x, y) {
    const g = this.g,
      ms = g.members || [{ player: g.player }];
    ms.forEach((m, i) => {
      const p = m.player,
        s = g.world.safePoint(x + (i - (ms.length - 1) / 2) * 26, y, p.radius || 8);
      p.x = s.x;
      p.y = s.y;
      m.tp = ((m.tp || 0) + 1) & 255;
      for (const c of [...(m.robots?.list || []), ...(m.pets?.list || [])]) {
        c.x = p.x + (c.slot?.x || 0);
        c.y = p.y + (c.slot?.y || 0);
      }
      for (const r of Object.values(m.weapons?.robots || {})) {
        r.x = p.x;
        r.y = p.y - 20;
      }
    });
    for (const b of g.bots?.list || []) {
      b.x = x + (this.rand() - 0.5) * 60;
      b.y = y + 24;
    }
  }
  spawnElites(n) {
    const g = this.g,
      o = this.objective;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        type = ["armored", "sprinter", "toxic", "bloater", "screamer"][i % 5],
        e = g.enemies.spawn(type, CENTER.x + Math.cos(a) * 230, CENTER.y + Math.sin(a) * 170);
      if (!e) continue;
      e.elite = true;
      e.maxHp *= 4;
      e.hp = e.maxHp;
      e.damage *= 1.4;
      e.radius += 2;
      e.rise = 0;
      o.elitesLeft++;
    }
  }

  // ───────────────────────── per-frame ─────────────────────────
  update(dt) {
    const g = this.g,
      o = this.objective;
    if (o?.delay > 0) o.delay -= dt;
    if (this.phase === "fight" && o) {
      if (o.kind === "boss" && !o.bossSpawned && o.delay <= 0) this.spawnBoss();
      if (o.kind === "defend") {
        o.time -= dt;
        this.updateGuards(dt);
        if (o.time <= 0) this.clearNode();
      }
      if ((o.kind === "kills" && o.kills >= o.quota) || (o.kind === "elites" && o.kills >= o.quota && o.elitesLeft <= 0)) {
        o.mop = (o.mop || 0) + dt;
        // the last stragglers: finish them, or after a few seconds they crumble
        if (g.enemies.count === 0 || o.mop > 6) this.clearNode();
      }
    } else if (this.phase === "cleared" && this.beacon) {
      if (o?.kind === "defend") this.updateGuards(dt);
      for (const m of g.members || [{ player: g.player }])
        if (!m.player.dead && !m.player.downed && Math.hypot(m.player.x - this.beacon.x, m.player.y - this.beacon.y) < 22) {
          this.leaveNode();
          break;
        }
    } else if (this.phase === "portal" && this.portal) {
      for (const m of g.members || [{ player: g.player }])
        if (!m.player.dead && !m.player.downed && Math.hypot(m.player.x - this.portal.x, m.player.y - this.portal.y) < 26) {
          this.usePortal();
          break;
        }
    }
  }
  onKill(e) {
    const o = this.objective;
    if (!o || this.phase !== "fight") return;
    if (!e.boss && !e.half) o.kills = (o.kills || 0) + 1;
    if (e.elite) {
      o.elitesLeft = Math.max(0, (o.elitesLeft || 0) - 1);
      this.g.pickups.drop(e.x, e.y, "essence", 1, { item: rollEssence(this.rand, "rare") });
      this.g.pickups.drop(e.x + 8, e.y, "shard", 1);
    }
    if (o.kind === "boss" && ((e.boss && e.type !== "megaton") || (e.half && !this.g.enemies.pool.some((x) => x.active && x.half)))) this.bossDown(e);
  }
  spawnBoss() {
    const g = this.g,
      o = this.objective,
      type = BOSS_ORDER[(this.sector - 1 + this.loop * 2) % BOSS_ORDER.length],
      e = g.enemies.spawn(type, CENTER.x, CENTER.y - 170);
    o.bossSpawned = true;
    o.bossType = type;
    if (e) {
      e.timed = false;
      g.fx.play?.("warp-in", e.x, e.y, { priority: true });
    }
    g.bots?.onBoss?.();
  }
  bossDown(e) {
    const g = this.g;
    // the horde collapses with its warden
    for (const z of g.enemies.pool) if (z.active && !z.boss && !z.half) g.enemies.kill(z);
    this.objective.kills = 0;
    this.phase = "portal";
    g.pickups.drop(e.x, e.y + 10, "essence", 1, { item: rollEssence(this.rand, this.loop ? "legendary" : "epic") });
    for (let i = 0; i < 3; i++) g.pickups.drop(e.x - 8 + i * 8, e.y + 6, "shard", 1);
    this.rewardXP(1.2);
    g.save?.codexAdd?.("bosses");
    this.map.complete();
    this.cleared++;
    // the portal materialises at the centre of the arena — the only way on
    const pt = g.world.safePoint(CENTER.x, CENTER.y - 20, 18),
      portal = g.world.add("portal", pt.x - 18, pt.y - 12, 36, 24, Infinity);
    Object.assign(portal, { dynamic: true, expedition: true, state: "ready", unlocked: true, spawnedAt: g.time });
    this.portal = { x: pt.x, y: pt.y, o: portal };
    g.fx.flash = 0.3;
    g.fx.play?.("portal", pt.x, pt.y, { priority: true });
    g.toast("THE WARDEN FALLS · A PORTAL TEARS OPEN AT THE CENTRE", 4);
  }
  clearNode() {
    const g = this.g,
      o = this.objective,
      t = this.node?.type,
      d = this.depth;
    if (this.phase !== "fight") return;
    for (const z of g.enemies.pool) if (z.active && !z.boss && !z.half) g.enemies.kill(z);
    this.phase = "cleared";
    this.map.complete();
    this.cleared++;
    g.runGold += Math.round(15 + d * 6);
    g.pickups.drop(CENTER.x + 14, CENTER.y, "shard", t === "elite" ? 2 : 1);
    if (t === "combat" && this.rand() < 0.35) g.pickups.drop(CENTER.x - 14, CENTER.y, "essence", 1, { item: rollEssence(this.rand) });
    if (t === "rescue") this.campRewards();
    this.rewardXP(t === "elite" ? 0.7 : 0.45);
    // vacuum up the room's loot (Shape of Dreams-style room clear)
    for (const q of g.pickups.pool) if (q.active) q.magnetized = true;
    this.beacon = { ...BEACON };
    g.fx.play?.("warp-in", BEACON.x, BEACON.y, { priority: true });
    g.audio.effect("chest");
    g.toast(`${NODE_TYPES[t]?.name.toUpperCase() || "NODE"} CLEARED · WALK INTO THE RIFT BEACON TO CHART YOUR NEXT MOVE`, 3.5);
  }
  rewardXP(k) {
    const p = this.g.player;
    if (!p.capped) p.addXP(p.need * k);
  }
  leaveNode() {
    this.beacon = null;
    this.g.fx.play?.("warp-out", this.g.player.x, this.g.player.y, { priority: true });
    this.openChart();
  }
  usePortal() {
    const g = this.g;
    if (this.phase !== "portal") return;
    this.phase = "cutscene";
    this.portal = null;
    g.fx.play?.("warp-out", g.player.x, g.player.y, { priority: true });
    const last = this.sector >= this.sectors,
      next = last ? null : this.pickBiome(),
      boss = this.objective?.bossType;
    this.pendingBiome = next;
    this.cut++;
    g.state = "cutscene";
    g.story.cutscene(this.cutsceneScript(boss, next, last), () => (last ? this.finale() : this.nextSector()));
  }
  pickBiome() {
    const pool = BIOME_POOL.filter((b) => b !== this.biome);
    return pool[(this.rand() * pool.length) | 0];
  }
  cutsceneScript(boss, next, last) {
    const bossName = BOSS_SCHEDULE.find((b) => b.type === boss)?.name || "The warden",
      g = this.g,
      lines = [
        { who: "radio", text: `Dispatch: ${bossName} is down. The rift is folding — you're riding it out.` },
        { who: "hero", text: last ? "That was the last warden. I can see the evac lights." : `Where does this one go?` },
      ];
    if (!last) lines.push({ who: "radio", text: `Readings say ${STAGES[next]?.name || next}. It's worse in there. Stay together.` });
    else lines.push({ who: "radio", text: this.loop ? "The Rift is still open. You could go around again… stronger, deeper." : "Evac is standing by — or the Rift loops back to Sector 1 if you want to push." });
    return { title: last ? "THE LAST WARDEN" : `SECTOR ${this.sector} CLEARED`, boss, next, lines, hero: g.player.hero };
  }
  nextSector() {
    const g = this.g;
    if (this.sector >= 1) g.save?.codexAdd?.("sectors");
    this.sector++;
    this.biome = this.pendingBiome || this.pickBiome();
    this.newMap();
    this.applyScaling();
    this.openChart();
    g.toast(`SECTOR ${this.sector} · ${STAGES[this.biome].name.toUpperCase()} · ENEMIES GROW STRONGER`, 4);
  }
  finale() {
    this.g.save?.codexAdd?.("sectors");
    this.phase = "finale";
    this.g.state = "chart";
    this.g.ui.finale?.();
  }
  /** Loop the Rift: back to Sector 1 with heavily scaled enemies and no level cap. */
  enterLoop() {
    const g = this.g;
    this.loop++;
    g.save?.codexAdd?.("loops");
    this.sector = 0;
    this.pendingBiome = this.pickBiome();
    for (const m of g.members || [{ player: g.player }]) m.player.levelCap = Infinity;
    this.nextSector();
    g.toast(`RIFT LOOP ${this.loop} · NO LEVEL CAP · THE DEAD REMEMBER YOU`, 4);
  }
  extract() {
    this.g.save?.codexAdd?.("extracted");
    this.phase = "done";
    this.g.end(true);
  }

  // ───────────────────────── medical camp (rescue node) ─────────────────────────
  /** Field hospital: voxel tent with a red cross, sandbag walls, supply crates, two armed guards, patients. */
  buildCamp(withPatients) {
    const g = this.g,
      W = g.world,
      cx = CENTER.x,
      cy = CENTER.y - 60,
      add = (kind, x, y, w, h) => {
        const o = W.add(kind, x, y, w, h, Infinity);
        o.custom = true;
        this.props.push(o);
        return o;
      };
    // clear generated props off the camp footprint
    for (const o of [...W.obstacles]) if (!o.custom && Math.abs(o.x + o.w / 2 - cx) < 130 && Math.abs(o.y + o.h / 2 - cy) < 90) W.removeObstacle(o);
    add("tent", cx - 32, cy - 22, 64, 30);
    for (const [dx, dy] of [[-96, -40], [-96, -12], [-96, 16], [80, -40], [80, 16], [-60, 44], [44, 44]]) add("sandbag", cx + dx, cy + dy, 18, 9);
    add("medcrate", cx - 58, cy - 6, 14, 12);
    add("medcrate", cx + 46, cy - 4, 14, 12);
    add("lantern", cx + 34, cy - 30, 4, 4);
    W.bakeNavigation?.();
    this.guards = [-1, 1].map((s, i) => ({
      x: cx + s * 74,
      y: cy + 26,
      hero: SOLDIER,
      aimAngle: s < 0 ? Math.PI : 0,
      moving: false,
      cool: 0.3 + i * 0.2,
      animSeed: i * 2.3,
      weaponAnimation: null,
      isGuard: true,
    }));
    if (withPatients && g.rescue) {
      for (let i = 0; i < 3; i++) {
        const c = g.rescue.spawnQuiet?.({ x: cx - 24 + i * 24, y: cy + 34 });
        if (c) c.state = "camp";
      }
    }
  }
  updateGuards(dt) {
    const g = this.g;
    for (const gd of this.guards) {
      if (gd.weaponAnimation) gd.weaponAnimation.age += dt;
      gd.cool -= dt;
      const t = g.enemies.hash.nearest?.(gd.x, gd.y, 240);
      if (!t) continue;
      gd.aimAngle = Math.atan2(t.y - gd.y, t.x - gd.x);
      if (gd.cool > 0) continue;
      gd.cool = 0.42;
      g.enemies.hit(t, 16 * (1 + this.depth * 0.18));
      gd.weaponAnimation = { id: "rifle", angle: gd.aimAngle, age: 0, duration: 0.25, kind: "ranged" };
      const l = g.weapons?.lasers?.find((q) => q.life <= 0);
      if (l) Object.assign(l, { x: gd.x + Math.cos(gd.aimAngle) * 18, y: gd.y - 2 + Math.sin(gd.aimAngle) * 18, tx: t.x, ty: t.y, life: 0.07, color: "#ffe4a0" });
    }
  }
  campRewards() {
    const g = this.g,
      saved = (g.rescue?.civilians || []).filter((c) => c.state === "camp" && c.hp > 0);
    for (const c of saved) {
      c.state = "delivered";
      c.t = 0;
      g.rescue.reward?.(c);
    }
    g.fx.emit?.("holy", CENTER.x, CENTER.y - 60, 0, 0, true);
    g.fx.ring?.(CENTER.x, CENTER.y - 60, 80, "#ff6b6b", 1);
    g.toast(`EVAC FLARE! ${saved.length}/3 PATIENTS EXTRACTED`, 4);
    if (!saved.length) return;
    g.pickups.drop(CENTER.x - 20, CENTER.y - 30, "potion", 1, { item: "bigheal" });
    g.pickups.drop(CENTER.x + 20, CENTER.y - 30, "potion", 1, { item: ["haste", "recharge", "magnet", "overdrive"][(this.rand() * 4) | 0] });
    if (saved.length >= 2) for (const m of g.members || [g.local]) if (m && !m.player.dead) m.pendingPicks = (m.pendingPicks || 0) + 1;
    if (saved.length >= 3 && g.bots && g.bots.list.length < 3) {
      const taken = new Set([...(g.members || []).map((m) => m.player.hero.id), ...g.bots.list.map((b) => b.hero.id)]),
        hero = HEROES.find((h) => !taken.has(h.id) && !h.unlock) || HEROES[1],
        b = g.bots.make(hero, g.bots.list.length);
      b.x = CENTER.x;
      b.y = CENTER.y - 20;
      g.bots.list.push(b);
      g.bots.say?.(b, "You got us out. I'm with you now.");
      g.toast(`${hero.name.toUpperCase()} JOINS THE SQUAD`, 3);
    } else if (saved.length >= 2) g.toast("FREE UPGRADE FOR EVERY SURVIVOR · PICK IT IN THE DOCK", 3);
  }

  // ───────────────────────── stations (forge / shrine / merchant / altar) ─────────────────────────
  get station() {
    const t = this.node?.type;
    return t === "forge" || t === "shrine" || t === "merchant" || t === "altar" ? t : null;
  }
  nearStation(p) {
    return this.station && Math.hypot(p.x - STATION.x, p.y - STATION.y) < 44;
  }
  /** [E] next to a station opens its panel. Returns true if the press was used. */
  interact(m) {
    if (!this.nearStation(m.player)) return false;
    if (m === this.g.local) this.g.ui.station?.(this.station);
    else this.g.net?.tellStation?.(m, this.station);
    return true;
  }
  /** Seeded merchant stock (identical on every client). */
  stock() {
    const r = seeded((this.map.seed ^ ((this.node?.id || 0) * 2654435761)) >>> 0),
      items = [];
    for (let i = 0; i < 3; i++) {
      const id = rollEssence(r, i === 2 ? "rare" : "common");
      items.push({ kind: "essence", id, price: Math.round(ESSENCE_RARITY[ESSENCES[id].rarity].price * (1 + this.depth * 0.15)) });
    }
    items.push({ kind: "potion", id: "bigheal", price: Math.round(35 * (1 + this.depth * 0.1)) });
    items.push({ kind: "potion", id: ["haste", "magnet", "recharge", "overdrive", "iron"][(r() * 5) | 0], price: Math.round(30 * (1 + this.depth * 0.1)) });
    return items;
  }
  /**
   * Apply a station action for a squad member (local UI, or a guest's request on the host).
   * Returns a short result message, or null if the action was refused.
   */
  eventAction(m, action, arg) {
    const g = this.g,
      p = m.player,
      used = (this.used[m.slot || 0] ||= {}),
      W = m.weapons;
    switch (action) {
      case "upgrade": {
        const w = W.weapons.find((x) => x.id === arg);
        if (!w || w.level >= 5 || (g.shards || 0) < 2) return null;
        g.shards -= 2;
        w.level++;
        if (w.level >= 5 && !w.evolved) w.evolved = true;
        return `${WEAPONS[w.id].name} → LV ${w.level}${w.evolved ? " · EVOLVED" : ""}`;
      }
      case "refine": {
        const inv = m.essences || [],
          i = inv.indexOf(arg);
        if (i < 0 || (g.shards || 0) < 3) return null;
        const order = ["common", "rare", "epic", "legendary"],
          r = order[Math.min(3, order.indexOf(ESSENCES[arg].rarity) + 1)];
        g.shards -= 3;
        inv[i] = rollEssence(this.rand, r);
        return `REFINED INTO ${ESSENCES[inv[i]].name.toUpperCase()}`;
      }
      case "heal": {
        if (used.shrine) return null;
        used.shrine = true;
        for (const x of g.members || [m]) {
          x.player.hp = x.player.maxHp;
          if (x.weapons?.shield) x.weapons.shield.charges = x.weapons.shield.max;
        }
        for (const b of g.bots?.list || []) if (!b.dead) b.hp = b.maxHp;
        return "THE SQUAD IS RESTORED";
      }
      case "bless": {
        if (used.shrine) return null;
        used.shrine = true;
        p.damage *= 1.12;
        p.levelCap = (p.levelCap ?? 30) + 3;
        return "BLESSED · +12% DAMAGE · LEVEL CAP +3";
      }
      case "curse": {
        if (used.shrine) return null;
        used.shrine = true;
        p.maxHp = Math.round(p.maxHp * 0.78);
        p.hp = Math.min(p.hp, p.maxHp);
        (m.essences ||= []).push(rollEssence(this.rand, "legendary"));
        return "CURSED · -22% MAX HP · A LEGENDARY ESSENCE";
      }
      case "buy": {
        const item = this.stock()[arg];
        if (!item || this.sold.includes(arg) || g.runGold < item.price) return null;
        g.runGold -= item.price;
        this.sold.push(arg);
        if (item.kind === "essence") (m.essences ||= []).push(item.id);
        else p.drink?.(item.id);
        return `BOUGHT ${(item.kind === "essence" ? ESSENCES[item.id].name : POTIONS[item.id]?.name || item.id).toUpperCase()}`;
      }
      case "blood": {
        if (used.altarBlood || p.hp < 12) return null;
        used.altarBlood = true;
        p.hp = Math.max(1, Math.round(p.hp * 0.65));
        (m.essences ||= []).push(rollEssence(this.rand, "epic"));
        return "BLOOD GIVEN · AN EPIC ESSENCE";
      }
      case "tithe": {
        if (used.altarShard || (g.shards || 0) < 2) return null;
        used.altarShard = true;
        g.shards -= 2;
        (m.essences ||= []).push(rollEssence(this.rand, "rare"));
        return "SHARDS OFFERED · A RARE ESSENCE";
      }
      case "socket": {
        // arg = { essence index, weapon id }
        const inv = m.essences || [],
          w = W.weapons.find((x) => x.id === arg?.w),
          id = inv[arg?.i];
        if (!w || !id || (w.mods ||= []).length >= 3) return null;
        inv.splice(arg.i, 1);
        w.mods.push(id);
        return `${ESSENCES[id].name} → ${WEAPONS[w.id].name}`;
      }
      case "unsocket": {
        const w = W.weapons.find((x) => x.id === arg?.w),
          id = w?.mods?.[arg?.s];
        if (!id) return null;
        w.mods.splice(arg.s, 1);
        (m.essences ||= []).push(id);
        return `${ESSENCES[id].name} returned to your satchel`;
      }
    }
    return null;
  }

  // ───────────────────────── network ─────────────────────────
  netState() {
    const o = this.objective;
    return {
      ph: this.phase,
      sec: this.sector,
      lp: this.loop,
      bi: this.biome,
      node: this.node?.id ?? null,
      obj: o ? { kind: o.kind, quota: o.quota, kills: o.kills, time: o.time, elitesLeft: o.elitesLeft, delay: o.delay, bossType: o.bossType } : null,
      beacon: this.beacon,
      portal: this.portal ? { x: this.portal.x, y: this.portal.y } : null,
      shards: this.g.shards || 0,
      map: this.map.state(),
      cut: this.cut,
      pend: this.pendingBiome || null,
      sold: this.sold || [],
      guards: this.guards.map((gd) => [Math.round(gd.aimAngle * 100) / 100, gd.weaponAnimation ? Math.round(gd.weaponAnimation.age * 100) / 100 : -1]),
    };
  }
  /** Guest: mirror the host's expedition state (the host runs the logic). */
  applyNet(st) {
    const g = this.g;
    if (!st) return;
    if (st.map.seed !== this.map.seed) this.map = ProgressionMap.from(st.map);
    else {
      this.map.current = st.map.current;
      for (const n of this.map.nodes) n.done = st.map.done.includes(n.id);
    }
    const nodeChanged = st.node !== (this.node?.id ?? null) || st.bi !== this.biome;
    this.sector = st.sec;
    this.loop = st.lp;
    this.biome = st.bi;
    this.node = st.node === null ? null : this.map.get(st.node);
    this.objective = st.obj;
    this.beacon = st.beacon;
    this.portal = st.portal;
    this.sold = st.sold;
    this.pendingBiome = st.pend;
    g.shards = st.shards;
    if (nodeChanged) {
      this.props = [];
      this.guards = [];
      if (this.node?.type === "rescue") this.buildCampProps();
    }
    st.guards?.forEach(([a, age], i) => {
      const gd = this.guards[i];
      if (!gd) return;
      gd.aimAngle = a;
      gd.weaponAnimation = age >= 0 ? { id: "rifle", angle: a, age, duration: 0.25, kind: "ranged" } : null;
    });
    const prev = this.phase;
    this.phase = st.ph;
    if (st.ph === "chart" && (prev !== "chart" || !g.ui.overlay.querySelector(".star-chart"))) {
      g.state = "chart";
      g.ui.chart?.();
    } else if (st.ph === "finale" && prev !== "finale") {
      g.state = "chart";
      g.ui.finale?.();
    } else if (st.ph === "cutscene" && st.cut !== this.cut) {
      this.cut = st.cut;
      g.state = "cutscene";
      const last = !st.pend;
      g.story.cutscene(this.cutsceneScript(st.obj?.bossType, st.pend, last), () => {});
    } else if ((st.ph === "fight" || st.ph === "cleared" || st.ph === "portal") && (g.state === "chart" || g.state === "cutscene")) {
      g.state = "playing";
      g.ui.overlay.innerHTML = "";
      g.story?.closeCutscene?.();
    }
    this.cut = st.cut;
  }
  /** Guest: camp props without patients (patients arrive in the snapshot). */
  buildCampProps() {
    this.buildCamp(false);
  }

  // ───────────────────────── drawing ─────────────────────────
  draw(ctx, cx, cy, time) {
    for (const o of this.props) if (o.active !== false) drawProp(ctx, o, o.x - cx, o.y - cy, time);
    for (const gd of this.guards) {
      drawHero(ctx, gd.hero, gd.x - cx, gd.y - cy, time, false, 1, gd.aimAngle, false, { entity: gd, holding: true });
      drawHeldWeapon(ctx, gd, gd.x - cx, gd.y - cy, time);
    }
    if (this.station) drawStation(ctx, this.station, STATION.x - cx, STATION.y - cy, time, this.nearStation(this.g.player));
    if (this.beacon) drawBeacon(ctx, this.beacon.x - cx, this.beacon.y - cy, time);
    // elite champions glow
    if (this.objective?.kind === "elites")
      for (const e of this.g.enemies.pool)
        if (e.active && e.elite) {
          ctx.strokeStyle = `rgba(255,138,106,${0.5 + 0.3 * Math.sin(time * 6 + e.id)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(e.x - cx, e.y - cy + 3, 15, 6, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
  }
  markers() {
    const out = [];
    if (this.beacon) out.push({ x: this.beacon.x, y: this.beacon.y, color: "#a3e635", label: "RIFT" });
    if (this.portal) out.push({ x: this.portal.x, y: this.portal.y, color: "#c9a6ff", label: "PORTAL" });
    if (this.station) out.push({ x: STATION.x, y: STATION.y, color: NODE_TYPES[this.station].color, label: NODE_TYPES[this.station].name.toUpperCase() });
    return out;
  }
}

/** Rift beacon: the exit to the star chart after a node is cleared (transparent PixelFX vortex). */
function drawBeacon(ctx, x, y, time) {
  const b = baked("portal");
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 34);
  glow.addColorStop(0, "rgba(163,230,53,0.45)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(x, y, 34, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (b) drawBakedFrame(ctx, b, time, x, y, { alpha: 0.9, scale: 0.9 + Math.sin(time * 3) * 0.04 });
  ctx.fillStyle = "#a3e635";
  ctx.font = "bold 8px monospace";
  ctx.fillText("RIFT", x - 9, y - 42 + Math.sin(time * 3) * 2);
}
/** Pixel/voxel-style station props for event nodes. */
function drawStation(ctx, type, x, y, time, near) {
  const R = (a, b, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x + a), Math.round(y + b), w, h);
  };
  ctx.fillStyle = "#06101a88";
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 22, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (type === "forge") {
    R(-16, -4, 32, 8, "#3a3a44");
    R(-12, -14, 24, 10, "#5a5a66");
    R(-18, -18, 36, 5, "#7a7a88");
    R(-6, -12, 12, 4, (time * 6) % 2 < 1 ? "#ff8a3a" : "#ffb05e");
    R(10, -30, 3, 14, "#6e4d32");
    R(6, -32, 11, 5, "#9aa3ad");
  } else if (type === "shrine") {
    R(-10, -6, 20, 8, "#7d8a82");
    R(-6, -34, 12, 28, "#b8c4bb");
    R(-9, -38, 18, 5, "#d7e2d9");
    R(-2, -30, 4, 14, "#7cf08a");
    R(-6, -25, 12, 4, "#7cf08a");
    ctx.fillStyle = `rgba(124,240,138,${0.25 + 0.15 * Math.sin(time * 3)})`;
    ctx.fillRect(Math.round(x - 14), Math.round(y - 44), 28, 40);
  } else if (type === "merchant") {
    R(-20, -10, 40, 12, "#6e4d32");
    R(-20, -12, 40, 3, "#8a6a44");
    R(-16, 2, 6, 6, "#2b2420");
    R(10, 2, 6, 6, "#2b2420");
    R(-22, -34, 44, 6, "#c45b3a");
    R(-22, -28, 4, 18, "#8a6a44");
    R(18, -28, 4, 18, "#8a6a44");
    R(-12, -18, 5, 6, "#c9a6ff");
    R(-3, -18, 5, 6, "#6ec6ff");
    R(6, -18, 5, 6, "#e0455a");
  } else if (type === "altar") {
    R(-16, -10, 32, 12, "#3b2d3f");
    R(-12, -14, 24, 5, "#5b4566");
    R(-3, -30, 6, 16, "#2a2030");
    ctx.fillStyle = `rgba(201,166,255,${0.5 + 0.3 * Math.sin(time * 5)})`;
    ctx.fillRect(Math.round(x - 5), Math.round(y - 38), 10, 10);
    R(-8, -14, 4, 4, "#a23a3a");
  }
  if (near && ((time * 3) | 0) % 2 === 0) {
    ctx.font = "bold 8px monospace";
    ctx.fillStyle = "#a3e635";
    ctx.fillText("[E] USE", x - 15, y - 48);
  }
}
/** Medical-camp props drawn as blocky voxel-style pieces with lighting from the lantern. */
function drawProp(ctx, o, x, y, time) {
  const R = (a, b, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x + a), Math.round(y + b), w, h);
  };
  if (o.kind === "tent") {
    ctx.fillStyle = "#06101a77";
    ctx.fillRect(Math.round(x - 4), Math.round(y + o.h - 2), o.w + 8, 6);
    // canvas tent: front face + roof slopes (voxel shading)
    R(0, 8, o.w, o.h - 8, "#c9cdbf");
    R(0, 8, o.w, 3, "#e6e9df");
    for (let i = 0; i < 12; i++) {
      R(i * 2.6, -4 + i * 1, o.w - i * 5.2, 2, i % 2 ? "#b4b9aa" : "#d8dccf");
    }
    R(o.w / 2 - 7, o.h - 16, 14, 16, "#2a2f2a");
    R(o.w / 2 - 6, o.h - 15, 12, 15, "#3e463e");
    // glowing red cross
    const pulse = 0.75 + 0.25 * Math.sin(time * 3);
    ctx.save();
    ctx.globalAlpha = pulse;
    R(o.w / 2 - 3, 10, 6, 14, "#ff3b3b");
    R(o.w / 2 - 7, 14, 14, 6, "#ff3b3b");
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "rgba(255,80,80,0.25)";
    ctx.fillRect(Math.round(x + o.w / 2 - 12), Math.round(y + 6), 24, 22);
    ctx.restore();
    R(-2, 6, 2, o.h - 4, "#6e5a44");
    R(o.w, 6, 2, o.h - 4, "#6e5a44");
  } else if (o.kind === "sandbag") {
    R(0, 2, o.w, o.h - 2, "#8a7a55");
    R(0, 0, o.w, 3, "#a8966a");
    R(o.w / 2 - 1, 0, 2, o.h, "#6e6044");
  } else if (o.kind === "medcrate") {
    R(0, 0, o.w, o.h, "#7a8a6a");
    R(0, 0, o.w, 2, "#9aac88");
    R(o.w / 2 - 1, 3, 2, 6, "#e8e8e8");
    R(o.w / 2 - 3, 5, 6, 2, "#e8e8e8");
  } else if (o.kind === "lantern") {
    R(0, -10, 2, 12, "#4a4a4a");
    R(-2, -14, 6, 5, "#ffcf6e");
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const gl = ctx.createRadialGradient(x + 1, y - 12, 1, x + 1, y - 12, 60);
    gl.addColorStop(0, `rgba(255,190,100,${0.28 + 0.06 * Math.sin(time * 9)})`);
    gl.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gl;
    ctx.fillRect(Math.round(x - 60), Math.round(y - 72), 120, 120);
    ctx.restore();
  }
}
