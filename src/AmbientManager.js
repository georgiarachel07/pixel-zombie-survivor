import { baked, drawBakedFrame } from "./FXManager.js?v=3.3.0";
// Pooled ambient critters and light hazards. Visuals are PixelFX critters pre-rendered once into
// frame caches, so dozens on screen cost one drawImage each. Harmless critters are scenery; flying
// skulls and eyeballs telegraph, swoop once for light damage, and pop if the player dashes through.

// Butterflies and birds live only on open, outdoor grassland; bats, skulls and eyeballs haunt dark,
// ruined or underground stages.
export const OUTDOOR_STAGES = ["forest", "frost"];
export const STAGE_CRITTERS = {
  forest: [["butterfly", 7], ["bird", 5]],
  dungeon: [["bat", 7], ["eyeball", 2]],
  graveyard: [["bat", 6], ["flying-skull", 3], ["eyeball", 1]],
  volcano: [["flying-skull", 4], ["bat", 3], ["eyeball", 2]],
  frost: [["bird", 4], ["butterfly", 2]],
  anomaly: [["eyeball", 5], ["bat", 3], ["flying-skull", 1]],
  base: [["bat", 5], ["eyeball", 2]],
  city: [["bat", 5], ["flying-skull", 2], ["eyeball", 2]],
};
export const HAZARDS = {
  "flying-skull": { damage: 7, speed: 200, color: "#e8dcc0" },
  eyeball: { damage: 5, speed: 170, color: "#ff8a95" },
};
const SPEED = { butterfly: 18, bird: 70, bat: 55, "flying-skull": 34, eyeball: 26 };

export class AmbientManager {
  constructor(game, size = 48) {
    this.game = game;
    this.pool = Array.from({ length: size }, (_, id) => ({ id, active: false }));
    this.clock = 0;
    this.hazardCooldown = 8;
  }
  get count() {
    return this.pool.reduce((n, c) => n + (c.active ? 1 : 0), 0);
  }
  countOf(kind) {
    let n = 0;
    for (const c of this.pool) if (c.active && c.kind === kind) n++;
    return n;
  }
  reset() {
    for (const c of this.pool) c.active = false;
    this.hazardCooldown = 8;
  }
  spawn(kind, near = false) {
    const g = this.game,
      p = g.player,
      c = this.pool.find((q) => !q.active);
    if (!c || !p) return null;
    const a = Math.random() * Math.PI * 2,
      d = near ? 170 + Math.random() * 60 : 360 + Math.random() * 80,
      heading = a + Math.PI + (Math.random() - 0.5) * 1.2,
      s = SPEED[kind] * (0.75 + Math.random() * 0.5);
    Object.assign(c, {
      active: true,
      kind,
      hazard: !!HAZARDS[kind],
      x: p.x + Math.cos(a) * d,
      y: p.y + Math.sin(a) * d,
      vx: Math.cos(heading) * s,
      vy: Math.sin(heading) * s,
      phase: Math.random() * 10,
      age: 0,
      life: 25 + Math.random() * 20,
      state: "drift",
      timer: 0,
      tx: 0,
      ty: 0,
      hitDone: false,
    });
    if (near) g.fx.play?.("warp-in", c.x, c.y, { scale: 0.45 });
    return c;
  }
  update(dt) {
    const g = this.game,
      p = g.player;
    if (!p) return;
    const table = STAGE_CRITTERS[g.world.biome] || STAGE_CRITTERS[g.world.stage] || STAGE_CRITTERS.forest,
      bossFight = g.director?.suppressing || g.enemies?.pool?.some?.((e) => e.active && e.boss);
    this.clock -= dt;
    if (this.clock <= 0) {
      this.clock = 0.6;
      for (const [kind, want] of table)
        if (this.countOf(kind) < want && !(HAZARDS[kind] && bossFight)) {
          this.spawn(kind, !!HAZARDS[kind] && Math.random() < 0.4);
          break;
        }
    }
    this.hazardCooldown -= dt;
    for (const c of this.pool) {
      if (!c.active) continue;
      c.age += dt;
      const dx = p.x - c.x,
        dy = p.y - c.y,
        d = Math.hypot(dx, dy) || 1;
      if (c.state === "drift") {
        c.x += (c.vx + Math.sin(c.age * 1.3 + c.phase) * 14) * dt;
        c.y += (c.vy + Math.cos(c.age * 1.7 + c.phase) * 10) * dt;
        if (
          c.hazard &&
          !bossFight &&
          this.hazardCooldown <= 0 &&
          d < 150 &&
          d > 40
        ) {
          c.state = "warn";
          c.timer = 0.75;
          this.hazardCooldown = 5 + Math.random() * 4;
          g.fx.ring(c.x, c.y, 16, HAZARDS[c.kind].color, 0.75);
        }
      } else if (c.state === "warn") {
        c.tx = p.x;
        c.ty = p.y;
        if ((c.timer -= dt) <= 0) {
          c.state = "dive";
          c.timer = 0.7;
          const s = HAZARDS[c.kind].speed;
          c.vx = ((c.tx - c.x) / d) * s;
          c.vy = ((c.ty - c.y) / d) * s;
        }
      } else if (c.state === "dive") {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        if (!c.hitDone && d < p.radius + 8) {
          c.hitDone = true;
          if (p.dashTimer > 0) {
            // A dash through a diving hazard destroys it and leaves a little XP.
            g.fx.burst(c.x, c.y, HAZARDS[c.kind].color, 10);
            g.fx.play?.("collect", c.x, c.y, { scale: 0.6 });
            g.pickups?.drop(c.x, c.y, "xp", 2);
            c.active = false;
            continue;
          }
          p.hurt(HAZARDS[c.kind].damage, g);
        }
        if ((c.timer -= dt) <= 0) {
          c.state = "flee";
          const a = Math.atan2(c.vy, c.vx);
          c.vx = Math.cos(a) * 90;
          c.vy = Math.sin(a) * 90;
        }
      } else {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
      }
      if (c.age > c.life || d > 560) c.active = false;
    }
  }
  draw(ctx, cx, cy, time, w, h) {
    for (const c of this.pool) {
      if (!c.active) continue;
      const x = c.x - cx,
        y = c.y - cy;
      if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
      const b = baked(c.kind),
        fade = Math.min(1, c.age * 2, (c.life - c.age) * 2);
      if (c.hazard) {
        ctx.fillStyle = "#04080655";
        ctx.beginPath();
        ctx.ellipse(x, y + 14, 6, 2, 0, 0, Math.PI * 2);
        ctx.fill();
        if (c.state === "warn" && ((time * 10) | 0) % 2 === 0) {
          ctx.fillStyle = HAZARDS[c.kind].color;
          ctx.fillRect(x - 1, y - 24, 2, 6);
          ctx.fillRect(x - 1, y - 16, 2, 2);
        }
      }
      if (b)
        drawBakedFrame(ctx, b, c.age + c.phase, x, y, {
          flip: c.vx < 0,
          alpha: Math.max(0, fade),
        });
      else {
        ctx.fillStyle = c.hazard ? HAZARDS[c.kind].color : "#c9c3a0";
        ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 3);
      }
    }
  }
}
