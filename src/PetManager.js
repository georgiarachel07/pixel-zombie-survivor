import { voxelFrame, drawVoxel, mountPoint } from "./VoxelModels.js?v=3.3.0";
import { drawMounts } from "./WeaponVisuals.js?v=3.3.0";
import { PETS, STANCES, WEAPON_FAMILY, HEROES } from "./data.js?v=3.3.0";
// v3.0 combat pets (bought in the Kennel) and the squad registry. Every weapon instance carries
// `w.mount` = the id of the companion that wields it; WeaponSystem fires from that companion.
const SLOTS = [
  { x: -26, y: 12 },
  { x: 24, y: 14 },
  { x: 0, y: 22 },
];

export class PetManager {
  // v3.2 online co-op: each system serves one squad member (falls back to the single local player).
  get player() {
    return this.member?.player || this.game.player;
  }
  get W() {
    return this.member?.weapons || this.game.weapons;
  }
  get P() {
    return this.member?.pets || this.game.pets;
  }
  get Rb() {
    return this.member?.robots || this.game.robots;
  }
  get S() {
    return this.member?.skills || this.game.skills;
  }
  get In() {
    return this.member?.input || this.game.input;
  }
  get stanceName() {
    return this.member?.stance || this.game.stance;
  }
  constructor(game, loadout = null, member = null) {
    this.game = game;
    this.member = member;
    this.fires = Array.from({ length: 24 }, () => ({ life: 0 }));
    const save = game.save?.data?.pets,
      hero = this.player.hero,
      ids = [...(loadout || save?.loadout || ["hound"])];
    // A class companion (e.g. the Warrior's Iron Tortoise) always deploys, on loan if not owned.
    if (hero.companion && !ids.includes(hero.companion)) ids.unshift(hero.companion);
    this.list = ids.slice(0, 3).map((id, i) => this.make(id, this.member?.petLevels?.[id] || save?.owned?.[id] || 1, i));
  }
  make(petId, level, i) {
    const def = PETS[petId] || PETS.hound,
      p = this.player;
    return {
      id: "pet:" + petId,
      kind: "pet",
      petId,
      model: petId,
      name: def.name,
      level,
      trait: def.trait,
      affinity: def.affinity,
      speed: def.speed,
      flying: !!def.flying,
      x: p.x + SLOTS[i].x,
      y: p.y + SLOTS[i].y,
      radius: 6,
      facing: 1,
      pose: "idle",
      frame: 0,
      anim: Math.random() * 3,
      aim: 0,
      fired: 0,
      slot: SLOTS[i],
      blink: 0,
      ability: 2 + i,
      alertCool: 5,
      medkitCool: 0,
    };
  }
  /** Robots + pets, in mount-priority order. */
  all() {
    return [...(this.Rb?.list || []), ...this.list];
  }
  byId(id) {
    return this.all().find((c) => c.id === id) || null;
  }
  /** Best companion for a weapon: matching affinity first, then the least-loaded companion. */
  bestFor(weaponId, exclude = null) {
    const fam = WEAPON_FAMILY[weaponId] || "gun",
      load = (c) => (this.W?.weapons || []).filter((w) => w !== exclude && w.mount === c.id).length;
    const ranked = this.all()
      .map((c) => ({ c, score: (c.affinity?.includes(fam) ? 10 - c.affinity.indexOf(fam) * 2 : 0) - load(c) * 3 }))
      .sort((a, b) => b.score - a.score);
    return ranked[0]?.c || null;
  }
  autoAssign(w) {
    if (!w || w.mount) return w?.mount;
    // The class's signature starter stays in the survivor's own hands.
    if (w.id === this.player.hero.weapon && !this.W?.weapons?.some((x) => x !== w && x.mount === "player"))
      return (w.mount = "player");
    if (w.id === "robotSword" || w.id === "robotGun") return (w.mount = "self");
    const c = this.bestFor(w.id, w);
    w.mount = c ? c.id : null;
    return w.mount;
  }
  assign(w, id) {
    if (w && (id === "player" || this.byId(id))) w.mount = id;
  }
  ownerOf(w) {
    if (w?.mount === "player") return this.player;
    return w?.mount && w.mount !== "self" ? this.byId(w.mount) : null;
  }
  /** Trait strength scales with kennel level (1–5). */
  traitOf(c) {
    if (!c || c.kind !== "pet") return null;
    const lv = c.level - 1;
    switch (c.trait) {
      case "melee":
        return { cooldown: 0.85 - 0.03 * lv };
      case "crit":
        return { pierce: 1, crit: 0.08 + 0.02 * lv };
      case "shield":
        return { charges: 1, radius: 1.2 + 0.05 * lv };
      case "burn":
        return { burn: 6 + 3 * lv };
      case "area":
        return { area: 1.2 + 0.05 * lv, knock: 1.4, magnet: 30 };
      case "guard":
        return { cooldown: 0.92 - 0.02 * lv };
      case "pyro":
        return { burn: 4 + 2 * lv };
    }
    return null;
  }
  update(dt) {
    const g = this.game,
      p = this.player,
      stance = STANCES[this.stanceName] || STANCES.guard,
      weapons = this.W?.weapons || [];
    p.petMagnet = this.list.reduce((n, c) => n + (this.traitOf(c)?.magnet || 0), 0);
    this.updateFires(dt);
    for (const c of this.list) {
      c.fired = Math.max(0, c.fired - dt);
      c.anim += dt;
      c.blink = Math.max(0, c.blink - dt);
      const melee = weapons.some((w) => w.mount === c.id && WEAPON_FAMILY[w.id] === "melee" && !w.disabled),
        hx = p.x + c.slot.x * p.facing,
        hy = p.y + c.slot.y;
      let tx = hx,
        ty = hy;
      // Melee carriers (and everyone in HUNT stance) chase the nearest zombie within the leash.
      const t = g.enemies?.hash?.nearest?.(c.x, c.y, stance.chase);
      if (t && (melee || stance === STANCES.hunt) && Math.hypot(t.x - p.x, t.y - p.y) < stance.leash + stance.chase * 0.5) {
        const a = Math.atan2(t.y - c.y, t.x - c.x),
          stand = melee ? 14 : 70;
        tx = t.x - Math.cos(a) * stand;
        ty = t.y - Math.sin(a) * stand;
      }
      if (t) c.aim = Math.atan2(t.y - c.y, t.x - c.x);
      const dx = tx - c.x,
        dy = ty - c.y,
        d = Math.hypot(dx, dy);
      let moving = false;
      if (d > 3) {
        const step = Math.min(d, c.speed * dt * (d > 60 ? 1.5 : 1));
        if (c.flying || !g.world?.move) {
          c.x += (dx / d) * step;
          c.y += (dy / d) * step;
        } else g.world.move(c, (dx / d) * step, (dy / d) * step);
        moving = step > 0.4;
        c.facing = dx < -0.5 ? -1 : dx > 0.5 ? 1 : c.facing;
      } else if (t) c.facing = Math.cos(c.aim) < 0 ? -1 : 1;
      // Rift Cat blinks to its formation slot when it falls far behind.
      if (Math.hypot(p.x - c.x, p.y - c.y) > (c.petId === "cat" ? 180 : 320)) {
        if (c.petId === "cat") g.fx?.play?.("collect", c.x, c.y, { scale: 0.5 });
        c.x = hx;
        c.y = hy;
        c.blink = 0.3;
      }
      this.ability(c, dt);
      c.pose = c.fired > 0 ? "attack" : moving ? "run" : "idle";
      c.frame = (c.anim * (c.pose === "run" ? 10 : 4)) | 0;
    }
  }
  /** v3.1 signature behaviours for the utility pets. */
  ability(c, dt) {
    const g = this.game,
      p = this.player,
      lv = c.level;
    c.ability -= dt;
    c.alertCool -= dt;
    c.medkitCool -= dt;
    if (c.trait === "guard") {
      // tackle the nearest fast zombie (runners/crawlers first)
      if (c.ability <= 0) {
        let best = null,
          bd = 150;
        g.enemies?.hash?.query?.(c.x, c.y, 150, (e) => {
          const fast = e.type === "runner" || e.type === "crawler" ? 0 : 60,
            d = Math.hypot(e.x - c.x, e.y - c.y) + fast;
          if (d < bd) {
            bd = d;
            best = e;
          }
        });
        if (best) {
          c.ability = 2.6 - lv * 0.15;
          c.x = best.x - Math.cos(c.aim) * 10;
          c.y = best.y - Math.sin(c.aim) * 10;
          best.stun = Math.max(best.stun || 0, 0.8 + lv * 0.1);
          g.enemies.hit(best, 16 + lv * 6, { knock: 120, angle: c.aim });
          g.fx?.play?.("hit-spark", best.x, best.y, { angle: c.aim, scale: 0.6 });
          c.fired = 0.25;
        } else c.ability = 0.5;
      }
      // bark alerts: boss or stranded survivor nearby
      if (c.alertCool <= 0) {
        const boss = g.enemies?.pool?.find?.((e) => e.active && (e.boss || e.half) && Math.hypot(e.x - p.x, e.y - p.y) < 520),
          civ = g.rescue?.trapped,
          near = civ && Math.hypot(civ.x - p.x, civ.y - p.y) < 560;
        if (boss || near) {
          c.alertCool = 20;
          g.toast?.(`WOOF! ${c.name.toUpperCase()} SENSES ${boss ? "A BOSS" : "A SURVIVOR"} NEARBY`, 2.2);
          g.fx?.ring?.(c.x, c.y, 40, boss ? "#ff8a5a" : "#ffd166", 0.6);
          g.audio?.effect?.("boss");
        }
      }
    } else if (c.trait === "scavenge") {
      if (c.ability <= 0) {
        c.ability = Math.max(0.5, 1.3 - lv * 0.12);
        let far = null,
          fd = 0;
        for (const q of g.pickups?.pool || []) {
          if (!q.active || q.magnetized || !["xp", "gold", "potion", "heal", "key"].includes(q.type)) continue;
          const d = Math.hypot(q.x - p.x, q.y - p.y);
          if (d < 420 && d > fd) {
            fd = d;
            far = q;
          }
        }
        if (far) {
          far.magnetized = true;
          this.W?.laser?.(c.x, c.y - 12, far.x, far.y, "#ffe08a");
        }
      }
      if (c.alertCool <= 0) {
        // blinding flash: stun zombies close to the drone
        let hit = 0;
        g.enemies?.hash?.query?.(c.x, c.y, 50, (e) => {
          if (!e.boss && Math.hypot(e.x - c.x, e.y - c.y) < 50) {
            e.stun = Math.max(e.stun || 0, 1 + lv * 0.15);
            hit++;
          }
        });
        if (hit) {
          c.alertCool = Math.max(3, 6 - lv * 0.5);
          g.fx?.ring?.(c.x, c.y, 50, "#fff8d8", 0.35);
          c.fired = 0.2;
        } else c.alertCool = 0.6;
      }
    } else if (c.trait === "medic") {
      if (c.ability <= 0) {
        c.ability = Math.max(5, 9 - lv * 0.6);
        const heal = 3 + lv;
        let healed = false;
        if (Math.hypot(p.x - c.x, p.y - c.y) < 80 && p.hp < p.maxHp && !p.downed) {
          p.hp = Math.min(p.maxHp, p.hp + heal);
          healed = true;
        }
        for (const b of g.bots?.list || [])
          if (!b.dead && !b.downed && Math.hypot(b.x - c.x, b.y - c.y) < 80 && b.hp < b.maxHp) {
            b.hp = Math.min(b.maxHp, b.hp + heal);
            healed = true;
          }
        if (healed) {
          g.fx?.ring?.(c.x, c.y, 70, "#7cf08a", 0.6);
          g.fx?.text?.(p.x, p.y, `+${heal}`, "#a6db97");
          c.fired = 0.3;
        }
      }
      if (p.hp < p.maxHp * 0.35 && c.medkitCool <= 0 && !p.downed) {
        c.medkitCool = Math.max(25, 45 - lv * 4);
        g.pickups?.drop?.(c.x, c.y + 4, "heal", 15 + lv * 5);
        g.toast?.(`${c.name.toUpperCase()} DROPPED A MEDKIT`, 2);
      }
    } else if (c.trait === "pyro") {
      if (c.ability <= 0) {
        const t = g.enemies?.hash?.nearest?.(c.x, c.y, 170);
        if (t) {
          c.ability = Math.max(2.2, 4 - lv * 0.3);
          const a = Math.atan2(t.y - c.y, t.x - c.x),
            len = 110;
          for (let k = 0; k <= 6; k++) {
            const f = this.fires.find((x) => x.life <= 0);
            if (f) Object.assign(f, { x: c.x + Math.cos(a) * len * (k / 6), y: c.y + Math.sin(a) * len * (k / 6), life: 2.5, max: 2.5, tick: 0 });
          }
          c.x += Math.cos(a) * len;
          c.y += Math.sin(a) * len;
          c.fired = 0.35;
          c.facing = Math.cos(a) < 0 ? -1 : 1;
          g.fx?.burst?.(c.x, c.y, "#ff8a3a", 10);
        } else c.ability = 0.6;
      }
    }
  }
  /** Bark immediately when a distress call goes out (Tactical Hound). */
  onDistress() {
    for (const c of this.list) if (c.trait === "guard") c.alertCool = 0;
  }
  updateFires(dt) {
    const g = this.game,
      lv = this.list.find((c) => c.trait === "pyro")?.level || 1;
    for (const f of this.fires) {
      if (f.life <= 0) continue;
      f.life -= dt;
      f.tick -= dt;
      if (f.tick <= 0) {
        f.tick = 0.3;
        g.enemies?.hash?.query?.(f.x, f.y, 18, (e) => {
          if (Math.hypot(e.x - f.x, e.y - f.y) < 14 + e.radius) g.enemies.hit(e, 3 + lv, { bleed: 6 + lv * 2 });
        });
      }
    }
  }
  drawFires(ctx, cx, cy, time) {
    for (const f of this.fires) {
      if (f.life <= 0) continue;
      const x = Math.round(f.x - cx),
        y = Math.round(f.y - cy),
        k = f.life / f.max,
        h = ((time * 14 + f.x) | 0) % 3;
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.fillStyle = "#7a2410";
      ctx.fillRect(x - 5, y - 1, 10, 2);
      ctx.fillStyle = "#ff6a2a";
      ctx.fillRect(x - 3, y - 4 - h, 3, 4 + h);
      ctx.fillRect(x + 1, y - 3 - ((h + 1) % 3), 3, 3 + ((h + 1) % 3));
      ctx.fillStyle = "#ffd27a";
      ctx.fillRect(x - 2, y - 2 - h, 1, 2);
      ctx.fillRect(x + 2, y - 2, 1, 1);
    }
    ctx.globalAlpha = 1;
  }
  draw(ctx, cx, cy, time) {
    const g = this.game;
    this.drawFires(ctx, cx, cy, time);
    for (const c of this.list) {
      const x = c.x - cx,
        y = c.y - cy,
        fr = voxelFrame(c.model, c.pose, c.frame);
      ctx.fillStyle = "#06100a77";
      ctx.beginPath();
      ctx.ellipse(x, y + 1, c.flying ? 6 : 9, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      drawVoxel(ctx, fr, x, y + (c.flying ? -4 + Math.sin(time * 4 + c.anim) * 2 : 0), c.facing < 0, c.blink > 0 ? 0.5 : 1);
      const m = mountPoint(fr, x, y + (c.flying ? -4 : 0), c.facing < 0);
      drawMounts(ctx, this.W?.mountsOf?.(c) || [], m.x, m.y, c.aim, time, c.fired > 0);
    }
  }
}
export function starterCompanionName(heroId) {
  const hero = HEROES.find((h) => h.id === heroId);
  return hero?.companion ? PETS[hero.companion].name : null;
}
