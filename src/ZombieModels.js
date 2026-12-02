// v3.3 zombie models: smooth procedural animation for every regular infected.
// Shambling gait (legs + hips sway), arms that reach and claw, head lolls, hit squash, rise-from-the-ground
// spawns and collapse-and-fade deaths. Drawn with integer-pixel rects for crisp pixel art.
const MODELS = {
  normal: { skin: "#8eac79", shirt: null, pants: "#2a3a30", hair: "#3d5040" },
  office: { skin: "#a3b88f", shirt: "#c9cdbf", pants: "#33363d", hair: "#4a3b2f", acc: "tie" },
  soldierz: { skin: "#86a173", shirt: "#5f6e48", pants: "#4a5538", hair: null, acc: "helmet" },
  worker: { skin: "#94ad7e", shirt: "#5b6f8a", pants: "#3a3f4a", hair: null, acc: "hardhat" },
  hazmat: { skin: "#c9c24a", shirt: "#c9c24a", pants: "#b0a93e", hair: null, acc: "hazmat" },
  bloater: { skin: "#9fb06a", shirt: "#6f7d48", pants: "#3a4430", hair: "#556040", wide: 1, acc: "pustules" },
  screamer: { skin: "#b3bfa4", shirt: "#6e5a7a", pants: "#2d2a36", hair: "#1e1b24", thin: 1, acc: "scream" },
  skeleton: { skin: "#d9d4c0", shirt: null, pants: null, hair: null, acc: "bones", thin: 1 },
  scorched: { skin: "#2b2420", shirt: "#3b2d24", pants: "#221a16", hair: null, acc: "embers" },
  frozen: { skin: "#9fc9d8", shirt: "#6c8fa3", pants: "#465f70", hair: "#dff4ff", acc: "frost" },
  armored: { skin: "#8a9c7c", shirt: "#7d8a8f", pants: "#4b5559", hair: null, wide: 1, acc: "plates" },
  sprinter: { skin: "#b07a68", shirt: "#8a3f38", pants: "#2e2a2a", hair: "#3a1f1c", thin: 1, lean: 0.24 },
  toxic: { skin: "#7fd65a", shirt: "#3f6b2e", pants: "#2c4024", hair: null, acc: "drip" },
  runner: { skin: "#a9927a", shirt: "#b87262", pants: "#2e3330", hair: "#40302a", lean: 0.18, acc: "bandana" },
  tank: { skin: "#7f9483", shirt: "#53656a", pants: "#33403f", hair: null, wide: 2, acc: "tank" },
  thrower: { skin: "#93a77f", shirt: "#a69a6e", pants: "#3e3a2f", hair: "#4b3d2c", acc: "rock" },
  exploder: { skin: "#a7b37a", shirt: "#c89055", pants: "#3c3a2c", hair: null, wide: 1, acc: "bomb" },
};
export const ZOMBIE_MODELS = Object.keys(MODELS);

/** Draw a regular zombie with its feet at (0,0) in the current transform. */
export function drawZombieModel(ctx, e, time, flip) {
  const m = MODELS[e.type] || MODELS.normal,
    R = (x, y, w, h, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    },
    ph = e.walk ?? time * 6 + e.id,
    s1 = Math.sin(ph),
    s2 = Math.sin(ph + Math.PI),
    sway = Math.sin(ph * 0.5) * 1.2,
    bob = Math.abs(Math.cos(ph)) * 1.4,
    claw = Math.sin(time * 7 + e.id) * 2,
    shirt = m.shirt || e.color,
    w = m.wide ? 8 + m.wide * 2 : m.thin ? 6 : 8;
  ctx.fillStyle = "#08110b88";
  ctx.beginPath();
  ctx.ellipse(0, 5, w + 3, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  if (e.type === "crawler") {
    // dragging crawl: body low, arms pull forward in turn
    R(-15, -4 + Math.round(s1), 29, 9, e.color);
    R(-10, -13 + Math.round(s1 * 0.5), 12, 11, "#91a885");
    R(3 + Math.round(s1 * 3), -6, 13, 4, "#4d654d");
    R(3 + Math.round(s2 * 3), -2, 13, 3, "#3f5640");
    R(-13, 4, 8, 3, "#27362d");
    R(6, 4, 9, 3, "#27362d");
    R(-7, -10 + Math.round(s1 * 0.5), 3, 2, "#ffd778");
    return;
  }
  ctx.save();
  if (m.lean) ctx.rotate(m.lean);
  // legs (shuffle: small stride, uneven lift = limp)
  const pants = m.pants || m.skin;
  R(-w + 2 + Math.round(s1 * 2), -1 - Math.max(0, Math.round(Math.cos(ph) * 2)), 4, 9, pants);
  R(w - 6 + Math.round(s2 * 2), -1 - Math.max(0, Math.round(-Math.cos(ph) * 1.5)), 4, 9, pants);
  if (e.type === "skeleton") {
    R(-w + 3 + Math.round(s1 * 2), -1, 2, 9, m.skin);
    R(w - 5 + Math.round(s2 * 2), -1, 2, 9, m.skin);
  }
  ctx.translate(Math.round(sway), -Math.round(bob));
  // torso
  if (e.type === "skeleton") {
    R(-1, -13, 3, 13, m.skin);
    for (let i = 0; i < 4; i++) R(-5, -12 + i * 3, 11, 1, m.skin);
    R(-4, -1, 9, 2, m.skin);
  } else {
    R(-w, -13, w * 2, 14, shirt);
    if (m.acc === "pustules") {
      R(-w - 2, -10, w * 2 + 4, 9, m.skin);
      R(-5, -8, 3, 3, "#d6e07a");
      R(4, -5, 2, 2, "#d6e07a");
    }
  }
  // back arm reaches forward, front arm claws
  const armC = e.type === "skeleton" ? m.skin : m.skin;
  R(-w - 2, -11 + Math.round(s2), 4, 4, shirt === m.skin ? m.skin : shirt);
  R(-w + 1, -10 + Math.round(s2 * 1.5), 12 + Math.round(claw), 3, armC);
  R(w - 2, -12 + Math.round(s1), 4, 4, shirt === m.skin ? m.skin : shirt);
  R(w, -11 + Math.round(s1 * 1.5), 9 + Math.round(-claw), 3, armC);
  R(w + 8 - Math.round(claw), -12 + Math.round(s1 * 1.5), 2, 2, e.type === "scorched" ? "#ff8a3c" : "#e8e2c4");
  // head (lolls with the gait)
  ctx.save();
  ctx.translate(0, -18);
  ctx.rotate(Math.sin(ph * 0.5 + 1) * 0.12);
  const hs = e.type === "skeleton" ? "#e6e1cf" : m.skin;
  R(-6, -7, 12, 12, hs);
  if (m.hair) R(-6, -8, 12, 4, m.hair);
  const eye = e.type === "frozen" ? "#bff3ff" : e.type === "toxic" ? "#d8ff7a" : e.type === "skeleton" ? "#1e1b24" : "#ffd778";
  R(-5, -2, 3, 2, eye);
  R(1, -2, 2, 2, eye);
  switch (m.acc) {
    case "helmet":
      R(-7, -9, 14, 5, "#4f5a3c");
      R(-8, -5, 16, 2, "#3e4730");
      break;
    case "hardhat":
      R(-7, -10, 14, 5, "#f0c23a");
      R(-8, -6, 16, 2, "#d8a82c");
      break;
    case "hazmat":
      R(-7, -8, 14, 13, "#c9c24a");
      R(-5, -4, 10, 5, "#1f2a22");
      R(-4, -3, 3, 2, "#9dff7a");
      R(-2, 4, 5, 3, "#5f6040");
      break;
    case "scream": {
      const open = (Math.sin(time * 3 + e.id) > 0.6 || e.screaming > 0) ? 4 : 1;
      R(-2, 2, 4, open, "#7a1f2a");
      R(-7, -8, 3, 12, m.hair);
      R(4, -8, 3, 12, m.hair);
      break;
    }
    case "bones":
      R(-4, 1, 8, 2, "#d9d4c0");
      R(-3, 3, 1, 1, "#1e1b24");
      R(0, 3, 1, 1, "#1e1b24");
      break;
    case "embers":
      if (((time * 6 + e.id) | 0) % 2) R(-3, -5, 2, 2, "#ff8a3c");
      R(2, 0, 2, 1, "#ffb05e");
      break;
    case "frost":
      R(-6, -9, 3, 3, "#eaffff");
      R(3, -10, 2, 4, "#eaffff");
      break;
    case "bandana":
      R(-6, -4, 12, 2, "#a65c55");
      break;
    case "tank":
      R(-7, -9, 14, 5, "#89999a");
      break;
    case "drip":
      R(-1, 5 + (((time * 4 + e.id) | 0) % 4), 2, 2, "#9dff7a");
      break;
  }
  ctx.restore();
  // body accessories
  if (m.acc === "tie") R(-1, -12, 2, 8, "#a23a3a");
  if (m.acc === "hardhat") R(-w, -9, w * 2, 2, "#d8e04a");
  if (m.acc === "plates") {
    R(-w - 1, -13, w * 2 + 2, 5, "#9aa7ab");
    R(-w - 3, -14, 5, 5, "#b6c1c4");
    R(w - 2, -14, 5, 5, "#b6c1c4");
  }
  if (m.acc === "tank") {
    R(-w - 1, -16, w * 2 + 2, 18, "#53656a");
    R(-w + 2, -12, w * 2 - 4, 3, "#6f8186");
  }
  if (m.acc === "rock") {
    R(w + 4, -18 + Math.round(s1), 7, 7, "#a29473");
    R(w + 5, -17 + Math.round(s1), 3, 2, "#c4b893");
  }
  if (m.acc === "bomb") {
    const glow = 0.5 + Math.sin(time * 8 + e.id) * 0.5;
    R(-3, -9, 7, 7, "#f0c56c");
    R(-2, -8, 5, 5, glow > 0.5 ? "#ff8d56" : "#ffcf6e");
  }
  if (m.acc === "frost") R(-w, -13, 3, 3, "#eaffff");
  if (m.acc === "embers" && ((time * 5 + e.id) | 0) % 3 === 0) R(-2, -8, 3, 2, "#ff6a2a");
  if (m.acc === "drip") R(-w + 1, -4, 2, 3, "#9dff7a");
  ctx.restore();
}

/** Spawn: claws dig out of the ground, then the body rises (e.rise counts down from RISE_TIME). */
export const RISE_TIME = 0.55;
export function drawRising(ctx, e, time, flip, drawFn) {
  const k = Math.max(0, e.rise / RISE_TIME); // 1 → just started, 0 → fully up
  ctx.save();
  ctx.fillStyle = "#3a2e22";
  ctx.fillRect(-9, 2, 18, 4);
  ctx.fillStyle = "#5a4632";
  for (let i = 0; i < 4; i++) ctx.fillRect(-8 + i * 5 + Math.round(Math.sin(time * 20 + i) * 1), 1 - ((i * 7 + (time * 30) | 0) % 3), 2, 2);
  ctx.beginPath();
  ctx.rect(-30, -60, 60, 63);
  ctx.clip();
  ctx.translate(0, Math.round(k * 26));
  drawFn();
  ctx.restore();
}

/** Death: topple backwards, squash flat and sink/fade (corpse = { type, color, x, y, t, flip, boss }). */
export const CORPSE_TIME = 0.75;
export function drawCorpse(ctx, c, x, y, time, drawFn) {
  const k = Math.min(1, c.t / CORPSE_TIME),
    fall = Math.min(1, k * 2.2),
    tilt = (Math.PI / 2) * (1 - (1 - fall) ** 3) * -c.flip;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
  ctx.rotate(tilt * 0.9);
  ctx.scale(c.flip * (c.boss ? 1.55 : 1), (c.boss ? 1.55 : 1) * (1 - Math.max(0, k - 0.5) * 0.6));
  drawFn();
  ctx.restore();
  // blood / ichor splat grows under it
  ctx.fillStyle = c.type === "toxic" || c.type === "hazmat" ? "#6fbf4a88" : c.type === "frozen" ? "#9fd8ee88" : "#5a1f1c99";
  const r = 4 + k * 8;
  ctx.fillRect(Math.round(x - r), Math.round(y + 2), Math.round(r * 2), 3);
}
