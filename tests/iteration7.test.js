// v3.0 regressions: Greatsword removed, every weapon fires from a companion, voxel models, Pet Kennel,
// traits, Aegis Shield, stance commands, class skills executed by Unit-7.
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
import { World } from "../src/World.js";
import { Save } from "../src/Save.js";
import { MODELS, voxelFrame, renderVoxels, Voxels } from "../src/VoxelModels.js";
import { HEROES, MODES, WEAPONS, PASSIVES, GEAR, PETS, WEAPON_FAMILY, STANCES, POTIONS } from "../src/data.js";

const meta = { hp: 0, attack: 0, speed: 0, armor: 0, magnet: 0 };
function squadGame(hero = "soldier", loadout = ["hound"], owned = { hound: 1 }) {
  const plays = [];
  const g = {
    canvas: { width: 640, height: 360 },
    time: 0,
    state: "playing",
    modeId: "standard",
    mode: MODES.standard,
    stance: "guard",
    player: new Player(HEROES.find((h) => h.id === hero), meta),
    world: new World("forest", 5),
    kills: 0,
    runGold: 0,
    input: { skill: false, interact: false },
    audio: { effect() {}, setBoss() {}, setBossPhase() {} },
    fx: { emit() {}, ring() {}, burst() {}, bolt() {}, text() {}, shake: 0, plays, play(k) { plays.push(k); return {}; } },
    save: { data: { pets: { owned, loadout, slots: 2 } } },
    toast() {},
    end(won) { this.ended = won; },
  };
  g.enemies = new EnemyManager(g);
  g.pickups = new PickupManager(g);
  g.robots = new RobotManager(g);
  g.pets = new PetManager(g);
  g.weapons = new WeaponSystem(g);
  g.skills = new ClassSkills(g);
  g.director = new BossDirector(g);
  return g;
}
const step = (g, n = 1) => {
  for (let i = 0; i < n; i++) {
    g.time += 1 / 60;
    g.robots.update(1 / 60);
    g.pets.update(1 / 60);
    g.enemies.hash.rebuild(g.enemies.pool);
    g.weapons.update(1 / 60);
  }
};

test("REGRESSION GUARD: the Greatsword and Warrior kit are restored and no registry entries are lost", () => {
  for (const id of ["rifle", "slash", "bow", "knife", "fireball", "holy", "shuriken", "bolt", "tornado", "thunder", "robot", "robotSword", "robotGun", "wunder", "daggers", "sword", "pitchfork", "chainsaw", "necro", "shield"])
    assert.ok(WEAPONS[id], `weapon ${id} must exist`);
  for (const id of ["armor", "boots", "magnet", "cooldown", "battery", "crit", "lifesteal"]) assert.ok(PASSIVES[id], `passive ${id}`);
  for (const id of ["heal", "bigheal", "haste", "iron", "magnet", "rage", "overdrive", "recharge"]) assert.ok(POTIONS[id], `potion ${id}`);
  for (const slot of ["armor", "helmet"]) for (const t of [1, 2, 3]) assert.ok(GEAR[slot][t], `${slot} T${t}`);
  assert.equal(HEROES.length, 9);
  const warrior = HEROES.find((h) => h.id === "warrior");
  assert.equal(warrior.weapon, "slash");
  assert.ok(WEAPONS.slash.melee === "arc" && WEAPONS.slash.width >= (140 * Math.PI) / 180 && WEAPONS.slash.width <= Math.PI);
  const g = squadGame("warrior");
  assert.equal(g.weapons.weapons[0].id, "slash");
  assert.equal(g.weapons.weapons[0].mount, "player", "the Warrior swings the Greatsword himself");
  assert.equal(g.weapons.ownerOf(g.weapons.weapons[0]), g.player);
  const seen = new Set();
  const g2 = squadGame("soldier");
  for (let i = 0; i < 80; i++) for (const c of g2.weapons.choices()) seen.add(c.id);
  assert.ok(seen.has("slash"), "Greatsword is back in the level-up pool");
});

test("the restored Greatsword cleaves several zombies in a wide arc with knockback and a steel trail", () => {
  const g = squadGame("warrior");
  const zs = [-0.9, -0.3, 0.3, 0.9].map((a) => {
    const z = g.enemies.spawn("normal", g.player.x + Math.cos(a) * 45, g.player.y + Math.sin(a) * 45);
    z.hp = z.maxHp = 1e6;
    return z;
  });
  for (let i = 0; i < 40; i++) {
    g.time += 1 / 60;
    g.enemies.hash.rebuild(g.enemies.pool);
    g.weapons.update(1 / 60);
  }
  assert.ok(zs.filter((z) => z.hp < z.maxHp).length >= 3, "cleave hits most of the front line");
  assert.ok(zs.some((z) => Math.hypot(z.kx, z.ky) > 10), "heavy knockback");
  assert.ok(g.fx.plays.includes("sword-slash:steel"), "metallic PixelFX trail");
});

test("every weapon has a family and is auto-mounted on a companion (never the survivor)", () => {
  for (const id of Object.keys(WEAPONS)) assert.ok(WEAPON_FAMILY[id], id);
  const g = squadGame();
  for (const id of ["chainsaw", "pitchfork", "fireball", "bow"]) g.weapons.add(id);
  for (const w of g.weapons.weapons.slice(1)) {
    assert.ok(w.mount, `${w.id} mounted`);
    assert.notEqual(g.weapons.ownerOf(w), g.player, `${w.id} owner is a companion`);
  }
  // melee prefers the hound, guns/magic prefer Unit-7
  assert.equal(g.weapons.weapons.find((w) => w.id === "chainsaw").mount, "pet:hound");
  assert.equal(g.weapons.weapons.find((w) => w.id === "rifle").mount, "player", "class starter stays in the survivor's hands");
  assert.equal(g.weapons.weapons.find((w) => w.id === "bow").mount, "unit");
});

test("companion-mounted projectiles leave from the wielding companion", () => {
  const g = squadGame();
  const bow = g.weapons.add("bow");
  g.weapons.weapons[0].cool = 99;
  const unit = g.robots.unit;
  g.player.x += 0;
  unit.x = g.player.x - 60;
  unit.y = g.player.y - 40;
  const e = g.enemies.spawn("normal", g.player.x + 120, g.player.y);
  e.hp = e.maxHp = 1e6;
  g.enemies.hash.rebuild(g.enemies.pool);
  g.robots.update = () => {}; // pin Unit-7 where we put it
  bow.cool = 0;
  g.weapons.update(1 / 60);
  const shot = g.weapons.projectiles.find((b) => b.active);
  assert.equal(bow.mount, "unit");
  assert.ok(shot, "bow fired");
  assert.ok(Math.hypot(shot.x - unit.x, shot.y - (unit.y - 6)) < 20, "shot starts at Unit-7");
  assert.ok(Math.hypot(shot.x - g.player.x, shot.y - g.player.y) > 30, "not at the survivor");
});

test("melee mounts strike from the pet that carries them", () => {
  const g = squadGame();
  g.weapons.add("chainsaw");
  const e = g.enemies.spawn("normal", g.player.x + 50, g.player.y + 10);
  e.hp = e.maxHp = 1e6;
  const hound = g.pets.byId("pet:hound");
  let houndStruck = false;
  for (let i = 0; i < 240; i++) {
    step(g);
    if (g.weapons.melee.some((a) => a.active && a.owner === hound && a.id === "chainsaw")) houndStruck = true;
  }
  assert.ok(e.hp < e.maxHp);
  assert.ok(houndStruck, "the hound swung the chainsaw");
  assert.ok(!g.weapons.melee.some((a) => a.owner === g.player && a.id === "chainsaw"), "the survivor doesn't swing the hound's chainsaw");
});

test("an Iron Tortoise in the loadout takes the Aegis Shield when it is unlocked", () => {
  const g = squadGame("soldier", ["tortoise"], { tortoise: 1 });
  const w = g.weapons.add("shield");
  assert.equal(w.mount, "pet:tortoise");
});

test("Aegis Shield recharges, absorbs a hit with knockback, and blocks/reflects projectiles", () => {
  const g = squadGame("soldier", ["tortoise"], { tortoise: 1 });
  const w = g.weapons.add("shield");
  w.level = 3;
  step(g, 60 * 6);
  const S = g.weapons.shield;
  assert.ok(S.max >= 3, "tortoise trait adds a charge");
  assert.ok(S.charges >= 1, "recharged");
  const z = g.enemies.spawn("normal", g.player.x + 20, g.player.y);
  z.hp = z.maxHp = 1e6;
  g.enemies.hash.rebuild(g.enemies.pool);
  const hp = g.player.hp,
    charges = S.charges;
  g.player.invulnerable = 0;
  g.player.hurt(40, { ...g, fx: { ...g.fx, flash: 0 }, end() {} });
  assert.equal(g.player.hp, hp, "hit absorbed");
  assert.equal(S.charges, charges - 1);
  assert.ok(Math.hypot(z.kx, z.ky) > 0 || z.hp < z.maxHp, "zombie knocked back");
  // projectile on a plate is destroyed (and reflected at Lv3)
  const pl = g.weapons.plateAt(0, g.time);
  const target = g.enemies.spawn("normal", g.player.x + 150, g.player.y);
  target.hp = target.maxHp = 1e6;
  g.enemies.hash.rebuild(g.enemies.pool);
  assert.equal(g.weapons.blockProjectile({ x: pl.x, y: pl.y, r: 4, vx: -100, vy: 0 }), true);
  assert.ok(target.hp < target.maxHp || z.hp < z.maxHp, "reflect dealt damage");
  assert.ok(g.fx.plays.includes("shield-block"));
});

test("pet traits: hound speeds melee, cat adds pierce/crit, crow burns, golem widens areas and pull range", () => {
  const g = squadGame("soldier", ["hound", "cat", "crow"], { hound: 3, cat: 1, crow: 2 });
  const tr = (id) => g.pets.traitOf(g.pets.byId("pet:" + id));
  assert.ok(tr("hound").cooldown < 0.85);
  assert.equal(tr("cat").pierce, 1);
  assert.ok(tr("crow").burn > 6);
  const g2 = squadGame("soldier", ["golem"], { golem: 1 });
  g2.pets.update(1 / 60);
  assert.ok(g2.player.magnet > squadGame().player.magnet);
  assert.ok(g2.pets.traitOf(g2.pets.list[0]).area > 1);
});

test("Kennel: adopt, upgrade (max 5), unlock a second slot, and toggle the deployed loadout", () => {
  const store = {},
    s = new Save({ getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) });
  s.data.gold = 5000;
  assert.deepEqual(s.data.pets.loadout, ["hound"]);
  assert.equal(s.buyPet("cat", PETS.cat.cost), true);
  assert.equal(s.buyPet("cat", PETS.cat.cost), false);
  assert.deepEqual(s.data.pets.loadout, ["hound"], "only one slot yet");
  assert.equal(s.buyPetSlot(400), true);
  s.togglePet("cat");
  assert.deepEqual(s.data.pets.loadout, ["hound", "cat"]);
  for (let i = 0; i < 6; i++) s.upgradePet("cat", 120);
  assert.equal(s.data.pets.owned.cat, 5);
  s.togglePet("hound");
  assert.deepEqual(s.data.pets.loadout, ["cat"]);
  s.togglePet("cat");
  assert.deepEqual(s.data.pets.loadout, ["cat"], "at least one pet always deploys");
  const t = new Save({ getItem: (k) => store[k] ?? null, setItem() {} });
  assert.equal(t.data.pets.owned.cat, 5);
  assert.equal(t.data.pets.slots, 2);
});

test("voxel models build for every pet and Unit-7 in every pose, with mount points", () => {
  for (const model of Object.keys(MODELS)) {
    for (const pose of ["idle", "run", "attack"]) {
      const { voxels, mount } = MODELS[model](pose, 1);
      assert.ok(voxels.length > 30, `${model} ${pose} voxels`);
      assert.equal(mount.length, 3);
      const r = renderVoxels(voxels, 2, mount);
      assert.ok(r.w > 10 && r.h > 10 && r.mount);
    }
  }
  assert.ok(MODELS.hound("run", 0).voxels.length && voxelFrame("cat", "run", 3));
  const v = new Voxels().box(0, 0, 0, 2, 2, 2, "#ffffff").box(0, 0, 0, 1, 1, 1, "#000000");
  assert.equal(v.list().length, 8, "later boxes overwrite, no duplicates");
});

test("Q stance: HUNT sends companions after zombies farther than GUARD allows", () => {
  const far = (stance) => {
    const g = squadGame("soldier", ["cat"], { cat: 1 });
    g.stance = stance;
    const e = g.enemies.spawn("normal", g.player.x + 150, g.player.y);
    e.hp = 1e6;
    g.enemies.hash.rebuild(g.enemies.pool);
    for (let i = 0; i < 120; i++) g.pets.update(1 / 60);
    const cat = g.pets.list[0];
    return Math.hypot(cat.x - g.player.x, cat.y - g.player.y);
  };
  assert.ok(STANCES.hunt.leash > STANCES.guard.leash);
  assert.ok(far("hunt") > far("guard") + 20);
});

test("class skills are the survivor's own kit again (cast from the survivor)", () => {
  const g = squadGame("mage");
  g.robots.unit.x = g.player.x - 80;
  g.skills.activate();
  const nova = g.skills.events.find((e) => e.active && e.kind === "nova");
  assert.ok(nova);
  assert.equal(nova.x, g.player.x);
});

test("new utility potions: Overdrive speeds companions, Capacitor refills shield charges", () => {
  assert.ok(POTIONS.overdrive && POTIONS.recharge);
  const g = squadGame("soldier", ["tortoise"], { tortoise: 1 });
  g.weapons.add("shield");
  g.weapons.update(1 / 60);
  g.weapons.shield.charges = 0;
  g.pickups.drop(g.player.x, g.player.y, "potion", 0, { item: "recharge" });
  for (const q of g.pickups.pool) if (q.active) { q.lock = 0; q.x = g.player.x; q.y = g.player.y; }
  g.pickups.update(1 / 60);
  assert.equal(g.weapons.shield.charges, g.weapons.shield.max);
  assert.ok(g.player.buff("recharge"));
});
