// v2.4 telegraphed boss attacks. Every move has a wind-up (pose + red/green ground telegraph that fills
// as it charges, ≥0.6 s so it can be dodged), an active window, and a short recovery. Bosses are rooted
// while winding up and striking. Damage goes through player.hurt, so dashes/immunity still avoid it.
export const MOVES = {
  panzer: { kind: "lunge", cool: 5, cool2: 3.5, windup: 0.75, min: 40, max: 210 },
  margwa: { kind: "slam", cool: 6, cool2: 4, windup: 0.9, min: 0, max: 150 },
  thief: { kind: "blink", cool: 5.5, cool2: 3.8, windup: 0.65, min: 60, max: 320 },
  megaton: { kind: "shockwave", cool: 6.5, cool2: 4.5, windup: 1, min: 0, max: 230, ring: 110, reach: 210 },
  bomber: { kind: "shockwave", cool: 6, cool2: 4.5, windup: 0.9, min: 0, max: 170, ring: 80, reach: 150 },
  blaster: { kind: "shockwave", cool: 6, cool2: 4.5, windup: 0.9, min: 0, max: 170, ring: 80, reach: 150 },
  george: { kind: "lampslam", cool: 5, cool2: 3.2, windup: 0.9, min: 0, max: 170 },
};
const ACTIVE = { lunge: 0.35, slam: 0.55, blink: 0.25, shockwave: 0.7, lampslam: 0.3 };
const RECOVER = { lunge: 0.45, slam: 0.5, blink: 0.45, shockwave: 0.4, lampslam: 0.6 };
const DAMAGE = { lunge: 24, slam: 22, blink: 18, shockwave: 16, lampslam: 30 };
export const TELEGRAPH_MIN = 0.6;

/** Advance a boss's move state. Returns true while the boss should not chase (rooted). */
export function updateBossMove(em, e, d, dx, dy, dt) {
  const g = em.game,
    p = em.cur || g.player,
    spec = MOVES[e.type];
  if (!spec) return false;
  if (e.moveCool === undefined) e.moveCool = 2.5;
  if (!e.move) {
    e.pose = "walk";
    e.poseT = 0;
    e.moveCool -= dt * (e.phase2 ? 1.2 : 1);
    if (e.moveCool <= 0 && d >= spec.min && d <= spec.max) startMove(e, spec, p, d, dx, dy);
    return false;
  }
  const m = e.move;
  m.t += dt;
  if (m.stage === "windup") {
    e.pose = "windup";
    e.poseT = m.t / m.dur;
    // Track the survivor for most of the wind-up, then lock so the telegraph is honest.
    if (m.t < m.dur * 0.65) aim(e, m, p, dx, dy, d);
    if (m.t >= m.dur) begin(em, e, m, p);
  } else if (m.stage === "active") {
    e.pose = m.kind === "blink" ? "blink" : "attack";
    e.poseT = m.t / m.dur;
    active(em, e, m, p, dt);
    if (m.t >= m.dur) {
      m.stage = "recover";
      m.t = 0;
      m.dur = RECOVER[m.kind];
    }
  } else {
    e.pose = "recover";
    e.poseT = m.t / m.dur;
    if (m.t >= m.dur) {
      e.move = null;
      e.moveCool = e.phase2 ? spec.cool2 : spec.cool;
    }
  }
  return true;
}
function startMove(e, spec, p, d, dx, dy) {
  e.move = {
    kind: spec.kind,
    stage: "windup",
    t: 0,
    dur: Math.max(TELEGRAPH_MIN, spec.windup * (e.phase2 ? 0.85 : 1)),
    x: p.x,
    y: p.y,
    angle: Math.atan2(dy, dx),
    ring: spec.ring || 95,
    reach: spec.reach || 180,
    r: 0,
    hit: false,
  };
  aim(e, e.move, p, dx, dy, d);
}
function aim(e, m, p, dx, dy, d) {
  m.angle = Math.atan2(dy, dx);
  if (m.kind === "blink") {
    m.x = p.x;
    m.y = p.y;
  } else if (m.kind === "lampslam") {
    const reach = Math.min(70, Math.max(30, d));
    m.x = e.x + Math.cos(m.angle) * reach;
    m.y = e.y + Math.sin(m.angle) * reach;
  }
}
function hurt(g, e, base) {
  (g.enemies?.cur || g.player).hurt(base * (e.phase2 ? 1.25 : 1), g);
}
function begin(em, e, m, p) {
  const g = em.game;
  m.stage = "active";
  m.t = 0;
  m.dur = ACTIVE[m.kind];
  if (m.kind === "slam") {
    g.fx.play?.("ground-slam", e.x, e.y + 4, { priority: true });
    g.fx.shake = 7;
    g.audio.effect("explosion");
  } else if (m.kind === "shockwave") {
    g.fx.play?.("ground-slam:toxic", e.x, e.y + 4, { priority: true, scale: e.half ? 0.75 : 1 });
    g.fx.shake = 5;
    g.audio.effect("explosion");
  } else if (m.kind === "blink") {
    g.fx.play?.("warp-out", e.x, e.y, { scale: 0.8 });
    const a = Math.random() * Math.PI * 2,
      at = g.world.safePoint(m.x + Math.cos(a) * 22, m.y + Math.sin(a) * 22, e.radius);
    e.x = at.x;
    e.y = at.y;
    g.fx.play?.("warp-in", e.x, e.y, { scale: 0.6 });
  } else if (m.kind === "lampslam") {
    g.fx.play?.("quake", m.x, m.y + 6, { priority: true, scale: 0.8 });
    g.fx.play?.("blunt-hit", m.x, m.y, { priority: true });
    g.fx.shake = 8;
    g.audio.effect("explosion");
    if (Math.hypot(p.x - m.x, p.y - m.y) < 58 + p.radius) {
      m.hit = true;
      hurt(g, e, DAMAGE.lampslam);
    }
  } else if (m.kind === "lunge") g.audio.effect("slash");
}
function active(em, e, m, p, dt) {
  const g = em.game;
  if (m.kind === "lunge") {
    g.world.move(e, Math.cos(m.angle) * 430 * dt, Math.sin(m.angle) * 430 * dt);
    if (!m.hit && Math.hypot(p.x - e.x, p.y - e.y) < e.radius + p.radius + 8) {
      m.hit = true;
      hurt(g, e, DAMAGE.lunge);
      g.fx.play?.("hit-spark", p.x, p.y, { angle: m.angle, priority: true });
      g.fx.shake = 5;
    }
  } else if (m.kind === "slam" || m.kind === "shockwave") {
    m.r = (m.t / m.dur) * m.reach;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (!m.hit && Math.abs(d - m.r) < 14) {
      m.hit = true;
      hurt(g, e, DAMAGE[m.kind]);
    }
  } else if (m.kind === "blink" && !m.hit && m.t >= 0.12) {
    m.hit = true;
    g.fx.play?.("hit-spark", m.x, m.y, { angle: m.angle });
    if (Math.hypot(p.x - m.x, p.y - m.y) < 40 + p.radius) hurt(g, e, DAMAGE.blink);
  }
}

/** Ground telegraphs and live shockwave rings, drawn under the sprites. */
export function drawTelegraphs(ctx, cx, cy, pool, time) {
  const blink = ((time * 10) | 0) % 2 === 0;
  for (const e of pool) {
    if (!e.active || !(e.boss || e.half)) continue;
    const m = e.move;
    // Panzer's existing flame cone gets a telegraph during its aim window (phase 2.0–2.4).
    if (!m && e.type === "panzer" && e.phase >= 2 && e.phase < 2.4) {
      cone(ctx, e.x - cx, e.y - cy, e.aim, 145, 0.5, (e.phase - 2) / 0.4, "255,120,60", blink);
      e.pose = "windup";
      e.poseT = (e.phase - 2) / 0.4;
    }
    if (!m) continue;
    const toxic = m.kind === "shockwave",
      rgb = toxic ? "190,240,100" : "255,80,60";
    if (m.stage === "windup") {
      const k = Math.min(1, m.t / m.dur);
      if (m.kind === "lunge") lane(ctx, e.x - cx, e.y - cy, m.angle, 180, 14, k, rgb, blink);
      else if (m.kind === "slam" || m.kind === "shockwave") disc(ctx, e.x - cx, e.y - cy, m.ring, k, rgb, blink);
      else if (m.kind === "blink") cross(ctx, m.x - cx, m.y - cy, 40, k, rgb, blink);
      else if (m.kind === "lampslam") disc(ctx, m.x - cx, m.y - cy, 58, k, rgb, blink);
    } else if (m.stage === "active" && (m.kind === "slam" || m.kind === "shockwave")) {
      ctx.strokeStyle = `rgba(${rgb},${0.9 - 0.6 * (m.t / m.dur)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(e.x - cx, e.y - cy, m.r, m.r * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
  }
}
function disc(ctx, x, y, r, k, rgb, blink) {
  ctx.fillStyle = `rgba(${rgb},0.12)`;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(${rgb},0.28)`;
  ctx.beginPath();
  ctx.ellipse(x, y, r * k, r * 0.6 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(${rgb},${blink ? 0.9 : 0.55})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
}
function lane(ctx, x, y, a, len, w, k, rgb, blink) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = `rgba(${rgb},0.14)`;
  ctx.fillRect(0, -w / 2, len, w);
  ctx.fillStyle = `rgba(${rgb},0.32)`;
  ctx.fillRect(0, -w / 2, len * k, w);
  ctx.strokeStyle = `rgba(${rgb},${blink ? 0.9 : 0.55})`;
  ctx.lineWidth = 2;
  ctx.strokeRect(0, -w / 2, len, w);
  ctx.restore();
  ctx.lineWidth = 1;
}
function cone(ctx, x, y, a, len, half, k, rgb, blink) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = `rgba(${rgb},${0.12 + 0.18 * k})`;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, len, -half, half);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = `rgba(${rgb},${blink ? 0.85 : 0.5})`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.lineWidth = 1;
}
function cross(ctx, x, y, r, k, rgb, blink) {
  disc(ctx, x, y, r, k, rgb, blink);
  ctx.strokeStyle = `rgba(${rgb},0.95)`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 5);
  ctx.lineTo(x + 8, y + 5);
  ctx.moveTo(x + 8, y - 5);
  ctx.lineTo(x - 8, y + 5);
  ctx.stroke();
  ctx.lineWidth = 1;
}
