// v3.1 regressions: story, squad bots (downed/revive/talk/toss/loot), rescue missions & evac,
// Evacuation Center facilities, utility pets, and the full registry guard.
import test from "node:test";
import assert from "node:assert/strict";
import { Player } from "../src/Player.js";
import { EnemyManager } from "../src/EnemyManager.js";
import { WeaponSystem } from "../src/WeaponSystem.js";
import { ClassSkills } from "../src/ClassSkills.js";
import { BossDirector } from "../src/BossDirector.js";
import { PickupManager } from "../src/PickupManager.js";
import { PetManager } from "../src/PetManager.js";
import { RobotManager } from "../src/RobotManager.js";
import { BotManager, REVIVE_TIME } from "../src/BotManager.js";
import { RescueManager, EVAC_RADIUS } from "../src/RescueManager.js";
import { StoryManager } from "../src/StoryManager.js";
import { World } from "../src/World.js";
import { Save } from "../src/Save.js";
import { MODELS } from "../src/VoxelModels.js";
import { PROLOGUE, STAGE_LORE, BACKSTORIES, LINES, CLASS_LINES } from "../src/story.js";
import { HEROES, MODES, WEAPONS, PETS, STAGES, FACILITIES, facilityCost } from "../src/data.js";

const meta = { hp: 0, attack: 0, speed: 0, armor: 0, magnet: 0 };
const memSave = () => {
  const store = {};
  return new Save({ getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) });
};
function game({ hero = "soldier", bots = 2, pets = ["hound"], owned = { hound: 1 }, save = memSave() } = {}) {
  save.data.pets = { owned, loadout: pets, slots: 2 };
  const plays = [];
  const g = {
    canvas: { width: 640, height: 360 },
    time: 0,
    state: "playing",
    modeId: "standard",
    mode: MODES.standard,
    stance: "guard",
    save,
    player: new Player(HEROES.find((h) => h.id === hero), meta),
    world: new World("forest", 3),
    kills: 0,
    runGold: 0,
    input: { skill: false, interact: false },
    audio: { effect() {}, setBoss() {}, setBossPhase() {} },
    fx: { emit() {}, ring() {}, burst() {}, bolt() {}, text() {}, shake: 0, plays, play(k) { plays.push(k); return {}; } },
    toasts: [],
    toast(m) { this.toasts.push(m); },
    end(won) { this.ended = won; this.state = "ended"; },
  };
  g.enemies = new EnemyManager(g);
  g.pickups = new PickupManager(g);
  g.robots = new RobotManager(g);
  g.pets = new PetManager(g);
  g.weapons = new WeaponSystem(g);
  g.skills = new ClassSkills(g);
  g.director = new BossDirector(g);
  g.bots = new BotManager(g, bots, () => 0.3);
  g.rescue = new RescueManager(g, () => 0.4);
  return g;
}
const tick = (g, n = 1, dt = 1 / 60) => {
  for (let i = 0; i < n; i++) {
    g.time += dt;
    g.enemies.hash.rebuild(g.enemies.pool);
    g.pets.update(dt);
    g.bots.update(dt);
    g.rescue.update(dt);
    g.weapons.update(dt);
    g.pickups.update(dt);
  }
};

test("story: prologue, a banner for every stage, a backstory and voice line for every class", () => {
  assert.ok(PROLOGUE.length >= 4 && PROLOGUE.every((p) => p.title && p.text));
  for (const st of Object.keys(STAGES)) assert.ok(STAGE_LORE[st]?.title, st);
  for (const h of HEROES) {
    assert.ok(BACKSTORIES[h.id]?.length > 30, h.id);
    assert.ok(CLASS_LINES[h.id], h.id);
  }
  for (const k of ["quiet", "memories", "horde", "lowHp", "boss", "rescue", "downed", "revived", "toss", "talk"]) assert.ok(LINES[k].length >= 3, k);
  const g = game();
  g.story = new StoryManager(g);
  assert.ok(g.story.dispatch().startsWith("DISPATCH"));
  assert.ok(g.story.blackbox(false, false).startsWith("BLACK BOX"));
  assert.equal(g.story.seenPrologue, false);
  g.story.markPrologue();
  assert.equal(g.story.seenPrologue, true);
});

test("bots are other survivor classes with their own signature weapons, and they fight", () => {
  const g = game({ hero: "soldier", bots: 3 });
  assert.equal(g.bots.list.length, 3);
  assert.ok(g.bots.list.every((b) => b.hero.id !== "soldier" && b.weapon.id === b.hero.weapon));
  const z = g.enemies.spawn("normal", g.player.x + 90, g.player.y);
  z.hp = z.maxHp = 1e6;
  tick(g, 240);
  assert.ok(z.hp < z.maxHp, "bots damaged the zombie");
});

test("bots never idle: they move into formation and stay near the survivor", () => {
  const g = game({ bots: 2 });
  for (const b of g.bots.list) {
    b.x = g.player.x + 300;
    b.y = g.player.y;
  }
  tick(g, 120);
  for (const b of g.bots.list) assert.ok(Math.hypot(b.x - g.player.x, b.y - g.player.y) < 120);
});

test("survivor goes down (not dead) while a bot stands, and a bot revives them", () => {
  const g = game({ bots: 1 });
  g.player.invulnerable = 0;
  g.player.hurt(1e6, g);
  assert.equal(g.player.downed, true);
  assert.equal(g.ended, undefined, "run continues");
  const b = g.bots.list[0];
  b.x = g.player.x + 4;
  b.y = g.player.y;
  for (let i = 0; i < Math.ceil((REVIVE_TIME + 0.5) * 60); i++) g.bots.update(1 / 60);
  assert.equal(g.player.downed, false);
  assert.ok(g.player.hp > 0);
  // with no bots, death is still death
  const solo = game({ bots: 0 });
  solo.player.invulnerable = 0;
  solo.player.hurt(1e6, solo);
  assert.equal(solo.ended, false);
});

test("downed bots bleed out unless revived; the survivor can revive them by standing close", () => {
  const g = game({ bots: 1 });
  const b = g.bots.list[0];
  g.bots.hurtBot(b, 1e6);
  assert.equal(b.downed, true);
  b.x = g.player.x + 5;
  b.y = g.player.y;
  for (let i = 0; i < Math.ceil((REVIVE_TIME + 0.3) * 60); i++) g.bots.update(1 / 60);
  assert.equal(b.downed, false);
  assert.ok(b.invul > 0, "revived bots get brief invulnerability");
  b.invul = 0;
  g.bots.hurtBot(b, 1e6);
  b.x = g.player.x + 400;
  b.downTime = 0.05;
  g.bots.update(0.1);
  assert.equal(b.dead, true);
});

test("bots toss a healing potion when the survivor drops below 40% HP", () => {
  const g = game({ bots: 1 });
  g.bots.list[0].tossCool = 0;
  g.player.hp = g.player.maxHp * 0.3;
  g.bots.update(1 / 60);
  assert.ok(g.pickups.pool.some((q) => q.active && q.type === "potion" && q.item === "heal"));
  assert.ok(g.bots.list[0].speech, "bot speaks while tossing");
});

test("bots take gear the survivor has outgrown, never upgrades the survivor still needs", () => {
  const g = game({ bots: 1 });
  const b = g.bots.list[0];
  g.pickups.drop(b.x + 5, b.y, "gear", 0, { slot: "armor", tier: 2 });
  assert.equal(g.bots.lootFor(b), g.pickups.pool.find((q) => q.active && q.type === "gear") ? null : null);
  g.player.equip("armor", 3);
  const q = g.pickups.pool.find((x) => x.active && x.type === "gear");
  q.x = b.x;
  q.y = b.y;
  g.bots.lootFor(b);
  assert.equal(b.gear?.armor, 2);
});

test("[E] talks to a nearby bot only when no zombies are close", () => {
  const g = game({ bots: 1 });
  const b = g.bots.list[0];
  b.x = g.player.x + 10;
  b.y = g.player.y;
  assert.equal(g.bots.talkTarget(), b);
  g.bots.talk(b);
  assert.ok(b.speech?.text.length > 5);
  g.enemies.spawn("normal", g.player.x + 40, g.player.y);
  g.enemies.hash.rebuild(g.enemies.pool);
  assert.equal(g.bots.talkTarget(), null);
});

test("bots react to bosses and absorb hostile projectiles", () => {
  const g = game({ bots: 2 });
  g.bots.onBoss();
  assert.ok(g.bots.list.some((b) => b.speech));
  const b = g.bots.list[0];
  const hp = b.hp;
  assert.equal(g.bots.hitByProjectile({ x: b.x, y: b.y, r: 4, damage: 10 }), true);
  assert.ok(b.hp < hp);
});

test("rescue mission: distress spawns a surrounded survivor; clear, rescue with E, escort to evac", () => {
  const save = memSave();
  const g = game({ bots: 0, save });
  const c = g.rescue.spawn({ x: g.player.x + 300, y: g.player.y });
  assert.equal(c.state, "trapped");
  assert.ok(g.enemies.count >= 8, "zombies surround the survivor");
  assert.ok(g.rescue.markers().some((m) => m.kind === "help"));
  g.player.x = c.x + 10;
  g.player.y = c.y;
  g.enemies.hash.rebuild(g.enemies.pool);
  assert.equal(g.rescue.interact(), false, "must clear the threat first");
  for (const e of g.enemies.pool) if (e.active) g.enemies.remove(e);
  g.enemies.hash.rebuild(g.enemies.pool);
  assert.equal(g.rescue.interact(), true);
  assert.equal(c.state, "following");
  assert.ok(g.rescue.evac, "evac beacon placed");
  // walk the squad into the beacon
  g.player.x = g.rescue.evac.x;
  g.player.y = g.rescue.evac.y - 10;
  c.x = g.rescue.evac.x;
  c.y = g.rescue.evac.y;
  const gold = g.runGold;
  g.rescue.update(1 / 60);
  assert.equal(c.state, "delivered");
  assert.ok(g.runGold > gold);
  assert.equal(save.data.evac.rescued, 1);
  assert.ok(save.data.evac.scrap >= 2);
});

test("escorted survivors can be lost, and extraction delivers anyone still following", () => {
  const g = game({ bots: 0 });
  const c = g.rescue.spawn({ x: g.player.x + 300, y: g.player.y });
  c.hp = 1;
  const z = g.enemies.pool.find((e) => e.active);
  z.x = c.x;
  z.y = c.y;
  g.enemies.hash.rebuild(g.enemies.pool);
  g.rescue.update(1 / 60);
  assert.equal(c.state, "dead");
  const c2 = g.rescue.spawn({ x: g.player.x + 10, y: g.player.y });
  c2.state = "following";
  assert.equal(g.rescue.extractFollowers(), 1);
  assert.equal(c2.state, "delivered");
});

test("Evacuation Center: facilities need scrap, gold and sheltered survivors, and persist", () => {
  const s = memSave();
  for (const id of Object.keys(FACILITIES)) assert.equal(s.data.evac.facilities[id], 0, id);
  s.data.gold = 10000;
  s.data.evac.scrap = 0;
  assert.equal(s.upgradeFacility("armory", facilityCost), false, "no scrap");
  s.data.evac.scrap = 100;
  assert.equal(s.upgradeFacility("armory", facilityCost), true);
  assert.equal(s.upgradeFacility("armory", facilityCost), false, "Lv2 needs 2 sheltered survivors");
  s.data.evac.rescued = 10;
  for (let i = 0; i < 6; i++) s.upgradeFacility("armory", facilityCost);
  assert.equal(s.data.evac.facilities.armory, 5);
});

test("facility effects: barracks strengthens bots, radio speeds distress calls", () => {
  const s = memSave();
  s.data.evac.facilities.barracks = 3;
  s.data.evac.facilities.radio = 3;
  const g = game({ bots: 1, save: s });
  const base = game({ bots: 1 });
  const b = g.bots.list[0],
    b0 = base.bots.list.find((x) => x.hero.id === b.hero.id) || base.bots.list[0];
  assert.ok(b.boost > b0.boost);
  assert.ok(g.rescue.interval[1] < base.rescue.interval[1]);
  assert.equal(g.rescue.bonusScrap, 1);
});

test("four new utility pets exist with voxel models and working behaviours", () => {
  for (const id of ["guarddog", "scavenger", "fairy", "fox"]) {
    assert.ok(PETS[id], id);
    assert.ok(MODELS[id]("run", 1).voxels.length > 25, `${id} model`);
  }
  // Tactical Hound tackles (stun) a runner
  const g = game({ pets: ["guarddog"], owned: { guarddog: 2 }, bots: 0 });
  const r = g.enemies.spawn("runner", g.player.x + 60, g.player.y);
  r.hp = r.maxHp = 1e6;
  tick(g, 200);
  assert.ok(r.hp < r.maxHp && (r.stun > 0 || g.fx.plays.includes("hit-spark")));
  // Scavenger Drone hauls a distant gem
  const s = game({ pets: ["scavenger"], owned: { scavenger: 1 }, bots: 0 });
  s.pickups.drop(s.player.x + 380, s.player.y, "xp", 1);
  tick(s, 200);
  assert.ok(s.pickups.pool.some((q) => q.type === "xp" && (q.magnetized || !q.active)));
  // Medic Fairy heals and drops a medkit below 35%
  const m = game({ pets: ["fairy"], owned: { fairy: 1 }, bots: 0 });
  m.player.hp = m.player.maxHp * 0.3;
  const hp = m.player.hp;
  tick(m, 60 * 10);
  assert.ok(m.player.hp > hp || m.pickups.pool.some((q) => q.active && q.type === "heal"));
  // Ember Fox leaves burning fire patches
  const f = game({ pets: ["fox"], owned: { fox: 1 }, bots: 0 });
  const z = f.enemies.spawn("normal", f.player.x + 90, f.player.y);
  z.hp = z.maxHp = 1e6;
  tick(f, 300);
  assert.ok(f.pets.fires.some((x) => x.life > 0) || z.bleedTime > 0 || z.hp < z.maxHp);
});

test("REGRESSION GUARD v3.1: every pet, robot skill, hero, weapon and the Greatsword survive", () => {
  for (const id of ["hound", "cat", "tortoise", "crow", "golem", "guarddog", "scavenger", "fairy", "fox"]) assert.ok(PETS[id], id);
  for (const id of ["robot", "robotSword", "robotGun", "slash", "chainsaw", "pitchfork", "shield"]) assert.ok(WEAPONS[id], id);
  assert.equal(HEROES.find((h) => h.id === "warrior").weapon, "slash");
  assert.equal(HEROES.length, 9);
});
