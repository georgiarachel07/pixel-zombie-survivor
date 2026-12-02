// v2.4 regressions: chainsaw + robot mount, procedural props & spatial grid, stage critters, weather,
// telegraphed boss moves, Field Journal, settings, difficulty.
import test from "node:test";
import assert from "node:assert/strict";
import { Player } from "../src/Player.js";
import { EnemyManager } from "../src/EnemyManager.js";
import { WeaponSystem } from "../src/WeaponSystem.js";
import { ClassSkills } from "../src/ClassSkills.js";
import { BossDirector } from "../src/BossDirector.js";
import { PickupManager } from "../src/PickupManager.js";
import { World, PROPS, seeded } from "../src/World.js";
import { AmbientManager, STAGE_CRITTERS, OUTDOOR_STAGES } from "../src/AmbientManager.js";
import { Weather, WEATHER_STAGES } from "../src/Weather.js";
import { MOVES, TELEGRAPH_MIN, updateBossMove } from "../src/BossMoves.js";
import { Save } from "../src/Save.js";
import { HEROES, MODES, DIFFICULTY, JOURNAL, BOSS_TYPES, ENEMY_TYPES } from "../src/data.js";
import { BAKE_SPECS } from "../src/FXManager.js";

const meta = { hp: 0, attack: 0, speed: 0, armor: 0, magnet: 0 };
function game(stage = "forest", hero = "soldier") {
  const plays = [];
  const g = {
    canvas: { width: 640, height: 360 },
    time: 0,
    state: "playing",
    modeId: "standard",
    mode: MODES.standard,
    player: new Player(HEROES.find((h) => h.id === hero), meta),
    world: new World(stage, 7),
    kills: 0,
    runGold: 0,
    input: { skill: false, interact: false },
    audio: { effect() {}, setBoss() {}, setBossPhase() {} },
    fx: { emit() {}, ring() {}, burst() {}, bolt() {}, text() {}, shake: 0, plays, play(k) { plays.push(k); return {}; } },
    toasts: [],
    toast(m) { this.toasts.push(m); },
    end(won) { this.ended = won; },
  };
  g.enemies = new EnemyManager(g);
  g.pickups = new PickupManager(g);
  g.weapons = new WeaponSystem(g);
  g.skills = new ClassSkills(g);
  g.director = new BossDirector(g);
  return g;
}
const tick = (g, n, fn) => {
  for (let i = 0; i < n; i++) {
    g.time += 1 / 60;
    fn();
  }
};

test("sword-bot mirror mount alternates blade and chainsaw while the player owns a Chain Saw", () => {
  const g = game();
  g.weapons.weapons = [];
  g.weapons.add("robotSword");
  g.weapons.add("chainsaw");
  const e = g.enemies.spawn("normal", g.player.x + 60, g.player.y);
  e.hp = e.maxHp = 1e6;
  g.enemies.hash.rebuild(g.enemies.pool);
  const tools = new Set();
  tick(g, 600, () => {
    g.weapons.update(1 / 60);
    if (g.weapons.robots.sword?.tool) tools.add(g.weapons.robots.sword.tool);
  });
  assert.ok(tools.has("chainsaw") && tools.has("blade"), [...tools].join());
  assert.ok(e.bleedTime > 0 || e.hp < e.maxHp);
  // Without a chainsaw the mount stays on the blade.
  const g2 = game();
  g2.weapons.weapons = [];
  g2.weapons.add("robotSword");
  const r = g2.weapons.robot("sword");
  for (let i = 0; i < 6; i++) assert.equal(g2.weapons.mountTool(r), "blade");
});

test("procedural props are seeded, avoid safe zones, and never seal off reachable ground", () => {
  for (const stage of Object.keys(PROPS)) {
    const a = new World(stage, 42),
      b = new World(stage, 42),
      c = new World(stage, 43);
    const sig = (w) => w.obstacles.filter((o) => o.prop).map((o) => `${o.kind}${o.x | 0},${o.y | 0}`).join("|");
    assert.equal(sig(a), sig(b), `${stage} seed stable`);
    assert.notEqual(sig(a), sig(c), `${stage} seeds differ`);
    assert.ok(a.obstacles.some((o) => o.prop), `${stage} has props`);
    assert.ok(a.decor.length > 50, `${stage} has decor`);
    for (const o of a.obstacles.filter((o) => o.prop)) {
      assert.ok(!a.inSafeZone(o.x, o.y, o.w, o.h), `${stage} prop in safe zone`);
      assert.ok(!a.inLava(o.x + o.w / 2, o.y + o.h / 2), `${stage} prop in lava`);
    }
    const spawn = a.safePoint(2048, 2048, 9);
    assert.ok(!a.blocked(spawn.x, spawn.y, 9), `${stage} spawn`);
  }
  // Reachability: every open cell reachable before props remains reachable.
  for (const stage of ["dungeon", "graveyard", "volcano", "base", "city"]) {
    const save = PROPS[stage];
    PROPS[stage] = null;
    const bare = new World(stage, 9);
    PROPS[stage] = save;
    const before = bare.reachableMask(),
      w = new World(stage, 9),
      after = w.reachableMask();
    for (let i = 0; i < before.length; i++) if (before[i] && !w.solid[i]) assert.equal(after[i], 1, `${stage} cell ${i} sealed`);
  }
});

test("obstacle spatial grid agrees with a brute-force collision scan", () => {
  const w = new World("dungeon", 3),
    rand = seeded(99);
  const brute = (x, y, r) =>
    x < r || y < r || x > w.size - r || y > w.size - r ||
    w.obstacles.some((o) => o.active && o.kind !== "portal" && x + r > o.x && x - r < o.x + o.w && y + r > o.y && y - r < o.y + o.h);
  for (let i = 0; i < 4000; i++) {
    const x = 1100 + rand() * 2000,
      y = 1100 + rand() * 2000,
      r = rand() * 20;
    assert.equal(w.blocked(x, y, r), brute(x, y, r));
  }
});

test("butterflies only on outdoor stages; bats, skulls and eyeballs only on dark/ruined ones", () => {
  for (const [stage, list] of Object.entries(STAGE_CRITTERS)) {
    const kinds = list.map(([k]) => k);
    if (OUTDOOR_STAGES.includes(stage)) assert.ok(!kinds.some((k) => ["bat", "flying-skull", "eyeball"].includes(k)), stage);
    else assert.ok(!kinds.includes("butterfly") && !kinds.includes("bird"), stage);
  }
  assert.ok(STAGE_CRITTERS.forest.some(([k]) => k === "butterfly"));
});

test("weather rolls rain on outdoor stages, fades in/out, forms puddles, and is off indoors or when disabled", () => {
  const g = game("graveyard");
  g.save = { data: { settings: { weather: true } } };
  const w = new Weather(g, () => 0.01);
  w.timer = 0;
  w.update(0.016);
  assert.ok(w.kind === "storm" || w.kind === "rain");
  for (let i = 0; i < 60 * 8; i++) w.update(1 / 60);
  assert.ok(w.intensity > 0.6, "faded in");
  assert.ok(w.puddles.some((p) => p.active), "puddles formed");
  w.stop();
  for (let i = 0; i < 60 * 9; i++) w.update(1 / 60);
  assert.ok(w.intensity < 0.05, "faded out");
  // indoor stage: never rains
  const d = game("dungeon");
  d.save = g.save;
  const wd = new Weather(d, () => 0.01);
  wd.timer = 0;
  for (let i = 0; i < 600; i++) wd.update(1 / 60);
  assert.equal(wd.kind, "clear");
  assert.ok(!WEATHER_STAGES.dungeon && !WEATHER_STAGES.volcano);
  // disabled in settings: rain stops
  g.save.data.settings.weather = false;
  w.start("rain");
  w.update(0.016);
  assert.equal(w.kind, "clear");
});

test("storms strike lightning (visual flash) while raining hard", () => {
  const g = game("city");
  g.save = { data: { settings: { weather: true } } };
  const w = new Weather(g, () => 0.5);
  w.start("storm");
  w.intensity = 1;
  w.lightning = 0;
  w.update(0.016);
  assert.ok(w.flash > 0);
});

test("every boss has a telegraphed move with a wind-up of at least 0.6s", () => {
  for (const type of [...BOSS_TYPES, "bomber", "blaster"]) {
    assert.ok(MOVES[type], type);
    assert.ok(MOVES[type].windup >= TELEGRAPH_MIN, type);
  }
});

test("boss moves wind up (rooted), strike through player.hurt, then recover and cool down", () => {
  for (const type of ["panzer", "margwa", "thief", "megaton", "george"]) {
    const g = game();
    const b = g.enemies.spawn(type, g.player.x + 60, g.player.y);
    b.moveCool = 0;
    let dx = g.player.x - b.x,
      dy = g.player.y - b.y,
      d = Math.hypot(dx, dy);
    assert.equal(updateBossMove(g.enemies, b, d, dx, dy, 1 / 60), false);
    assert.ok(b.move && b.move.stage === "windup", type);
    const windup = b.move.dur;
    assert.ok(windup >= TELEGRAPH_MIN);
    const hp = g.player.hp;
    let stages = new Set();
    for (let i = 0; i < 240 && (b.move || stages.size === 0); i++) {
      dx = g.player.x - b.x;
      dy = g.player.y - b.y;
      d = Math.hypot(dx, dy);
      g.player.invulnerable = 0;
      updateBossMove(g.enemies, b, d, dx, dy, 1 / 60);
      if (b.move) stages.add(b.move.stage);
    }
    assert.ok(stages.has("active") && stages.has("recover"), `${type} ${[...stages]}`);
    assert.equal(b.move, null);
    assert.ok(b.moveCool > 0);
    assert.ok(g.player.hp < hp, `${type} hit a standing player`);
  }
});

test("dashing (invulnerable) through a boss strike avoids its damage", () => {
  const g = game();
  const b = g.enemies.spawn("margwa", g.player.x + 60, g.player.y);
  b.moveCool = 0;
  const hp = g.player.hp;
  for (let i = 0; i < 200; i++) {
    g.player.invulnerable = 1;
    const dx = g.player.x - b.x,
      dy = g.player.y - b.y;
    updateBossMove(g.enemies, b, Math.hypot(dx, dy), dx, dy, 1 / 60);
  }
  assert.equal(g.player.hp, hp);
});

test("boss impacts use PixelFX bake specs (no stock-character effects)", () => {
  for (const k of ["ground-slam", "hit-spark", "blunt-hit", "quake", "rain"]) {
    assert.ok(BAKE_SPECS[k], k);
    assert.ok(!BAKE_SPECS[k].mod.meta.actor, `${k} must not draw a stock actor`);
  }
});

test("Field Journal unlocks on first encounter, persists, and covers every zombie and boss", () => {
  for (const t of [...Object.keys(ENEMY_TYPES), ...BOSS_TYPES, "bomber", "blaster"]) assert.ok(JOURNAL[t], t);
  const store = {},
    storage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
  const s = new Save(storage);
  assert.equal(s.discover("runner"), true);
  assert.equal(s.discover("runner"), false);
  const g = game();
  g.save = s;
  g.enemies.spawn("tank", 2100, 2048);
  assert.ok(g.toasts.some((m) => m.includes("FIELD JOURNAL")));
  const loaded = new Save(storage);
  assert.equal(loaded.data.journal.runner, 2);
  assert.equal(loaded.data.journal.tank, 1);
});

test("settings persist with safe defaults; old saves without them still load", () => {
  const store = { "georgia-rachel-deadwood-v1": JSON.stringify({ gold: 50, shop: { hp: 2 } }) },
    storage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
  const s = new Save(storage);
  assert.equal(s.data.gold, 50);
  assert.equal(s.data.settings.difficulty, "normal");
  assert.equal(s.data.settings.weather, true);
  s.setting("musicVolume", 0.4);
  s.setting("difficulty", "nightmare");
  s.setting("shake", false);
  const t = new Save(storage);
  assert.equal(t.data.settings.musicVolume, 0.4);
  assert.equal(t.data.settings.difficulty, "nightmare");
  assert.equal(t.data.settings.shake, false);
  store["georgia-rachel-deadwood-v1"] = JSON.stringify({ settings: { musicVolume: 9, difficulty: "insane" } });
  const u = new Save(storage);
  assert.equal(u.data.settings.musicVolume, 1);
  assert.equal(u.data.settings.difficulty, "normal");
});

test("difficulty scales zombie health, incoming damage and spawn pacing", () => {
  const easy = game(),
    hard = game();
  easy.difficulty = DIFFICULTY.easy;
  hard.difficulty = DIFFICULTY.nightmare;
  const a = easy.enemies.spawn("normal", 2100, 2048),
    b = hard.enemies.spawn("normal", 2100, 2048);
  assert.ok(b.maxHp > a.maxHp * 2);
  const hurt = (g) => {
    g.player.invulnerable = 0;
    const hp = g.player.hp;
    g.player.hurt(30, { ...g, fx: { text() {}, flash: 0, shake: 0 }, audio: { effect() {} }, end() {} });
    return hp - g.player.hp;
  };
  assert.ok(hurt(hard) > hurt(easy) * 2);
  assert.ok(DIFFICULTY.nightmare.gold > DIFFICULTY.normal.gold && DIFFICULTY.easy.gold < 1);
});
