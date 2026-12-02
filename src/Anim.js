// v3.3 animation helpers: easing curves, smoothing and per-class rig data shared by every survivor,
// squad bot, rescued civilian, zombie and boss drawer. Everything is procedural (no extra assets).
export const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = {
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t * t * t,
  back: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  elastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};
/** Frame-rate independent exponential approach (k ≈ "how fast", per second). */
export const approach = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
/** Smallest signed difference between two angles. */
export const angleDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Sleeve / hand colours per class (the rig draws arms from the shoulders to the weapon grips). */
export const ARM_COLORS = {
  soldier: ["#485e40", "#445342"],
  warrior: ["#778995", "#aab5b7"],
  archer: ["#567b43", "#d5b18b"],
  rogue: ["#373347", "#5b4966"],
  mage: ["#6e78ae", "#d5b18b"],
  paladin: ["#c19b42", "#ead180"],
  ninja: ["#223344", "#1b2532"],
  farmer: ["#6d9cba", "#d5b18b"],
  arbalist: ["#66664e", "#4c5f60"],
  civilian: ["#c9a227", "#e0b892"],
  medic: ["#e8ecef", "#e0b892"],
  guard: ["#4d5e45", "#3a4632"],
};
export const LEG_COLORS = {
  farmer: ["#4e7293", "#343c3b"],
  warrior: ["#18232a", "#aab5b7"],
  mage: ["#3e4f84", "#2e3a63"],
};
/**
 * Draw a limb as a crisp 3-px pixel segment from (x0,y0) to (x1,y1), ending in a hand/fist block.
 * Used for arms that reach to weapon grips so the hands visibly hold and follow every weapon.
 */
export function drawLimb(ctx, x0, y0, x1, y1, sleeve, hand, width = 3) {
  const dx = x1 - x0,
    dy = y1 - y0,
    n = Math.max(1, Math.ceil(Math.hypot(dx, dy))),
    h = width >> 1;
  ctx.fillStyle = sleeve;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    ctx.fillRect(Math.round(x0 + dx * t) - h, Math.round(y0 + dy * t) - h, width, width);
  }
  ctx.fillStyle = hand;
  ctx.fillRect(Math.round(x1) - 2, Math.round(y1) - 2, 4, 4);
}
