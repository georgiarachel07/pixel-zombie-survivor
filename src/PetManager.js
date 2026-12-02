import { voxelFrame, drawVoxel, mountPoint } from "./VoxelModels.js?v=3.0.1";
import { drawMounts } from "./WeaponVisuals.js?v=3.0.1";
import { PETS, STANCES, WEAPON_FAMILY, HEROES } from "./data.js?v=3.0.1";
// v3.0 combat pets (bought in the Kennel) and the squad registry. Every weapon instance carries
// `w.mount` = the id of the companion that wields it; WeaponSystem fires from that companion.
const SLOTS = [
  { x: -26, y: 12 },
  { x: 24, y: 14 },
  { x: 0, y: 22 },
];

export class PetManager {
  constructor(game, loadout = null) {
    this.game = game;
    const save = game.save?.data?.pets,
      hero = game.player.hero,
      ids = [...(loadout || save?.loadout || ["hound"])];
    // A class companion (e.g. the Warrior's Iron Tortoise) always deploys, on loan if not owned.
    if (hero.companion && !ids.includes(hero.companion)) ids.unshift(hero.companion);
    this.list = ids.slice(0, 3).map((id, i) => this.make(id, save?.owned?.[id] || 1, i));
  }
  make(petId, level, i) {
    const def = PETS[petId] || PETS.hound,
      p = this.game.player;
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
    };
  }
  /** Robots + pets, in mount-priority order. */
  all() {
    return [...(this.game.robots?.list || []), ...this.list];
  }
  byId(id) {
    return this.all().find((c) => c.id === id) || null;
  }
  /** Best companion for a weapon: matching affinity first, then the least-loaded companion. */
  bestFor(weaponId, exclude = null) {
    const fam = WEAPON_FAMILY[weaponId] || "gun",
      load = (c) => (this.game.weapons?.weapons || []).filter((w) => w !== exclude && w.mount === c.id).length;
    const ranked = this.all()
      .map((c) => ({ c, score: (c.affinity?.includes(fam) ? 10 - c.affinity.indexOf(fam) * 2 : 0) - load(c) * 3 }))
      .sort((a, b) => b.score - a.score);
    return ranked[0]?.c || null;
  }
  autoAssign(w) {
    if (!w || w.mount) return w?.mount;
    // The class's signature starter stays in the survivor's own hands.
    if (w.id === this.game.player.hero.weapon && !this.game.weapons?.weapons?.some((x) => x !== w && x.mount === "player"))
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
    if (w?.mount === "player") return this.game.player;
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
    }
    return null;
  }
  update(dt) {
    const g = this.game,
      p = g.player,
      stance = STANCES[g.stance] || STANCES.guard,
      weapons = g.weapons?.weapons || [];
    p.petMagnet = this.list.reduce((n, c) => n + (this.traitOf(c)?.magnet || 0), 0);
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
      c.pose = c.fired > 0 ? "attack" : moving ? "run" : "idle";
      c.frame = (c.anim * (c.pose === "run" ? 10 : 4)) | 0;
    }
  }
  draw(ctx, cx, cy, time) {
    const g = this.game;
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
      drawMounts(ctx, g.weapons?.mountsOf?.(c) || [], m.x, m.y, c.aim, time, c.fired > 0);
    }
  }
}
export function starterCompanionName(heroId) {
  const hero = HEROES.find((h) => h.id === heroId);
  return hero?.companion ? PETS[hero.companion].name : null;
}
