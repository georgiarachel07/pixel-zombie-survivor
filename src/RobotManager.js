import { voxelFrame, drawVoxel, mountPoint } from "./VoxelModels.js?v=3.2.1";
import { drawMounts } from "./WeaponVisuals.js?v=3.2.1";
import { STANCES } from "./data.js?v=3.2.1";
// v3.0 Assistant Robot "Unit-7": always deployed, hovers over your shoulder and carries weapon mounts.
// (The Robot Sword / Robot Gun level-up skills still add their own self-armed bots in WeaponSystem.)
export class RobotManager {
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
  constructor(game, member = null) {
    this.game = game;
    this.member = member;
    const p = this.player;
    this.unit = {
      id: "unit",
      kind: "robot",
      model: "unit",
      name: "Unit-7",
      x: p.x - 22,
      y: p.y - 6,
      radius: 6,
      flying: true,
      facing: 1,
      pose: "idle",
      frame: 0,
      aim: 0,
      fired: 0,
      anim: 0,
      slot: { x: -20, y: -8 },
      affinity: ["gun", "magic"],
      level: 1,
    };
    this.list = [this.unit];
  }
  update(dt) {
    const g = this.game,
      p = this.player,
      stance = STANCES[this.stanceName] || STANCES.guard;
    for (const r of this.list) {
      r.fired = Math.max(0, r.fired - dt);
      r.anim += dt;
      const hx = p.x + r.slot.x * p.facing,
        hy = p.y + r.slot.y,
        k = 1 - Math.exp(-(stance === STANCES.hunt ? 5 : 8) * dt);
      r.x += (hx - r.x) * k;
      r.y += (hy - r.y) * k;
      if (Math.hypot(p.x - r.x, p.y - r.y) > 320) {
        r.x = hx;
        r.y = hy;
      }
      const t = g.enemies?.hash?.nearest?.(r.x, r.y, 360);
      if (t) r.aim = Math.atan2(t.y - r.y, t.x - r.x);
      r.facing = Math.cos(r.aim) < 0 ? -1 : 1;
      r.pose = r.fired > 0 ? "attack" : "idle";
      r.frame = (r.anim * 6) | 0;
    }
  }
  draw(ctx, cx, cy, time) {
    const g = this.game;
    for (const r of this.list) {
      const x = r.x - cx,
        y = r.y - cy,
        fr = voxelFrame(r.model, r.pose, r.frame);
      ctx.fillStyle = "#06100a66";
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 7, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      drawVoxel(ctx, fr, x, y, r.facing < 0);
      const m = mountPoint(fr, x, y, r.facing < 0);
      drawMounts(ctx, this.W?.mountsOf?.(r) || [], m.x, m.y, r.aim, time, r.fired > 0);
    }
  }
}
