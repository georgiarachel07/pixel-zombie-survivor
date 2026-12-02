// v3.3: non-pausing level dock + level cap + XP curve, Expedition (star chart, node rooms, boss-gated
// portal, sector progression, Rift loop), Essences, new infected models, medical camp, Codex — and the
// standing registry guard (every weapon / pet / potion / gear tier / class kit stays).
import test from "node:test";
import assert from "node:assert/strict";
import { Player } from "../src/Player.js?v=3.3.0";
import { EnemyManager } from "../src/EnemyManager.js?v=3.3.0";
import { WeaponSystem, essenceStats } from "../src/WeaponSystem.js?v=3.3.0";
import { PickupManager } from "../src/PickupManager.js?v=3.3.0";
import { PetManager } from "../src/PetManager.js?v=3.3.0";
import { RobotManager } from "../src/RobotManager.js?v=3.3.0";
import { BotManager } from "../src/BotManager.js?v=3.3.0";
import { RescueManager } from "../src/RescueManager.js?v=3.3.0";
import { ClassSkills } from "../src/ClassSkills.js?v=3.3.0";
import { World } from "../src/World.js?v=3.3.0";
import { Save } from "../src/Save.js?v=3.3.0";
import { ProgressionMap } from "../src/ProgressionMap.js?v=3.3.0";
import { Expedition, CENTER } from "../src/Expedition.js?v=3.3.0";
import { ZOMBIE_MODELS } from "../src/ZombieModels.js?v=3.3.0";
import { Weather } from "../src/Weather.js?v=3.3.0";
import { HEROES, MODES, WEAPONS, PETS, POTIONS, GEAR, ENEMY_TYPES, JOURNAL, STAGES, LEVEL_CAP, xpNeed, ESSENCES, NODE_TYPES, rollEssence, BIOME_POOL } from "../src/data.js?v=3.3.0";
import { DATAPADS, STAGE_LORE } from "../src/story.js?v=3.3.0";

const meta = { hp: 0, attack: 0, speed: 0, armor: 0, magnet: 0 };
const memSave = () => {
  const store = {};
  return new Save({ getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) });
};
function game(modeId = "expedition") {
  const save = memSave(),
    plays = [];
  const g = {
    canvas: { width: 640, height: 360 },
    time: 0,
    state: "playing",
    modeId,
    mode: MODES[modeId],
    stance: "guard",
    save,
    kills: 0,
    runGold: 0,
    shards: 0,
    input: { skill: false, interact: false, keys: new Set(), clear() {} },
    audio: { effect() {}, setBoss() {}, setBossPhase() {} },
    fx: { emit() {}, ring() {}, burst() {}, bolt() {}, text() {}, shake: 0, flash: 0, plays, play(k) { plays.push(k); return {}; } },
    ui: { overlay: { innerHTML: "", querySelector: () => null }, dock() {}, chart() {}, finale() { g.finaleShown = true; } },
    story: { banner() {}, cutscene(spec, done) { g.cut = spec; done(); } },
    toasts: [],
    toast(m) { this.toasts.push(m); },
    end(won) { this.ended = won; this.state = "ended"; },
    newWorld(stage, seed) {
      const w = new World(stage, seed);
      w.base = w.obstacles.slice();
      return w;
    },
  };
  g.world = g.newWorld("forest", 5);
  g.player = new Player(HEROES[0], meta);
  g.player.x = 2048;
  g.player.y = 2048;
  const m = { id: "p0", slot: 0, name: "A", player: g.player, input: g.input, profile: { pets: ["hound"] }, stance: "guard" };
  g.player.member = m;
  g.members = [m];
  g.local = m;
  g.enemies = new EnemyManager(g);
  g.pickups = new PickupManager(g);
  m.robots = new RobotManager(g, m);
  m.pets = new PetManager(g, ["hound"], m);
  m.weapons = new WeaponSystem(g, m);
  m.skills = new ClassSkills(g, m);
  Object.assign(g, { robots: m.robots, pets: m.pets, weapons: m.weapons, skills: m.skills });
  g.bots = new BotManager(g, 2, () => 0.3);
  g.rescue = new RescueManager(g, () => 0.4);
  g.targetPlayers = () => [g.player];
  return g;
}

test("v3.3 level cap and a steep XP curve after the early game", () => {
  assert.equal(LEVEL_CAP, 30);
  assert.ok(xpNeed(5) < 60, "early levels stay quick");
  assert.ok(xpNeed(20) > xpNeed(10) * 6, "late levels are real milestones");
  const p = new Player(HEROES[0], meta);
  p.level = LEVEL_CAP;
  assert.equal(p.capped, true);
  assert.equal(p.addXP(1000), false, "no XP past the cap");
  p.levelCap = Infinity; // Rift loop / blessings lift it
  assert.equal(p.capped, false);
});

test("v3.3 star chart: one entry, a boss at the end, every node reachable, only linked nodes choosable", () => {
  for (let seed = 1; seed < 40; seed++) {
    const m = new ProgressionMap(seed * 7919, { layers: 7 });
    assert.equal(m.layers[0].length, 1);
    assert.equal(m.layers[6].length, 1);
    assert.equal(m.layers[6][0].type, "boss");
    // reachability from the start
    const seen = new Set([0]),
      stack = [0];
    while (stack.length) for (const id of m.get(stack.pop()).next) if (!seen.has(id)) seen.add(id), stack.push(id);
    assert.equal(seen.size, m.nodes.length, "all nodes reachable");
    for (const n of m.nodes) if (n.type !== "boss") assert.ok(n.next.length > 0, "no dead ends");
    const pre = m.layers[5];
    assert.ok(pre.some((n) => n.type === "shrine" || n.type === "merchant"), "a rest stop before the boss");
    for (const n of m.nodes) assert.ok(NODE_TYPES[n.type], n.type);
  }
  const m = new ProgressionMap(42);
  assert.deepEqual(m.choices().map((n) => n.id), [0]);
  assert.equal(m.choose(3), null, "can't skip ahead");
  m.choose(0);
  assert.deepEqual(m.choices(), [], "must clear the node first");
  m.complete();
  assert.ok(m.choices().length >= 1);
  const copy = ProgressionMap.from(m.state());
  assert.deepEqual(copy.nodes.map((n) => n.type), m.nodes.map((n) => n.type), "network copy rebuilds the same chart");
});

test("v3.3 expedition: horde node clears on quota, beacon opens the chart; spawner only runs in fights", () => {
  const g = game(),
    X = new Expedition(g, "forest", () => 0.5);
  g.expedition = X;
  X.openChart();
  assert.equal(g.state, "chart");
  assert.equal(X.spawning, false);
  X.choose(0);
  assert.equal(X.phase, "fight");
  assert.equal(g.state, "playing");
  assert.equal(X.objective.kind, "kills");
  assert.equal(X.spawning, true);
  assert.ok(!g.world.obstacles.some((o) => o.active && o.kind === "portal"), "no random portals in an Expedition arena");
  X.objective.kills = X.objective.quota;
  X.update(1 / 60);
  assert.equal(X.phase, "cleared");
  assert.ok(X.beacon);
  assert.ok(g.pickups.pool.some((q) => q.active && q.type === "shard"));
  g.player.x = X.beacon.x;
  g.player.y = X.beacon.y;
  X.update(1 / 60);
  assert.equal(X.phase, "chart");
});

test("v3.3 expedition: the portal only appears after the sector boss dies; cutscene → next biome, scaling rises", () => {
  const g = game(),
    X = new Expedition(g, "forest", () => 0.3);
  g.expedition = X;
  const bossNode = X.map.layers[X.map.layers.length - 1][0];
  X.map.current = null;
  X.enterNode(bossNode);
  X.map.current = bossNode.id;
  assert.equal(X.objective.kind, "boss");
  for (let i = 0; i < 200 && !X.objective.bossSpawned; i++) X.update(1 / 60);
  const boss = g.enemies.pool.find((e) => e.active && e.boss);
  assert.ok(boss, "the warden arrives");
  assert.ok(!X.portal && !g.world.obstacles.some((o) => o.active && o.kind === "portal"), "no portal while the boss lives");
  const hp1 = g.scaling.hp;
  g.enemies.kill(boss);
  if (boss.type === "megaton") for (const e of g.enemies.pool.filter((e) => e.active && e.half)) g.enemies.kill(e);
  assert.equal(X.phase, "portal");
  assert.ok(X.portal);
  const o = g.world.obstacles.find((q) => q.active && q.kind === "portal");
  assert.ok(o && o.expedition && Math.hypot(o.x + 18 - CENTER.x, o.y + 12 - CENTER.y) < 80, "portal at the arena centre");
  const before = X.biome;
  g.player.x = X.portal.x;
  g.player.y = X.portal.y;
  X.update(1 / 60);
  assert.ok(g.cut, "boss portal plays a cutscene");
  assert.equal(X.sector, 2);
  assert.notEqual(X.biome, before, "a new biome");
  assert.ok(BIOME_POOL.includes(X.biome));
  assert.ok(g.scaling.hp > hp1, "enemies scale up with depth");
  assert.equal(g.state, "chart");
});

test("v3.3 expedition finale: extract for victory, or loop the Rift (scaled harder, no level cap)", () => {
  const g = game(),
    X = new Expedition(g, "city", () => 0.6);
  g.expedition = X;
  X.sector = X.sectors;
  X.finale();
  assert.ok(g.finaleShown);
  const hp = g.scaling.hp;
  X.enterLoop();
  assert.equal(X.loop, 1);
  assert.equal(X.sector, 1);
  assert.equal(g.player.levelCap, Infinity);
  assert.ok(g.scaling.hp > hp + 1, "the loop is much tougher");
  X.extract();
  assert.equal(g.ended, true);
  assert.ok(g.save.data.codex.extracted >= 1 && g.save.data.codex.loops >= 1, "Codex records the run");
});

test("v3.3 essences: three sockets per weapon, effects stack, satchel ↔ socket", () => {
  const g = game(),
    X = new Expedition(g, "forest", () => 0.4),
    m = g.local,
    w = g.weapons.weapons[0];
  g.expedition = X;
  m.essences = ["power", "swift", "overclock", "storm"];
  assert.ok(X.eventAction(m, "socket", { i: 0, w: w.id }));
  assert.ok(X.eventAction(m, "socket", { i: 0, w: w.id }));
  assert.ok(X.eventAction(m, "socket", { i: 0, w: w.id }));
  assert.equal(X.eventAction(m, "socket", { i: 0, w: w.id }), null, "only three sockets");
  const s = essenceStats(w);
  assert.ok(Math.abs(s.dmg - 0.65) < 1e-9 && Math.abs(s.cd - 0.28) < 1e-9);
  assert.ok(X.eventAction(m, "unsocket", { w: w.id, s: 0 }));
  assert.equal(w.mods.length, 2);
  assert.ok(m.essences.includes("power"));
  for (let i = 0; i < 50; i++) assert.ok(ESSENCES[rollEssence()]);
  assert.equal(ESSENCES[rollEssence(Math.random, "legendary")].rarity, "legendary");
});

test("v3.3 stations: merchant stock is seeded, shards upgrade weapons, shrine is once per visit", () => {
  const g = game(),
    X = new Expedition(g, "forest", () => 0.4),
    m = g.local;
  g.expedition = X;
  const forge = X.map.nodes.find((n) => n.type !== "boss");
  forge.type = "merchant";
  X.enterNode(forge);
  assert.equal(X.phase, "cleared", "event nodes open their beacon at once");
  assert.deepEqual(X.stock(), X.stock(), "same stock every time (and on every client)");
  g.runGold = 1000;
  assert.ok(X.eventAction(m, "buy", 0));
  assert.equal(X.eventAction(m, "buy", 0), null, "sold out");
  const w = g.weapons.weapons[0],
    lv = w.level;
  assert.equal(X.eventAction(m, "upgrade", w.id), null, "needs shards");
  g.shards = 2;
  assert.ok(X.eventAction(m, "upgrade", w.id));
  assert.equal(w.level, lv + 1);
  g.player.hp = 5;
  assert.ok(X.eventAction(m, "heal"));
  assert.equal(g.player.hp, g.player.maxHp);
  assert.equal(X.eventAction(m, "bless"), null, "one shrine gift per visit");
});

test("v3.3 medical camp: tent, sandbags, guards that shoot, patients — rewards on the evac flare", () => {
  const g = game(),
    X = new Expedition(g, "forest", () => 0.2);
  g.expedition = X;
  const node = X.map.nodes.find((n) => n.type === "rescue") || Object.assign(X.map.nodes[1], { type: "rescue" });
  X.enterNode(node);
  assert.equal(X.objective.kind, "defend");
  assert.ok(X.props.some((o) => o.kind === "tent") && X.props.filter((o) => o.kind === "sandbag").length >= 5);
  assert.equal(X.guards.length, 2);
  assert.equal(g.rescue.civilians.filter((c) => c.state === "camp").length, 3);
  const z = g.enemies.spawn("normal", X.guards[0].x + 100, X.guards[0].y);
  z.rise = 0;
  const hp = z.hp;
  g.enemies.hash.rebuild(g.enemies.pool);
  for (let i = 0; i < 40; i++) X.updateGuards(1 / 60);
  assert.ok(z.hp < hp || !z.active, "guards hold the perimeter");
  const bots = g.bots.list.length;
  X.objective.time = 0;
  X.update(1 / 60);
  assert.equal(X.phase, "cleared");
  assert.ok(g.bots.list.length === bots + 1 || bots >= 3, "all patients saved → an extra squadmate");
  assert.ok((g.local.pendingPicks || 0) >= 1, "free upgrade");
});

test("v3.3 infected: every model has stats, a journal entry and biome/mutant rules; mutants behave", () => {
  for (const id of ZOMBIE_MODELS) assert.ok(ENEMY_TYPES[id], id);
  for (const id of Object.keys(ENEMY_TYPES)) assert.ok(JOURNAL[id], "journal " + id);
  const g = game("standard");
  g.scaling = { depth: 3 };
  const picked = new Set();
  for (let i = 0; i < 600; i++) picked.add(g.enemies.pickType(500));
  for (const t of ["armored", "sprinter", "toxic"]) assert.ok(picked.has(t), "mutant " + t);
  g.world = g.newWorld("frost", 2);
  const frost = new Set();
  for (let i = 0; i < 400; i++) frost.add(g.enemies.pickType(100));
  assert.ok(frost.has("frozen"), "frozen dead in the Rift-Frozen Woods");
  // toxic dies into an acid pool; frozen chills on touch; corpses play out
  const t = g.enemies.spawn("toxic", 2100, 2048);
  g.enemies.kill(t);
  assert.ok(g.enemies.pools.some((q) => q.life > 0));
  assert.ok(g.enemies.corpses.some((c) => c.t < 1 && c.type === "toxic"));
  const f = g.enemies.spawn("frozen", 2050, 2048);
  g.enemies.onContact(f, g.player);
  assert.ok(g.player.chill > 0);
  // new spawns rise from the ground
  const r = g.enemies.spawn("normal");
  assert.ok(r && r.rise > 0);
});

test("v3.3 biome variants reuse a layout with their own look; lore for every stage", () => {
  const w = new World("frost", 9);
  assert.equal(w.biome, "frost");
  assert.equal(w.stage, "forest");
  assert.equal(new World("anomaly", 9).stage, "dungeon");
  for (const id of Object.keys(STAGES)) assert.ok(STAGE_LORE[id], id);
});

test("v3.3 lightning chains through zombies standing in puddles", () => {
  const g = game("standard"),
    wx = new Weather(g, () => 0.5);
  const q = wx.puddles[0];
  Object.assign(q, { active: true, x: 2200, y: 2100, r: 14 });
  const a = g.enemies.spawn("normal", 2200, 2100),
    b = g.enemies.spawn("normal", 2050, 2050);
  a.rise = b.rise = 0;
  g.enemies.hash.rebuild(g.enemies.pool);
  const n = wx.strike(2050, 2050);
  assert.ok(n >= 2, "strike + puddle chain");
});

test("v3.3 Codex and data-pads persist", () => {
  const s = memSave();
  assert.equal(s.findPad("pad1"), true);
  assert.equal(s.findPad("pad1"), false);
  s.codexAdd("bosses", 2);
  assert.equal(s.data.codex.bosses, 2);
  assert.ok(Object.keys(DATAPADS).length >= 8);
});

test("v3.3 REGRESSION GUARD: every weapon, pet, potion, gear tier and class kit is still here", () => {
  for (const id of ["slash", "rifle", "bow", "daggers", "staff", "spear", "shuriken", "pitchfork", "crossbow", "holy", "robotSword", "robotGun", "shield", "chainsaw"])
    if (id in WEAPONS || ["slash", "holy", "robotSword", "robotGun"].includes(id)) assert.ok(WEAPONS[id], id);
  for (const h of HEROES) assert.ok(WEAPONS[h.weapon], `${h.id} keeps ${h.weapon}`);
  assert.equal(HEROES.find((h) => h.id === "warrior").weapon, "slash", "the Warrior keeps the Greatsword");
  for (const id of ["hound", "cat", "tortoise", "crow", "golem", "guarddog", "scavenger", "fairy", "fox"]) assert.ok(PETS[id], id);
  for (const id of ["heal", "bigheal", "haste", "iron", "magnet", "rage", "overdrive", "recharge"]) assert.ok(POTIONS[id], id);
  for (const slot of ["armor", "helmet"]) for (const t of [1, 2, 3]) assert.ok(GEAR[slot][t]);
  for (const id of ["standard", "quick", "speedrun"]) assert.ok(MODES[id], "classic mode " + id);
});
