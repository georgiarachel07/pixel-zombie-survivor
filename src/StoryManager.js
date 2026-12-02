import { PROLOGUE, STAGE_LORE, DISPATCHES, BLACKBOX, pick } from "./story.js?v=3.2.2";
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
