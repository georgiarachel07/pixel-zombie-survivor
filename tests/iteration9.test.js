// v3.2 online co-op: snapshot codec, lobby handshake over an in-memory link, shared-world targeting,
// shared XP, teammate pickups, and the disconnect → squad bot hand-off. (Modules are imported with the
// same ?v query the game uses so the session and the harness share one copy of each module.)
import test from "node:test";
import assert from "node:assert/strict";
import { Player } from "../src/Player.js?v=3.2.0";
import { EnemyManager } from "../src/EnemyManager.js?v=3.2.0";
import { WeaponSystem } from "../src/WeaponSystem.js?v=3.2.0";
import { ClassSkills } from "../src/ClassSkills.js?v=3.2.0";
import { BossDirector } from "../src/BossDirector.js?v=3.2.0";
import { PickupManager } from "../src/PickupManager.js?v=3.2.0";
import { PetManager } from "../src/PetManager.js?v=3.2.0";
import { RobotManager } from "../src/RobotManager.js?v=3.2.0";
import { BotManager } from "../src/BotManager.js?v=3.2.0";
import { RescueManager } from "../src/RescueManager.js?v=3.2.0";
import { World } from "../src/World.js?v=3.2.0";
import { Save } from "../src/Save.js?v=3.2.0";
import { HEROES, MODES, WEAPONS, PETS, POTIONS, GEAR } from "../src/data.js?v=3.2.0";
import { encodeSnapshot, decodeSnapshot, encodeInput, decodeInput, WEAPON_IDS, HERO_IDS } from "../src/net/NetCodec.js?v=3.2.0";
import { OnlineSession, RemoteInput, sanitizeProfile, makeCode, MAX_PLAYERS } from "../src/net/OnlineSession.js?v=3.2.0";
import { roomPeerId } from "../src/net/PeerLink.js?v=3.2.0";

const meta = { hp: 0, attack: 0, speed: 0, armor: 0, magnet: 0 };
const memSave = () => {
  const store = {};
  return new Save({ getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) });
};
/** A two-survivor shared world built the way Game.start builds one. */
function squad(heroes = ["soldier", "warrior"]) {
  const save = memSave();
  const g = {
    canvas: { width: 640, height: 360 },
    time: 0,
    state: "playing",
    modeId: "standard",
    mode: MODES.standard,
    stance: "guard",
    save,
    world: new World("forest", 7),
    kills: 0,
    runGold: 0,
    input: { skill: false, interact: false, keys: new Set(), clear() {} },
    audio: { effect() {}, setBoss() {}, setBossPhase() {} },
    fx: { emit() {}, ring() {}, burst() {}, bolt() {}, text() {}, shake: 0, play() { return {}; } },
    toasts: [],
    toast(m) { this.toasts.push(m); },
    end(won) { this.ended = won; this.state = "ended"; },
  };
  g.world.base = g.world.obstacles.slice();
  g.members = heroes.map((id, slot) => {
    const player = new Player(HEROES.find((h) => h.id === id), meta),
      m = { id: "p" + slot, slot, name: id.toUpperCase(), player, input: slot ? new RemoteInput() : g.input, remote: slot > 0, stance: "guard", profile: { pets: ["hound"] } };
    player.member = m;
    player.x = 2048 + slot * 40;
    player.y = 2048;
    return m;
  });
  g.local = g.members[0];
  g.player = g.local.player;
  g.targetPlayers = () => g.members.filter((m) => !m.player.dead).map((m) => m.player);
  g.canRevive = (pl) => g.members.some((m) => m.player !== pl && !m.player.downed && !m.player.dead);
  g.enemies = new EnemyManager(g);
  g.pickups = new PickupManager(g);
  for (const m of g.members) {
    m.robots = new RobotManager(g, m);
    m.pets = new PetManager(g, ["hound"], m);
    m.weapons = new WeaponSystem(g, m);
    m.skills = new ClassSkills(g, m);
  }
  Object.assign(g, { robots: g.local.robots, pets: g.local.pets, weapons: g.local.weapons, skills: g.local.skills });
  g.director = new BossDirector(g);
  g.bots = new BotManager(g, 2, () => 0.3);
  g.rescue = new RescueManager(g, () => 0.4);
  return g;
}

test("v3.2 snapshot codec round-trips the shared battle", () => {
  const g = squad();
  g.time = 83.25;
  g.kills = 412;
  g.runGold = 77;
  g.members[1].weapons.add("fireball");
  g.members[1].player.hp = 50;
  g.members[1].player.downed = true;
  g.members[1].player.downTime = 12;
  g.members[1].player.passives.boots = 2;
  g.members[0].player.gear.armor = { tier: 2, name: GEAR.armor[2].name };
  g.members[0].player.buffs.haste = 4;
  for (let i = 0; i < 30; i++) g.enemies.spawn(i % 3 === 0 ? "runner" : "normal", 1900 + i * 7, 1950);
  g.enemies.spawn("panzer", 2200, 2100);
  g.pickups.drop(2000, 2000, "xp", 5);
  const shot = g.members[0].weapons.shoot(g.members[0].weapons.weapons[0], 2010, 2020, 0.5, 10);
  const buf = encodeSnapshot(g, 42, [["ring", 1, 2, 3, "#fff", 0.4]]),
    s = decodeSnapshot(buf);
  assert.ok(buf.byteLength < 6000, `snapshot is compact (${buf.byteLength} bytes)`);
  assert.equal(s.tick, 42);
  assert.equal(s.kills, 412);
  assert.ok(Math.abs(s.time - 83.25) < 1e-3);
  assert.equal(s.members.length, 2);
  const [m0, m1] = s.members;
  assert.equal(m0.hero, "soldier");
  assert.equal(m1.hero, "warrior");
  assert.ok(Math.abs(m1.x - g.members[1].player.x) <= 1 / 16);
  assert.equal(m1.hp, 50);
  assert.equal(m1.downed, true);
  assert.ok(Math.abs(m1.downTime - 12) < 0.2);
  assert.equal(m1.passives.boots, 2);
  assert.equal(m0.armor, 2);
  assert.ok(m0.buffs.haste > 3.8);
  assert.deepEqual(m1.weapons.map((w) => w.id), g.members[1].weapons.weapons.map((w) => w.id));
  assert.equal(m1.squad.length, g.members[1].robots.list.length + g.members[1].pets.list.length);
  if (shot) assert.equal(m0.shots.length, 1);
  assert.equal(s.enemies.length, g.enemies.pool.filter((e) => e.active).length);
  assert.ok(s.enemies.some((e) => e.type === "panzer" && e.boss));
  assert.equal(s.bots.length, 2);
  assert.deepEqual(s.fx[0], ["ring", 1, 2, 3, "#fff", 0.4]);
  // every weapon and hero has a stable network id
  for (const id of Object.keys(WEAPONS)) assert.ok(WEAPON_IDS.includes(id));
  for (const h of HEROES) assert.ok(HERO_IDS.includes(h.id));
});

test("v3.2 guest input frames round-trip", () => {
  const p = { x: 1234.5, y: 99.25, moving: true, facing: -1, dashTimer: 0.1, aimAngle: 1 };
  const d = decodeInput(encodeInput(p, { seq: 3 }));
  assert.equal(d.x, 1234.5);
  assert.equal(d.y, 99.25);
  assert.equal(d.moving, true);
  assert.equal(d.facing, -1);
  assert.equal(d.dashing, true);
  assert.equal(d.seq, 3);
});

test("v3.2 the horde splits between survivors (nearest target)", () => {
  const g = squad();
  g.members[1].player.x = 2600;
  const near0 = g.enemies.spawn("normal", 2000, 2048),
    near1 = g.enemies.spawn("normal", 2650, 2048);
  for (let i = 0; i < 30; i++) g.enemies.update(1 / 60);
  assert.ok(near0.x > 2000, "zombie near the host walks toward the host");
  assert.ok(near1.x < 2650, "zombie near the teammate walks toward the teammate");
});

test("v3.2 team XP is shared and a teammate can collect loot", () => {
  const g = squad();
  const mate = g.members[1].player;
  mate.x = 2400;
  const before = g.player.xp;
  g.pickups.drop(2402, 2048, "xp", 5);
  for (let i = 0; i < 20; i++) g.pickups.update(1 / 60);
  assert.ok(g.player.xp > before, "the teammate's pickup fed the shared team XP");
  // potions go to whoever grabs them
  mate.hp = 20;
  const q = { active: true, type: "potion", item: "heal", x: mate.x, y: mate.y };
  g.pickups.collect(q, mate);
  assert.ok(mate.hp > 20, "the collector drinks the potion");
});

test("v3.2 a downed survivor can be revived by a teammate; bots and teammates both count", () => {
  const g = squad();
  const mate = g.members[1].player;
  mate.invulnerable = 0;
  g.members[1].weapons.shield.charges = 0;
  for (let i = 0; i < 40 && !mate.downed; i++) {
    mate.invulnerable = mate.immunity = 0;
    mate.hurt(99999, g);
  }
  assert.equal(mate.downed, true, "with a standing teammate you go down, not out");
  // the squad bots also pick up downed teammates
  const b = g.bots.list[0];
  b.x = mate.x + 4;
  b.y = mate.y;
  assert.ok(g.bots.downedMember(b) === mate);
});

test("v3.2 lobby handshake, full room and version checks over an in-memory link", async () => {
  // in-memory link pair standing in for PeerJS/WebRTC
  const hub = new Map();
  const pair = () => {
    const mk = () => ({ ctrl: new Set(), state: new Set(), closers: new Set(), onCtrl(f) { this.ctrl.add(f); }, onState(f) { this.state.add(f); }, onClose(f) { this.closers.add(f); } });
    const a = mk(),
      b = mk();
    const wire = (x, y) => {
      x.sendCtrl = (o) => queueMicrotask(() => y.ctrl.forEach((f) => f(JSON.parse(JSON.stringify(o)))));
      x.sendState = (buf) => queueMicrotask(() => y.state.forEach((f) => f(buf)));
      x.close = () => queueMicrotask(() => [x, y].forEach((c) => c.closers.forEach((f) => f())));
    };
    wire(a, b);
    wire(b, a);
    return [a, b];
  };
  const linkFactory = (id = "guest-" + Math.random()) => ({
    id,
    open() {
      if (hub.has(id)) return Promise.reject(new Error("ROOM_TAKEN"));
      hub.set(id, this);
      return Promise.resolve(this);
    },
    onConnection(cb) {
      this.cb = cb;
    },
    connect(hostId) {
      const host = hub.get(hostId);
      if (!host) return Promise.reject(new Error("ROOM_NOT_FOUND"));
      const [mine, theirs] = pair();
      host.cb(theirs);
      return Promise.resolve(mine);
    },
    close() {
      hub.delete(id);
    },
  });
  const fakeGame = () => ({ save: memSave(), localProfile: (hero) => ({ hero, shop: {}, facilities: {}, pets: ["hound"] }), audio: { effect() {} } });
  const host = new OnlineSession(fakeGame(), "host", "local", { name: "alpha", hero: "soldier", linkFactory });
  assert.equal(await host.host(), true);
  assert.equal(host.phase, "lobby");
  assert.match(host.code, /^[A-Z2-9]{5}$/);
  assert.ok(hub.has(roomPeerId(host.code)));
  const guests = [];
  for (let i = 0; i < 3; i++) {
    const s = new OnlineSession(fakeGame(), "guest", "local", { name: "g" + i, hero: "rogue", linkFactory });
    assert.equal(await s.join(host.code), true, "guest " + i + " joins");
    guests.push(s);
  }
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(host.roster.length, MAX_PLAYERS);
  assert.deepEqual(host.roster.map((r) => r.slot), [0, 1, 2, 3]);
  assert.equal(guests[2].roster.length, 4, "guests receive the lobby roster");
  // a fifth survivor is turned away
  const late = new OnlineSession(fakeGame(), "guest", "local", { name: "late", linkFactory });
  assert.equal(await late.join(host.code), false);
  assert.match(late.error, /full/);
  // wrong code
  const lost = new OnlineSession(fakeGame(), "guest", "local", { linkFactory });
  assert.equal(await lost.join("QQQQQ"), false);
  assert.match(lost.error, /No room/);
  // ready flag and hero changes reach the host
  guests[0].setMine("arbalist", true);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(host.roster[1].hero, "arbalist");
  assert.equal(host.roster[1].ready, true);
  // a guest leaving frees the slot
  guests[1].close();
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(host.roster.length, 3);
  for (const s of [host, ...guests]) s.close(true);
});

test("v3.2 a disconnected guest is replaced by a squad bot mid-run", () => {
  const g = squad();
  const s = new OnlineSession(g, "host", "local", { linkFactory: () => ({}) });
  g.net = s;
  s.phase = "playing";
  const r = { slot: 1, name: "BETA", conn: { sendCtrl() {} } };
  s.roster = [{ slot: 0, host: true }, r];
  const bots = g.bots.list.length;
  s.dropGuest(r);
  assert.equal(g.bots.list.length, bots + 1, "a bot takes the empty spot");
  assert.equal(g.members[1].player.dead, true);
  assert.equal(g.members[1].gone, true);
  assert.ok(g.toasts.some((t) => /DISCONNECTED/.test(t)));
});

test("v3.2 remote profiles are sanitised before they touch the simulation", () => {
  const p = sanitizeProfile({ name: "<script>x</script>", hero: "god", shop: { hp: 999, attack: -5 }, facilities: { walls: 50 }, pets: ["hound", "fox", "cat", "crow", "golem"], petLevels: { hound: 1e9 } });
  assert.equal(p.hero, "soldier");
  assert.ok(!/[<>]/.test(p.name));
  assert.equal(p.shop.hp, 10);
  assert.equal(p.shop.attack, 0);
  assert.equal(p.facilities.walls, 5);
  assert.equal(p.pets.length, 3);
  assert.equal(p.petLevels.hound, 10);
  assert.match(makeCode(), /^[A-Z2-9]{5}$/);
});

test("v3.2 regression guard: co-op keeps every weapon, pet and potion registry intact", () => {
  const g = squad(["warrior", "paladin"]);
  assert.ok(WEAPONS.slash && WEAPONS.holy && WEAPONS.robotSword && WEAPONS.robotGun);
  assert.equal(g.members[0].weapons.weapons[0].id, "slash", "the Warrior still starts with the Greatsword");
  for (const id of ["hound", "cat", "tortoise", "crow", "golem", "guarddog", "scavenger", "fairy", "fox"]) assert.ok(PETS[id], id);
  for (const id of Object.keys(POTIONS)) assert.ok(POTIONS[id].name);
  for (const slot of ["armor", "helmet"]) for (const t of [1, 2, 3]) assert.ok(GEAR[slot][t], `${slot} tier ${t}`);
});
