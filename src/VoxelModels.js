// v3.0 voxel models for companions. Each model is real voxel data (x right, y toward the camera, z up),
// rendered here with a crisp 3/4 top-down projection (top faces + front faces, painter-sorted, per-voxel
// shading) and pre-rendered per pose/frame. The same voxel data is what a later Three.js renderer will
// instance as cubes, so the art carries straight into 3D.

const shadeCache = new Map();
export function shade(hex, k) {
  const key = hex + k;
  if (shadeCache.has(key)) return shadeCache.get(key);
  const n = parseInt(hex.slice(1), 16),
    f = (c) => Math.max(0, Math.min(255, Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k))));
  const out = `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  shadeCache.set(key, out);
  return out;
}

/** A voxel set keyed by position so later boxes overwrite earlier ones. */
export class Voxels {
  constructor() {
    this.map = new Map();
  }
  box(x, y, z, w, d, h, c) {
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) for (let k = 0; k < h; k++) this.map.set(`${x + i},${y + j},${z + k}`, c);
    return this;
  }
  set(x, y, z, c) {
    this.map.set(`${x},${y},${z}`, c);
    return this;
  }
  list() {
    const out = [];
    for (const [k, c] of this.map) {
      const [x, y, z] = k.split(",").map(Number);
      out.push({ x, y, z, c });
    }
    return out;
  }
}

/** Rotate a voxel list by quarter turns around its footprint centre (turntable previews). */
export function rotate(list, quarter) {
  if (!quarter) return list;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const v of list) {
    minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  return list.map((v) => {
    let dx = v.x - cx, dy = v.y - cy;
    for (let q = 0; q < quarter; q++) [dx, dy] = [-dy, dx];
    return { ...v, x: Math.round(cx + dx), y: Math.round(cy + dy) };
  });
}

/**
 * Project voxels into a canvas. Returns { canvas, ax, ay, mount } where (ax, ay) is the model's
 * ground-centre anchor and `mount` is the projected mount point (both in canvas pixels).
 */
export function renderVoxels(list, s = 2, mount = null) {
  const h = s / 2;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = 0;
  for (const v of list) {
    minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    maxZ = Math.max(maxZ, v.z);
  }
  const pad = 2,
    W = (maxX - minX + 1) * s + pad * 2,
    H = (maxY - minY + 1) * h + (maxZ + 1) * s + pad * 2,
    top = (maxZ + 1) * s + pad,
    px = (x) => (x - minX) * s + pad,
    py = (y, z) => top + (y - minY) * h - z * s;
  const set = new Set(list.map((v) => `${v.x},${v.y},${v.z}`)),
    sorted = [...list].sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);
  const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
  const result = {
    canvas,
    ax: px((minX + maxX + 1) / 2),
    ay: py(maxY + 1, 0),
    w: W,
    h: H,
    mount: mount ? { x: px(mount[0]), y: py(mount[1], mount[2]) } : null,
  };
  if (!canvas) return result;
  canvas.width = Math.ceil(W);
  canvas.height = Math.ceil(H);
  const ctx = canvas.getContext("2d");
  for (const v of sorted) {
    const x = px(v.x),
      yTop = py(v.y, v.z + 1),
      yFront = py(v.y + 1, v.z + 1);
    if (!set.has(`${v.x},${v.y},${v.z + 1}`)) {
      ctx.fillStyle = shade(v.c, 0.24);
      ctx.fillRect(x, yTop, s, h);
    }
    if (!set.has(`${v.x},${v.y + 1},${v.z}`)) {
      ctx.fillStyle = v.z === 0 ? shade(v.c, -0.12) : v.c;
      ctx.fillRect(x, yFront, s, s);
      if (!set.has(`${v.x + 1},${v.y},${v.z}`)) {
        ctx.fillStyle = shade(v.c, -0.28);
        ctx.fillRect(x + s - 1, yFront, 1, s);
      }
      if (!set.has(`${v.x - 1},${v.y},${v.z}`)) {
        ctx.fillStyle = shade(v.c, 0.1);
        ctx.fillRect(x, yFront, 1, s);
      }
    }
  }
  return result;
}

// ---- models ---------------------------------------------------------------------------------
// Builders take (pose, frame) and return { voxels, mount: [x, y, z] }.
const leg = (V, x, y, z, h, c) => V.box(x, y, z, 1, 1, h, c);

function unit(pose, f) {
  const V = new Voxels(),
    lift = 4 + (f % 2),
    steel = "#7f97a3",
    dark = "#2c3a44",
    trim = "#8de6ff";
  V.box(2, 1, lift - 2, 3, 3, 2, "#4a5560");
  V.set(3, 2, lift - 3, f % 2 ? "#ffcf6a" : "#8de6ff");
  V.box(0, 0, lift, 7, 5, 5, steel);
  V.box(0, 0, lift + 4, 7, 5, 1, "#a9bfca");
  V.box(1, 4, lift + 1, 5, 1, 3, dark);
  V.box(2, 4, lift + 2, 3, 1, 1, pose === "attack" ? "#ffe08a" : trim);
  V.box(-1, 1, lift + 1, 1, 3, 2, dark);
  V.box(7, 1, lift + 1, 1, 3, 2, dark);
  V.box(3, 2, lift + 5, 1, 1, 2, dark);
  V.set(3, 2, lift + 7, f % 2 ? "#ff6a5a" : "#ffcf6a");
  return { voxels: V.list(), mount: [7.5, 2, lift + 3] };
}
function hound(pose, f) {
  const V = new Voxels(),
    rust = "#9a6a44",
    dark = "#5a3a26",
    lunge = pose === "attack" ? 1 : 0,
    step = pose === "run" ? f % 4 : 0;
  const legs = [[2, 1], [2, 3], [8, 1], [8, 3]];
  legs.forEach(([x, y], i) => {
    const swing = pose === "run" ? ((i + step) % 2 ? 1 : -1) : 0;
    leg(V, x + swing + lunge, y, 0, 3, dark);
  });
  V.box(1 + lunge, 1, 3, 8, 3, 3, rust);
  V.box(1 + lunge, 1, 5, 8, 3, 1, "#b88458");
  V.box(0 + lunge, 2, 5, 1, 1, 1, rust);
  V.box(-1 + lunge, 2, 6, 1, 1, 1, rust);
  const hz = pose === "attack" ? 3 : 4;
  V.box(8 + lunge, 1, hz, 4, 3, 3, rust);
  V.box(12 + lunge, 2, hz, 2, 2, 2, "#c79a72");
  V.set(13 + lunge, 3, hz + 1, "#1a120e");
  V.set(10 + lunge, 3, hz + 2, "#8de6e0");
  V.set(9 + lunge, 1, hz + 3, dark);
  V.set(9 + lunge, 3, hz + 3, dark);
  V.box(4 + lunge, 1, 6, 3, 3, 1, "#3b2a20");
  V.set(5 + lunge, 2, 7, "#6b6a5c");
  return { voxels: V.list(), mount: [5.5 + lunge, 2, 8] };
}
function cat(pose, f) {
  const V = new Voxels(),
    fur = "#5b4a86",
    dark = "#3b2c5c",
    step = pose === "run" ? f % 4 : 0,
    crouch = pose === "attack" ? 1 : 0;
  [[1, 1], [1, 3], [6, 1], [6, 3]].forEach(([x, y], i) => leg(V, x + (pose === "run" ? ((i + step) % 2 ? 1 : -1) : 0), y, 0, 2, dark));
  V.box(1, 1, 2 - crouch, 6, 3, 2, fur);
  V.box(1, 1, 3 - crouch, 6, 3, 1, "#7a68a8");
  V.box(6, 1, 3 - crouch, 3, 3, 3, fur);
  V.set(6, 1, 6 - crouch, dark);
  V.set(8, 1, 6 - crouch, dark);
  V.set(7, 3, 4 - crouch, "#8de6ff");
  V.set(8, 3, 4 - crouch, "#8de6ff");
  V.box(0, 2, 3, 1, 1, 3, fur);
  V.set(0, 2, 6, "#b49cff");
  V.set(1, 2, 6 + (f % 2), "#b49cff");
  return { voxels: V.list(), mount: [3.5, 2, 5 - crouch] };
}
function tortoise(pose, f) {
  const V = new Voxels(),
    shell = "#5f6e86",
    shellD = "#3a4252",
    skin = "#7f8f62",
    step = pose === "run" ? f % 2 : 0;
  [[1, 1], [1, 5], [7, 1], [7, 5]].forEach(([x, y], i) => leg(V, x + ((i + step) % 2 && pose === "run" ? 1 : 0), y, 0, 2, skin));
  V.box(1, 1, 2, 8, 6, 2, shellD);
  V.box(2, 2, 4, 6, 4, 1, shell);
  V.box(3, 3, 5, 4, 2, 1, "#8ea2bd");
  for (const [x, y] of [[2, 6], [5, 6], [8, 6]]) V.set(x, y, 3, "#a9bfca");
  V.box(9, 3, 2 + (pose === "attack" ? 0 : 1), 2, 2, 2, skin);
  V.set(10, 4, 3 + (pose === "attack" ? 0 : 1), "#1a120e");
  V.box(4, 3, 6, 2, 2, 1, "#4a5560");
  V.box(4, 3, 7, 2, 2, 1, f % 2 || pose === "attack" ? "#c6f6ff" : "#8de6ff");
  return { voxels: V.list(), mount: [5, 4, 8] };
}
function crow(pose, f) {
  const V = new Voxels(),
    ink = "#2a2630",
    wing = "#3a3540",
    up = f % 2 === 0,
    z = 8;
  V.box(2, 1, z, 5, 3, 3, ink);
  V.box(6, 1, z + 2, 3, 3, 2, ink);
  V.box(9, 2, z + 2, 2, 1, 1, "#e0902a");
  V.set(7, 3, z + 3, "#ffb05e");
  V.box(0, 2, z + 1, 2, 1, 1, ink);
  // wings flap above/below the body line
  V.box(2, 0, up ? z + 3 : z, 4, 1, up ? 2 : 1, wing);
  V.box(2, 4, up ? z + 3 : z, 4, 1, up ? 2 : 1, wing);
  V.box(1, 0, up ? z + 5 : z - 1, 2, 1, 1, wing);
  V.box(1, 4, up ? z + 5 : z - 1, 2, 1, 1, wing);
  if (f % 3 === 0) V.set(0, 2, z, "#ff8a3a");
  if (pose === "attack") V.set(10, 2, z + 2, "#ffe08a");
  return { voxels: V.list(), mount: [4.5, 2, z - 1] };
}
function golem(pose, f) {
  const V = new Voxels(),
    stone = "#7a7c74",
    dark = "#55574f",
    step = pose === "run" ? f % 2 : 0,
    slam = pose === "attack";
  V.box(1, 1, 0, 2, 2, 3 + (step ? 0 : -1 + 1), dark);
  V.box(5, 1, 0, 2, 2, 3, dark);
  if (pose === "run") V.box(step ? 1 : 5, 1, 0, 2, 2, 2, dark);
  V.box(0, 0, 3, 8, 4, 5, stone);
  V.box(0, 0, 7, 8, 4, 1, "#9a9c92");
  V.box(3, 3, 4, 2, 1, 2, f % 2 ? "#ffb05e" : "#ff8a3a");
  V.box(2, 1, 8, 4, 3, 3, stone);
  V.set(3, 3, 9, "#ffd27a");
  V.set(4, 3, 9, "#ffd27a");
  V.box(-2, 1, slam ? 1 : 3, 2, 2, 5, dark);
  V.box(8, 1, slam ? 1 : 3, 2, 2, 5, dark);
  V.set(1, 0, 8, "#4a6b3c");
  V.set(6, 1, 8, "#4a6b3c");
  return { voxels: V.list(), mount: [9, 2, 9] };
}
function guarddog(pose, f) {
  const V = new Voxels(),
    coat = "#3a3634",
    tan = "#9a7a52",
    vest = "#3f5a3a",
    lunge = pose === "attack" ? 2 : 0,
    step = pose === "run" ? f % 4 : 0;
  [[2, 1], [2, 3], [8, 1], [8, 3]].forEach(([x, y], i) => leg(V, x + lunge + (pose === "run" ? ((i + step) % 2 ? 1 : -1) : 0), y, 0, 3, tan));
  V.box(1 + lunge, 1, 3, 8, 3, 3, coat);
  V.box(3 + lunge, 1, 4, 5, 3, 3, vest);
  V.set(5 + lunge, 3, 5, "#d8d0a0");
  V.box(8 + lunge, 1, 4, 4, 3, 3, coat);
  V.box(12 + lunge, 2, 4, 2, 2, 2, tan);
  V.set(13 + lunge, 3, 5, "#1a120e");
  V.set(10 + lunge, 3, 6, "#ffd27a");
  V.box(9 + lunge, 1, 7, 1, 1, 2, coat);
  V.box(9 + lunge, 3, 7, 1, 1, 2, coat);
  V.box(0 + lunge, 2, 5, 1, 1, 2, coat);
  return { voxels: V.list(), mount: [5.5 + lunge, 2, 8] };
}
function scavenger(pose, f) {
  const V = new Voxels(),
    shell = "#5d6670",
    z = 9;
  V.box(2, 1, z, 5, 3, 2, shell);
  V.box(2, 1, z + 2, 5, 3, 1, "#8a949c");
  V.box(6, 1, z + 1, 3, 3, 2, shell);
  V.box(9, 2, z + 1, 2, 1, 1, "#d8a03a");
  V.set(7, 3, z + 2, pose === "attack" ? "#ffffff" : "#ff5a4a");
  for (const [x, y] of [[1, 0], [6, 0], [1, 4], [6, 4]]) {
    V.set(x, y, z + 2, "#2c3a44");
    V.set(x + (f % 2 ? 1 : -1), y, z + 3, "#c6d3dc");
  }
  V.box(3, 2, z - 1, 3, 1, 1, "#3a4048");
  if (pose === "attack") V.box(4, 2, z - 2, 1, 1, 1, "#ffe08a");
  return { voxels: V.list(), mount: [4, 2, z - 2] };
}
function fairy(pose, f) {
  const V = new Voxels(),
    z = 10 + (f % 2);
  V.box(2, 1, z, 3, 2, 3, "#f2f4f6");
  V.box(3, 2, z + 1, 1, 1, 1, "#e0455a");
  V.set(2, 2, z + 1, "#e0455a");
  V.set(4, 2, z + 1, "#e0455a");
  V.box(2, 1, z + 3, 3, 2, 2, "#e8eaee");
  V.set(3, 2, z + 4, "#8de6ff");
  const up = f % 2 === 0;
  V.box(0, 1, z + (up ? 3 : 1), 2, 1, 2, "#b8f2ff");
  V.box(5, 1, z + (up ? 3 : 1), 2, 1, 2, "#b8f2ff");
  V.set(3, 1, z - 1, pose === "attack" ? "#a6ff9a" : "#7cf08a");
  return { voxels: V.list(), mount: [3, 2, z - 1] };
}
function fox(pose, f) {
  const V = new Voxels(),
    fur = "#d06a28",
    cream = "#f2dcc0",
    dash = pose === "attack" ? 2 : 0,
    step = pose === "run" ? f % 4 : 0;
  [[1, 1], [1, 3], [6, 1], [6, 3]].forEach(([x, y], i) => leg(V, x + dash + (pose === "run" ? ((i + step) % 2 ? 1 : -1) : 0), y, 0, 2, "#3a2418"));
  V.box(1 + dash, 1, 2, 6, 3, 2, fur);
  V.box(2 + dash, 3, 2, 4, 1, 1, cream);
  V.box(6 + dash, 1, 3, 3, 3, 3, fur);
  V.box(9 + dash, 2, 3, 2, 2, 1, cream);
  V.set(10 + dash, 3, 3, "#1a120e");
  V.set(7 + dash, 3, 5, "#2a1a10");
  V.set(6 + dash, 1, 6, fur);
  V.set(8 + dash, 1, 6, fur);
  // smouldering tail
  V.box(-2 + dash, 2, 3, 3, 1, 2, fur);
  V.box(-3 + dash, 2, 4, 1, 1, 2, f % 2 ? "#ffb05e" : "#ff8a3a");
  V.set(-3 + dash, 2, 6, f % 3 ? "#ffe08a" : "#ff6a3a");
  return { voxels: V.list(), mount: [3.5 + dash, 2, 5] };
}
export const MODELS = { unit, hound, cat, tortoise, crow, golem, guarddog, scavenger, fairy, fox };
export const POSES = { idle: 2, run: 4, attack: 2 };

const BAKES = new Map();
/** Pre-rendered frame for a model/pose/frame (optionally rotated for turntables). */
export function voxelFrame(model, pose = "idle", frame = 0, s = 2, quarter = 0) {
  const n = POSES[pose] || 1,
    f = ((frame % n) + n) % n,
    key = `${model}:${pose}:${f}:${s}:${quarter}`;
  if (BAKES.has(key)) return BAKES.get(key);
  const build = MODELS[model];
  if (!build) return null;
  const { voxels, mount } = build(pose, f);
  const out = renderVoxels(rotate(voxels, quarter), s, quarter ? null : mount);
  out.count = voxels.length;
  BAKES.set(key, out);
  return out;
}
/** Draw a baked voxel frame with its ground anchor at (x, y); flip mirrors it for leftward facing. */
export function drawVoxel(ctx, frame, x, y, flip = false, alpha = 1) {
  if (!frame?.canvas) return;
  if (alpha !== 1) ctx.globalAlpha = alpha;
  if (flip) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(-1, 1);
    ctx.drawImage(frame.canvas, -frame.ax, -frame.ay);
    ctx.restore();
  } else ctx.drawImage(frame.canvas, Math.round(x - frame.ax), Math.round(y - frame.ay));
  if (alpha !== 1) ctx.globalAlpha = 1;
}
/** Mount point of a baked frame in world-screen space, honouring flip. */
export function mountPoint(frame, x, y, flip = false) {
  if (!frame?.mount) return { x, y: y - 10 };
  const dx = frame.mount.x - frame.ax;
  return { x: x + (flip ? -dx : dx), y: y + frame.mount.y - frame.ay };
}
