// v3.2 compact binary snapshots for online co-op. The host encodes the whole battle ~20× per second;
// guests decode it into the same managers they render with. Positions are u16 at 1/16 px precision.
import { HEROES, WEAPONS, ENEMY_TYPES, BOSS_TYPES, POTIONS, STAGES, PASSIVES, ESSENCES } from "../data.js?v=3.3.0";

export const NET_VERSION = 4;
export const HERO_IDS = HEROES.map((h) => h.id);
export const WEAPON_IDS = Object.keys(WEAPONS);
export const ENEMY_IDS = [...Object.keys(ENEMY_TYPES), ...BOSS_TYPES, "bomber", "blaster"];
export const POTION_IDS = Object.keys(POTIONS);
export const PASSIVE_IDS = Object.keys(PASSIVES);
export const STAGE_IDS = Object.keys(STAGES);
export const MODEL_IDS = ["unit", "hound", "cat", "tortoise", "crow", "golem", "guarddog", "scavenger", "fairy", "fox"];
export const PICKUP_TYPES = ["xp", "gold", "heal", "rapid", "potion", "gear", "rewardChest", "key", "chest", "essence", "shard", "datapad"];
export const POSES = ["walk", "windup", "attack", "recover", "blink"];
export const CPOSES = ["idle", "run", "attack"];
export const MOVE_KINDS = ["lunge", "slam", "blink", "shockwave", "lampslam"];
export const MOVE_STAGES = ["windup", "active", "recover"];
export const CIV_STATES = ["trapped", "following", "delivered", "dead"];
export const STATES = ["playing", "upgrade", "ended", "paused", "chart", "cutscene"];
export const ESSENCE_IDS = Object.keys(ESSENCES);
const POS = 16;
const q16 = (v) => Math.max(0, Math.min(65535, Math.round(v * POS)));
const ang8 = (a) => Math.round((((a % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) * (255 / (Math.PI * 2))) & 255;
const deang = (b) => (b / 255) * Math.PI * 2 - Math.PI;
const idx = (list, v) => Math.max(0, list.indexOf(v));
const rgb = (hex) => {
  const n = parseInt(String(hex || "#ffffff").slice(1, 7), 16) || 0xffffff;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hex = (r, g, b) => "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);

export class Writer {
  constructor(size = 16384) {
    this.buf = new ArrayBuffer(size);
    this.dv = new DataView(this.buf);
    this.o = 0;
  }
  need(n) {
    if (this.o + n <= this.buf.byteLength) return;
    const nb = new ArrayBuffer(Math.max(this.buf.byteLength * 2, this.o + n));
    new Uint8Array(nb).set(new Uint8Array(this.buf));
    this.buf = nb;
    this.dv = new DataView(nb);
  }
  u8(v) {
    this.need(1);
    this.dv.setUint8(this.o++, v & 255);
  }
  i8(v) {
    this.need(1);
    this.dv.setInt8(this.o++, Math.max(-128, Math.min(127, Math.round(v))));
  }
  u16(v) {
    this.need(2);
    this.dv.setUint16(this.o, Math.max(0, Math.min(65535, Math.round(v))));
    this.o += 2;
  }
  u32(v) {
    this.need(4);
    this.dv.setUint32(this.o, v >>> 0);
    this.o += 4;
  }
  f32(v) {
    this.need(4);
    this.dv.setFloat32(this.o, v);
    this.o += 4;
  }
  pos(x, y) {
    this.need(4);
    this.dv.setUint16(this.o, q16(x));
    this.dv.setUint16(this.o + 2, q16(y));
    this.o += 4;
  }
  str(s) {
    const b = new TextEncoder().encode(s || "");
    this.u16(b.length);
    this.need(b.length);
    new Uint8Array(this.buf, this.o, b.length).set(b);
    this.o += b.length;
  }
  done() {
    return this.buf.slice(0, this.o);
  }
}
export class Reader {
  constructor(buf) {
    this.dv = new DataView(buf);
    this.buf = buf;
    this.o = 0;
  }
  u8() {
    return this.dv.getUint8(this.o++);
  }
  i8() {
    return this.dv.getInt8(this.o++);
  }
  u16() {
    const v = this.dv.getUint16(this.o);
    this.o += 2;
    return v;
  }
  u32() {
    const v = this.dv.getUint32(this.o);
    this.o += 4;
    return v;
  }
  f32() {
    const v = this.dv.getFloat32(this.o);
    this.o += 4;
    return v;
  }
  pos() {
    const x = this.dv.getUint16(this.o) / POS,
      y = this.dv.getUint16(this.o + 2) / POS;
    this.o += 4;
    return [x, y];
  }
  str() {
    const n = this.u16(),
      s = new TextDecoder().decode(new Uint8Array(this.buf, this.o, n));
    this.o += n;
    return s;
  }
}

/** Companion id ↔ index within a member's squad (robots first, then pets). */
const squadOf = (m) => [...(m.robots?.list || []), ...(m.pets?.list || [])];
const mountCode = (m, w) => {
  if (w.mount === "player") return 254;
  if (!w.mount || w.mount === "self") return 255;
  const i = squadOf(m).findIndex((c) => c.id === w.mount);
  return i < 0 ? 255 : i;
};

/** Host side: serialise everything a guest needs to render the battle. */
export function encodeSnapshot(g, tick, fxEvents = []) {
  const w = new Writer(),
    p = g.player;
  w.u8(NET_VERSION);
  w.u32(tick);
  w.f32(g.time);
  w.u16(g.kills);
  w.u32(g.runGold);
  w.u8(idx(STATES, g.state));
  w.u8(p.level);
  w.f32(p.xp);
  w.f32(p.need);
  w.u8(idx(STAGE_IDS, g.world.biome || g.world.stage));
  w.u32(g.world.seed >>> 0);
  w.u8(g.director?.index || 0);
  w.f32(g.director?.nextSpawn ?? 0);
  w.u8(idx(["clear", "rain", "storm"], g.weather?.kind || "clear"));
  w.u8(Math.round((g.weather?.intensity || 0) * 255));
  // ---- members ----
  const members = g.members || [];
  w.u8(members.length);
  for (const m of members) {
    const pl = m.player,
      W = m.weapons;
    w.u8(m.slot);
    w.u8((m.tp || 0) & 255);
    w.u8(idx(HERO_IDS, pl.hero.id));
    w.pos(pl.x, pl.y);
    w.u16(Math.max(0, pl.hp));
    w.u16(pl.maxHp);
    w.u8((pl.moving ? 1 : 0) | (pl.downed ? 2 : 0) | (pl.dead ? 4 : 0) | (pl.invulnerable > 0.1 ? 8 : 0) | (pl.facing < 0 ? 16 : 0) | (pl.dashTimer > 0 ? 32 : 0));
    w.u8(ang8(pl.aimAngle || 0));
    w.u8(Math.max(0, Math.min(255, (pl.downTime || 0) * 8)));
    w.u8(Math.max(0, Math.min(255, (pl.revive || 0) * 80)));
    w.u8(pl.keys || 0);
    w.u8(Math.min(255, Math.ceil((m.skills?.cooldown || 0) * 4)));
    w.u8((m.stance === "hunt" ? 1 : 0) | ((m.skills?.level || 1) << 1));
    w.u16(Math.min(65535, pl.level || 1));
    w.u8((pl.gear?.armor?.tier || 0) | ((pl.gear?.helmet?.tier || 0) << 2));
    const anim = pl.weaponAnimation;
    w.u8(anim ? idx(WEAPON_IDS, anim.id) + 1 : 0);
    if (anim) {
      w.u8(ang8(anim.angle));
      w.u8(Math.min(255, (anim.age / (anim.duration || 0.3)) * 200));
      w.u8(anim.kind === "ranged" ? 1 : anim.kind === "greatsword" ? 2 : 0);
    }
    const buffs = Object.entries(pl.buffs || {});
    w.u8(buffs.length);
    for (const [id, t] of buffs) {
      w.u8(idx(POTION_IDS, id));
      w.u8(Math.min(255, t * 10));
    }
    const S = W.shield || {};
    w.u8(S.charges || 0);
    w.u8(S.max || 0);
    w.u8(S.plates || 0);
    w.u8(Math.min(255, S.radius || 0));
    w.u8((S.evolved ? 1 : 0) | (S.flash > 0 ? 2 : 0));
    // weapons
    w.u8(W.weapons.length);
    for (const x of W.weapons) {
      w.u8(idx(WEAPON_IDS, x.id));
      w.u8(x.level | (x.evolved ? 128 : 0));
      w.u8(mountCode(m, x));
      w.u8(x.disabled ? 1 : 0);
      const mods = x.mods || [];
      w.u8(mods.length);
      for (const id of mods) w.u8(idx(ESSENCE_IDS, id));
    }
    const inv = m.essences || [];
    w.u8(Math.min(255, inv.length));
    for (const id of inv.slice(0, 255)) w.u8(idx(ESSENCE_IDS, id));
    const pas = Object.entries(pl.passives || {});
    w.u8(pas.length);
    for (const [id, lv] of pas) {
      w.u8(idx(PASSIVE_IDS, id));
      w.u8(lv);
    }
    // companions (Unit-7 + pets)
    const squad = squadOf(m);
    w.u8(squad.length);
    for (const c of squad) {
      w.u8(idx(MODEL_IDS, c.model));
      w.pos(c.x, c.y);
      w.u8(idx(CPOSES, c.pose));
      w.u8(c.frame & 255);
      w.u8(ang8(c.aim || 0));
      w.u8((c.facing < 0 ? 1 : 0) | (c.fired > 0 ? 2 : 0) | (c.blink > 0 ? 4 : 0));
      w.u8(c.level || 1);
    }
    // level-up robot bodies (sword / gun)
    const bodies = Object.values(W.robots || {});
    w.u8(bodies.length);
    for (const r of bodies) {
      w.u8(r.kind === "gun" ? 1 : 0);
      w.pos(r.x, r.y);
      w.u8(ang8(r.angle || 0));
      w.u8(r.swing >= 0 ? Math.min(254, r.swing * 254) : 255);
      w.u8(Math.min(255, (r.recoil || 0) * 255));
      w.u8((r.tool === "chainsaw" ? 1 : 0) | (r.evolved ? 2 : 0));
      w.u8(r.level || 1);
    }
    // projectiles
    const shots = W.projectiles.filter((b) => b.active);
    w.u16(shots.length);
    for (const b of shots) {
      w.pos(b.x, b.y);
      w.u8(idx(WEAPON_IDS, b.id));
      w.u8(ang8(Math.atan2(b.vy, b.vx)));
      w.u8(Math.min(255, Math.hypot(b.vx, b.vy) / 4));
      w.u8(b.ballista ? 1 : 0);
    }
    // melee swings
    const swings = W.melee.filter((a) => a.active);
    w.u8(swings.length);
    for (const a of swings) {
      w.u8(idx(WEAPON_IDS, a.id));
      w.pos(a.x, a.y);
      w.u8(ang8(a.angle));
      w.u8(Math.min(255, a.width * 60));
      w.u8(Math.min(255, a.reach));
      w.u8(Math.min(255, (a.age / (a.duration || 0.3)) * 255));
      w.u8(a.kind === "arc" ? 1 : 0);
      w.u8(a.owner === pl ? 1 : 0);
      w.u8(a.hitCount > 0 ? 1 : 0);
    }
    // lasers
    const lasers = W.lasers.filter((l) => l.life > 0);
    w.u8(Math.min(255, lasers.length));
    for (const l of lasers.slice(0, 255)) {
      w.pos(l.x, l.y);
      w.pos(l.tx, l.ty);
      const [r, gg, b] = rgb(l.color);
      w.u8(r);
      w.u8(gg);
      w.u8(b);
      w.u8(Math.min(255, l.life * 400));
    }
  }
  // ---- enemies ----
  const pool = g.enemies.pool,
    live = [];
  for (let i = 0; i < pool.length; i++) if (pool[i].active) live.push(i);
  w.u16(live.length);
  for (const i of live) {
    const e = pool[i];
    w.u16(i);
    w.u8(idx(ENEMY_IDS, e.type));
    w.pos(e.x, e.y);
    w.u8(Math.round(Math.max(0, Math.min(1, e.hp / e.maxHp)) * 255));
    w.u8((e.boss ? 1 : 0) | (e.half ? 2 : 0) | (e.phase2 ? 4 : 0) | (e.hit > 0 ? 8 : 0) | (e.stun > 0 ? 16 : 0) | (e.move ? 32 : 0));
    if (e.boss || e.half) {
      w.u8(idx(POSES, e.pose || "walk"));
      w.u8(Math.min(255, (e.poseT || 0) * 255));
      w.u8(e.heads ?? 3);
      w.u8(Math.min(255, (e.phase || 0) * 40));
      w.u8(Math.min(255, (e.enrage || 0) * 50));
      w.u8(ang8(e.aim || 0));
      if (e.move) {
        const m = e.move;
        w.u8(idx(MOVE_KINDS, m.kind));
        w.u8(idx(MOVE_STAGES, m.stage));
        w.u8(Math.min(255, (m.t / (m.dur || 1)) * 255));
        w.pos(m.x, m.y);
        w.u8(ang8(m.angle || 0));
        w.u8(Math.min(255, m.ring || 0));
        w.u16(m.r || 0);
      }
    }
  }
  const eproj = g.enemies.projectiles.filter((q) => q.active);
  w.u16(eproj.length);
  for (const q of eproj) {
    w.pos(q.x, q.y);
    w.u8(Math.min(255, q.r));
    const [r, gg, b] = rgb(q.color);
    w.u8(r);
    w.u8(gg);
    w.u8(b);
  }
  // ---- pickups ----
  const picks = g.pickups.pool.filter((q) => q.active);
  w.u16(picks.length);
  for (const q of picks) {
    w.pos(q.x, q.y);
    w.u8(idx(PICKUP_TYPES, q.type));
    w.u8(q.type === "essence" ? idx(ESSENCE_IDS, q.item) : q.type === "potion" ? idx(POTION_IDS, q.item) : q.type === "gear" ? (q.slot === "helmet" ? 4 : 0) | (q.tier || 1) : q.type === "xp" ? (q.value >= 5 ? 1 : 0) : 0);
  }
  // ---- bots ----
  const bots = g.bots?.list || [];
  w.u8(bots.length);
  for (const b of bots) {
    w.u8(idx(HERO_IDS, b.hero.id));
    w.pos(b.x, b.y);
    w.u8(Math.round(Math.max(0, b.hp / b.maxHp) * 255));
    w.u8((b.downed ? 1 : 0) | (b.dead ? 2 : 0) | (b.moving ? 4 : 0) | (b.invul > 0.3 ? 8 : 0) | (b.facing < 0 ? 16 : 0));
    w.u8(ang8(b.aimAngle || 0));
    w.u8(Math.min(255, b.downTime * 8));
    w.u8(Math.min(255, b.revive * 80));
    w.str(b.speech ? b.speech.text : "");
    w.u8(b.speech ? Math.min(255, b.speech.t * 40) : 0);
  }
  // ---- rescue ----
  const civs = g.rescue?.civilians || [];
  w.u8(civs.length);
  for (const c of civs) {
    w.pos(c.x, c.y);
    w.u8(idx(CIV_STATES, c.state));
    w.u8(c.look || 0);
    w.u8(Math.round(Math.max(0, c.hp / c.maxHp) * 255));
    w.u8(Math.min(255, (c.call || 0) * 100));
    w.u8(c.moving ? 1 : 0);
    w.str(c.name);
  }
  const ev = g.rescue?.evac;
  w.u8(ev ? 1 : 0);
  if (ev) w.pos(ev.x, ev.y);
  // ---- portals (dynamic + static state) and destroyed props ----
  const portals = g.world.obstacles.filter((o) => o.active && o.kind === "portal");
  w.u8(portals.length);
  for (const o of portals) {
    w.pos(o.x, o.y);
    w.u8(o.w);
    w.u8(o.h);
    w.u8(idx(["dormant", "ready", "open", "spent"], o.state || "dormant"));
    w.u8(o.unlocked ? 1 : 0);
  }
  // props destroyed since the map was generated (index into world.base, the generation-time list)
  const gone = (g.world.base || []).reduce((a, o, i) => (o.active ? a : (a.push(i), a)), []);
  w.u16(Math.min(gone.length, 600));
  for (const i of gone.slice(0, 600)) w.u16(i);
  // ---- v3.3 acid pools + expedition state ----
  const pools = (g.enemies.pools || []).filter((q) => q.life > 0);
  w.u8(pools.length);
  for (const q of pools) {
    w.pos(q.x, q.y);
    w.u8(q.r);
    w.u8(Math.min(255, q.life * 20));
    w.u8(Math.min(255, q.max * 20));
  }
  w.str(g.expedition ? JSON.stringify(g.expedition.netState()) : "");
  // ---- fx events (json) ----
  w.str(fxEvents.length ? JSON.stringify(fxEvents.slice(0, 60)) : "");
  return w.done();
}

/** Guest side: decode a snapshot into a plain object (applied by OnlineSession). */
export function decodeSnapshot(buf) {
  const r = new Reader(buf),
    s = {};
  s.version = r.u8();
  if (s.version !== NET_VERSION) throw new Error("NET_VERSION");
  s.tick = r.u32();
  s.time = r.f32();
  s.kills = r.u16();
  s.runGold = r.u32();
  s.state = STATES[r.u8()];
  s.level = r.u8();
  s.xp = r.f32();
  s.need = r.f32();
  s.stage = STAGE_IDS[r.u8()];
  s.seed = r.u32();
  s.bossIndex = r.u8();
  s.bossNext = r.f32();
  s.weather = ["clear", "rain", "storm"][r.u8()];
  s.weatherK = r.u8() / 255;
  s.members = [];
  for (let n = r.u8(); n > 0; n--) {
    const m = { slot: r.u8(), tp: r.u8(), hero: HERO_IDS[r.u8()] };
    [m.x, m.y] = r.pos();
    m.hp = r.u16();
    m.maxHp = r.u16();
    const f = r.u8();
    Object.assign(m, { moving: !!(f & 1), downed: !!(f & 2), dead: !!(f & 4), invul: !!(f & 8), facing: f & 16 ? -1 : 1, dashing: !!(f & 32) });
    m.aim = deang(r.u8());
    m.downTime = r.u8() / 8;
    m.revive = r.u8() / 80;
    m.keys = r.u8();
    m.skillCool = r.u8() / 4;
    const st = r.u8();
    m.stance = st & 1 ? "hunt" : "guard";
    m.skillLevel = st >> 1;
    m.level = r.u16();
    const gear = r.u8();
    m.armor = gear & 3;
    m.helmet = (gear >> 2) & 3;
    const an = r.u8();
    if (an) {
      m.anim = { id: WEAPON_IDS[an - 1], angle: deang(r.u8()), k: r.u8() / 200 };
      m.anim.kind = ["melee", "ranged", "greatsword"][r.u8()];
    }
    m.buffs = {};
    for (let k = r.u8(); k > 0; k--) m.buffs[POTION_IDS[r.u8()]] = r.u8() / 10;
    m.shield = { charges: r.u8(), max: r.u8(), plates: r.u8(), radius: r.u8() };
    const sf = r.u8();
    m.shield.evolved = !!(sf & 1);
    m.shield.flash = sf & 2 ? 0.15 : 0;
    m.weapons = [];
    for (let k = r.u8(); k > 0; k--) {
      const id = WEAPON_IDS[r.u8()],
        lv = r.u8();
      const wd = { id, level: lv & 127, evolved: !!(lv & 128), mountCode: r.u8(), disabled: !!r.u8(), mods: [] };
      for (let j = r.u8(); j > 0; j--) wd.mods.push(ESSENCE_IDS[r.u8()]);
      m.weapons.push(wd);
    }
    m.essences = [];
    for (let k = r.u8(); k > 0; k--) m.essences.push(ESSENCE_IDS[r.u8()]);
    m.passives = {};
    for (let k = r.u8(); k > 0; k--) {
      const id = PASSIVE_IDS[r.u8()];
      m.passives[id] = r.u8();
    }
    m.squad = [];
    for (let k = r.u8(); k > 0; k--) {
      const c = { model: MODEL_IDS[r.u8()] };
      [c.x, c.y] = r.pos();
      c.pose = CPOSES[r.u8()];
      c.frame = r.u8();
      c.aim = deang(r.u8());
      const cf = r.u8();
      c.facing = cf & 1 ? -1 : 1;
      c.fired = cf & 2 ? 0.15 : 0;
      c.blink = cf & 4 ? 0.2 : 0;
      c.level = r.u8();
      m.squad.push(c);
    }
    m.bodies = [];
    for (let k = r.u8(); k > 0; k--) {
      const b = { kind: r.u8() ? "gun" : "sword" };
      [b.x, b.y] = r.pos();
      b.angle = deang(r.u8());
      const sw = r.u8();
      b.swing = sw === 255 ? -1 : sw / 254;
      b.recoil = r.u8() / 255;
      const bf = r.u8();
      b.tool = bf & 1 ? "chainsaw" : "blade";
      b.evolved = !!(bf & 2);
      b.level = r.u8();
      m.bodies.push(b);
    }
    m.shots = [];
    for (let k = r.u16(); k > 0; k--) {
      const b = {};
      [b.x, b.y] = r.pos();
      b.id = WEAPON_IDS[r.u8()];
      b.angle = deang(r.u8());
      b.speed = r.u8() * 4;
      b.ballista = !!r.u8();
      m.shots.push(b);
    }
    m.swings = [];
    for (let k = r.u8(); k > 0; k--) {
      const a = { id: WEAPON_IDS[r.u8()] };
      [a.x, a.y] = r.pos();
      a.angle = deang(r.u8());
      a.width = r.u8() / 60;
      a.reach = r.u8();
      a.k = r.u8() / 255;
      a.kind = r.u8() ? "arc" : "thrust";
      a.self = !!r.u8();
      a.hit = !!r.u8();
      m.swings.push(a);
    }
    m.lasers = [];
    for (let k = r.u8(); k > 0; k--) {
      const l = {};
      [l.x, l.y] = r.pos();
      [l.tx, l.ty] = r.pos();
      l.color = hex(r.u8(), r.u8(), r.u8());
      l.life = r.u8() / 400;
      m.lasers.push(l);
    }
    s.members.push(m);
  }
  s.enemies = [];
  for (let n = r.u16(); n > 0; n--) {
    const e = { slot: r.u16(), type: ENEMY_IDS[r.u8()] };
    [e.x, e.y] = r.pos();
    e.hpk = r.u8() / 255;
    const f = r.u8();
    Object.assign(e, { boss: !!(f & 1), half: !!(f & 2), phase2: !!(f & 4), hit: f & 8 ? 0.09 : 0, stun: f & 16 ? 0.2 : 0 });
    if (e.boss || e.half) {
      e.pose = POSES[r.u8()];
      e.poseT = r.u8() / 255;
      e.heads = r.u8();
      e.phase = r.u8() / 40;
      e.enrage = r.u8() / 50;
      e.aim = deang(r.u8());
      if (f & 32) {
        const m = { kind: MOVE_KINDS[r.u8()], stage: MOVE_STAGES[r.u8()] };
        const k = r.u8() / 255;
        [m.x, m.y] = r.pos();
        m.angle = deang(r.u8());
        m.ring = r.u8();
        m.r = r.u16();
        m.dur = 1;
        m.t = k;
        e.move = m;
      }
    }
    s.enemies.push(e);
  }
  s.eproj = [];
  for (let n = r.u16(); n > 0; n--) {
    const q = {};
    [q.x, q.y] = r.pos();
    q.r = r.u8();
    q.color = hex(r.u8(), r.u8(), r.u8());
    s.eproj.push(q);
  }
  s.pickups = [];
  for (let n = r.u16(); n > 0; n--) {
    const q = {};
    [q.x, q.y] = r.pos();
    q.type = PICKUP_TYPES[r.u8()];
    const sub = r.u8();
    if (q.type === "essence") q.item = ESSENCE_IDS[sub];
    else if (q.type === "potion") q.item = POTION_IDS[sub];
    else if (q.type === "gear") {
      q.slot = sub & 4 ? "helmet" : "armor";
      q.tier = sub & 3;
    } else if (q.type === "xp") q.value = sub ? 5 : 1;
    s.pickups.push(q);
  }
  s.bots = [];
  for (let n = r.u8(); n > 0; n--) {
    const b = { hero: HERO_IDS[r.u8()] };
    [b.x, b.y] = r.pos();
    b.hpk = r.u8() / 255;
    const f = r.u8();
    Object.assign(b, { downed: !!(f & 1), dead: !!(f & 2), moving: !!(f & 4), invul: f & 8 ? 0.5 : 0, facing: f & 16 ? -1 : 1 });
    b.aim = deang(r.u8());
    b.downTime = r.u8() / 8;
    b.revive = r.u8() / 80;
    b.speech = r.str();
    b.speechT = r.u8() / 40;
    s.bots.push(b);
  }
  s.civs = [];
  for (let n = r.u8(); n > 0; n--) {
    const c = {};
    [c.x, c.y] = r.pos();
    c.state = CIV_STATES[r.u8()];
    c.look = r.u8();
    c.hpk = r.u8() / 255;
    c.call = r.u8() / 100;
    c.moving = !!r.u8();
    c.name = r.str();
    s.civs.push(c);
  }
  s.evac = r.u8() ? r.pos() : null;
  s.portals = [];
  for (let n = r.u8(); n > 0; n--) {
    const o = {};
    [o.x, o.y] = r.pos();
    o.w = r.u8();
    o.h = r.u8();
    o.state = ["dormant", "ready", "open", "spent"][r.u8()];
    o.unlocked = !!r.u8();
    s.portals.push(o);
  }
  s.gone = [];
  for (let n = r.u16(); n > 0; n--) s.gone.push(r.u16());
  s.pools = [];
  for (let n = r.u8(); n > 0; n--) {
    const q = {};
    [q.x, q.y] = r.pos();
    q.r = r.u8();
    q.life = r.u8() / 20;
    q.max = r.u8() / 20;
    s.pools.push(q);
  }
  const ex = r.str();
  s.exp = ex ? JSON.parse(ex) : null;
  const fx = r.str();
  s.fx = fx ? JSON.parse(fx) : [];
  return s;
}

/** Guest → host input frame (binary, ~12 bytes). */
export function encodeInput(p, extra = {}) {
  const w = new Writer(32);
  w.pos(p.x, p.y);
  w.u8((p.moving ? 1 : 0) | (p.facing < 0 ? 2 : 0) | (p.dashTimer > 0 ? 4 : 0));
  w.u8(ang8(p.aimAngle || 0));
  w.u8(extra.seq & 255);
  return w.done();
}
export function decodeInput(buf) {
  const r = new Reader(buf),
    [x, y] = r.pos(),
    f = r.u8();
  return { x, y, moving: !!(f & 1), facing: f & 2 ? -1 : 1, dashing: !!(f & 4), aim: deang(r.u8()), seq: r.u8() };
}
