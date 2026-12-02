import { PROLOGUE, STAGE_LORE, DISPATCHES, BLACKBOX, pick } from "./story.js?v=3.3.0";
import { drawHero } from "./Sprites.js?v=3.3.0";
// v3.1 story layer: prologue (first run, replayable from the menu), stage intro banners on deploy and
// portal transit, a field dispatch at run start, and a black-box log on the result screen.
export class StoryManager {
  constructor(game) {
    this.game = game;
    this.bannerTime = 0;
  }
  get seenPrologue() {
    return !!this.game.save.data.story?.prologue;
  }
  markPrologue() {
    const d = this.game.save.data;
    d.story = { ...(d.story || {}), prologue: true };
    this.game.save.write();
  }
  /** Show the prologue panels in the overlay; `done` runs after the last panel or Skip. */
  prologue(done) {
    const ui = this.game.ui;
    let i = 0;
    const render = () => {
      const panel = PROLOGUE[i];
      ui.show(
        `<div class="panel prologue"><span class="tiny">THE ASHEN RIFT · ${i + 1} / ${PROLOGUE.length}</span><h2>${panel.title}</h2><p class="prologue-text">${panel.text}</p><div class="prologue-dots">${PROLOGUE.map((_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("")}</div><div class="menu-actions"><button class="primary" id="next">${i < PROLOGUE.length - 1 ? "CONTINUE →" : "DEPLOY →"}</button><button id="skip">Skip</button></div></div>`,
      );
      ui.overlay.querySelector("#next").onclick = () => {
        if (++i < PROLOGUE.length) render();
        else finish();
      };
      ui.overlay.querySelector("#skip").onclick = finish;
    };
    const finish = () => {
      this.markPrologue();
      done?.();
    };
    render();
  }
  /**
   * v3.3 boss-portal cutscene: letterbox bars, a camera pan (Game.camPan), 16-bit portraits and
   * typed-out dialogue. Click / Space / Enter / E advances; "Skip" ends it.
   * spec: { title, lines: [{ who: "radio"|"hero"|"boss", text }], hero, boss, next }
   */
  cutscene(spec, done) {
    const g = this.game,
      ui = g.ui;
    if (typeof document === "undefined" || !ui?.overlay) return done?.();
    let i = 0,
      shown = 0,
      timer = null,
      finished = false;
    g.camPan = { t: 0, dy: -120 };
    const finish = () => {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      window.removeEventListener("keydown", key);
      g.camPan = null;
      ui.overlay.innerHTML = "";
      done?.();
    };
    this.closeCutscene = () => {
      finished = true;
      clearInterval(timer);
      window.removeEventListener("keydown", key);
      g.camPan = null;
      if (ui.overlay.querySelector(".cutscene")) ui.overlay.innerHTML = "";
    };
    const next = () => {
      const line = spec.lines[i];
      if (line && shown < line.text.length) {
        shown = line.text.length;
        return paint();
      }
      if (++i >= spec.lines.length) return finish();
      shown = 0;
      paint();
    };
    const key = (e) => {
      if ([" ", "enter", "e"].includes(e.key.toLowerCase())) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", key);
    const paint = () => {
      const line = spec.lines[i],
        who = line.who === "radio" ? "DISPATCH" : line.who === "hero" ? spec.hero?.name?.toUpperCase() || "YOU" : "???";
      ui.show(
        `<div class="cutscene"><i class="bar top"></i><i class="bar bottom"></i><div class="cut-card"><canvas class="cut-portrait" width="48" height="48"></canvas><div><span class="tiny">${spec.title}</span><b>${who}</b><p>${line.text.slice(0, shown)}<i class="caret">▌</i></p></div></div><div class="cut-actions"><button id="cut-next">${i < spec.lines.length - 1 || shown < line.text.length ? "NEXT ▸" : "CONTINUE ▸"}</button><button id="cut-skip">Skip</button></div></div>`,
        false,
      );
      const cv = ui.overlay.querySelector(".cut-portrait");
      if (cv) {
        const ctx = cv.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = "#1e1b24";
        ctx.fillRect(0, 0, 48, 48);
        if (line.who === "hero" && spec.hero) this.portrait?.(ctx, spec.hero);
        else {
          // radio: a pixel handset with a blinking LED
          ctx.fillStyle = "#3a3f4a";
          ctx.fillRect(14, 10, 20, 30);
          ctx.fillStyle = "#5b6370";
          ctx.fillRect(16, 12, 16, 10);
          ctx.fillStyle = "#a3e635";
          ctx.fillRect(18, 14, 12, 6);
          ctx.fillStyle = ((Date.now() / 300) | 0) % 2 ? "#ff5a4a" : "#5a1f1c";
          ctx.fillRect(30, 26, 2, 2);
          ctx.fillStyle = "#2a2f38";
          for (let k = 0; k < 3; k++) ctx.fillRect(18, 26 + k * 4, 8, 2);
          ctx.fillRect(22, 4, 2, 6);
        }
      }
      ui.overlay.querySelector("#cut-next").onclick = next;
      ui.overlay.querySelector("#cut-skip").onclick = finish;
    };
    // typewriter
    timer = setInterval(() => {
      const line = spec.lines[i];
      if (!line || finished) return;
      if (shown < line.text.length) {
        shown = Math.min(line.text.length, shown + 2);
        const p = ui.overlay.querySelector(".cut-card p");
        if (p) p.innerHTML = line.text.slice(0, shown) + '<i class="caret">▌</i>';
      }
    }, 30);
    paint();
  }
  portrait(ctx, hero) {
    ctx.save();
    ctx.scale(1, 1);
    drawHero(ctx, hero, 24, 44, 0, false, 1, 0);
    ctx.restore();
  }
  /** Stage intro banner (title + one lore line) shown over the arena. */
  banner(stage) {
    const lore = STAGE_LORE[stage];
    const el = typeof document !== "undefined" ? document.querySelector("#banner") : null;
    if (!lore || !el) return lore;
    el.innerHTML = `<b>${lore.title}</b><span>${lore.text}</span>`;
    el.classList.remove("show");
    void el.offsetWidth;
    el.classList.add("show");
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => el.classList.remove("show"), 4200);
    return lore;
  }
  dispatch(rand = Math.random) {
    return pick(DISPATCHES, rand);
  }
  blackbox(won, extracted, rand = Math.random) {
    return pick(won ? BLACKBOX.won : extracted ? BLACKBOX.extracted : BLACKBOX.lost, rand);
  }
}
