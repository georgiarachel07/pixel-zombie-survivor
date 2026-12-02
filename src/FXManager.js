import {
  createFrame,
  clearFrame,
  createFx,
  composite,
} from "../vendor/pixelfx/src/core/index.js";
import * as explosion from "../vendor/pixelfx/src/fx/explosions/small-explosion.js";
import * as lightning from "../vendor/pixelfx/src/fx/lightning/lightning-strike.js";
import * as holy from "../vendor/pixelfx/src/fx/holy/heal-aoe.js";
import * as tornado from "../vendor/pixelfx/src/fx/fire/fire-tornado.js";
import * as dissolve from "../vendor/pixelfx/src/fx/spawn/disintegrate.js";
import * as impact from "../vendor/pixelfx/src/fx/impacts/bullet-impact.js";
// v2.3 PixelFX additions. These are pre-rendered once into frame caches ("baked") so that
// frequent effects (robot swings, muzzle flashes, critters, loot beams) cost one drawImage each.
import * as bat from "../vendor/pixelfx/src/fx/critters/bat.js";
import * as bird from "../vendor/pixelfx/src/fx/critters/bird.js";
import * as butterfly from "../vendor/pixelfx/src/fx/critters/butterfly.js";
import * as skull from "../vendor/pixelfx/src/fx/critters/flying-skull.js";
import * as eyeball from "../vendor/pixelfx/src/fx/critters/eyeball.js";
import * as chestOpen from "../vendor/pixelfx/src/fx/pickups/chest-open.js";
import * as lootBeam from "../vendor/pixelfx/src/fx/pickups/loot-beam.js";
import * as potion from "../vendor/pixelfx/src/fx/pickups/potion.js";
import * as collect from "../vendor/pixelfx/src/fx/pickups/collect-burst.js";
import * as swordSlash from "../vendor/pixelfx/src/fx/melee/sword-slash.js";
import * as muzzle from "../vendor/pixelfx/src/fx/projectiles/muzzle-smg.js";
import * as warpIn from "../vendor/pixelfx/src/fx/scifi/warp-in.js";
import * as warpOut from "../vendor/pixelfx/src/fx/scifi/warp-out.js";
import * as haste from "../vendor/pixelfx/src/fx/status/haste.js";
import * as rage from "../vendor/pixelfx/src/fx/status/rage.js";
import * as portal from "../vendor/pixelfx/src/fx/arcane/portal.js";
import * as rain from "../vendor/pixelfx/src/fx/weather/rain.js";
import * as groundSlam from "../vendor/pixelfx/src/fx/impacts/ground-slam.js";
import * as hitSpark from "../vendor/pixelfx/src/fx/impacts/hit-spark.js";
import * as bluntHit from "../vendor/pixelfx/src/fx/impacts/blunt-hit.js";
import * as quake from "../vendor/pixelfx/src/fx/nature/quake.js";
import * as shieldBlock from "../vendor/pixelfx/src/fx/impacts/shield-block.js";
import * as forceField from "../vendor/pixelfx/src/fx/scifi/force-field.js";
const TOXIC = ["#16240e", "#2f4a16", "#5a8a24", "#8fc23a", "#c6ef6a", "#efffb0", "#ffffff"];

const MODULES = { explosion, lightning, holy, dissolve, impact, tornado };

const TIER_BEAMS = {
  1: ["#16301f", "#2d6a3c", "#4fa35d", "#86d48a", "#c8f5c0", "#ffffff"],
  2: ["#132238", "#24508a", "#3f86d0", "#7cc0f2", "#c6ecff", "#ffffff"],
  3: ["#3a2410", "#7a4f16", "#c88a24", "#f2c450", "#ffeaa0", "#ffffff"],
};
const POTION_GLASS = {
  heal: ["#2a0d12", "#5e1621", "#a3263a", "#e0455a", "#ff8a95", "#ffd6da"],
  bigheal: ["#2a0d1f", "#5e1648", "#a3267c", "#e045b4", "#ff8ad8", "#ffd6f2"],
  haste: ["#0d2a24", "#165e4f", "#26a385", "#45e0b4", "#8affda", "#d6fff2"],
  iron: ["#1a1d24", "#3a4252", "#5f6e86", "#8ea2bd", "#c3d3e6", "#f0f6ff"],
  magnet: ["#0d1a2a", "#16365e", "#2662a3", "#4596e0", "#8ac6ff", "#d6ecff"],
  rage: ["#2a160d", "#5e2a16", "#a34a26", "#e07a45", "#ffb28a", "#ffe4d6"],
  overdrive: ["#2a240d", "#5e5016", "#a38a26", "#e0c045", "#ffe08a", "#fff6d6"],
  recharge: ["#0d2430", "#164a5e", "#2686a3", "#45c6e0", "#8aeeff", "#d6fbff"],
};

// name → { mod, fps, scale, opts(variant) }. Scale 0.5 matches the legacy 320→160 PixelFX draw size.
export const BAKE_SPECS = {
  bat: { mod: bat, fps: 12, scale: 0.42 },
  bird: { mod: bird, fps: 12, scale: 0.42 },
  butterfly: { mod: butterfly, fps: 10, scale: 0.34 },
  "flying-skull": { mod: skull, fps: 12, scale: 0.36 },
  eyeball: { mod: eyeball, fps: 10, scale: 0.36 },
  "chest-open": { mod: chestOpen, fps: 15, scale: 0.5 },
  "loot-beam": {
    mod: lootBeam,
    fps: 10,
    scale: 0.36,
    opts: (v) => (TIER_BEAMS[v] ? { palette: TIER_BEAMS[v] } : {}),
  },
  potion: {
    mod: potion,
    fps: 8,
    scale: 0.32,
    opts: (v) => (POTION_GLASS[v] ? { palette: POTION_GLASS[v] } : {}),
  },
  collect: { mod: collect, fps: 15, scale: 0.42 },
  "sword-slash": {
    mod: swordSlash,
    fps: 20,
    scale: 0.42,
    // "steel" = the Greatsword's metallic trail
    opts: (v) => (v === "steel" ? { palette: ["#1c2226", "#3a454c", "#63747e", "#9fb0b8", "#dce9e6", "#f4fbfb", "#ffffff"] } : {}),
  },
  // Anchored on the flash (not the floor origin) so it can be rotated to any aim angle.
  muzzle: { mod: muzzle, fps: 24, scale: 0.34, maxDuration: 0.14, anchor: [52, 40] },
  "warp-in": { mod: warpIn, fps: 15, scale: 0.42 },
  "warp-out": { mod: warpOut, fps: 15, scale: 0.42 },
  haste: { mod: haste, fps: 12, scale: 0.42 },
  rage: { mod: rage, fps: 12, scale: 0.42 },
  portal: { mod: portal, fps: 10, scale: 0.36 },
  // v2.4 boss impacts
  "ground-slam": {
    mod: groundSlam,
    fps: 15,
    scale: 0.5,
    maxDuration: 1.6,
    opts: (v) => (v === "toxic" ? { palette: TOXIC } : {}),
  },
  "hit-spark": { mod: hitSpark, fps: 20, scale: 0.42 },
  "blunt-hit": { mod: bluntHit, fps: 15, scale: 0.45 },
  quake: { mod: quake, fps: 15, scale: 0.5, maxDuration: 1.5 },
  // v3.0 Aegis Shield: block flash and the hex-lattice dome shown while charges are full
  "shield-block": { mod: shieldBlock, fps: 18, scale: 0.42 },
  dome: { mod: forceField, fps: 10, scale: 0.5 },
  // Screen-space weather: 2 s of the rain loop (24 frames) is enough to tile seamlessly enough.
  rain: {
    mod: rain,
    fps: 12,
    scale: 1,
    maxDuration: 2,
    opts: (v) => ({ density: v === "storm" ? 1.6 : 1 }),
  },
};

export const PAD = 24;
const BAKED = new Map();
const canBake = () =>
  typeof document !== "undefined" &&
  typeof document.createElement === "function";

/** Pre-render a PixelFX module into canvases. Cached for the page lifetime; null without a DOM. */
export function baked(key) {
  if (BAKED.has(key)) return BAKED.get(key);
  const [name, variant] = key.split(":");
  const spec = BAKE_SPECS[name];
  if (!spec || !canBake()) {
    BAKED.set(key, null);
    return null;
  }
  const meta = spec.mod.meta,
    [w, h] = meta.size,
    [ox, oy] = meta.origin,
    fw = w + PAD * 2,
    fh = h + PAD * 2,
    duration = Math.min(meta.duration || 1, spec.maxDuration || Infinity),
    count = Math.max(1, Math.ceil(duration * spec.fps)),
    frame = createFrame(fw, fh),
    fx = createFx(spec.mod, {
      x: ox + PAD,
      y: oy + PAD,
      seed: 7,
      ...(spec.opts ? spec.opts(variant) : {}),
    }),
    scratch = document.createElement("canvas");
  scratch.width = fw;
  scratch.height = fh;
  const sctx = scratch.getContext("2d"),
    image = sctx.createImageData(fw, fh),
    frames = [];
  for (let i = 0; i < count; i++) {
    fx.update(i === 0 ? 1e-4 : 1 / spec.fps);
    clearFrame(frame);
    fx.draw(frame);
    composite(frame, image.data);
    const c = document.createElement("canvas");
    c.width = fw;
    c.height = fh;
    c.getContext("2d").putImageData(image, 0, 0);
    frames.push(c);
  }
  const result = {
    frames,
    fps: spec.fps,
    loop: !!meta.loop,
    duration,
    ax: (spec.anchor ? spec.anchor[0] : ox) + PAD,
    ay: (spec.anchor ? spec.anchor[1] : oy) + PAD,
    w: fw,
    h: fh,
    scale: spec.scale,
  };
  BAKED.set(key, result);
  return result;
}

/** Draw one cached frame anchored at (x, y) in screen space. */
export function drawBakedFrame(ctx, b, t, x, y, o = {}) {
  if (!b) return;
  let i = Math.floor(t * b.fps);
  i = b.loop ? ((i % b.frames.length) + b.frames.length) % b.frames.length : Math.min(b.frames.length - 1, i);
  const s = (o.scale || 1) * b.scale;
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  if (o.angle || o.flip) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (o.angle) ctx.rotate(o.angle);
    if (o.flip) ctx.scale(-1, 1);
    ctx.drawImage(b.frames[i], -b.ax * s, -b.ay * s, b.w * s, b.h * s);
    ctx.restore();
  } else
    ctx.drawImage(
      b.frames[i],
      Math.round(x - b.ax * s),
      Math.round(y - b.ay * s),
      Math.round(b.w * s),
      Math.round(b.h * s),
    );
  if (o.alpha !== undefined) ctx.globalAlpha = 1;
}

/** Bake a few heavy effects ahead of time while the menu is idle. */
export function prewarm(keys, onProgress = () => {}) {
  if (!canBake()) return onProgress(1, 1);
  const queue = keys.filter((k) => !BAKED.has(k)),
    total = queue.length || 1;
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 16));
  const step = () => {
    const k = queue.shift();
    if (!k) return onProgress(total, total);
    baked(k);
    onProgress(total - queue.length, total);
    idle(step, { timeout: 60 });
  };
  idle(step, { timeout: 60 });
}

/** Rotation that points the PixelFX sword crescent (which faces up-right of its origin) along `angle`. */
export const SLASH_FACING = -0.84;
export const PREWARM_KEYS = [
  "collect",
  "chest-open",
  "sword-slash",
  "sword-slash:steel",
  "muzzle",
  "warp-in",
  "warp-out",
  "portal",
  "haste",
  "rage",
  "loot-beam:1",
  "loot-beam:2",
  "loot-beam:3",
  ...Object.keys(POTION_GLASS).map((k) => "potion:" + k),
  "bat",
  "bird",
  "butterfly",
  "flying-skull",
  "eyeball",
  "ground-slam",
  "ground-slam:toxic",
  "hit-spark",
  "blunt-hit",
  "quake",
  "rain:light",
  "rain:storm",
  "shield-block",
  "dome",
];

export class FXManager {
  constructor() {
    this.particles = Array.from({ length: 1200 }, () => ({ life: 0 }));
    this.labels = Array.from({ length: 35 }, () => ({ life: 0 }));
    this.rings = Array.from({ length: 40 }, () => ({ life: 0 }));
    this.played = Array.from({ length: 96 }, () => ({ active: false }));
    this.effects = [];
    this.flash = 0;
    this.shake = 0;
    this.frame = createFrame(320, 320);
    this.canvas = document.createElement("canvas");
    this.canvas.width = 320;
    this.canvas.height = 320;
    this.ctx = this.canvas.getContext("2d");
    this.image = this.ctx.createImageData(320, 320);
    this.systemReduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.settings = null;
    this.cursor = 0;
    this.bolts = Array.from({ length: 12 }, () => ({ life: 0 }));
  }
  /** Reduced effects: the OS preference or the in-game setting. */
  get reduced() {
    return this.systemReduced || !!this.settings?.reduced;
  }
  set reduced(v) {
    this.systemReduced = v;
  }
  emit(type, x, y, vx = 0, vy = 0, priority = false) {
    // Live (un-baked) effects are capped; priority effects evict the oldest instead of being dropped.
    if (this.effects.length >= 6) {
      if (!priority) return;
      this.effects.shift();
    }
    const mod = MODULES[type];
    if (!mod) return;
    let fx = createFx(mod, {
      x: 160,
      y: 260,
      seed: (Math.random() * 100000) | 0,
      ...(type === "holy"
        ? {
            palette: [
              "#302718",
              "#635126",
              "#a17c37",
              "#d1a452",
              "#edc97d",
              "#ffe5a2",
              "#fff3cb",
              "#ffffff",
            ],
          }
        : type === "tornado"
          ? {
              height: 60,
              palette: [
                "#1b302b",
                "#335449",
                "#52796c",
                "#739b8d",
                "#97bca8",
                "#c1d9b9",
                "#e6efca",
                "#fff5d9",
                "#ffffff",
              ],
            }
          : {}),
    });
    if (type === "lightning") fx.update(0.7);
    this.effects.push({ fx, x, y, vx, vy, age: 0, type });
  }
  /**
   * Play a baked PixelFX animation. o: { angle, flip, scale, follow (object with x/y), dx, dy,
   * life (seconds for loops), until() (loop while true), alpha, behind }.
   */
  play(key, x, y, o = {}) {
    const b = baked(key);
    if (!b) return null;
    let slot = this.played.find((p) => !p.active);
    if (!slot) {
      if (!o.priority) return null;
      slot = this.played[this.cursor++ % this.played.length];
    }
    Object.assign(slot, {
      active: true,
      b,
      key,
      x,
      y,
      age: 0,
      angle: o.angle || 0,
      flip: !!o.flip,
      scale: o.scale || 1,
      follow: o.follow || null,
      dx: o.dx || 0,
      dy: o.dy || 0,
      life: o.life ?? (b.loop ? 2 : b.duration),
      until: o.until || null,
      alpha: o.alpha ?? 1,
      behind: !!o.behind,
    });
    return slot;
  }
  burst(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      let p = this.particles[this.cursor++ % this.particles.length],
        a = Math.random() * Math.PI * 2,
        s = 15 + Math.random() * 55;
      Object.assign(p, {
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 12,
        color,
        life: 0.3 + Math.random() * 0.4,
        max: 0.7,
      });
    }
  }
  text(x, y, text, color = "#ead6a1") {
    let p = this.labels.find((p) => p.life <= 0);
    if (p) Object.assign(p, { x, y, text, color, life: 1 });
  }
  ring(x, y, r, color, life) {
    let p = this.rings.find((p) => p.life <= 0);
    if (p) Object.assign(p, { x, y, r, color, life, max: life });
  }
  bolt(x, y) {
    let b = this.bolts.find((b) => b.life <= 0);
    if (b) Object.assign(b, { x, y, life: 0.22 });
  }
  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.shake = Math.max(0, this.shake - dt * 22);
    for (let p of this.particles)
      if (p.life > 0) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 40 * dt;
      }
    for (let p of this.labels)
      if (p.life > 0) {
        p.life -= dt;
        p.y -= 16 * dt;
      }
    for (let p of this.rings) if (p.life > 0) p.life -= dt;
    for (let p of this.bolts) if (p.life > 0) p.life -= dt;
    for (let p of this.played) {
      if (!p.active) continue;
      p.age += dt;
      if (p.follow) {
        p.x = p.follow.x + p.dx;
        p.y = p.follow.y + p.dy;
      }
      const alive = p.until ? p.until() : p.age < p.life;
      if (!alive) p.active = false;
    }
    for (let i = this.effects.length - 1; i >= 0; i--) {
      let e = this.effects[i];
      e.fx.update(dt);
      e.age += dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.type === "tornado" && e.age > 3) e.fx.stop();
      if (e.fx.done() || e.age > 4) this.effects.splice(i, 1);
    }
  }
  domeFrame() {
    return baked("dome");
  }
  /** Translucent shield dome centred on (x, y) in screen space; k scales it to the shield radius. */
  drawDome(ctx, x, y, k, time) {
    const b = baked("dome");
    if (b) drawBakedFrame(ctx, b, time, x, y, { scale: k, alpha: 0.55 });
  }
  drawPlayed(ctx, cx, cy, behind) {
    for (let p of this.played)
      if (p.active && p.behind === behind)
        drawBakedFrame(ctx, p.b, p.age, p.x - cx, p.y - cy, p);
  }
  draw(ctx, cx, cy) {
    for (let p of this.particles)
      if (p.life > 0) {
        ctx.globalAlpha = Math.min(1, p.life * 3);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), 2, 2);
      }
    ctx.globalAlpha = 1;
    for (let p of this.rings)
      if (p.life > 0) {
        ctx.globalAlpha = (p.life / p.max) * 0.7;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(
          p.x - cx,
          p.y - cy,
          p.r * (0.8 + 0.2 * (1 - p.life / p.max)),
          p.r * 0.72,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
    ctx.globalAlpha = 1;
    this.drawPlayed(ctx, cx, cy, false);
    for (let e of this.effects) {
      clearFrame(this.frame);
      e.fx.draw(this.frame);
      composite(this.frame, this.image.data);
      this.ctx.putImageData(this.image, 0, 0);
      ctx.drawImage(
        this.canvas,
        Math.round(e.x - cx - 80),
        Math.round(e.y - cy - 130),
        160,
        160,
      );
    }
    for (let b of this.bolts)
      if (b.life > 0) {
        ctx.strokeStyle = "#ddf7ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x - cx - 12, b.y - cy - 150);
        ctx.lineTo(b.x - cx + 8, b.y - cy - 85);
        ctx.lineTo(b.x - cx - 8, b.y - cy - 70);
        ctx.lineTo(b.x - cx, b.y - cy);
        ctx.stroke();
      }
    ctx.font = "bold 9px monospace";
    for (let p of this.labels)
      if (p.life > 0) {
        ctx.globalAlpha = Math.min(1, p.life * 3);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x - cx - p.text.length * 2.5, p.y - cy - 20);
      }
    ctx.globalAlpha = 1;
  }
}
