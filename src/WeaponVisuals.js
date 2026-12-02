import { ARM_COLORS, drawLimb, lerp, clamp01, ease } from "./Anim.js?v=3.3.0";
/** Shared gait numbers so the body (Sprites.drawHero) and the arms (here) always agree. */
export function rigBob(p, time) {
  const phase = (time * 9 + (p.animSeed || 0)) % (Math.PI * 2);
  return p.moving ? Math.abs(Math.sin(phase)) * 1.6 : Math.sin(time * 2.4 + (p.animSeed || 0)) * 0.6;
}
/** Where each hand grips the class weapon, in weapon-local pixels (u along the weapon, v across it). */
function gripsFor(id, active, t, time) {
  switch (id) {
    case "soldier":
      return [[-2, 0], [13, 2]];
    case "warrior":
      return [[0, 0], [4, 0]];
    case "paladin":
      return [[2, 0], [12, 0]];
    case "archer": {
      // string hand draws back to the cheek, holds, then snaps forward on release
      const pull = active ? (t < 0.55 ? lerp(8, -1, ease.out(t / 0.55)) : lerp(-1, 8, ease.out(clamp01((t - 0.55) / 0.2)))) : 7;
      return [[pull, 0], [16, 0]];
    }
    case "rogue":
      return [[-3, -6], [3, 6]];
    case "mage":
      return [[2, 0], [11, 0]];
    case "farmer":
      return [[4, 0], [16, 0]];
    case "arbalist":
      return [[2, 1], [13, 0]];
    case "ninja":
      return [[active ? 9 : 3, 0]];
    default:
      return [[0, 0], [8, 0]];
  }
}
/**
 * The pose of a survivor's held class weapon (angle, swing, thrust, recoil) plus both hand positions in
 * screen space. drawHeldWeapon renders the weapon + front arm; drawHero renders the back arm behind the body.
 */
export function weaponPose(p, x, y, time) {
  const id = p.hero.id,
    anim = p.weaponAnimation,
    active = !!(anim && anim.age < anim.duration),
    t = active ? anim.age / anim.duration : 1;
  let angle = active ? anim.angle : p.aimAngle || 0,
    thrust = 0;
  if (p.spinTime > 0) angle += time * 22;
  // eased swings: wind-up → fast strike → follow-through
  if (active && id === "warrior") angle += lerp(-1.05, 0.95, ease.inOut(t));
  else if (active && id === "rogue") angle += lerp(-0.75, 0.75, ease.out(t));
  if (active && ["paladin", "farmer"].includes(id)) thrust = Math.sin(ease.out(t) * Math.PI) * 20;
  if (active && id === "mage") thrust = Math.sin(t * Math.PI) * 4;
  if (active && id === "ninja") thrust = Math.sin(t * Math.PI) * 6;
  const recoil = active && ["soldier", "arbalist"].includes(id) ? Math.sin(Math.min(1, t * 2) * Math.PI) * 4 : 0,
    fy = Math.cos(angle) < 0 ? -1 : 1,
    ox = 7 - recoil + thrust,
    bx = Math.round(x),
    by = Math.round(y - 10),
    c = Math.cos(angle),
    s = Math.sin(angle),
    toWorld = ([u, v]) => [bx + (u + ox) * c - v * fy * s, by + (u + ox) * s + v * fy * c],
    grips = gripsFor(id, active, t, time).map(toWorld),
    dir = Math.cos(p.aimAngle || angle) < 0 ? -1 : 1,
    bob = rigBob(p, time),
    shoulders = { front: [x + 10 * dir, y - 15 - bob + recoil * 0.25], back: [x - 9 * dir, y - 15 - bob] };
  return { id, active, t, angle, thrust, recoil, fy, ox, grips, shoulders, dir };
}
/** Back arm (behind the body) — called by drawHero before the torso is drawn. */
export function drawBackArm(ctx, p, x, y, time) {
  const pose = weaponPose(p, x, y, time),
    [sleeve, hand] = ARM_COLORS[p.hero.id] || ARM_COLORS.soldier;
  if (pose.grips.length < 2) return false;
  const [gx, gy] = pose.grips[0];
  drawLimb(ctx, pose.shoulders.back[0], pose.shoulders.back[1], gx, gy, shade(sleeve), hand);
  return true;
}
const shadeCache = new Map();
function shade(hex) {
  if (shadeCache.has(hex)) return shadeCache.get(hex);
  const n = parseInt(hex.slice(1), 16),
    f = (v) => Math.round(v * 0.72),
    out = "#" + ((1 << 24) | (f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1);
  shadeCache.set(hex, out);
  return out;
}
// Held weapons are independent of body facing: Canvas rotation uses the exact target angle.
export function drawHeldWeapon(ctx, p, x, y, time, disabled = false) {
  if (disabled) return;
  const pose = weaponPose(p, x, y, time),
    { id, active, t, angle, thrust, recoil } = pose;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y - 10));
  ctx.rotate(angle);
  if (Math.cos(angle) < 0) ctx.scale(1, -1);
  ctx.translate(7 - recoil + thrust, 0);
  const R = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  if (id === "soldier") {
    R(0, -3, 19, 6, "#617267");
    R(12, -4, 6, 2, "#a1ab95");
    R(18, -1, 8, 2, "#222b2a");
    R(4, 2, 4, 6, "#36423a");
    R(-4, -2, 6, 4, "#3f4d3c");
    if (active && t < 0.35) {
      R(25, -3, 7, 6, "#ffe4a0");
      R(30, -1, 6, 2, "#fff7df");
    }
  } else if (id === "warrior" || id === "paladin") {
    R(0, -2, 6, 4, "#76604a");
    R(5, -6, 3, 12, id === "paladin" ? "#edce77" : "#b0b7bb");
    if (id === "warrior") {
      R(8, -4, 27, 8, "#697983");
      R(12, -6, 20, 12, "#b7c5cb");
      R(31, -3, 7, 6, "#e9f0e7");
    }
    R(
      8,
      -2,
      id === "warrior" ? 30 : 23,
      4,
      id === "paladin" ? "#fff0b0" : "#dce1e1",
    );
    R(10, -2, id === "warrior" ? 25 : 18, 1, "#ffffff");
    if (id === "warrior" && active) {
      ctx.strokeStyle = "#d9f0ed99";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-4, 0, 38, -1.15, 1.15);
      ctx.stroke();
    }
    if (id === "paladin") {
      R(-5, 9, 10, 17, "#a5883e");
      R(-4, 8, 8, 3, "#ffe1a0");
      R(-1, 11, 2, 12, "#ffe7a5");
      R(-3, 15, 6, 2, "#ffe7a5");
    }
  } else if (id === "archer") {
    ctx.strokeStyle = "#ae8851";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, -15);
    ctx.quadraticCurveTo(26, 0, 8, 15);
    ctx.stroke();
    ctx.strokeStyle = "#e3d6b0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(8, -15);
    ctx.lineTo(active ? (t < 0.5 ? 2 : 8) : 8, 0);
    ctx.lineTo(8, 15);
    ctx.stroke();
    R(1, -1, 24, 2, "#c9bc8b");
    R(23, -2, 4, 4, "#d9e2ce");
  } else if (id === "rogue") {
    for (let side of [-1, 1]) {
      ctx.save();
      ctx.translate(side === 1 ? 1 : -5, side * 6);
      ctx.rotate(active ? side * (t - 0.5) * 1.7 : side * 0.3);
      R(0, -2, 5, 4, "#775b7e");
      R(5, -1, 14, 2, "#d4d9e5");
      R(4, -3, 2, 6, "#a9a3b8");
      ctx.restore();
    }
  } else if (id === "mage") {
    R(0, -2, 23, 4, "#735542");
    R(21, -5, 7, 10, "#6e86c2");
    R(23, -3, 4, 6, "#d2ddff");
    if (active) {
      R(20, -8, 11, 16, "#b2c9ff66");
      R(27, -2, 9, 4, "#f2deff");
    }
  } else if (id === "farmer") {
    R(-2, -2, 35, 4, "#6e4d32"); R(2, -1, 29, 1, "#c1935e");
    R(27, -10, 4, 21, "#84969b"); R(30, -10, 12, 3, "#dbe8df");
    R(30, -1, 14, 3, "#dbe8df"); R(30, 8, 12, 3, "#dbe8df");
    if (active) { ctx.strokeStyle="#dbe8df99";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(13,-12);ctx.lineTo(46,0);ctx.stroke(); }
  } else if (id === "arbalist") {
    R(0, -3, 23, 6, "#7e6446");
    R(5, -12, 4, 24, "#566c72");
    R(9, -10, 3, 20, "#a5b7b6");
    R(19, -1, 13, 2, "#e1ded0");
    R(2, 4, 4, 6, "#353f3e");
    if (active && t < 0.3) R(29, -2, 8, 4, "#e7c88b");
    ctx.strokeStyle = "#a1a99a";
    ctx.beginPath();
    ctx.moveTo(8, -12);
    ctx.lineTo(active ? 3 : 11, 0);
    ctx.lineTo(8, 12);
    ctx.stroke();
  } else if (id === "ninja") {
    let r = time * 16;
    ctx.save();
    ctx.translate(active ? 9 : 3, 0);
    ctx.rotate(r);
    R(-6, -1, 12, 2, "#c1d7dc");
    R(-1, -6, 2, 12, "#c1d7dc");
    R(-2, -2, 4, 4, "#657a82");
    ctx.restore();
  }
  ctx.restore();
  // front arm reaches from the shoulder to the forward grip and moves with every swing, thrust and recoil
  const [sleeve, hand] = ARM_COLORS[id] || ARM_COLORS.soldier,
    g = pose.grips[pose.grips.length - 1];
  drawLimb(ctx, pose.shoulders.front[0], pose.shoulders.front[1], g[0], g[1], sleeve, hand);
}


/**
 * v2.3 robot companions. `r` = { x, y, angle, swing (0..1 or -1 idle), recoil (0..1), bob, evolved, level }.
 * Sword-bot: round chassis on a thruster, blade arm that sweeps through its attack arc.
 * Gun-bot: boxy hover turret whose barrel kicks back on each shot.
 */
export function drawRobot(ctx, kind, r, x, y, time) {
  const R = (a, b, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(a, b, w, h);
  };
  const bob = Math.round(Math.sin(time * 5 + (kind === "gun" ? 1.7 : 0)) * 2);
  x = Math.round(x);
  y = Math.round(y) + bob;
  // ground shadow + thruster glow
  ctx.fillStyle = "#04080655";
  ctx.beginPath();
  ctx.ellipse(x, y + 14 - bob, 7, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  const flame = ((time * 20) | 0) % 2;
  R(x - 2, y + 6, 4, 3 + flame, kind === "gun" ? "#ffcf6a" : "#8de6ff");
  R(x - 1, y + 9 + flame, 2, 2, "#fff6d8");
  const facing = Math.cos(r.angle || 0) < 0 ? -1 : 1;
  if (kind === "sword") {
    const trim = r.evolved ? "#f2c450" : "#8de6ff";
    R(x - 7, y - 8, 14, 14, "#2c3a44");
    R(x - 6, y - 7, 12, 12, "#7f97a3");
    R(x - 6, y - 7, 12, 3, "#b8cdd6");
    R(x - 4 + facing, y - 4, 8, 3, "#0f1a20");
    R(x - 3 + facing * 2, y - 3, 2, 1, trim);
    R(x + 1 + facing * 2, y - 3, 2, 1, trim);
    R(x - 1, y - 12, 2, 4, "#5c6f79");
    R(x - 2, y - 13, 4, 2, trim);
    if (r.tool === "chainsaw") {
      // Mirror mount: the assistant wields the player's chainsaw, thrusting it while grinding.
      const thrust = r.swing >= 0 ? Math.sin(Math.PI * r.swing) * 6 : 0;
      ctx.save();
      ctx.translate(x + facing * 5, y - 1);
      ctx.rotate(r.angle || 0);
      if (Math.cos(r.angle || 0) < 0) ctx.scale(1, -1);
      R(0, -1, 4, 3, "#5c6f79");
      ctx.translate(3 + thrust, 0);
      ctx.scale(0.8, 0.8);
      drawChainsaw(ctx, r.evolved ? 26 : 20, time, r.swing >= 0);
      ctx.restore();
      return;
    }
    // blade arm: rotates with the swing progress
    const base = r.angle || 0,
      sweep = r.swing >= 0 ? base - 0.9 + 1.8 * r.swing : base + 0.6 * facing,
      reach = r.evolved ? 22 : 18;
    ctx.save();
    ctx.translate(x + facing * 5, y - 1);
    ctx.rotate(sweep);
    R(0, -1, 5, 3, "#5c6f79");
    R(5, -2, reach, 4, "#cfe3ea");
    R(5, -2, reach, 1, "#ffffff");
    R(5 + reach, -1, 3, 2, "#ffffff");
    R(4, -4, 2, 8, trim);
    ctx.restore();
  } else {
    const trim = r.evolved ? "#f2c450" : "#ffcf6a",
      kick = Math.round((r.recoil || 0) * 4);
    R(x - 8, y - 7, 16, 12, "#3a3428");
    R(x - 7, y - 6, 14, 10, "#9a8f6c");
    R(x - 7, y - 6, 14, 2, "#cfc39a");
    R(x - 5, y - 3, 10, 3, "#1b1a14");
    R(x - 3, y - 2, 6, 1, trim);
    R(x - 9, y - 1, 2, 4, "#5c5440");
    R(x + 7, y - 1, 2, 4, "#5c5440");
    ctx.save();
    ctx.translate(x, y - 1);
    ctx.rotate(r.angle || 0);
    if (Math.cos(r.angle || 0) < 0) ctx.scale(1, -1);
    R(2 - kick, -2, 12, 4, "#4a4636");
    R(2 - kick, -2, 12, 1, "#8a8466");
    R(13 - kick, -1, 4, 2, "#22211a");
    if (r.level >= 3 || r.evolved) R(4 - kick, 2, 9, 2, "#4a4636");
    if (kick >= 2) {
      R(17 - kick, -3, 4, 6, "#ffe08a");
      R(20 - kick, -1, 4, 2, "#fff8dc");
    }
    ctx.restore();
  }
}

/**
 * v2.4 pixel chainsaw, drawn along +x from the grip at (0,0). `reach` extends the guide bar; `cutting`
 * adds engine shake, sparks and exhaust. Chain teeth scroll along the bar with time.
 */
export function drawChainsaw(ctx, reach, time, cutting = false) {
  const R = (a, b, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(a, b, w, h);
  };
  const shake = cutting ? (((time * 60) | 0) % 2) - 0.5 : 0,
    bar = Math.max(14, reach);
  ctx.save();
  ctx.translate(0, shake);
  // rear handle + engine housing
  R(-6, -5, 5, 10, "#2b2620");
  R(-5, -4, 3, 8, "#4a4236");
  R(-1, -6, 13, 12, "#1c1a16");
  R(0, -5, 11, 10, "#d8862e");
  R(0, -5, 11, 2, "#f2b45a");
  R(2, -1, 7, 3, "#2e2a24");
  R(3, 0, 1, 1, "#6b665c");
  R(5, 0, 1, 1, "#6b665c");
  R(7, 0, 1, 1, "#6b665c");
  // top handle (front grip)
  R(2, -9, 8, 2, "#2b2620");
  R(2, -9, 2, 4, "#2b2620");
  R(8, -9, 2, 4, "#2b2620");
  // guide bar
  R(11, -3, bar, 6, "#2a2f33");
  R(11, -2, bar - 1, 4, "#9aa7ad");
  R(11 + bar - 2, -2, 3, 4, "#9aa7ad");
  R(13, -1, bar - 6, 1, "#d7e2e6");
  // chain teeth scroll: top edge forward, bottom edge back
  const off = ((time * (cutting ? 60 : 18)) | 0) % 4;
  for (let k = off; k < bar; k += 4) {
    R(11 + k, -4, 2, 1, "#e9eef0");
    R(11 + bar - k, 3, 2, 1, "#c4cdd1");
  }
  R(11 + bar, -1, 2, 2, "#e9eef0");
  if (cutting) {
    // sparks off the tip and an exhaust puff from the engine
    const f = (time * 30) | 0;
    for (let i = 0; i < 4; i++) {
      const s = (f + i * 7) % 9;
      R(11 + bar + 1 + s, -4 + ((i * 5 + f) % 9), 2, 1, i % 2 ? "#ffd27a" : "#fff4c8");
    }
    const puff = f % 6;
    R(-4 - puff, -8 - puff, 3, 3, "#7d786c88");
  }
  ctx.restore();
}

/** v3.0 pixel pitchfork along +x from the grip. Evolved tines burn. */
export function drawPitchfork(ctx, reach, time, evolved = false) {
  const R = (a, b, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(a, b, w, h);
  };
  R(0, -1, reach, 2, "#775037");
  R(0, -1, reach, 1, "#9a6c4a");
  R(reach, -6, 2, 12, "#99aab0");
  for (const y of [-6, -1, 4]) {
    R(reach + 2, y, 8, 2, "#e1eee5");
    R(reach + 9, y, 1, 2, "#ffffff");
    if (evolved) {
      const f = ((time * 18) | 0) % 3;
      R(reach + 4 + f, y - 2, 2, 2, f ? "#ff8a3a" : "#ffd27a");
      R(reach + 7, y - 1 - f, 1, 1, "#fff2c0");
    }
  }
}
/** Small voxel-style buckler plate used by the Aegis Shield mount and its orbiting plates. */
export function drawBuckler(ctx, x, y, evolved = false, flash = 0) {
  const R = (a, b, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x + a), Math.round(y + b), w, h);
  };
  R(-4, -5, 8, 10, "#2c3a44");
  R(-3, -4, 6, 8, flash > 0 ? "#e6fbff" : "#6f8fa8");
  R(-3, -4, 6, 2, "#a9d3e8");
  R(-1, -2, 2, 4, evolved ? "#f2c450" : "#8de6ff");
  if (evolved) {
    R(-4, -5, 8, 1, "#f2c450");
    R(-4, 4, 8, 1, "#f2c450");
  }
}
const GUN_TINT = { rifle: "#617267", bow: "#8a6a3a", bolt: "#5a4a3a", shuriken: "#657a82", knife: "#5d485f", robotGun: "#4a4636" };
/**
 * Draw every weapon mounted on one companion, stacked around its mount point and aimed at `angle`.
 * Families: melee (blade/chainsaw/pitchfork), gun (barrel turret), magic (glowing emitter), shield (buckler).
 */
export function drawMounts(ctx, mounts, x, y, angle, time, firing = false) {
  mounts.forEach((w, i) => {
    const ox = x + (i % 2 ? -3 : 3) * Math.min(1, i),
      oy = y - i * 4;
    const flip = Math.cos(angle) < 0;
    if (w.id === "shield") {
      drawBuckler(ctx, ox, oy - 2, w.evolved, firing ? 0.1 : 0);
      return;
    }
    ctx.save();
    ctx.translate(Math.round(ox), Math.round(oy));
    ctx.rotate(angle);
    if (flip) ctx.scale(1, -1);
    if (w.id === "chainsaw") {
      ctx.scale(0.62, 0.62);
      drawChainsaw(ctx, 16, time, firing);
      if (w.evolved) {
        ctx.translate(0, 9);
        drawChainsaw(ctx, 16, time + 0.1, firing);
      }
    } else if (w.id === "pitchfork") {
      ctx.scale(0.7, 0.7);
      drawPitchfork(ctx, 12 + (firing ? 6 : 0), time, w.evolved);
    } else if (["daggers", "sword", "robotSword"].includes(w.id)) {
      const R = (a, b, ww, hh, c) => {
        ctx.fillStyle = c;
        ctx.fillRect(a, b, ww, hh);
      };
      R(0, -1, 3, 3, "#5c6f79");
      R(3, -1, 11 + (firing ? 3 : 0), 2, w.id === "sword" ? "#fff0b0" : "#cfe3ea");
      R(3, -1, 11, 1, "#ffffff");
      if (w.evolved) R(3, 1, 9, 1, "#f2c450");
    } else if (GUN_TINT[w.id]) {
      const kick = firing ? 2 : 0,
        R = (a, b, ww, hh, c) => {
          ctx.fillStyle = c;
          ctx.fillRect(a, b, ww, hh);
        };
      R(-2 - kick, -2, 6, 4, "#2a2e33");
      R(2 - kick, -1, 9, 2, GUN_TINT[w.id]);
      R(2 - kick, -1, 9, 1, "#a1ab95");
      if (w.evolved) R(2 - kick, 1, 8, 1, "#f2c450");
      if (firing && ((time * 30) | 0) % 2) {
        R(11 - kick, -2, 3, 4, "#ffe08a");
        R(13 - kick, -1, 2, 2, "#fff8dc");
      }
    } else {
      // magic emitters: a glowing core tinted by the weapon, pulsing while it fires
      const col = { fireball: "#ff8a3a", holy: "#edce77", thunder: "#a9d9ff", tornado: "#97bca8", necro: "#c6a2eb", wunder: "#9effe6", robot: "#93e3de" }[w.id] || "#cfd8c0",
        pulse = firing ? 2 : Math.sin(time * 6 + i) > 0 ? 1 : 0;
      ctx.fillStyle = "#2c3a44";
      ctx.fillRect(-3, -3, 6, 6);
      ctx.fillStyle = col;
      ctx.fillRect(-2 - pulse / 2, -2 - pulse / 2, 4 + pulse, 4 + pulse);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-1, -1, 1, 1);
      if (w.evolved) {
        ctx.fillStyle = "#f2c450";
        ctx.fillRect(-3, -4, 6, 1);
      }
    }
    ctx.restore();
  });
}
