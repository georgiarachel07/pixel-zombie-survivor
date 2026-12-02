// v2.3 regressions: loot & gear, boss reward bundles, Ruined City, portal waypoint states, robot companions,
// ambient critters/hazards, and presence co-op transport.
import test from "node:test";
import assert from "node:assert/strict";
import { Player } from "../src/Player.js";
import { EnemyManager } from "../src/EnemyManager.js";
import { WeaponSystem } from "../src/WeaponSystem.js";
import { ClassSkills } from "../src/ClassSkills.js";
import { BossDirector } from "../src/BossDirector.js";
import { PickupManager } from "../src/PickupManager.js";
import { World, CITY_ROADS } from "../src/World.js";
import { AmbientManager, STAGE_CRITTERS } from "../src/AmbientManager.js";
import { Multiplayer, LocalTransport, normalizeCode, ERRORS } from "../src/Multiplayer.js";
import { HEROES, MODES, STAGES, WEAPONS, GEAR, POTIONS, PORTAL_ROUTE, rollTier, rollPotion } from "../src/data.js";
import { BAKE_SPECS } from "../src/FXManager.js";

const meta = { hp: 0, attack: 0, speed: 0, armor: 0, magnet: 0 };
const fx = () => ({
  emit() {},
  ring() {},
  burst() {},
  bolt() {},
  text() {},
  plays: [],
  play(key, x, y, o) {
    this.plays.push(key);
    return { key, x, y, o };
  },
});
function game(hero = "soldier", stage = "forest", mode = "standard") {
  const g = {
    canvas: { width: 640, height: 360 },
    time: 0,
    state: "playing",
    modeId: mode,
    mode: MODES[mode],
    player: new Player(HEROES.find((h) => h.id === hero), meta),
    world: new World(stage),
    kills: 0,
    runGold: 0,
    input: { skill: false, interact: false },
    audio: { effect() {}, setBoss() {}, setBossPhase() {} },
    fx: fx(),
    toasts: [],
    toast(m) {
      this.toasts.push(m);
    },
    end(won) {
      this.ended = won;
    },
  };
  g.enemies = new EnemyManager(g);
  g.pickups = new PickupManager(g);
  g.weapons = new WeaponSystem(g);
  g.skills = new ClassSkills(g);
  g.director = new BossDirector(g);
  return g;
}
const seq = (...v) => {
  let i = 0;
  return () => v[i++ % v.length];
};
const collectAll = (g) => {
  for (const q of g.pickups.pool)
    if (q.active) {
      q.lock = 0;
      q.vx = q.vy = 0;
      q.x = g.player.x;
      q.y = g.player.y;
    }
  g.pickups.update(1 / 60);
};

test("gear equips upgrades, salvages duplicates, and folds armor/HP/reduction into real damage taken", () => {
  const p = new Player(HEROES[0], meta),
    hp = p.maxHp,
    armor = p.armor;
  assert.equal(p.equip("armor", 2), "equipped");
  assert.equal(p.maxHp, hp + GEAR.armor[2].hp);
  assert.equal(p.armor, armor + GEAR.armor[2].armor);
  assert.equal(p.equip("armor", 1), "salvaged");
  assert.equal(p.equip("armor", 2), "salvaged");
  assert.equal(p.equip("armor", 3), "equipped");
  assert.equal(p.maxHp, hp + GEAR.armor[3].hp);
  p.equip("helmet", 3);
  assert.ok(Math.abs(p.damageReduction - (GEAR.armor[3].reduce + GEAR.helmet[3].reduce)) < 1e-9);
  const g = { fx: { text() {}, flash: 0, shake: 0 }, audio: { effect() {} }, end() {} };
  p.hp = p.maxHp;
  p.hurt(40, g);
  const expected = Math.max(1, (40 - p.armor) * (1 - p.damageReduction));
  assert.ok(Math.abs(p.maxHp - p.hp - expected) < 1e-9);
});

test("tier-3 gear regenerates health and potions apply timed buffs that expire", () => {
  const p = new Player(HEROES[0], meta),
    world = { move() {} },
    input = { keys: new Set(), touchX: 0, touchY: 0, dash: false };
  p.equip("armor", 3);
  p.hp = 10;
  for (let i = 0; i < 120; i++) p.update(1 / 60, input, world);
  assert.ok(p.hp > 10, "regen restores HP");
  const speed = p.speed,
    damage = p.damage;
  p.drink("haste");
  p.drink("rage");
  assert.ok(p.speed > speed * 1.3 && p.damage > damage * 1.3);
  p.drink("iron");
  assert.ok(p.damageReduction >= POTIONS.iron.reduce);
  for (let i = 0; i < 60 * 13; i++) p.update(1 / 60, input, world);
  assert.deepEqual(Object.keys(p.buffs), []);
  assert.ok(Math.abs(p.speed - speed) < 1e-9);
  p.hp = 1;
  assert.ok(p.drink("bigheal") > 0 && p.hp >= p.maxHp * 0.5);
});

test("tier odds rise over a run and rare potions roll only rare entries", () => {
  assert.equal(rollTier(0, () => 0.99), 1);
  assert.equal(rollTier(1500, () => 0.01), 3);
  assert.equal(rollTier(0, () => 0.99, 2), 2);
  for (let i = 0; i < 40; i++) assert.ok(POTIONS[rollPotion(Math.random, true)].rare);
});

test("potion and gear pickups apply on contact and show in loot status", () => {
  const g = game();
  g.pickups.drop(g.player.x, g.player.y, "potion", 0, { item: "haste" });
  g.pickups.drop(g.player.x, g.player.y, "gear", 0, { slot: "helmet", tier: 2 });
  collectAll(g);
  assert.ok(g.player.buff("haste"));
  assert.equal(g.player.gear.helmet.tier, 2);
  assert.ok(g.player.lastLoot);
  assert.ok(g.fx.plays.includes("collect") && g.fx.plays.includes("haste"));
});

test("valuable drops survive a saturated pickup pool", () => {
  const g = game();
  for (let i = 0; i < g.pickups.pool.length; i++) g.pickups.drop(100 + i, 100, "xp", 1);
  const gear = g.pickups.drop(500, 500, "gear", 0, { slot: "armor", tier: 3 });
  assert.ok(gear?.active && gear.type === "gear");
  for (let i = 0; i < 50; i++) g.pickups.drop(600, 600, "chest", 75);
  assert.ok(g.pickups.pool.some((q) => q.active && q.type === "gear" && q.tier === 3));
});

test("every boss kill guarantees a reward chest, XP burst and high-tier gear bundle", () => {
  const g = game();
  g.director.index = 1;
  const boss = g.enemies.spawn("panzer", g.player.x + 60, g.player.y);
  boss.encounter = 1;
  g.enemies.kill(boss);
  const chest = g.pickups.pool.find((q) => q.active && q.type === "rewardChest");
  assert.ok(chest, "reward chest dropped");
  assert.equal(chest.bundle.tier, 2);
  assert.ok(POTIONS[chest.bundle.potion].rare && chest.bundle.key);
  assert.ok(g.pickups.pool.filter((q) => q.active && q.type === "xp").length >= 12, "XP burst");
  assert.ok(g.pickups.pool.some((q) => q.active && q.type === "chest"), "weapon chest kept");
  // later encounters and phase-two kills escalate to Tier 3
  const late = g.director.reward({ x: 2000, y: 2000, encounter: 3 });
  const p2 = g.director.reward({ x: 2000, y: 2000, encounter: 1, phase2: true });
  assert.equal(late.tier, 3);
  assert.equal(p2.tier, 3);
  // opening the chest spills its contents and plays the PixelFX chest animation
  const before = g.pickups.pool.filter((q) => q.active).length;
  g.pickups.openRewardChest(chest);
  assert.ok(g.fx.plays.includes("chest-open"));
  assert.ok(g.pickups.pool.filter((q) => q.active).length >= before + 4);
  assert.ok(g.pickups.pool.some((q) => q.active && q.type === "gear" && q.tier === 2));
});

test("Megaton's reward bundle arrives only with the last half", () => {
  const g = game();
  const halves = ["bomber", "blaster"].map((t, i) => {
    const h = g.enemies.spawn(t, 2100 + i * 30, 2048);
    h.encounter = 4;
    return h;
  });
  g.enemies.kill(halves[0]);
  assert.ok(!g.pickups.pool.some((q) => q.active && q.type === "rewardChest"));
  g.enemies.kill(halves[1]);
  assert.ok(g.pickups.pool.some((q) => q.active && q.type === "rewardChest"));
});

test("regular kills can drop potions and gear; tanks drop more often", () => {
  const g = game();
  const e = g.enemies.spawn("normal", 2100, 2048);
  g.enemies.loot(e, () => 0);
  const types = g.pickups.pool.filter((q) => q.active).map((q) => q.type);
  assert.ok(types.includes("potion") && types.includes("gear"));
  const g2 = game(),
    normal = g2.enemies.spawn("normal", 2100, 2048),
    tank = g2.enemies.spawn("tank", 2120, 2048);
  g2.enemies.loot(normal, () => 0.02);
  assert.equal(g2.pickups.pool.filter((q) => q.active).length, 0);
  g2.enemies.loot(tank, () => 0.02);
  assert.ok(g2.pickups.pool.filter((q) => q.active).length >= 1);
});

test("Ruined City has roads, cars, buildings and houses with a clear spawn-safe intersection", () => {
  assert.ok(STAGES.city);
  const w = new World("city"),
    kinds = new Set(w.obstacles.map((o) => o.kind));
  for (const k of ["building", "house", "car", "rubble"]) assert.ok(kinds.has(k), k);
  assert.equal(w.roads.length, CITY_ROADS.length * 2);
  assert.ok(!w.blocked(2048, 2048, 40));
  for (const o of w.obstacles) assert.ok(!w.inSafeZone(o.x, o.y, o.w, o.h), "solid in safe zone");
  assert.ok(w.blocked(w.obstacles.find((o) => o.kind === "building").x + 5, w.obstacles.find((o) => o.kind === "building").y + 5, 2));
  // every open navigation cell is reachable from the spawn point
  w.updateFlow({ x: 2048, y: 2048 }, 1);
  let open = 0,
    reached = 0;
  for (let i = 0; i < w.flow.length; i++) {
    if (!w.solid[i]) open++;
    if (w.flow[i] >= 0) reached++;
  }
  assert.equal(reached, open);
});

test("the portal route includes Ruined City and transits back to the forest", () => {
  assert.deepEqual(PORTAL_ROUTE, ["forest", "dungeon", "graveyard", "volcano", "base", "city"]);
});

test("key-triggered portal states: dormant → ready → open → transit", () => {
  const g = game("soldier", "forest");
  let transited = 0;
  g.enterPortal = () => transited++;
  g.player.keys = 1;
  g.world.update(1 / 60, g);
  const portal = g.world.obstacles.find((o) => o.kind === "portal" && o.dynamic);
  assert.ok(portal);
  assert.equal(portal.state, "ready");
  g.player.x += 400;
  g.world.update(1 / 60, g);
  assert.equal(portal.state, "dormant");
  assert.equal(g.world.waypoint, portal);
  g.player.x -= 400;
  g.input.interact = true;
  g.world.update(1 / 60, g);
  assert.equal(portal.state, "open");
  assert.equal(g.player.keys, 0);
  assert.ok(g.fx.plays.includes("warp-out"));
  assert.equal(transited, 0);
  for (let i = 0; i < 60 && !transited; i++) g.world.update(1 / 60, g);
  assert.equal(transited, 1);
  assert.equal(portal.active, false);
});

test("robot sword and gun are level-up skills with visible companions that deal damage", () => {
  assert.ok(WEAPONS.robotSword.companion === "sword" && WEAPONS.robotGun.companion === "gun");
  const g = game();
  const ids = new Set();
  for (let i = 0; i < 80; i++) for (const c of g.weapons.choices()) ids.add(c.id);
  assert.ok(ids.has("robotSword") && ids.has("robotGun"));
  g.weapons.weapons = [];
  g.weapons.add("robotSword");
  g.weapons.add("robotGun");
  const e = g.enemies.spawn("normal", g.player.x + 70, g.player.y);
  e.hp = e.maxHp = 100000;
  g.enemies.hash.rebuild(g.enemies.pool);
  for (let i = 0; i < 120; i++) {
    g.time += 1 / 60;
    g.weapons.update(1 / 60);
  }
  assert.ok(e.hp < e.maxHp, "companions hit the target");
  assert.ok(g.weapons.robots.sword && g.weapons.robots.gun);
  assert.ok(g.fx.plays.includes("sword-slash"), "sword arc effect");
  assert.ok(g.fx.plays.includes("muzzle"), "muzzle flash effect");
  assert.ok(g.weapons.projectiles.some((b) => b.id === "robotGun"), "gun projectiles");
});

test("ambient critters stay within their pool and per-stage budgets; hazards telegraph then swoop", () => {
  const g = game("soldier", "graveyard");
  g.director.suppressUntil = -1;
  const amb = new AmbientManager(g, 16);
  for (let i = 0; i < 600; i++) amb.update(1 / 60);
  assert.ok(amb.count <= 16);
  for (const [kind, want] of STAGE_CRITTERS.graveyard) assert.ok(amb.countOf(kind) <= want, kind);
  amb.reset();
  const skull = amb.spawn("flying-skull");
  skull.x = g.player.x + 100;
  skull.y = g.player.y;
  skull.vx = skull.vy = 0;
  amb.hazardCooldown = 0;
  g.player.invulnerable = 0;
  g.player.hp = g.player.maxHp;
  amb.update(1 / 60);
  assert.equal(skull.state, "warn");
  const hp = g.player.hp;
  for (let i = 0; i < 120; i++) amb.update(1 / 60);
  assert.ok(g.player.hp < hp, "swoop dealt damage");
});

test("dashing through a diving hazard pops it for XP", () => {
  const g = game("soldier", "volcano");
  const amb = new AmbientManager(g, 8);
  const skull = amb.spawn("flying-skull");
  Object.assign(skull, { x: g.player.x + 5, y: g.player.y, state: "dive", timer: 0.5, vx: 0, vy: 0 });
  g.player.dashTimer = 0.1;
  const hp = g.player.hp;
  amb.update(1 / 60);
  assert.equal(skull.active, false);
  assert.equal(g.player.hp, hp);
  assert.ok(g.pickups.pool.some((q) => q.active && q.type === "xp"));
});

test("every v2.3 PixelFX bake spec points at a real module with size and origin", () => {
  for (const [name, spec] of Object.entries(BAKE_SPECS)) {
    assert.ok(spec.mod.meta?.size?.length === 2, name);
    assert.ok(spec.mod.meta?.origin?.length === 2, name);
    assert.ok(spec.fps > 0 && spec.scale > 0, name);
  }
});

// A fake BroadcastChannel bus so two Multiplayer instances can talk inside one Node process.
function bus() {
  const channels = new Map();
  class FakeBC {
    constructor(name) {
      this.name = name;
      (channels.get(name) || channels.set(name, new Set()).get(name)).add(this);
    }
    postMessage(m) {
      for (const c of channels.get(this.name)) if (c !== this) c.onmessage?.({ data: structuredClone(m) });
    }
    close() {
      channels.get(this.name).delete(this);
    }
  }
  return { BroadcastChannel: FakeBC };
}
const mpGame = (stage = "forest") => {
  const g = game("soldier", stage);
  g.state = "playing";
  return g;
};

test("local co-op: host/join by room code, synchronized snapshots, and leave", () => {
  const env = bus(),
    a = new Multiplayer(mpGame(), env),
    b = new Multiplayer(mpGame(), env);
  const code = a.host("ALPHA");
  assert.equal(code.length, 5);
  assert.equal(a.state, "hosting");
  b.join(code.toLowerCase(), "BRAVO");
  assert.equal(b.state, "joined");
  assert.equal(a.peers.size, 1);
  b.game.player.x = 2222;
  b.game.player.level = 7;
  b.update(0.2);
  const ghost = [...a.peers.values()][0];
  assert.equal(ghost.name, "BRAVO");
  assert.equal(ghost.x, 2222);
  assert.equal(ghost.level, 7);
  assert.equal(ghost.stage, "forest");
  a.update(0.2);
  assert.equal([...b.peers.values()][0].name, "ALPHA");
  b.leave();
  assert.equal(a.peers.size, 0);
  a.leave();
});

test("co-op errors are explicit: bad code, room not found, room full, no signaling server", async () => {
  const env = bus(),
    m = new Multiplayer(mpGame(), env);
  assert.equal(m.join("AB"), false);
  assert.equal(m.error, ERRORS.BAD_CODE);
  m.join("ZZZZZ", "X", 20);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(m.state, "error");
  assert.equal(m.error, ERRORS.ROOM_NOT_FOUND);
  assert.equal(new Multiplayer(mpGame(), env).online("host"), false);
  const off = new Multiplayer(mpGame(), env);
  off.online("guest", "ABCDE");
  assert.equal(off.errorCode, "SIGNALING_UNCONFIGURED");
  const host = new Multiplayer(mpGame(), env),
    code = host.host("H");
  const guests = [1, 2, 3, 4].map((i) => {
    const gm = new Multiplayer(mpGame(), env);
    gm.join(code, "G" + i);
    return gm;
  });
  assert.equal(guests.filter((x) => x.state === "joined").length, 3);
  assert.equal(guests[3].errorCode, "ROOM_FULL");
  for (const x of [host, ...guests]) x.leave(true);
  assert.equal(normalizeCode(" ab-cd e "), "ABCDE");
});

test("direct WebRTC path reports unsupported browsers instead of failing silently", async () => {
  const m = new Multiplayer(mpGame(), {});
  assert.equal(await m.createOffer(), null);
  assert.equal(m.errorCode, "WEBRTC_UNSUPPORTED");
});

test("local transport falls back to storage events when BroadcastChannel is missing", () => {
  const listeners = [],
    store = {};
  const env = {
    localStorage: {
      setItem(k, v) {
        store[k] = v;
        for (const l of listeners) l({ key: k, newValue: v });
      },
    },
    addEventListener(_, l) {
      listeners.push(l);
    },
    removeEventListener() {},
  };
  const got = [];
  const t = new LocalTransport("ABCDE", (m) => got.push(m), env);
  assert.equal(t.kind, "storage");
  t.send({ hi: 1 });
  assert.deepEqual(got, [{ hi: 1 }]);
});
