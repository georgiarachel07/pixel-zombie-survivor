import { ease } from "./Anim.js?v=3.3.0";
import { ARM_COLORS, LEG_COLORS } from "./Anim.js?v=3.3.0";
import { rigBob, drawBackArm } from "./WeaponVisuals.js?v=3.3.0";
import { drawZombieModel, drawRising, drawCorpse } from "./ZombieModels.js?v=3.3.0";
const cache = new Map();
/**
 * Class sprite (40×48, feet at 20,38+). part: "full" (legacy 2-frame), "body" (torso + head + gear, no
 * arms or legs — the v3.3 rig animates those), or "legs".
 */
export function heroSprite(hero, frame = 0, part = "full") {
  const key = "class-" + hero.id + "-" + frame + "-" + part;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement("canvas");
  c.width = 40;
  c.height = 48;
  const ctx = c.getContext("2d");
  const body = part !== "legs",
    limbs = part === "full";
  // R: torso/head/gear · A: arms (rig draws them) · L: legs (rig draws them)
  const R = (x, y, w, h, color) => {
    if (!body) return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const A = (x, y, w, h, color) => {
    if (!limbs) return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const L = (x, y, w, h, color) => {
    if (part === "body") return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const id = hero.id,
    step = frame % 2;
  const skin = "#d5b18b",
    dark = "#18232a";
  L(12, 34, 6, 8 + step, dark);
  L(23, 34, 6, 9 - step, dark);
  L(10, 39 + step, 9, 4, "#343c3b");
  L(23, 40 - step, 9, 4, "#343c3b");
  R(11, 20, 19, 16, hero.color);
  A(7, 22 + step, 5, 13, skin);
  A(30, 22 - step, 5, 13, skin);
  R(13, 8, 15, 14, skin);
  R(14, 14, 3, 2, dark);
  R(24, 14, 2, 2, dark);
  if (id === "soldier") {
    R(11, 6, 19, 7, "#62794f");
    R(8, 12, 25, 3, "#849668");
    R(11, 23, 19, 9, "#485e40");
    R(13, 24, 5, 5, "#9ba276");
    R(22, 24, 5, 5, "#9ba276");
    R(19, 20, 3, 16, "#bcaa78");
    A(8, 30, 5, 5, "#445342");
    A(29, 30, 5, 5, "#445342");
  }
  if (id === "warrior") {
    R(9, 20, 23, 16, "#778995");
    R(5, 18, 11, 8, "#a2b0b9");
    R(26, 18, 10, 8, "#a2b0b9");
    R(12, 23, 18, 5, "#bbc7cb");
    R(18, 25, 5, 11, "#526573");
    R(10, 32, 21, 3, "#b5bec1");
    R(11, 4, 19, 9, "#84939c");
    R(14, 8, 13, 6, "#354854");
    R(19, 5, 4, 16, "#b8c0bd");
    L(14, 41, 4, 3, "#aab5b7");
    L(25, 41, 4, 3, "#aab5b7");
  }
  if (id === "archer") {
    R(10, 5, 20, 14, "#365e38");
    R(13, 10, 14, 12, skin);
    R(11, 4, 18, 5, "#577c48");
    R(10, 7, 4, 18, "#406640");
    R(28, 7, 4, 18, "#406640");
    R(11, 21, 20, 15, "#567b43");
    R(13, 23, 15, 8, "#785f43");
    R(17, 20, 3, 16, "#c2a66b");
    R(8, 20, 4, 18, "#755237");
    R(6, 14, 2, 15, "#d1c495");
    R(9, 11, 2, 17, "#e1d7b4");
  }
  if (id === "rogue") {
    R(8, 17, 26, 20, "#343047");
    R(5, 30, 30, 9, "#282738");
    R(10, 3, 21, 20, "#353043");
    R(14, 10, 13, 8, "#151b2b");
    R(15, 13, 4, 2, "#cdb8e3");
    R(23, 13, 3, 2, "#cdb8e3");
    R(13, 18, 16, 6, "#5b4966");
    R(11, 24, 20, 3, "#897392");
    R(17, 27, 5, 10, "#594762");
    A(8, 23, 4, 12, "#373347");
    A(30, 23, 4, 12, "#373347");
  }
  if (id === "mage") {
    ctx.fillStyle = "#5268a0";
    ctx.beginPath();
    ctx.moveTo(12, 19);
    ctx.lineTo(5, 40);
    ctx.lineTo(35, 40);
    ctx.lineTo(28, 19);
    ctx.fill();
    R(16, 22, 4, 16, "#b5a0d5");
    R(8, 37, 26, 3, "#baafdc");
    A(8, 19, 5, 13, "#6e78ae");
    A(28, 19, 6, 13, "#6e78ae");
    ctx.fillStyle = "#657bb2";
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(9, 13);
    ctx.lineTo(31, 13);
    ctx.fill();
    R(6, 12, 29, 4, "#8096c5");
    R(20, 6, 3, 3, "#ead499");
    R(17, 20, 7, 3, "#e8dfca");
  }
  if (id === "paladin") {
    R(9, 20, 23, 16, "#c19b42");
    R(5, 18, 11, 8, "#ead180");
    R(27, 18, 10, 8, "#ead180");
    R(11, 23, 18, 5, "#ffe5a1");
    R(18, 22, 4, 13, "#f5e5b0");
    R(14, 28, 13, 3, "#f5e5b0");
    R(11, 5, 19, 10, "#d4b45f");
    R(14, 10, 13, 3, "#5f5a42");
    R(19, 3, 4, 17, "#ffe3a0");
    R(10, 35, 21, 3, "#f6dd94");
    R(30, 24, 8, 17, "#8e773c");
    R(31, 25, 6, 2, "#ffe3a0");
    R(33, 27, 2, 11, "#ffe3a0");
  }
  if (id === "ninja") {
    R(11, 20, 20, 16, "#1b2532");
    R(9, 6, 22, 16, "#202a3a");
    R(13, 12, 15, 4, "#9bafbf");
    R(15, 13, 3, 1, "#d4ecdf");
    R(24, 13, 3, 1, "#d4ecdf");
    R(12, 17, 18, 7, "#141d2c");
    R(11, 24, 20, 3, "#697b89");
    R(19, 23, 3, 14, "#44596d");
    R(30, 10, 8, 3, "#677b8c");
    R(34, 13, 4, 3, "#526b7f");
    A(8, 24, 4, 11, "#223344");
    A(30, 24, 4, 11, "#223344");
  }
  if (id === "farmer") {
    R(11, 20, 20, 16, "#9d7b51");
    R(13, 25, 17, 12, "#4e7fa1");
    R(13, 20, 3, 12, "#6d9cba");
    R(26, 20, 3, 12, "#6d9cba");
    R(16, 29, 2, 2, "#efd995");
    R(24, 29, 2, 2, "#efd995");
    R(9, 5, 23, 8, "#c9aa5f");
    R(4, 12, 33, 4, "#e3c67f");
    R(10, 10, 22, 3, "#9a793e");
    L(12, 36, 6, 7, "#4e7293");
    L(24, 36, 6, 7, "#4e7293");
  }
  if (id === "arbalist") {
    R(9, 20, 23, 16, "#66664e");
    R(8, 18, 9, 7, "#8b9c93");
    R(26, 18, 9, 7, "#8b9c93");
    R(13, 22, 16, 7, "#8d7857");
    R(17, 20, 4, 17, "#b2afa0");
    R(10, 7, 20, 6, "#627673");
    R(12, 5, 16, 4, "#91a5a0");
    R(12, 33, 19, 3, "#b0b9ae");
    R(28, 27, 4, 10, "#4c5f60");
  }
  cache.set(key, c);
  return c;
}
/**
 * v3.3 rigged survivor. Legs walk on a smooth gait, the torso bobs/breathes and leans into movement, arms
 * swing — or, with opts.holding, reach to the class weapon (back arm here, front arm in drawHeldWeapon).
 * opts: { entity, holding, hurt, dash, downed }
 */
export function drawHero(ctx, hero, x, y, time, moving = true, scale = 1, angle = 0, flash = false, opts = {}) {
  const e = opts.entity || { hero, moving, aimAngle: angle },
    seed = e.animSeed || 0,
    dir = Math.cos(angle) < 0 ? -1 : 1,
    phase = time * 9 + seed,
    bob = rigBob({ moving, animSeed: seed }, time) * (opts.injured ? 0.6 : 1),
    lean = (moving ? 0.07 : 0) + (opts.injured ? 0.1 : 0),
    hurt = opts.hurt ? Math.min(1, opts.hurt) : 0,
    [legC, bootC] = LEG_COLORS[hero.id] || ["#18232a", "#343c3b"],
    [sleeve, hand] = ARM_COLORS[hero.id] || ARM_COLORS.soldier;
  // dash after-images
  if (opts.dash) {
    ctx.save();
    for (let i = 3; i >= 1; i--) {
      ctx.globalAlpha = 0.12 * i;
      ctx.translate(-opts.dash[0] * 5, -opts.dash[1] * 5);
      ctx.drawImage(heroSprite(hero, 0, "full"), Math.round(x) - 20, Math.round(y) - 38);
    }
    ctx.restore();
  }
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.fillStyle = "#06101a88";
  ctx.beginPath();
  ctx.ellipse(0, 5, 12 - bob, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  if (flash) ctx.filter = "brightness(2)";
  ctx.scale(dir * scale * (1 + hurt * 0.08), scale * (1 - hurt * 0.07));
  // legs: alternate stride with lift on the forward swing
  for (const [lx, off] of [[-8, 0], [3, Math.PI]]) {
    const sw = moving ? Math.sin(phase + off) : 0,
      lift = moving ? Math.max(0, Math.cos(phase + off)) * 2 : 0;
    const fx = Math.round(lx + sw * 2.6);
    ctx.fillStyle = legC;
    ctx.fillRect(fx, -4 - Math.round(lift), 6, 6);
    ctx.fillStyle = bootC;
    ctx.fillRect(fx - 2 + (sw > 0 ? 1 : 0), 1 - Math.round(lift), 9, 4);
  }
  ctx.save();
  ctx.translate(0, -Math.round(bob));
  ctx.rotate(lean);
  if (!(opts.holding && opts.entity)) {
    // free arms swing opposite the legs (or hang and sway when idle)
    for (const [sx, off, back] of [[-10, Math.PI, true], [11, 0, false]]) {
      let sw = moving ? Math.sin(phase + off) * 0.55 : Math.sin(time * 2.4 + seed + off) * 0.08;
      // waving for help: the front arm goes up and sways overhead
      if (opts.wave && !back) sw = Math.PI - 0.35 + Math.sin(time * 9 + seed) * 0.45;
      ctx.save();
      ctx.translate(sx, -16);
      ctx.rotate(sw);
      ctx.fillStyle = sleeve;
      ctx.fillRect(-2, 0, 5, 9);
      ctx.fillStyle = hand;
      ctx.fillRect(-2, 9, 5, 4);
      ctx.restore();
      if (back) {
        ctx.drawImage(heroSprite(hero, 0, "body"), -20, -38);
        if (opts.hair) {
          ctx.fillStyle = opts.hair;
          ctx.fillRect(-7, -31, 15, 4);
          ctx.fillRect(-7, -27, 2, 5);
        }
      }
    }
  } else {
    ctx.restore();
    ctx.restore();
    // back arm (behind the torso) reaches to the rear grip, drawn in world space by WeaponVisuals
    drawBackArm(ctx, e, x, y, time);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (flash) ctx.filter = "brightness(2)";
    ctx.scale(dir * scale * (1 + hurt * 0.08), scale * (1 - hurt * 0.07));
    ctx.save();
    ctx.translate(0, -Math.round(bob));
    ctx.rotate(lean);
    ctx.drawImage(heroSprite(hero, 0, "body"), -20, -38);
  }
  ctx.restore();
  ctx.restore();
}
export function sprite(kind, color = "#8ba774", variant = 0) {
  let key = kind + color + variant;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 40;
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  const rect = (a, b, w, h, col) => {
    x.fillStyle = col;
    x.fillRect(a, b, w, h);
  };
  let boss = kind === "boss";
  if (boss) {
    rect(5, 12, 23, 19, "#172019");
    rect(7, 10, 19, 18, color);
    rect(2, 16, 6, 16, color);
    rect(26, 16, 5, 16, color);
    rect(8, 30, 6, 7, "#292c26");
    rect(21, 30, 6, 7, "#292c26");
    rect(9, 2, 15, 13, color);
    rect(11, 6, 4, 3, "#ffdf89");
    rect(19, 6, 4, 3, "#ffdf89");
    rect(13, 13, 8, 3, "#392b22");
    rect(11, 18, 12, 3, "#ffffff33");
  } else {
    let zombie = kind === "zombie",
      step = variant % 2;
    rect(9, 27, 5, 8 + (step ? 2 : 0), "#19241f");
    rect(18, 27, 5, 8 + (step ? 0 : 2), "#19241f");
    rect(8, 15, 16, 14, color);
    rect(5, 17 + step, 4, 11, zombie ? "#78906b" : "#d0ac83");
    rect(24, 17 - step, 4, 11, zombie ? "#78906b" : "#d0ac83");
    rect(10, 5, 12, 12, zombie ? "#8eac79" : "#cfb08a");
    rect(10, 4, 12, 4, zombie ? "#3d5040" : color);
    if (!zombie) {
      rect(8, 7, 16, 3, color);
      rect(18, 20, 13, 4, "#64766a");
      rect(27, 19, 4, 3, "#26302c");
      rect(10, 21, 12, 3, "#4e5c3e");
      rect(14, 15, 4, 5, "#e4d4b0");
    }
    rect(11, 10, 3, 2, zombie ? "#ffd778" : "#28352a");
    rect(19, 10, 2, 2, zombie ? "#ffd778" : "#28352a");
    if (zombie) {
      rect(17, 16, 4, 7, "#6f4b44");
      rect(11, 14, 7, 2, "#354936");
    }
    rect(9, 29, 5, 2, "#536348");
    rect(18, 29, 5, 2, "#536348");
  }
  cache.set(key, c);
  return c;
}
export function drawSprite(
  ctx,
  kind,
  color,
  x,
  y,
  time,
  moving = true,
  scale = 1,
  flip = 1,
  flash = false,
) {
  let s = sprite(kind, color, moving ? ((time * 8) | 0) % 2 : 0);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(flip * scale, scale);
  ctx.fillStyle = "#08110b88";
  ctx.beginPath();
  ctx.ellipse(0, 5, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  if (flash) ctx.filter = "brightness(2.5)";
  ctx.drawImage(s, -16, -30);
  ctx.restore();
}

// Per-type silhouettes make enemy reads possible at a glance without allocating
// a canvas or sprite object in the combat loop.
export function drawEnemySprite(ctx, e, x, y, time, flip = 1) {
  if (e.boss || e.half) return drawBossSprite(ctx, e, x, y, time, flip);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(flip, 1);
  // hit reaction: squash + flash
  if (e.hit > 0) {
    const k = Math.min(1, e.hit / 0.1);
    ctx.scale(1 + 0.12 * k, 1 - 0.1 * k);
    ctx.filter = "brightness(2.4)";
  }
  if (e.rage > 0) ctx.filter = "saturate(1.8) brightness(1.15)";
  const draw = () => drawZombieModel(ctx, e, time, flip);
  if (e.rise > 0) drawRising(ctx, e, time, flip, draw);
  else draw();
  ctx.restore();
}
/** A falling, fading body left where a zombie died. */
export function drawCorpseSprite(ctx, c, x, y, time) {
  if (c.boss) return drawCorpse(ctx, c, x, y, time, () => drawBossSprite(ctx, { ...c.snap, hit: 0, pose: "recover", poseT: 1, move: null }, 0, 0, time, 1, true));
  drawCorpse(ctx, c, x, y, time, () => drawZombieModel(ctx, { type: c.type, color: c.color, id: c.id, walk: 0 }, time, 1));
}

/**
 * v2.4 boss remodels. Detailed pixel-zombie designs drawn at an integer 2× pixel scale (crisp), feet at
 * (0,0). Pose comes from the boss move state: e.pose = "walk" | "windup" | "attack" | "recover", with
 * e.poseT in 0..1. Phase two shifts palettes and adds glow.
 */
export function drawBossSprite(ctx, e, x, y, time, flip = 1, still = false) {
  const S = e.half ? 1.5 : 2,
    pose = e.pose || "walk",
    raw = Math.max(0, Math.min(1, e.poseT || 0)),
    // v3.3: eased pose progress — wind-ups gather slowly, strikes snap out, recoveries settle
    k = pose === "windup" ? ease.inOut(raw) : pose === "attack" ? ease.out(raw) : pose === "recover" ? ease.inOut(raw) : raw,
    step = pose === "walk" ? ((time * 6 + e.id) | 0) % 2 : 0,
    bob = pose === "walk" ? step : 0,
    p2 = !!e.phase2;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.fillStyle = "#08110b99";
  ctx.beginPath();
  ctx.ellipse(0, 4, 14 * S * 0.75, 4 * S * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (pose === "blink") ctx.globalAlpha = 0.25 + 0.75 * Math.abs(Math.cos(k * Math.PI));
  ctx.scale(flip * S, S);
  if (!still) {
    // v3.3 body language: breathing, heavy gait bob, wind-up stretch, impact squash, phase-two surge
    const breathe = Math.sin(time * 2.2 + (e.id || 0)) * 0.025,
      gait = pose === "walk" ? Math.abs(Math.sin((e.walk ?? time * 5) * 1)) * 0.035 : 0;
    let sx = 1 - breathe * 0.5,
      sy = 1 + breathe - gait;
    if (pose === "windup") {
      sx -= 0.06 * k;
      sy += 0.08 * k;
    } else if (pose === "attack") {
      const hit = 1 - k;
      sx += 0.12 * hit;
      sy -= 0.1 * hit;
    }
    if (e.transformT > 0) {
      const tk = e.transformT / 1.2,
        pulse = Math.sin(tk * Math.PI * 6) * 0.08 * tk;
      sx += pulse;
      sy += pulse;
    }
    ctx.scale(sx, sy);
  }
  if (e.hit > 0) ctx.filter = "brightness(2.2)";
  const R = (a, b, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(a, b, w, h);
  };
  const skin = p2 ? "#9fae7a" : "#8aa070",
    skinD = p2 ? "#6f7e52" : "#5f7450",
    eye = p2 ? "#ffef9a" : "#ffd778",
    gore = "#7a2a24";
  // shared rotten legs
  const legs = (pants, boot, wide = 0) => {
    R(-6 - wide, -9 + step, 4, 9 - step, pants);
    R(2 + wide, -9 + (1 - step), 4, 9 - (1 - step), pants);
    R(-7 - wide, -1, 6, 2, boot);
    R(1 + wide, -1, 6, 2, boot);
    R(-5 - wide, -6 + step, 1, 2, skinD);
  };
  const t = e.type;
  if (t === "panzer") {
    // Armored flame-trooper corpse: plated suit, visor helmet, fuel tank, claw + flamethrower arms.
    const lean = pose === "windup" ? -1 : pose === "attack" ? 2 : 0,
      tankGlow = pose === "windup" ? 0.4 + 0.6 * k : pose === "attack" ? 1 : 0.15;
    legs("#3e4741", "#1e2421", 1);
    ctx.translate(lean, -bob);
    R(-12, -24, 6, 12, "#4a3a2a"); // fuel tank (back)
    R(-11, -23, 4, 10, `rgba(255,${120 + 80 * tankGlow | 0},60,${0.35 + 0.65 * tankGlow})`);
    // jet-pack thrusters sputter under the tank (roar during a lunge)
    const jet = pose === "attack" ? 6 : pose === "walk" ? 2 + (((time * 18) | 0) % 3) : 1;
    R(-11, -12, 4, jet, "#ff8a3a");
    R(-10, -12, 2, Math.max(1, jet - 2), "#ffe08a");
    R(-8, -22, 16, 14, "#5b665e");
    R(-8, -22, 16, 2, "#8a978b");
    R(-6, -18, 12, 1, "#3c443e");
    R(-6, -14, 12, 1, "#3c443e");
    R(-1, -21, 2, 12, "#3c443e");
    R(-10, -23, 5, 5, "#6c776e"); // pauldrons
    R(5, -23, 5, 5, "#6c776e");
    R(-6, -32, 12, 10, "#55605a"); // helmet
    R(-7, -30, 14, 3, "#6c776e");
    R(-5, -27, 10, 2, "#1a1e1c");
    R(-4, -27, 3, 1, p2 ? "#ffd06a" : "#ff8a3a"); // visor slit glow
    R(1, -27, 3, 1, p2 ? "#ffd06a" : "#ff8a3a");
    R(-2, -34, 4, 2, "#3c443e");
    R(-3, -24, 6, 2, skinD); // exposed jaw
    R(-2, -23, 1, 1, "#e8e1c9");
    R(1, -23, 1, 1, "#e8e1c9");
    // claw arm (back) reaches during lunge
    const reach = pose === "attack" ? 8 * k : 0;
    R(-12, -19, 4, 9, "#4b554e");
    R(-14 - reach, -11, 4, 3, "#b9c2bd");
    R(-15 - reach, -9, 2, 3, "#e3e8e5");
    R(-12 - reach, -9, 2, 3, "#e3e8e5");
    // flamethrower arm (front)
    const aim = pose === "windup" ? -2 : 0;
    R(7, -19, 5, 8, "#4b554e");
    R(10, -14 + aim, 10, 4, "#2e3430");
    R(10, -14 + aim, 10, 1, "#6c776e");
    R(19, -15 + aim, 3, 6, "#1a1e1c");
    if (pose === "windup" && ((time * 20) | 0) % 2) R(22, -13 + aim, 2, 2, "#ffb05e");
  } else if (t === "margwa") {
    // Hulking three-headed flesh brute. Mouths glow during its vulnerable window (existing mechanic).
    const open = (e.phase >= 2 && e.phase <= 4) || pose === "windup",
      raise = pose === "windup" ? -6 * k : pose === "attack" ? 4 : 0;
    legs("#4a3a40", "#2a2025", 2);
    ctx.translate(0, -bob);
    R(-11, -24, 22, 16, p2 ? "#b88a9c" : "#a07a88");
    R(-11, -24, 22, 3, p2 ? "#d4a6b6" : "#bf98a6");
    R(-7, -16, 14, 6, "#7b5a66");
    R(-3, -13, 2, 3, gore);
    R(4, -19, 3, 2, gore);
    // fused arms: raised overhead in the wind-up, slammed down on attack
    R(-16, -22 + raise, 5, 13, "#8f6a78");
    R(11, -22 + raise, 5, 13, "#8f6a78");
    R(-17, -10 + raise, 7, 4, "#6b4a56");
    R(10, -10 + raise, 7, 4, "#6b4a56");
    const heads = e.heads ?? 3;
    const head = (hx0, hy0, alive) => {
      // each head sways on its own rhythm
      const hx = hx0 + Math.round(Math.sin(time * 2.6 + hx0) * 1),
        hy = hy0 + Math.round(Math.cos(time * 2.1 + hx0 * 0.7) * 1);
      if (!alive) {
        R(hx - 2, hy + 4, 4, 3, gore);
        return;
      }
      R(hx - 4, hy - 7, 8, 8, p2 ? "#c79aab" : "#ad8494");
      R(hx - 4, hy - 7, 8, 2, "#d9b2c0");
      R(hx - 3, hy - 4, 2, 1, eye);
      R(hx + 1, hy - 4, 2, 1, eye);
      R(hx - 3, hy - 1, 6, 2, open ? "#ffdc8a" : "#3b2430");
      if (open) R(hx - 2, hy - 1, 4, 1, "#fff2c0");
    };
    head(-8, -24, heads >= 2);
    head(0, -30, heads >= 1);
    head(8, -24, heads >= 3);
  } else if (t === "thief") {
    // Lanky long-coated phantom with a brimmed hat and glowing eyes; blinks via alpha.
    const crouch = pose === "windup" ? 3 * k : 0;
    legs("#2d283d", "#17141f");
    ctx.translate(pose === "attack" ? 3 : 0, crouch - bob);
    R(-7, -26, 14, 18, "#4a385d");
    R(-8, -12, 16, 5, "#3b2c4c"); // coat tails
    R(-7, -26, 14, 2, "#6a5486");
    R(-1, -25, 2, 14, "#2d2240");
    R(2, -20, 3, 3, "#d9c6ff"); // stolen-gear glint
    R(-11, -24, 4, 15, "#3b2c4c"); // long arms
    R(7, -24, 4, 15, "#3b2c4c");
    R(-12, -10, 3, 4, skin);
    R(9, -10, 3, 4, skin);
    if (pose === "attack") R(11, -8, 6, 1, "#e9e3ff");
    R(-5, -34, 10, 9, skin);
    R(-5, -30, 10, 1, skinD);
    R(-4, -31, 3, 2, p2 ? "#ffb8ff" : "#d9c6ff");
    R(1, -31, 3, 2, p2 ? "#ffb8ff" : "#d9c6ff");
    R(-3, -27, 6, 1, "#2a1a30");
    R(-8, -36, 16, 2, "#211a2c"); // hat brim + crown
    R(-5, -42, 10, 6, "#211a2c");
    R(-5, -38, 10, 1, "#6a5486");
  } else if (t === "megaton" || e.half) {
    // Bloated irradiated zombie with a glowing reactor chest. Halves are the split torso pieces.
    const pulse = pose === "windup" ? 0.5 + 0.5 * Math.sin(time * 30) : 0.3 + 0.2 * Math.sin(time * 4),
      swell = pose === "windup" ? Math.round(2 * k) : 0,
      core = p2 ? "#f2ff8a" : "#c6ef6a";
    legs("#4f5a34", "#2a3020", 2);
    ctx.translate(0, -bob);
    R(-12 - swell, -25 - swell, 24 + swell * 2, 18 + swell, "#7f9a4a");
    R(-12 - swell, -25 - swell, 24 + swell * 2, 3, "#a2bd62");
    R(-9, -18, 18, 3, "#5d7236"); // hazmat strap remnants
    R(-5, -22, 10, 8, "#2b3320");
    R(-4, -21, 8, 6, core);
    ctx.globalAlpha *= pulse;
    R(-7, -24, 14, 12, core);
    ctx.globalAlpha = pose === "blink" ? ctx.globalAlpha : 1;
    if (e.type !== "blaster") {
      R(-16, -22, 5, 12, "#6f8a40");
      R(-17, -11, 6, 3, "#4f6530");
    }
    if (e.type !== "bomber") {
      R(11, -22, 5, 12, "#6f8a40");
      R(11, -11, 6, 3, "#4f6530");
    }
    if (!e.half || e.type === "bomber") {
      R(-6, -33, 12, 9, skin);
      R(-6, -33, 12, 2, "#a8bd8a");
      R(-4, -30, 3, 2, core);
      R(1, -30, 3, 2, core);
      R(-3, -26, 6, 2, "#2b3320");
      R(-2, -26, 1, 1, "#e8e1c9");
      R(1, -26, 1, 1, "#e8e1c9");
    }
    if (e.type === "blaster") {
      R(-5, -27, 10, 2, gore);
      R(-1, -29, 2, 3, "#e8e1c9");
    }
    for (let i = 0; i < 3; i++) R(-9 + i * 7, -27 - swell - ((time * 8 + i * 3) % 6), 1, 2, "#d8ff8a88");
  } else {
    // George: towering zombie director in a long coat, hoisting a stage spotlight on its pole.
    const lift = pose === "windup" ? k : pose === "attack" ? 1 - k : 0,
      enraged = e.enrage > 0;
    legs("#33404a", "#1b2228", 1);
    ctx.translate(0, -bob);
    R(-9, -28, 18, 22, enraged ? "#6a8aa3" : "#597c93");
    R(-10, -12, 20, 6, "#4a6678");
    R(-9, -28, 18, 2, "#7fa3bb");
    R(-1, -27, 2, 15, "#3b5060");
    R(-5, -24, 3, 2, gore);
    R(-7, -38, 14, 11, skin);
    R(-7, -38, 14, 3, "#6b5a4a"); // wild hair
    R(-8, -36, 2, 5, "#6b5a4a");
    R(6, -36, 2, 5, "#6b5a4a");
    R(-5, -33, 3, 2, enraged ? "#ff8a5a" : eye);
    R(2, -33, 3, 2, enraged ? "#ff8a5a" : eye);
    R(-3, -30, 6, 2, "#2b1a18");
    R(-2, -30, 1, 1, "#e8e1c9");
    R(1, -30, 1, 1, "#e8e1c9");
    // spotlight on a pole: rises overhead in the wind-up, crashes down in the slam
    const ang = -0.3 - lift * 1.6;
    ctx.save();
    ctx.translate(8, -22);
    ctx.rotate(ang);
    R(0, -1, 26, 2, "#4a4f55");
    R(24, -5, 8, 10, "#2a2e33");
    R(31, -4, 2, 8, p2 || enraged ? "#fff2b0" : "#e8e3c0");
    if (lift > 0.3) R(33, -3, 3, 6, "#fff8d8aa");
    ctx.restore();
    R(6, -26, 5, 9, "#4a6678");
    R(-12, -26, 4, 12, "#4a6678");
    R(-13, -15, 4, 3, skin);
  }
  ctx.restore();
}
