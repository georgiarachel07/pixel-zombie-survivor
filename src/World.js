import { segmentRect } from "./Combat.js?v=3.3.0";
import { STAGES } from "./data.js?v=3.3.0";
import { baked, drawBakedFrame } from "./FXManager.js?v=3.3.0";
// Deterministic per-cell noise for stage layout (same city every run, no Math.random in build()).
const hash2 = (x, y) => Math.abs(Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1;
export const CITY_ROADS = [1088, 1568, 2048, 2528, 3008];
export const CITY_ROAD_W = 96;
export const SAFE_RADIUS = 260;
const CELL = 128,
  COLS = 32; // 4096 / 128
/** Small seeded PRNG (mulberry32) so a run's random props are stable for that run. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Per-stage procedural props: solid [kind, w, h, hp?] entries and walk-over decor kinds.
export const PROPS = {
  forest: { count: 34, solid: [["tree", 16, 13], ["tree", 16, 13], ["rock", 25, 19], ["stone", 12, 9]], decor: ["grass", "grass", "flower", "pebbles"], decorCount: 260 },
  dungeon: { count: 14, solid: [["pillar", 22, 22], ["ruin", 30, 14, 90], ["stone", 12, 9]], decor: ["crack", "pebbles", "bones"], decorCount: 170 },
  graveyard: { count: 22, solid: [["deadtree", 14, 12], ["stone", 12, 9], ["ruin", 30, 14, 90], ["rock", 24, 18]], decor: ["grass", "bones", "pebbles", "crack"], decorCount: 220 },
  volcano: { count: 18, solid: [["basalt", 32, 24], ["rock", 24, 18], ["stone", 12, 9]], decor: ["crack", "pebbles", "ember"], decorCount: 180 },
  base: { count: 12, solid: [["stone", 12, 9], ["ruin", 30, 14, 90], ["crate", 24, 24, 85]], decor: ["crack", "pebbles"], decorCount: 140 },
  city: { count: 22, solid: [["deadtree", 14, 12], ["stone", 12, 9], ["ruin", 30, 14, 90], ["rock", 22, 16]], decor: ["grass", "crack", "pebbles", "bones"], decorCount: 200 },
};
export class World {
  constructor(stage, seed = (Math.random() * 2 ** 31) | 0) {
    // v3.3: a biome variant (frost, anomaly) reuses another map generator ("layout") with its own look
    this.biome = stage;
    this.variant = STAGES[stage] || {};
    this.stage = this.variant.layout || stage;
    this.seed = seed;
    this.grid = Array.from({ length: COLS * COLS }, () => []);
    this.portals = [];
    this.decor = [];
    this.size = 4096;
    this.obstacles = [];
    this.lava = [];
    this.bridges = [];
    this.graves = [];
    this.graveClock = 18;
    this.rising = [];
    this.hazardClock = 0;
    this.flowClock = 0;
    this.flowCell = -1;
    this.geometryDirty = false;
    this.route = { x: 0, y: 0 };
    this.roads = [];
    this.lights = [];
    this.safeZones = [{ x: 2048, y: 2048, r: stage === "city" ? SAFE_RADIUS : 110 }];
    this.build();
    if (stage !== "forest") {
      let n = 256 * 256;
      this.flow = new Int32Array(n);
      this.flow.fill(-1);
      this.solid = new Uint8Array(n);
      this.queue = new Int32Array(n);
      this.bakeNavigation();
    }
    this.scatterProps();
  }
  add(kind, x, y, w, h, hp = Infinity) {
    const o = { kind, x, y, w, h, hp, maxHp: hp, active: true };
    this.obstacles.push(o);
    if (kind === "portal") this.portals.push(o);
    this.cellsOf(o.x, o.y, o.x + o.w, o.y + o.h, (cell) => this.grid[cell].push(o));
    return o;
  }
  cellsOf(x0, y0, x1, y1, fn) {
    const c0 = Math.max(0, Math.floor(x0 / CELL)),
      c1 = Math.min(COLS - 1, Math.floor(x1 / CELL)),
      r0 = Math.max(0, Math.floor(y0 / CELL)),
      r1 = Math.min(COLS - 1, Math.floor(y1 / CELL));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(c + r * COLS);
  }
  /** Visit each active obstacle overlapping a box once (spatial grid; keeps collision O(nearby)). */
  query(x0, y0, x1, y1, fn) {
    const stamp = (this.stamp = (this.stamp || 0) + 1);
    let stop = false;
    this.cellsOf(x0, y0, x1, y1, (cell) => {
      if (stop) return;
      for (const o of this.grid[cell]) {
        if (o.seen === stamp || !o.active) continue;
        o.seen = stamp;
        if (fn(o) === true) {
          stop = true;
          return;
        }
      }
    });
  }
  removeObstacle(o) {
    o.active = false;
    const i = this.obstacles.indexOf(o);
    if (i >= 0) this.obstacles.splice(i, 1);
    this.cellsOf(o.x, o.y, o.x + o.w, o.y + o.h, (cell) => {
      const list = this.grid[cell],
        j = list.indexOf(o);
      if (j >= 0) list.splice(j, 1);
    });
  }
  reachableMask() {
    if (!this.flow) return null;
    this.bakeNavigation();
    this.flowCell = -1;
    this.flowClock = 0;
    this.updateFlow({ x: 2048, y: 2048 }, 1);
    return Uint8Array.from(this.flow, (v) => (v >= 0 ? 1 : 0));
  }
  /**
   * Seeded random props (solid rocks/trees/stones/ruins and walk-over decor). Never placed in safe zones,
   * on roads, bridges, lava or graves; any prop that would cut off previously reachable ground is removed.
   */
  scatterProps() {
    const spec = PROPS[this.stage];
    if (!spec) return;
    const rand = seeded(this.seed),
      before = this.reachableMask(),
      added = [];
    const onRoad = (x, y, w, h) =>
      this.roads.some((r) => x < r.x + r.w + 6 && x + w > r.x - 6 && y < r.y + r.h + 6 && y + h > r.y - 6);
    const onBridge = (x, y, w, h) =>
      this.bridges.some((b) => x < b.x + b.w + 10 && x + w > b.x - 10 && y < b.y + b.h + 10 && y + h > b.y - 10);
    const free = (x, y, w, h, pad) => {
      if (this.inSafeZone(x, y, w, h, 24) || onRoad(x, y, w, h) || onBridge(x, y, w, h)) return false;
      if (this.inLava(x, y) || this.inLava(x + w, y + h) || this.inLava(x + w / 2, y + h / 2)) return false;
      if (this.graves.some((g) => Math.abs(g.x - x - w / 2) < 30 && Math.abs(g.y - y) < 30)) return false;
      let hit = false;
      this.query(x - pad, y - pad, x + w + pad, y + h + pad, (o) => {
        if (x - pad < o.x + o.w && x + w + pad > o.x && y - pad < o.y + o.h && y + h + pad > o.y) return (hit = true);
      });
      return !hit;
    };
    for (let i = 0, tries = 0; i < spec.count && tries < spec.count * 12; tries++) {
      const [kind, w, h, hp] = spec.solid[(rand() * spec.solid.length) | 0],
        x = 1150 + rand() * 1800,
        y = 1150 + rand() * 1800;
      if (!free(x, y, w, h, 26)) continue;
      const o = this.add(kind, x, y, w, h, hp ?? Infinity);
      o.prop = true;
      o.seed = rand();
      added.push(o);
      i++;
    }
    if (before && added.length) {
      // Remove the newest props until nothing that was reachable before has been sealed off.
      for (let guard = 0; guard < added.length; guard++) {
        const after = this.reachableMask();
        let sealed = false;
        for (let k = 0; k < after.length && !sealed; k++) if (before[k] && !after[k] && !this.solid[k]) sealed = true;
        if (!sealed) break;
        this.removeObstacle(added.pop());
      }
      this.bakeNavigation();
      this.flowCell = -1;
    }
    for (let i = 0; i < spec.decorCount; i++) {
      const x = 1100 + rand() * 1900,
        y = 1100 + rand() * 1900;
      if (this.inLava(x, y)) continue;
      this.decor.push({ x, y, kind: spec.decor[(rand() * spec.decor.length) | 0], s: rand() });
    }
    this.decor.sort((a, b) => a.y - b.y);
  }
  build() {
    if (this.stage === "forest") {
      for (let i = 0; i < 62; i++) {
        let x = 1180 + ((i * 317) % 1780),
          y = 1180 + ((i * 197) % 1780);
        if (Math.hypot(x - 2048, y - 2048) > 120)
          this.add(
            i % 4 ? "tree" : "rock",
            x,
            y,
            i % 4 ? 16 : 25,
            i % 4 ? 13 : 19,
          );
      }
    }
    if (this.stage === "dungeon" || this.stage === "base") {
      for (let x = 1376; x < 2944; x += 224)
        for (let y = 1376; y < 2944; y += 224) {
          this.add("wall", x, y, 72, 18);
          this.add("wall", x + 144, y, 80, 18);
          this.add("wall", x, y + 18, 18, 64);
          this.add("wall", x, y + 154, 18, 70);
          if (
            (((x + y) / 224) | 0) % 3 === 0 &&
            Math.hypot(x + 108 - 2048, y - 2048) > 130
          )
            this.add("portal", x + 72, y, 72, 14, Infinity);
          if (this.stage === "dungeon")
            this.add("pillar", x + 48, y + 64, 22, 22);
          else this.add("crate", x + 140, y + 120, 24, 24, 85);
          if (
            this.stage === "base" &&
            Math.hypot(x + 108 - 2048, y + 92 - 2048) > 90
          )
            this.add("barrel", x + 108, y + 92, 14, 18, 22);
        }
    }
    if (this.stage === "graveyard") {
      for (let i = 0; i < 110; i++) {
        let x = 1180 + ((i * 173) % 1770),
          y = 1180 + ((i * 251) % 1770);
        if (Math.hypot(x - 2048, y - 2048) < 100) continue;
        this.graves.push({ x: x + 5, y: y + 24 });
        this.add("tomb", x, y, 14 + (i % 3) * 3, 12, 65);
      }
      for (let i = 0; i < 12; i++)
        this.add("rock", 1300 + i * 139, 1400 + ((i * 191) % 1400), 24, 18);
    }
    if (this.stage === "city") this.buildCity();
    if (this.stage === "volcano") {
      for (let y of [1728, 2160, 2752]) {
        this.lava.push({ x: 0, y, w: 4096, h: 76 });
        for (let x = 80; x < 4096; x += 256)
          this.bridges.push({ x, y: y - 7, w: 48, h: 90 });
      }
      for (let i = 0; i < 22; i++) {
        let x = 1200 + ((i * 193) % 1800),
          y = 1100 + ((i * 349) % 1900);
        if (Math.hypot(x - 2048, y - 2048) > 110)
          this.add("basalt", x, y, 32, 24);
      }
      for (let x = 1376; x < 2800; x += 224) {
        this.add("wall", x, 1968, 80, 18);
        this.add("wall", x, 2480, 80, 18);
      }
    }
  }
  /** True when a rect overlaps a spawn-safe zone; layout code never places solids there. */
  inSafeZone(x, y, w, h, pad = 0) {
    return this.safeZones.some((z) => {
      const nx = Math.max(x, Math.min(z.x, x + w)),
        ny = Math.max(y, Math.min(z.y, y + h));
      return Math.hypot(nx - z.x, ny - z.y) < z.r + pad;
    });
  }
  /**
   * Ruined City: a 5×5 road grid with blocks of collapsed buildings, ruined houses and rubble; wrecked cars
   * sit on one side of each road so a lane always stays open. The central intersection is spawn-safe.
   */
  buildCity() {
    const R = CITY_ROADS,
      half = CITY_ROAD_W / 2,
      span = R[R.length - 1] - R[0];
    for (const c of R) {
      this.roads.push({ x: R[0] - half, y: c - half, w: span + CITY_ROAD_W, h: CITY_ROAD_W, horizontal: true });
      this.roads.push({ x: c - half, y: R[0] - half, w: CITY_ROAD_W, h: span + CITY_ROAD_W, horizontal: false });
    }
    const place = (kind, x, y, w, h, hp) => {
      if (this.inSafeZone(x, y, w, h, 12)) return null;
      return this.add(kind, x, y, w, h, hp);
    };
    for (let i = 0; i < R.length - 1; i++)
      for (let j = 0; j < R.length - 1; j++) {
        const bx = R[i] + half + 18,
          by = R[j] + half + 18,
          bw = R[i + 1] - R[i] - CITY_ROAD_W - 36,
          bh = R[j + 1] - R[j] - CITY_ROAD_W - 36,
          n = hash2(i + 3, j + 7);
        if (n < 0.4) {
          // Collapsed tower: two solid wings with a rubble-filled gap that zombies funnel through.
          const gap = 56,
            wing = (bw - gap) / 2;
          const a = place("building", bx, by + 20, wing, bh - 60);
          const b = place("building", bx + wing + gap, by + 40, wing, bh - 100);
          if (a) a.seed = n;
          if (b) {
            b.seed = n + 0.3;
            b.collapsed = true;
          }
          place("rubble", bx + wing + 8, by + bh / 2 - 12, 40, 24, 60);
        } else if (n < 0.8) {
          // Ruined houses on a grid of lots.
          for (let u = 0; u < 3; u++)
            for (let v = 0; v < 2; v++) {
              const m = hash2(i * 7 + u, j * 5 + v);
              if (m < 0.18) {
                place("rubble", bx + u * 112 + 20, by + v * 150 + 40, 34, 20, 60);
                continue;
              }
              const h = place("house", bx + u * 112 + 8, by + v * 150 + 22, 76, 58);
              if (h) {
                h.seed = m;
                h.collapsed = m > 0.72;
              }
            }
        } else {
          // Open plaza with scattered debris and a burnt-out bus.
          const bus = place("car", bx + bw / 2 - 40, by + bh / 2 - 12, 80, 24);
          if (bus) {
            bus.seed = n;
            bus.bus = true;
          }
          for (let k = 0; k < 4; k++)
            place("rubble", bx + 30 + hash2(k, i) * (bw - 70), by + 30 + hash2(j, k) * (bh - 60), 26, 18, 60);
        }
      }
    // Wrecked cars: on the edge half of roads, between intersections, never in the safe zone.
    for (let a = 0; a < R.length; a++)
      for (let b = 0; b < R.length - 1; b++) {
        const m = hash2(a * 13 + 1, b * 17 + 2);
        if (m < 0.35) continue;
        const along = R[b] + half + 40 + m * (R[b + 1] - R[b] - CITY_ROAD_W - 120),
          side = m > 0.67 ? -1 : 1;
        const h = place("car", along, R[a] + side * 26 - 9, 36, 18);
        if (h) h.seed = m;
        if (m > 0.55) {
          const v = place("car", R[a] + side * 26 - 9, along + 30, 18, 36);
          if (v) {
            v.seed = 1 - m;
            v.vertical = true;
          }
        }
      }
    for (const x of R)
      for (const y of R)
        if (!this.inSafeZone(x - 60, y - 60, 4, 4)) this.lights.push({ x: x - 56, y: y - 56 });
  }
  bakeNavigation() {
    if (!this.flow) return;
    this.solid.fill(0);
    for (let o of this.obstacles) {
      if (!o.active || o.kind === "portal") continue;
      let x0 = Math.max(0, Math.floor((o.x - 10 - 8) / 16)),
        x1 = Math.min(255, Math.ceil((o.x + o.w + 10 - 8) / 16)),
        y0 = Math.max(0, Math.floor((o.y - 10 - 8) / 16)),
        y1 = Math.min(255, Math.ceil((o.y + o.h + 10 - 8) / 16));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++)
          if (
            x * 16 + 18 > o.x &&
            x * 16 - 2 < o.x + o.w &&
            y * 16 + 18 > o.y &&
            y * 16 - 2 < o.y + o.h
          )
            this.solid[x + y * 256] = 1;
    }
    this.flowCell = -1;
    this.geometryDirty = false;
  }
  blocked(x, y, r = 0) {
    if (x < r || y < r || x > this.size - r || y > this.size - r) return true;
    let hit = false;
    this.query(x - r, y - r, x + r, y + r, (o) => {
      if (o.kind !== "portal" && x + r > o.x && x - r < o.x + o.w && y + r > o.y && y - r < o.y + o.h) return (hit = true);
    });
    return hit;
  }
  spawnPortalNear(p, g) {
    const existing = this.obstacles.find((o) => o.active && o.kind === "portal" && o.dynamic);
    if (existing) return existing;
    const offsets = [[42, 0], [0, 42], [-42, 0], [0, -42], [42, 42], [-42, 42]];
    for (const [dx, dy] of offsets) {
      const at = this.safePoint(p.x + dx, p.y + dy, 12);
      if (Math.hypot(at.x - p.x, at.y - p.y) > 18) {
        const portal = this.add("portal", at.x - 18, at.y - 12, 36, 24, Infinity);
        portal.dynamic = true;
        portal.spawnedAt = g.time;
        g.fx.ring?.(at.x, at.y, 28, "#8de6e0", .55);
        g.toast("KEY SIGNAL · PORTAL FORMED", 2);
        return portal;
      }
    }
    return null;
  }
  move(e, dx, dy) {
    const steps = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 7),
    );
    for (let i = 0; i < steps; i++) {
      let x = e.x + dx / steps,
        y = e.y + dy / steps;
      if (!this.blocked(x, e.y, e.radius)) e.x = x;
      if (!this.blocked(e.x, y, e.radius)) e.y = y;
    }
    if (e.active && e.type)
      for (let o of this.portals)
        if (
          o.active &&
          o.kind === "portal" &&
          Math.hypot(e.x - o.x - o.w / 2, e.y - o.y - o.h / 2) < 62
        ) {
          o.hp -= Math.hypot(dx, dy) * 2;
          if (o.hp <= 0) {
            o.active = false;
            this.geometryDirty = true;
          }
        }
  }
  safePoint(x, y, r = 10) {
    for (let i = 0; i < 80; i++) {
      let a = i * 2.4,
        d = i * 4,
        nx = Math.max(r, Math.min(4096 - r, x + Math.cos(a) * d)),
        ny = Math.max(r, Math.min(4096 - r, y + Math.sin(a) * d));
      if (!this.blocked(nx, ny, r) && !this.inLava(nx, ny))
        return { x: nx, y: ny };
    }
    return { x: 2048, y: 2112 };
  }
  inLava(x, y) {
    return (
      this.lava.some(
        (o) => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h,
      ) &&
      !this.bridges.some(
        (o) => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h,
      )
    );
  }
  interact(g, who = null) {
    const p = who || g.player,
      o = this.obstacles.find(
        (o) =>
          o.active &&
          o.kind === "portal" &&
          o.dynamic &&
          Math.hypot(p.x - o.x - o.w / 2, p.y - o.y - o.h / 2) < 72,
      ) || this.obstacles.find((o) => o.active && o.kind === "portal" && Math.hypot(p.x - o.x - o.w / 2, p.y - o.y - o.h / 2) < 72);
    if (o?.expedition) {
      // v3.3 boss portal: no key needed — the warden's death opened it
      g.expedition?.usePortal?.();
      return true;
    }
    if (!o) {
      // Interaction is intentionally silent away from a portal. This prevents
      // key pickup and stray F presses from producing a misleading error.
      return false;
      return;
    }
    if (p.keys < 1) {
      g.toast("A KEY IS REQUIRED · FIND ONE IN DROPS OR CHESTS");
      return false;
    }
    p.keys--;
    o.unlocked = true;
    o.state = "open";
    o.transit = 0.6;
    p.immunity = Math.max(p.immunity, 1);
    g.fx.play?.("warp-out", p.x, p.y, { priority: true });
    g.fx.ring?.(o.x + o.w / 2, o.y + o.h / 2, 40, "#8de6e0", 0.6);
    g.toast("PORTAL STABILIZED · TRANSIT ACTIVE");
    g.audio.effect("chest");
    if (!g.fx.play) this.finishTransit(g, o);
    return true;
  }
  finishTransit(g, o) {
    o.active = false;
    o.state = "spent";
    g.enterPortal?.(this, o);
  }
  /**
   * Portal waypoint states: dormant (formed, idle) → ready (you stand in range holding a key) → open
   * (key spent, warp sequence) → spent (transit). Static portals follow the same states.
   */
  updatePortals(dt, g) {
    const p = g.player;
    let nearest = null,
      best = Infinity;
    for (const o of this.obstacles) {
      if (!o.active || o.kind !== "portal") continue;
      const d = Math.hypot(p.x - o.x - o.w / 2, p.y - o.y - o.h / 2);
      if (o.state === "open") {
        o.transit -= dt;
        if (o.transit <= 0) {
          this.finishTransit(g, o);
          return;
        }
        continue;
      }
      o.state = o.expedition || (d < 72 && p.keys > 0) ? "ready" : "dormant";
      if (d < best) {
        best = d;
        nearest = o;
      }
    }
    this.waypoint = nearest;
  }
  damageSegment(x0, y0, x1, y1, damage, g, r = 1, penetrate = false) {
    let hit = false;
    this.query(Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.max(x0, x1) + r, Math.max(y0, y1) + r, (o) => {
      if (!segmentRect(x0, y0, x1, y1, o, r)) return;
      hit = true;
      if (Number.isFinite(o.hp)) this.damageObject(o, damage, g);
      if (!penetrate) return true;
    });
    return hit;
  }
  damageObject(o, damage, g) {
    if (!o.active || !Number.isFinite(o.hp)) return;
    o.hp -= damage;
    if (o.hp > 0) return;
    o.active = false;
    this.geometryDirty = true;
    if (o.kind === "barrel") {
      let x = o.x + o.w / 2,
        y = o.y + o.h / 2;
      g.fx.emit("explosion", x, y);
      g.fx.ring(x, y, 92, "#ffae59", 0.5);
      g.fx.shake = 6;
      g.audio.effect("explosion");
      g.enemies.hash.query(x, y, 120, (e) => {
        if (Math.hypot(e.x - x, e.y - y) < 92 + e.radius) g.enemies.hit(e, 150);
      });
      for (const pl of g.members ? g.members.map((m) => m.player) : [g.player])
        if (Math.hypot(pl.x - x, pl.y - y) < 92) pl.hurt(24, g);
      for (let n of this.obstacles)
        if (
          n.active &&
          Number.isFinite(n.hp) &&
          Math.hypot(n.x - x, n.y - y) < 92
        )
          this.damageObject(n, 150, g);
    } else {
      g.fx.burst(o.x, o.y, "#a8aaa0", 8);
      if (o.kind === "tomb" && Math.random() < 0.18)
        g.pickups.drop(o.x, o.y, "key", 1);
      // v3.0: smashed crates, ruins and rubble can hold potions.
      if (["crate", "ruin", "rubble"].includes(o.kind) && Math.random() < 0.3)
        g.pickups.drop(o.x + o.w / 2, o.y + o.h / 2, "potion", 0, { item: ["heal", "haste", "overdrive", "recharge", "magnet"][(Math.random() * 5) | 0] });
    }
  }
  update(dt, g) {
    // v3.2: every squad member can carry keys and stabilise a portal with F.
    for (const m of g.members || [{ player: g.player, input: g.input }]) {
      if (m.player.keys > 0 && !g.expedition) this.spawnPortalNear(m.player, g);
      if (m.input?.interact) {
        this.interact(g, m.player);
        m.input.interact = false;
      }
      if (g.world !== this) return;
    }
    this.updatePortals(dt, g);
    if (g.world !== this) return;
    this.hazardClock -= dt;
    if (this.hazardClock <= 0) {
      this.hazardClock = 0.5;
      for (const pl of g.members ? g.members.map((m) => m.player) : [g.player])
        if (!pl.dead && this.inLava(pl.x, pl.y)) pl.hurt(14, g);
      for (let e of g.enemies.pool)
        if (e.active && this.inLava(e.x, e.y)) g.enemies.hit(e, 18);
    }
    if (this.stage === "graveyard") {
      this.graveClock -= dt;
      if (this.graveClock <= 0 && !g.director?.suppressing) {
        this.graveClock += 18;
        let near = this.graves.filter(
          (o) => Math.hypot(o.x - g.player.x, o.y - g.player.y) < 350,
        );
        if (!near.length) near = this.graves;
        for (let i = 0; i < Math.min(6, 2 + Math.floor(g.time / 60)); i++) {
          let grave = near[((g.time * 3 + i * 17) | 0) % near.length];
          if (grave) {
            this.rising.push({ x: grave.x, y: grave.y, delay: 1 });
            g.fx.ring(grave.x, grave.y, 18, "#a8bed7", 1);
          }
        }
      }
      for (let i = this.rising.length - 1; i >= 0; i--)
        if ((this.rising[i].delay -= dt) <= 0) {
          let a = this.rising[i],
            p = this.safePoint(a.x, a.y, 8);
          g.enemies.spawn("normal", p.x, p.y);
          g.fx.emit("dissolve", p.x, p.y);
          this.rising.splice(i, 1);
        }
    }
  }
  updateFlow(player, dt) {
    if (!this.flow) return;
    if (this.geometryDirty) this.bakeNavigation();
    this.flowClock -= dt;
    let cell = Math.floor(player.x / 16) + Math.floor(player.y / 16) * 256;
    if (this.flowClock > 0 || cell === this.flowCell) return;
    this.flowClock = 0.3;
    this.flowCell = cell;
    this.flow.fill(-1);
    let first = 0,
      last = 0;
    this.queue[last++] = cell;
    this.flow[cell] = 0;
    while (first < last) {
      let k = this.queue[first++],
        x = k % 256,
        y = (k / 256) | 0;
      for (let dir = 0; dir < 4; dir++) {
        let j = k + (dir === 0 ? 1 : dir === 1 ? -1 : dir === 2 ? 256 : -256);
        if (
          (dir === 0 && x === 255) ||
          (dir === 1 && x === 0) ||
          (dir === 2 && y === 255) ||
          (dir === 3 && y === 0)
        )
          continue;
        if (!this.solid[j] && this.flow[j] === -1) {
          this.flow[j] = this.flow[k] + 1;
          this.queue[last++] = j;
        }
      }
    }
  }
  steer(e, player) {
    if (!this.flow) return null;
    let x = Math.floor(e.x / 16),
      y = Math.floor(e.y / 16),
      k = x + y * 256,
      best = this.flow[k],
      next = k;
    if (best < 0) return null;
    for (let dir = 0; dir < 4; dir++) {
      let j = k + (dir === 0 ? 1 : dir === 1 ? -1 : dir === 2 ? 256 : -256);
      if (
        j < 0 ||
        j >= this.flow.length ||
        (dir === 0 && x === 255) ||
        (dir === 1 && x === 0)
      )
        continue;
      if (this.flow[j] >= 0 && this.flow[j] < best) {
        best = this.flow[j];
        next = j;
      }
    }
    if (next === k) return null;
    this.route ??= { x: 0, y: 0 };
    this.route.x = (next % 256) * 16 + 8 - e.x;
    this.route.y = ((next / 256) | 0) * 16 + 8 - e.y;
    return this.route;
  }

  draw(ctx, cx, cy, w, h, time) {
    const stage = this.stage,
      indoor = stage === "dungeon" || stage === "base",
      colors = {
        forest: ["#1b2c20", "#29402a"],
        dungeon: ["#1b2024", "#343c3b"],
        graveyard: ["#222733", "#3b414c"],
        volcano: ["#2c2527", "#453638"],
        base: ["#1d2a2c", "#35474a"],
        city: ["#1e2120", "#2c302d"],
      },
      C = colors[stage] || colors.forest;
    ctx.fillStyle = C[0];
    ctx.fillRect(0, 0, w, h);
    for (let y = Math.floor(cy / 32); y < (cy + h) / 32; y++)
      for (let x = Math.floor(cx / 32); x < (cx + w) / 32; x++) {
        let n = Math.abs(Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1,
          sx = x * 32 - cx,
          sy = y * 32 - cy;
        ctx.fillStyle = C[1];
        if (indoor) {
          ctx.strokeStyle = C[1];
          ctx.strokeRect(sx, sy, 31, 31);
          if (n > 0.65) ctx.fillRect(sx + 5, sy + 7, 8, 2);
          if (stage === "base" && x % 7 === 0 && y % 5 === 0) {
            ctx.fillStyle = "#9d965d";
            ctx.fillRect(sx + 2, sy + 2, 28, 2);
          }
        } else {
          ctx.fillRect(
            sx + 4 + ((n * 15) | 0),
            sy + 8,
            2,
            stage === "forest" ? 3 : 1,
          );
          ctx.fillRect(sx + 19, sy + 24, 3, 1);
          if (stage === "city" && n > 0.82) {
            ctx.fillStyle = "#3a3f36";
            ctx.fillRect(sx + 10, sy + 14, 5, 2);
          }
          if (stage === "graveyard" && n > 0.7) {
            ctx.fillStyle = "#48534d";
            ctx.fillRect(sx + 8, sy + 12, 1, 3);
          }
        }
      }
    if (stage === "city") this.drawRoads(ctx, cx, cy, w, h);
    this.drawDecor(ctx, cx, cy, w, h, time);
    for (let o of this.lava) {
      let y = o.y - cy;
      if (y > h || y + o.h < 0) continue;
      ctx.fillStyle = "#b34125";
      ctx.fillRect(0, y, w, o.h);
      for (let x = Math.floor(cx / 20) * 20; x < cx + w; x += 20) {
        ctx.fillStyle = Math.sin(time * 2 + x) > 0.1 ? "#ffb34f" : "#ed6a30";
        ctx.fillRect(x - cx, y + 8 + Math.sin(time + x) * 6, 12, 4);
        ctx.fillRect(x - cx + 6, y + 46 + Math.cos(time + x) * 6, 9, 3);
      }
    }
    for (let o of this.bridges) {
      let x = o.x - cx,
        y = o.y - cy;
      if (x > w || x + o.w < 0 || y > h || y + o.h < 0) continue;
      ctx.fillStyle = "#625c55";
      ctx.fillRect(x, y, o.w, o.h);
      ctx.fillStyle = "#9a8b6b";
      ctx.fillRect(x, y, 3, o.h);
      ctx.fillRect(x + o.w - 3, y, 3, o.h);
      ctx.strokeStyle = "#403b38";
      for (let v = 0; v < o.h; v += 12)
        ctx.strokeRect(x + 4, y + v, o.w - 8, 11);
    }
    if (stage === "graveyard")
      for (let o of this.graves) {
        let x = o.x - cx,
          y = o.y - cy;
        if (x < -30 || y < -30 || x > w + 30 || y > h + 30) continue;
        ctx.fillStyle = "#141b26";
        ctx.fillRect(x - 9, y, 24, 12);
        ctx.strokeStyle = "#44513e";
        ctx.strokeRect(x - 9, y, 24, 12);
      }
    for (let o of this.obstacles) {
      if (!o.active || o.custom) continue;
      let x = o.x - cx,
        y = o.y - cy;
      if (x < -90 || y < -90 || x > w + 60 || y > h + 60) continue;
      const rift = o.kind === "portal" ? baked("portal") : null;
      // Portals get no rectangular drop shadow: the rift sprite and a soft floor glow replace it.
      if (o.kind !== "portal") {
        ctx.fillStyle = "#080f1688";
        ctx.fillRect(x + 4, y + 7, o.w + 5, o.h + 4);
      }
      if (o.kind === "building" || o.kind === "house" || o.kind === "car" || o.kind === "rubble") {
        this.drawCityObject(ctx, o, x, y, time);
      } else if (o.kind === "stone" || o.kind === "ruin" || o.kind === "deadtree") {
        this.drawProp(ctx, o, x, y);
      } else if (o.kind === "tree") {
        ctx.fillStyle = "#544633";
        ctx.fillRect(x + 4, y - 6, 7, 23);
        ctx.fillStyle = "#14291a";
        ctx.fillRect(x - 12, y - 31, 42, 27);
        ctx.fillStyle = "#355333";
        ctx.fillRect(x - 8, y - 39, 33, 23);
        ctx.fillStyle = "#496540";
        ctx.fillRect(x - 2, y - 44, 21, 11);
      } else if (o.kind === "tomb") {
        ctx.fillStyle = "#6b747d";
        ctx.fillRect(x, y - 17, o.w, o.h + 17);
        ctx.fillRect(x + 3, y - 21, o.w - 6, 4);
        ctx.fillStyle = "#adb4b3";
        ctx.fillRect(x + 4, y - 14, 2, 10);
        ctx.fillRect(x + 1, y - 12, 8, 2);
        ctx.fillStyle = "#3f4b52";
        ctx.fillRect(x + 4, y + 1, o.w - 8, 2);
      } else if (o.kind === "barrel") {
        ctx.fillStyle = "#7a4f30";
        ctx.fillRect(x, y - 8, o.w, o.h + 8);
        ctx.fillStyle = "#dec664";
        ctx.fillRect(x, y - 1, o.w, 8);
        ctx.fillStyle = "#292c29";
        ctx.fillRect(x + 5, y, 4, 5);
        ctx.fillStyle = "#b6804a";
        ctx.fillRect(x, y - 8, o.w, 3);
      } else if (o.kind === "portal") {
        const open = o.state === "open",
          ready = o.state === "ready",
          gx = x + o.w / 2,
          gy = y + o.h;
        // Soft additive floor glow (no opaque plate), then the transparent PixelFX rift on top.
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const glow = ctx.createRadialGradient(gx, gy, 2, gx, gy, o.w * 0.9);
        glow.addColorStop(0, open ? "rgba(141,230,224,0.45)" : ready ? "rgba(141,230,224,0.3)" : "rgba(120,90,200,0.18)");
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(gx, gy, o.w * 0.9, o.w * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (rift) {
          drawBakedFrame(ctx, rift, time + o.x * 0.01, gx, gy, {
            alpha: open ? 1 : ready ? 0.95 : 0.7,
            scale: open ? 1.25 + Math.sin(time * 20) * 0.05 : ready ? 1.05 : 0.85,
          });
        } else {
          // Fallback before the PixelFX frames are baked: a transparent ring vortex (no backing box).
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          for (let i = 0; i < 4; i++) {
            ctx.strokeStyle = i % 2 ? "rgba(141,230,224,0.55)" : "rgba(170,120,255,0.55)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(gx, gy - 14, 6 + i * 4 + Math.sin(time * 4 + i) * 1.5, 12 + i * 5, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }
        if (o.state === "ready" && ((time * 3) | 0) % 2 === 0) {
          ctx.fillStyle = "#d6ffff";
          ctx.font = "bold 8px monospace";
          ctx.fillText("[F]", x + o.w / 2 - 8, y - 34);
        }
      } else {
        ctx.fillStyle =
          o.kind === "crate"
            ? "#6e6b48"
            : o.kind === "rock" || o.kind === "basalt"
              ? "#5a5d59"
              : stage === "base"
                ? "#52676a"
                : "#53605d";
        ctx.fillRect(x, y - 8, o.w, o.h + 8);
        ctx.fillStyle = stage === "volcano" ? "#96715a" : "#839082";
        ctx.fillRect(x, y - 8, o.w, 3);
        ctx.strokeStyle = "#293431";
        for (let j = 0; j < o.w; j += 20)
          ctx.strokeRect(x + j, y - 5, Math.min(19, o.w - j), o.h + 4);
        if (o.kind === "crate") {
          ctx.strokeStyle = "#aaa16b";
          ctx.beginPath();
          ctx.moveTo(x + 3, y - 4);
          ctx.lineTo(x + o.w - 3, y + o.h - 3);
          ctx.stroke();
        }
      }
      if (Number.isFinite(o.hp) && o.hp < o.maxHp) {
        ctx.fillStyle = "#191b22";
        ctx.fillRect(x, y - 25, o.w, 2);
        ctx.fillStyle = "#d9bf82";
        ctx.fillRect(x, y - 25, (o.w * o.hp) / o.maxHp, 2);
      }
    }
  }
  drawDecor(ctx, cx, cy, w, h, time) {
    const R = (a, b, ww, hh, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(a, b, ww, hh);
    };
    const grass = { forest: "#3f6138", graveyard: "#3d4a3e", city: "#3a4733" }[this.stage] || "#3f6138";
    for (const d of this.decor) {
      const x = Math.round(d.x - cx),
        y = Math.round(d.y - cy);
      if (y < -10) continue;
      if (y > h + 10) break;
      if (x < -10 || x > w + 10) continue;
      if (d.kind === "grass") {
        const sway = Math.round(Math.sin(time * 1.6 + d.s * 9));
        R(x, y - 3, 1, 3, grass);
        R(x + 2 + sway, y - 4, 1, 4, grass);
        R(x + 4, y - 2, 1, 2, grass);
      } else if (d.kind === "flower") {
        R(x + 1, y - 3, 1, 3, "#3f6138");
        R(x, y - 5, 3, 2, d.s > 0.5 ? "#d9c56e" : "#c98aa8");
      } else if (d.kind === "pebbles") {
        R(x, y, 2, 1, "#6c706a");
        R(x + 3, y + 1, 1, 1, "#808479");
        R(x + 1, y + 2, 2, 1, "#5a5d58");
      } else if (d.kind === "bones") {
        R(x, y, 5, 1, "#c9c3a8");
        R(x - 1, y - 1, 1, 3, "#c9c3a8");
        R(x + 5, y - 1, 1, 3, "#c9c3a8");
      } else if (d.kind === "crack") {
        R(x, y, 4, 1, "#141716");
        R(x + 3, y + 1, 3, 1, "#141716");
        R(x + 5, y + 2, 1, 2, "#141716");
      } else if (d.kind === "ember") {
        const on = Math.sin(time * 3 + d.s * 20) > 0.3;
        R(x, y, 2, 1, on ? "#ff9d4a" : "#6b3122");
      }
    }
  }
  drawProp(ctx, o, x, y) {
    const R = (a, b, ww, hh, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(a, b, ww, hh);
    };
    const n = o.seed || 0;
    if (o.kind === "stone") {
      R(x, y - 4, o.w, o.h + 4, "#5d625c");
      R(x + 1, y - 4, o.w - 3, 3, "#7f857c");
      R(x + o.w - 4, y + 1, 3, 2, "#474b46");
      if (n > 0.6) R(x + 2, y + o.h - 2, 4, 2, "#4a6b3c");
    } else if (o.kind === "ruin") {
      // broken column stub with a toppled drum beside it
      R(x, y - 18, 12, o.h + 18, "#6f716a");
      R(x, y - 18, 12, 3, "#9a9c92");
      R(x + 3, y - 14, 2, o.h + 10, "#585a54");
      R(x + 14, y + 2, o.w - 14, o.h - 4, "#686a63");
      R(x + 14, y + 2, o.w - 14, 2, "#8c8e85");
      R(x - 3, y + o.h - 2, 5, 2, "#5a5c56");
      if (n > 0.5) R(x + 1, y - 10, 4, 6, "#3f5a37");
    } else {
      // dead tree: bare trunk and branches
      R(x + 5, y - 26, 5, o.h + 26, "#4d3f33");
      R(x + 6, y - 26, 2, o.h + 24, "#6a5646");
      R(x - 2, y - 22, 8, 2, "#4d3f33");
      R(x - 3, y - 26, 2, 5, "#4d3f33");
      R(x + 9, y - 17, 9, 2, "#4d3f33");
      R(x + 16, y - 22, 2, 6, "#4d3f33");
      R(x + 3, y - 32, 2, 7, "#4d3f33");
    }
  }
  drawRoads(ctx, cx, cy, w, h) {
    for (const r of this.roads) {
      const x = r.x - cx,
        y = r.y - cy;
      if (x > w || y > h || x + r.w < 0 || y + r.h < 0) continue;
      ctx.fillStyle = "#3b3e3a";
      ctx.fillRect(x - 4, y - 4, r.w + 8, r.h + 8);
      ctx.fillStyle = "#262827";
      ctx.fillRect(x, y, r.w, r.h);
    }
    // lane dashes + cracks, drawn only over visible road
    ctx.fillStyle = "#a8925366";
    for (const r of this.roads) {
      const x = r.x - cx,
        y = r.y - cy;
      if (x > w || y > h || x + r.w < 0 || y + r.h < 0) continue;
      if (r.horizontal)
        for (let k = Math.max(0, Math.floor(-x / 40) * 40); k < Math.min(r.w, w - x + 40); k += 40)
          ctx.fillRect(x + k, y + r.h / 2 - 1, 20, 2);
      else
        for (let k = Math.max(0, Math.floor(-y / 40) * 40); k < Math.min(r.h, h - y + 40); k += 40)
          ctx.fillRect(x + r.w / 2 - 1, y + k, 2, 20);
    }
    ctx.fillStyle = "#171918";
    for (let gy = Math.floor(cy / 64); gy < (cy + h) / 64; gy++)
      for (let gx = Math.floor(cx / 64); gx < (cx + w) / 64; gx++) {
        const n = hash2(gx, gy);
        if (n < 0.86) continue;
        const px = gx * 64 + n * 30,
          py = gy * 64 + 20;
        if (!this.roads.some((r) => px > r.x && px < r.x + r.w && py > r.y && py < r.y + r.h)) continue;
        ctx.fillRect(px - cx, py - cy, 9, 1);
        ctx.fillRect(px - cx + 8, py - cy + 1, 1, 5);
        ctx.fillRect(px - cx + 3, py - cy - 3, 1, 3);
      }
    for (const l of this.lights) {
      const x = l.x - cx,
        y = l.y - cy;
      if (x < -20 || y < -60 || x > w + 20 || y > h + 20) continue;
      ctx.fillStyle = "#4a4f4a";
      ctx.fillRect(x, y - 34, 2, 36);
      ctx.fillRect(x, y - 34, 9, 2);
      ctx.fillStyle = hash2(l.x, l.y) > 0.5 ? "#f1d48a" : "#504c3c";
      ctx.fillRect(x + 7, y - 32, 3, 2);
    }
  }
  drawCityObject(ctx, o, x, y, time) {
    const R = (a, b, ww, hh, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(a, b, ww, hh);
    };
    const n = o.seed || 0;
    if (o.kind === "building") {
      const tall = 40;
      R(x, y - tall, o.w, o.h + tall, "#3c403d");
      R(x, y - tall, o.w, 4, "#5c625a");
      R(x, y + o.h - 6, o.w, 6, "#2a2d2a");
      for (let wy = y - tall + 10; wy < y + o.h - 12; wy += 16)
        for (let wx = x + 8; wx < x + o.w - 10; wx += 18) {
          const m = hash2(wx + o.x, wy + o.y);
          R(wx, wy, 8, 9, m > 0.7 ? "#151817" : m > 0.12 ? "#2a3434" : "#c7a852");
          if (m > 0.85) R(wx + 2, wy + 9, 4, 3, "#151817");
        }
      if (o.collapsed) {
        // broken top edge + spilled debris
        ctx.fillStyle = "#1e2120";
        for (let k = 0; k < o.w; k += 12) {
          const d = 6 + hash2(k, o.y) * 22;
          ctx.fillRect(x + k, y - tall, 12, d);
        }
        R(x - 6, y + o.h - 2, o.w * 0.4, 6, "#4a4d47");
      }
    } else if (o.kind === "house") {
      const roof = ["#6d3b2c", "#4f4136", "#5b3434"][((n * 10) | 0) % 3];
      R(x, y - 10, o.w, o.h + 10, "#59584c");
      R(x + 4, y + 12, 12, 14, "#1b1d1a");
      R(x + o.w - 26, y + 18, 16, 20, "#2b2a24");
      if (!o.collapsed) {
        R(x - 4, y - 24, o.w + 8, 16, roof);
        R(x + 6, y - 32, o.w - 12, 10, roof);
        R(x - 4, y - 24, o.w + 8, 2, "#8a5a44");
      } else {
        R(x - 2, y - 18, o.w * 0.55, 10, roof);
        R(x + o.w * 0.5, y - 6, o.w * 0.5, 5, "#3a3530");
        R(x + o.w * 0.6, y + 2, 10, 6, "#6b6a5c");
      }
    } else if (o.kind === "car") {
      const body = o.bus ? "#7a6b2f" : ["#6b3a32", "#3c4f5c", "#5a5a52", "#4a5d3e"][((n * 40) | 0) % 4];
      R(x, y - 6, o.w, o.h + 6, "#151716");
      R(x + 1, y - 5, o.w - 2, o.h + 4, body);
      if (o.vertical) {
        R(x + 3, y + 4, o.w - 6, 8, "#1c2628");
        R(x + 3, y + o.h - 12, o.w - 6, 5, "#1c2628");
      } else {
        R(x + 6, y - 4, o.bus ? o.w - 12 : 10, 6, "#1c2628");
        if (!o.bus) R(x + o.w - 16, y - 4, 8, 6, "#1c2628");
      }
      R(x + 4 + n * 10, y + 2, 6, 3, "#8a4d2a");
      if (n > 0.6) {
        // smoldering wreck
        const s = ((time * 6 + n * 10) | 0) % 3;
        R(x + o.w / 2 - 2, y - 10 - s * 3, 4, 3, "#55555088");
      }
    } else {
      R(x, y - 6, o.w, o.h + 6, "#4a4d47");
      R(x + 4, y - 10, o.w - 10, 6, "#5d615a");
      R(x + 8, y - 3, 6, 4, "#33362f");
      R(x + o.w - 12, y + 2, 7, 3, "#6e6a5a");
    }
  }
  /** Edge-of-screen arrow toward the nearest portal when it is off-screen. */
  drawWaypoint(ctx, cx, cy, w, h, time) {
    const o = this.waypoint;
    if (!o || !o.active) return;
    const tx = o.x + o.w / 2 - cx,
      ty = o.y + o.h / 2 - cy;
    if (tx > 16 && ty > 16 && tx < w - 16 && ty < h - 16) return;
    const mx = w / 2,
      my = h / 2,
      a = Math.atan2(ty - my, tx - mx),
      k = Math.min((w / 2 - 22) / Math.abs(Math.cos(a) || 1e-6), (h / 2 - 22) / Math.abs(Math.sin(a) || 1e-6)),
      ax = mx + Math.cos(a) * k,
      ay = my + Math.sin(a) * k,
      pulse = 1 + Math.sin(time * 6) * 0.15;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(a);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = "#0b1410cc";
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-7, -8);
    ctx.lineTo(-7, 8);
    ctx.fill();
    ctx.fillStyle = o.state === "ready" ? "#d6ffff" : "#8de6e0";
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -6);
    ctx.lineTo(-5, 6);
    ctx.fill();
    ctx.restore();
    ctx.font = "bold 7px monospace";
    ctx.fillStyle = "#8de6e0";
    const dist = Math.round(Math.hypot(tx - mx, ty - my) / 16);
    ctx.fillText(`PORTAL ${dist}m`, Math.max(4, Math.min(w - 50, ax - 20)), Math.max(10, Math.min(h - 4, ay + 16)));
  }
  drawAtmosphere(ctx, cx, cy, w, h, time) {
    const v = this.variant;
    if (v.tint) {
      ctx.fillStyle = v.tint;
      ctx.fillRect(0, 0, w, h);
    }
    if (v.snow) {
      ctx.fillStyle = "#eef8ff";
      for (let i = 0; i < 70; i++) {
        const sx = (((i * 97.3 + time * (14 + (i % 5) * 4)) % (w + 20)) + w) % (w + 20) - 10,
          sy = (((i * 53.7 + time * (26 + (i % 7) * 5)) % (h + 20)) + h) % (h + 20) - 10;
        ctx.fillRect(Math.round(sx), Math.round(sy), i % 3 ? 1 : 2, i % 3 ? 1 : 2);
      }
    }
    if (v.stars) {
      for (let i = 0; i < 60; i++) {
        const sx = ((i * 131.7 - cx * 0.15) % w + w) % w,
          sy = ((i * 71.3 - cy * 0.15) % h + h) % h,
          tw = 0.4 + 0.6 * Math.abs(Math.sin(time * (1 + (i % 4)) + i));
        ctx.fillStyle = `rgba(${200 + (i % 3) * 20},${190 + (i % 5) * 10},255,${tw})`;
        ctx.fillRect(Math.round(sx), Math.round(sy), i % 9 ? 1 : 2, i % 9 ? 1 : 2);
      }
    }
    if (this.stage === "city")
      for (let i = 0; i < 16; i++) {
        let x = (i * 97 + time * (6 + (i % 3) * 3) - cx * 0.15) % w,
          y = (i * 53 + Math.sin(time * 0.5 + i) * 10 - cy * 0.15) % h;
        ctx.fillStyle = "#9a958622";
        ctx.fillRect((x + w) % w, (y + h) % h, 2, 2);
      }
    if (this.stage === "graveyard") {
      for (let i = 0; i < 7; i++) {
        let y = (i * 87 + time * 3 - cy * 0.2) % h;
        ctx.fillStyle = "#b9c5db0c";
        ctx.fillRect(0, (y + h) % h, w, 32);
        ctx.fillRect(0, (y + h + 14) % h, w, 18);
      }
    }
    if (this.stage === "volcano")
      for (let i = 0; i < 24; i++) {
        let x = (i * 73 + Math.sin(time + i) * 9 - cx * 0.2) % w,
          y = (i * 41 - time * 13 - cy * 0.1) % h;
        ctx.fillStyle = "#ffa464aa";
        ctx.fillRect((x + w) % w, (y + h) % h, 1, 2);
      }
    if (this.stage === "forest")
      for (let i = 0; i < 20; i++) {
        let x = (i * 151 + Math.sin(time * 0.3 + i) * 18 - cx * 0.1) % w,
          y = (i * 79 + Math.cos(time * 0.2 + i) * 12 - cy * 0.1) % h;
        ctx.fillStyle =
          "rgba(195,217,128," + (0.25 + 0.25 * Math.sin(time * 2 + i)) + ")";
        ctx.fillRect((x + w) % w, (y + h) % h, 1, 1);
      }
  }
}

