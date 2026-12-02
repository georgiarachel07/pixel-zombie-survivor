import { baked, PAD } from "./FXManager.js?v=3.3.0";
// Dynamic weather. Rain starts and stops at random mid-run on outdoor stages; graveyard and city can turn
// stormy (heavier rain + lightning). Visuals only: the PixelFX rain loop is drawn as a screen overlay (its
// translucent sky wash doubles as the darker, cooler lighting), puddles form on the ground in world space,
// ripple while it rains, splash when walked through, and dry up afterwards.

export const WEATHER_STAGES = {
  forest: { rain: 0.5, storm: 0 },
  graveyard: { rain: 0.55, storm: 0.4 },
  city: { rain: 0.55, storm: 0.4 },
  base: { rain: 0.4, storm: 0 },
};
export const FADE_RATE = 1 / 6; // intensity units per second (≈6 s fade in/out)

export class Weather {
  constructor(game, rand = Math.random) {
    this.game = game;
    this.rand = rand;
    this.kind = "clear"; // clear | rain | storm
    this.intensity = 0;
    this.target = 0;
    this.timer = 25 + rand() * 30; // first roll after 25–55 s
    this.puddles = Array.from({ length: 28 }, () => ({ active: false }));
    this.lightning = 0;
    this.flash = 0;
    this.splashClock = 0;
    this.rippleClock = 0;
    this.ripples = Array.from({ length: 24 }, () => ({ life: 0 }));
  }
  get enabled() {
    return this.game.save?.data?.settings?.weather !== false;
  }
  get allowed() {
    return !!WEATHER_STAGES[this.game.world?.stage] && this.enabled;
  }
  get raining() {
    return this.intensity > 0.05;
  }
  /** Begin rain now (used by the roll, and handy for QA). */
  start(kind = "rain", seconds = 35 + this.rand() * 45) {
    this.kind = kind;
    this.target = kind === "storm" ? 1 : 0.75;
    this.timer = seconds;
    this.lightning = 4 + this.rand() * 6;
    this.game.toast?.(kind === "storm" ? "A STORM ROLLS IN" : "RAIN BEGINS TO FALL", 2.5);
  }
  stop(seconds = 40 + this.rand() * 60) {
    if (this.kind !== "clear") this.game.toast?.("THE RAIN EASES OFF", 2);
    this.kind = "clear";
    this.target = 0;
    this.timer = seconds;
  }
  /**
   * v3.3 lightning chain: a strike electrocutes zombies under it and arcs through every zombie standing in
   * a nearby puddle (host / solo only — guests see it through the snapshot).
   */
  strike(x, y) {
    const g = this.game;
    if (g.isGuest || !g.enemies?.hash) return 0;
    const hit = [];
    g.enemies.hash.query(x, y, 46, (e) => {
      if (e.active && !e.boss && !e.half) hit.push(e);
    });
    for (const q of this.puddles)
      if (q.active && Math.hypot(q.x - x, q.y - y) < 260)
        g.enemies.hash.query(q.x, q.y, q.r + 4, (e) => {
          if (e.active && !hit.includes(e)) hit.push(e);
        });
    let prev = { x, y };
    for (const e of hit.slice(0, 16)) {
      g.enemies.hit(e, 45, { ignoreArmor: true });
      const l = g.weapons?.lasers?.find((q) => q.life <= 0);
      if (l) Object.assign(l, { x: prev.x, y: prev.y, tx: e.x, ty: e.y, life: 0.16, color: "#bff3ff" });
      prev = e;
    }
    if (hit.length > 2) g.toast?.(`LIGHTNING CHAIN · ${hit.length} ZOMBIES ELECTRIFIED`, 1.6);
    return hit.length;
  }
  /** Called on stage change: indoor/volcanic stages clear instantly. */
  onStage() {
    if (!this.allowed) {
      this.kind = "clear";
      this.target = this.intensity = 0;
      for (const p of this.puddles) p.active = false;
    }
  }
  update(dt) {
    const g = this.game,
      p = g.player;
    if (!this.allowed && this.target > 0) this.stop();
    this.timer -= dt;
    if (this.timer <= 0) {
      if (this.kind === "clear" && this.allowed) {
        const spec = WEATHER_STAGES[g.world.stage];
        if (this.rand() < spec.rain) this.start(this.rand() < spec.storm ? "storm" : "rain");
        else this.timer = 30 + this.rand() * 40;
      } else this.stop();
    }
    const step = FADE_RATE * dt;
    this.intensity += Math.max(-step, Math.min(step, this.target - this.intensity));
    this.flash = Math.max(0, this.flash - dt * 3);
    if (this.kind === "storm" && this.intensity > 0.6 && (this.lightning -= dt) <= 0) {
      this.lightning = 8 + this.rand() * 10;
      this.flash = 0.6;
      if (p) {
        const x = p.x + (this.rand() - 0.5) * 520,
          y = p.y + (this.rand() - 0.5) * 300;
        g.fx.bolt?.(x, y);
        g.fx.ring?.(x, y, 26, "#ddf7ff", 0.5);
        this.strike(x, y);
      }
      g.audio?.effect?.("lightning");
    }
    if (!p) return;
    // Puddles: spawn around the view while it rains, grow, then dry up when it stops.
    const wet = this.intensity > 0.35;
    for (const q of this.puddles) {
      if (!q.active) continue;
      q.r += (wet ? 1 : -1.6) * dt * 2.2;
      if (q.r > q.max) q.r = q.max;
      if (q.r <= 0 || Math.hypot(q.x - p.x, q.y - p.y) > 700) q.active = false;
    }
    if (wet && this.rand() < dt * 2) {
      const q = this.puddles.find((x) => !x.active);
      if (q) {
        const x = p.x + (this.rand() - 0.5) * 600,
          y = p.y + (this.rand() - 0.5) * 340;
        if (!g.world.blocked(x, y, 14) && !g.world.inLava?.(x, y))
          Object.assign(q, { active: true, x, y, r: 1, max: 9 + this.rand() * 14, s: this.rand() });
      }
    }
    // Ripples on puddles while raining.
    for (const r of this.ripples) if (r.life > 0) r.life -= dt;
    if (this.raining && (this.rippleClock -= dt) <= 0) {
      this.rippleClock = 0.12 / Math.max(0.2, this.intensity);
      const pool = this.puddles.filter((q) => q.active && q.r > 4);
      const q = pool[(this.rand() * pool.length) | 0],
        slot = this.ripples.find((r) => r.life <= 0);
      if (q && slot)
        Object.assign(slot, {
          x: q.x + (this.rand() - 0.5) * q.r,
          y: q.y + (this.rand() - 0.5) * q.r * 0.4,
          life: 0.5,
        });
    }
    // Splash when the survivor runs through a puddle.
    this.splashClock -= dt;
    if (p.moving && this.splashClock <= 0)
      for (const q of this.puddles)
        if (q.active && Math.hypot((p.x - q.x) / q.r, ((p.y - q.y) / q.r) * 2.4) < 1) {
          this.splashClock = 0.22;
          g.fx.burst?.(p.x, p.y + 4, "#a9c8e8", 6);
          g.fx.ring?.(p.x, p.y + 4, 10, "#cfe4ff", 0.35);
          break;
        }
  }
  /** Ground layer: puddles and ripples, drawn under entities. */
  drawGround(ctx, cx, cy, w, h) {
    for (const q of this.puddles) {
      if (!q.active) continue;
      const x = q.x - cx,
        y = q.y - cy;
      if (x < -40 || y < -20 || x > w + 40 || y > h + 20) continue;
      ctx.fillStyle = "#1a2a3a88";
      ctx.beginPath();
      ctx.ellipse(x, y, q.r, q.r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#7d9cc455";
      ctx.fillRect(Math.round(x - q.r * 0.4), Math.round(y - q.r * 0.18), Math.max(1, Math.round(q.r * 0.5)), 1);
    }
    ctx.strokeStyle = "#b8d2f0";
    ctx.lineWidth = 1;
    for (const r of this.ripples) {
      if (r.life <= 0) continue;
      const k = 1 - r.life / 0.5;
      ctx.globalAlpha = r.life * 1.4;
      ctx.beginPath();
      ctx.ellipse(r.x - cx, r.y - cy, 1 + k * 6, (1 + k * 6) * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  /** Screen layer: cooler, darker lighting, PixelFX rain streaks and lightning flash. */
  drawOverlay(ctx, w, h, time) {
    if (this.intensity <= 0.01 && this.flash <= 0) return;
    const k = this.intensity;
    ctx.fillStyle = `rgba(14,22,40,${0.26 * k})`;
    ctx.fillRect(0, 0, w, h);
    const b = baked(this.kind === "storm" || (this.kind === "clear" && this.lastKind === "storm") ? "rain:storm" : "rain:light");
    if (this.kind !== "clear") this.lastKind = this.kind;
    if (b && !this.game.fx?.reduced) {
      const i = Math.floor(time * b.fps) % b.frames.length;
      // Kept translucent so the horde stays readable through the downpour.
      ctx.globalAlpha = k * (this.kind === "storm" ? 0.62 : 0.5);
      // Crop the sky + streaks (the module's own ground strip sits in its bottom rows) to fill the canvas.
      ctx.drawImage(b.frames[i], PAD, PAD, 320, 150, 0, 0, w, h);
      ctx.globalAlpha = 1;
    } else if (k > 0.05) {
      ctx.fillStyle = "#9fb8d855";
      for (let n = 0; n < 60 * k; n++) {
        const x = (n * 97 + time * 240) % w,
          y = (n * 53 + time * 520) % h;
        ctx.fillRect(x, y, 1, 5);
      }
    }
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(220,235,255,${Math.min(0.5, this.flash * 0.7)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }
}
