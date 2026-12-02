import {
  HEROES,
  WEAPONS,
  PASSIVES,
  SHOP,
  MODES,
  BOSS_SCHEDULE,
  STAGES,
  CLASS_SKILLS,
  GEAR,
  POTIONS,
  TIER_COLORS,
  DIFFICULTY,
  JOURNAL,
} from "./data.js?v=2.4.0";
import { drawHero, drawEnemySprite } from "./Sprites.js?v=2.4.0";
import { drawHeldWeapon } from "./WeaponVisuals.js?v=2.4.0";
export const clock = (t) =>
  `${Math.floor(Math.max(0, t) / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(Math.max(0, t) % 60)
    .toString()
    .padStart(2, "0")}`;
export class UI {
  constructor(game) {
    this.game = game;
    this.overlay = document.querySelector("#overlay");
    this.hud = document.querySelector("#hud");
    this.hero = "soldier";
    this.stage = "forest";
    this.mode = "quick";
    this.lastLoadout = "";
    document.querySelector("#pause").onclick = () => game.togglePause();
    document.querySelector("#music").onclick = async () => {
      try {
        await game.audio.unlock();
        game.audio.setMusic(!game.audio.music);
        this.audioButtons();
      } catch {
        game.toast("AUDIO UNAVAILABLE IN THIS BROWSER");
      }
    };
    document.querySelector("#sound").onclick = async () => {
      try {
        await game.audio.unlock();
        game.audio.setSound(!game.audio.sfx);
        this.audioButtons();
      } catch {
        game.toast("AUDIO UNAVAILABLE IN THIS BROWSER");
      }
    };
    this.audioButtons();
  }
  audioButtons() {
    for (let [id, on] of [
      ["music", this.game.audio.music],
      ["sound", this.game.audio.sfx],
    ]) {
      let el = document.querySelector("#" + id);
      el.textContent = `${id === "music" ? "Music" : "SFX"}: ${on ? "on" : "off"}`;
      el.setAttribute("aria-pressed", on);
    }
  }
  show(html, focus = true) {
    this.overlay.innerHTML = html;
    if (focus)
      requestAnimationFrame(() =>
        this.overlay
          .querySelector("button:not(:disabled)")
          ?.focus({ preventScroll: true }),
      );
  }
  menu() {
    const g = this.game;
    g.state = "menu";
    this.hud.hidden = true;
    document.querySelector("#dash").hidden = true;
    document.querySelector("#skill").hidden = true;
    document.querySelector("#interact").hidden = true;
    document.querySelector("#arena").classList.remove("playing", "expanded");
    this.show(
      `<div class="menu"><div class="eyeline">NO RESCUE IS COMING</div><h1>DEADWOOD<br><span>SIGNAL.</span></h1><p class="intro">The last transmission went silent.<br>Now the dead are listening.<br>Build your arsenal. Survive the night.</p><div class="menu-actions"><button class="primary" id="deploy">DEPLOY SURVIVOR →</button><button id="shop">UPGRADE SHOP</button><button id="guide">FIELD GUIDE</button><button id="journal">FIELD JOURNAL · ${Object.keys(g.save.data.journal).filter((k) => JOURNAL[k]).length}/${Object.keys(JOURNAL).length}</button><button id="settings">SETTINGS</button><button id="coop">CO-OP LOBBY${g.multiplayer?.connected ? " · " + g.multiplayer.peers.size + " ONLINE" : ""}</button></div><div class="meta-line">${g.save.data.runs} RUNS &nbsp; / &nbsp; <b>${g.save.data.gold} GOLD</b> &nbsp; / &nbsp; BEST ${g.save.data.bestKills} KILLS</div></div>`,
    );
    this.overlay.querySelector("#deploy").onclick = () => this.select();
    this.overlay.querySelector("#shop").onclick = () => this.shop();
    this.overlay.querySelector("#guide").onclick = () => this.guide();
    this.overlay.querySelector("#coop").onclick = () => this.lobby();
    this.overlay.querySelector("#journal").onclick = () => this.journal();
    this.overlay.querySelector("#settings").onclick = () => this.settings(() => this.menu());
    g.audio.setTrack?.("menu");
  }
  /** Co-op lobby: LOCAL room codes (same browser), DIRECT copy/paste WebRTC, and ONLINE room codes. */
  lobby(view = "main", extra = {}) {
    const g = this.game,
      mp = g.multiplayer,
      esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    if (!mp) return;
    const peers = [...mp.peers.values()]
        .map((p) => `<li>${esc(p.name)} · ${esc(p.hero || "")}${p.level ? " · LV" + p.level : ""}${p.stage ? " · " + esc(p.stage) : ""}</li>`)
        .join(""),
      status = `<div class="lobby-status ${mp.state}"><b>${esc(mp.statusLabel())}</b>${mp.state === "error" ? `<p>${esc(mp.error)}</p>` : ""}${peers ? `<ul>${peers}</ul>` : ""}</div>`;
    let body = "";
    if (view === "direct-host")
      body = `<p><b>Step 1.</b> Send this offer code to your partner.</p><textarea id="offer" readonly rows="4">${esc(extra.offer || "Generating…")}</textarea><button id="copy-offer">Copy offer</button><p><b>Step 2.</b> Paste the answer code they send back.</p><textarea id="answer" rows="4" placeholder="Paste answer code"></textarea><div class="menu-actions"><button class="primary" id="connect">CONNECT →</button><button id="back-lobby">Back</button></div>`;
    else if (view === "direct-join")
      body = `<p><b>Step 1.</b> Paste the host's offer code.</p><textarea id="offer" rows="4" placeholder="Paste offer code">${esc(extra.offerIn || "")}</textarea><button id="make-answer">Create answer</button><p><b>Step 2.</b> Send this answer code back to the host.</p><textarea id="answer" readonly rows="4">${esc(extra.answer || "")}</textarea><button id="copy-answer" ${extra.answer ? "" : "disabled"}>Copy answer</button><div class="menu-actions"><button id="back-lobby">Back</button></div>`;
    else
      body = `<label class="lobby-name">CALLSIGN<input id="mp-name" maxlength="12" value="${esc(mp.name)}"></label>
        <div class="lobby-grid">
          <div class="lobby-card"><span class="tiny">LOCAL · SAME BROWSER</span><p>Open the game in another tab or window on this device and share the room code.</p><div class="menu-actions"><button class="primary" id="host">HOST ROOM</button></div><label>ROOM CODE<input id="code" maxlength="5" placeholder="ABCDE" value="${mp.mode === "local" ? esc(mp.code) : ""}"></label><button id="join">JOIN</button></div>
          <div class="lobby-card"><span class="tiny">DIRECT · NO SERVER</span><p>WebRTC with copy/paste codes. Works on the same network; may fail across strict firewalls.</p><div class="menu-actions"><button id="direct-host">CREATE OFFER</button><button id="direct-join">I HAVE AN OFFER</button></div></div>
          <div class="lobby-card"><span class="tiny">ONLINE · ROOM CODE</span><p>${mp.signalingUrl ? "Signaling server configured." : "Needs a signaling server. <b>Not configured</b> in this build."}</p><div class="menu-actions"><button id="online-host">HOST ONLINE</button><button id="online-join">JOIN ONLINE</button></div></div>
        </div>
        <p class="muted">Presence co-op: each survivor fights their own horde and sees partners as ghosts on the same stage.</p>
        <div class="menu-actions">${mp.state !== "offline" && mp.state !== "error" ? '<button id="leave">LEAVE ROOM</button>' : ""}<button id="back">Back</button></div>`;
    this.show(`<div class="panel lobby"><div class="panel-head"><div><span class="tiny">SIGNAL BOOSTER</span><h2>Co-op lobby</h2></div></div>${status}${body}</div>`, view === "main");
    const $ = (q) => this.overlay.querySelector(q),
      name = () => ($("#mp-name")?.value || mp.name).trim().toUpperCase() || "SURVIVOR",
      refresh = () => this.lobby(view, extra);
    if (this.unlisten) this.unlisten();
    this.unlisten = mp.onChange(() => {
      if (view !== "main" || this.lobbyQueued) return;
      // Re-render once per frame at most, outside the event that changed the state.
      this.lobbyQueued = true;
      requestAnimationFrame(() => {
        this.lobbyQueued = false;
        if (this.overlay.querySelector(".lobby") && this.game.state === "menu") refresh();
      });
    });
    $("#back")?.addEventListener("click", () => {
      this.unlisten?.();
      this.unlisten = null;
      this.menu();
    });
    $("#back-lobby")?.addEventListener("click", () => this.lobby());
    $("#leave")?.addEventListener("click", () => mp.leave());
    $("#host")?.addEventListener("click", () => mp.host(name()));
    $("#join")?.addEventListener("click", () => mp.join($("#code").value, name()));
    $("#online-host")?.addEventListener("click", () => mp.online("host"));
    $("#online-join")?.addEventListener("click", () => mp.online("guest", $("#code")?.value || ""));
    $("#direct-host")?.addEventListener("click", async () => {
      mp.name = name();
      this.lobby("direct-host", {});
      const offer = await mp.createOffer();
      if (offer) this.lobby("direct-host", { offer });
      else this.lobby();
    });
    $("#direct-join")?.addEventListener("click", () => {
      mp.name = name();
      this.lobby("direct-join", {});
    });
    $("#make-answer")?.addEventListener("click", async () => {
      const offerIn = $("#offer").value,
        answer = await mp.acceptOffer(offerIn);
      if (answer) this.lobby("direct-join", { offerIn, answer });
      else this.lobby();
    });
    $("#connect")?.addEventListener("click", async () => {
      if (await mp.acceptAnswer($("#answer").value)) this.lobby();
      else this.lobby();
    });
    const copy = (id) => {
      const t = $(id);
      t.select();
      navigator.clipboard?.writeText(t.value).catch(() => document.execCommand?.("copy"));
      g.toast("CODE COPIED", 1.5);
    };
    $("#copy-offer")?.addEventListener("click", () => copy("#offer"));
    $("#copy-answer")?.addEventListener("click", () => copy("#answer"));
  }
  select() {
    const g = this.game,
      hero = HEROES.find((h) => h.id === this.hero);
    this.show(
      `<div class="panel selection-panel"><div class="panel-head"><div><span class="tiny">PREPARE FOR DEPLOYMENT</span><h2>Choose your survivor</h2></div><button id="back">Back</button></div><div class="roster">${HEROES.map(
        (h) => {
          let locked = h.unlock && g.save.data.totalGold < h.unlock;
          return `<button class="hero-card ${h.id === this.hero ? "selected" : ""}" data-hero="${h.id}" aria-pressed="${h.id === this.hero}" ${locked ? "disabled" : ""}><canvas width="72" height="64" aria-hidden="true"></canvas>${h.name}${locked ? "<br>LOCKED" : ""}</button>`;
        },
      ).join(
        "",
      )}</div><div class="hero-info"><div><strong>${hero.name}</strong><p>${hero.desc}</p><p class="class-skill-preview"><b>[E] ${CLASS_SKILLS[hero.id].name}</b> · ${CLASS_SKILLS[hero.id].cool}s<br>${CLASS_SKILLS[hero.id].desc}</p></div><small class="muted">${hero.hp} HP<br>${hero.speed} SPEED</small></div><div class="select-row"><label>STAGE<select id="stage">${Object.entries(
        STAGES,
      )
        .map(
          ([id, stage]) =>
            `<option value="${id}" ${this.stage === id ? "selected" : ""}>${stage.name}</option>`,
        )
        .join(
          "",
        )}</select></label><label>MISSION<select id="mode">${Object.entries(
        MODES,
      )
        .map(
          ([id, m]) =>
            `<option value="${id}" ${id === this.mode ? "selected" : ""}>${m.name} · ${m.duration / 60} min</option>`,
        )
        .join(
          "",
        )}</select></label><label>DIFFICULTY<select id="difficulty">${Object.entries(DIFFICULTY)
        .map(([id, d]) => `<option value="${id}" ${g.save.data.settings.difficulty === id ? "selected" : ""}>${d.name}</option>`)
        .join("")}</select></label></div><p class="briefing" id="brief">${MODES[this.mode].desc}</p><p id="stage-brief" class="map-brief">${STAGES[this.stage].desc}</p><div class="menu-actions"><button class="primary" id="start">ENTER THE DEADWOOD →</button><button id="expand">Larger arena: ${g.expanded ? "on" : "off"}</button></div><p class="muted" style="font-size:10px">Farmer unlocks at 250 lifetime gold · Arbalist at 750. Progress saves on this device.</p></div>`,
    );
    for (let card of this.overlay.querySelectorAll("[data-hero]")) {
      let h = HEROES.find((h) => h.id === card.dataset.hero);
      const portrait = card.querySelector("canvas").getContext("2d");
      portrait.imageSmoothingEnabled = false;
      drawHero(portrait, h, 27, 46, 0, false, 1, 0);
      drawHeldWeapon(portrait, { hero: h, aimAngle: -0.25 }, 27, 46, 0);
      card.onclick = () => {
        this.hero = h.id;
        this.select();
      };
    }
    this.overlay.querySelector("#back").onclick = () => this.menu();
    this.overlay.querySelector("#stage").onchange = (e) => {
      this.stage = e.target.value;
      this.overlay.querySelector("#stage-brief").textContent =
        STAGES[this.stage].desc;
    };
    this.overlay.querySelector("#difficulty").onchange = (e) => {
      g.save.setting("difficulty", e.target.value);
      g.toast(`${DIFFICULTY[e.target.value].name.toUpperCase()} · ${DIFFICULTY[e.target.value].desc.toUpperCase()}`, 2.5);
    };
    this.overlay.querySelector("#mode").onchange = (e) => {
      this.mode = e.target.value;
      this.overlay.querySelector("#brief").textContent = MODES[this.mode].desc;
    };
    this.overlay.querySelector("#expand").onclick = (e) => {
      g.expanded = !g.expanded;
      e.target.textContent = `Larger arena: ${g.expanded ? "on" : "off"}`;
    };
    this.overlay.querySelector("#start").onclick = () =>
      g.start(this.hero, this.stage, this.mode);
  }
  shop() {
    const g = this.game;
    this.show(
      `<div class="panel"><div class="panel-head"><div><span class="tiny">BETWEEN THE TRANSMISSIONS</span><h2>Upgrade shop</h2></div><button id="back">Back</button></div><p>Permanent upgrades for every survivor. Wallet: <b style="color:var(--amber)">${g.save.data.gold} gold</b></p><div class="shop-grid">${Object.entries(
        SHOP,
      )
        .map(([id, s]) => {
          let lv = g.save.data.shop[id],
            cost = Math.floor(s.base * (lv + 1) ** 1.45);
          return `<div class="shop-card"><b>${s.name}</b><small>${s.desc}<br>Level ${lv} / 10</small><button data-buy="${id}" ${lv >= 10 || g.save.data.gold < cost ? "disabled" : ""}>${lv >= 10 ? "MAXED" : cost + " gold"}</button></div>`;
        })
        .join(
          "",
        )}</div><p>Bosses drop gold and chests. Finish a run or use “Extract” to bank your gold. Quick missions award double gold.</p></div>`,
    );
    this.overlay.querySelector("#back").onclick = () => this.menu();
    for (let b of this.overlay.querySelectorAll("[data-buy]"))
      b.onclick = () => {
        g.save.purchase(b.dataset.buy, SHOP[b.dataset.buy].base);
        this.shop();
        g.audio.effect("coin");
      };
  }
  guide() {
    this.show(
      `<div class="panel"><div class="panel-head"><h2>Field guide</h2><button id="back">Back</button></div><p><b>Move</b> with WASD / arrow keys or the touch stick. <b>Dash</b> with Space (3 second recharge). Use <b>E</b> for your class skill and <b>F</b> near a locked portal (starts with 2 keys; more drop from enemies and boss chests). A stabilized portal moves you to the next combat zone, or into an active boss arena. Weapons aim and fire automatically. Collect XP gems to choose upgrades. Level-ups also restore 8 HP.</p><p><b>Class skills</b><br>${HEROES.map((h) => h.name + " · " + CLASS_SKILLS[h.id].name + ": " + CLASS_SKILLS[h.id].desc).join("<br>")}</p><p><b>Stage hazards</b><br>${Object.values(
        STAGES,
      )
        .map((s) => s.name + ": " + s.desc)
        .join(
          "<br>",
        )}</p><p><b>Loot &amp; gear</b><br>Zombies drop potions (Health Tonic, Grand Elixir, Haste, Iron Skin, Lodestone, Berserker) and Tier 1–3 armor and helmets. Higher tiers grow more common as the night goes on; tanks drop more. Better gear equips automatically, and duplicates are salvaged for gold. Bosses always leave a reward chest (Tier 2–3 gear, rare potions, a key and gold) plus a burst of XP. Equipment and active potions show under your HP bar.</p><p><b>Portals</b><br>Holding a key forms a portal beside you. It glows <b>[F]</b> when you're in range, and an edge arrow points to the nearest portal off-screen. Spending a key opens the rift. Transit follows the route Forest → Dungeon → Graveyard → Volcano → Base → Ruined City.</p><p><b>Bosses &amp; weather</b><br>Every boss attack is telegraphed on the ground (red, or green for toxic): leave the zone or dash through shockwave rings. Rain and storms come and go on outdoor stages and are purely visual; turn weather off in Settings.</p><p><b>Critters</b><br>Bats, birds and butterflies are scenery. Flying skulls and eyeballs flash before they swoop: dodge or dash through them to pop them for XP.</p><p>Carry up to six weapons. Weapons and passives reach level 5. Collect a boss chest with a max-level weapon and its matching passive to evolve it.</p><p><b>Evolution recipes</b><br>${Object.values(
        WEAPONS,
      )
        .filter((w) => w.name !== "Wunderwaffe")
        .map((w) => `${w.name} + ${PASSIVES[w.passive].name} → ${w.evolved}`)
        .join(
          "<br>",
        )}</p><p><b>Boss signals (Standard)</b><br>${BOSS_SCHEDULE.map((b) => `${clock(b.at)} · ${b.name}`).join("<br>")}<br>Every mode uses the same strict 2-minute elapsed-time interval. The boss roster repeats after 10 minutes. Hordes disperse for 6 seconds at each signal. A final timed boss must be defeated to finish a survival run.</p><p>Margwa’s gold mouths mark its vulnerable window. Stay outside the Panzer’s flame cone. Kill the Thief before its escape timer ends to recover your weapon at full strength. Defeat both Megaton halves. George enrages when hit and drops the Wunderwaffe.</p><p>Music is an original synthesized score, enabled by clicking “Music: off.” No account needed; saves stay in this browser. Clearing site data clears progress.</p></div>`,
    );
    this.overlay.querySelector("#back").onclick = () => this.menu();
  }
  /** Field Journal: a card per zombie/boss, unlocked on first encounter (Munch Manor-inspired, original). */
  journal() {
    const g = this.game,
      seen = g.save.data.journal,
      ids = Object.keys(JOURNAL),
      found = ids.filter((id) => seen[id]).length;
    this.show(
      `<div class="panel journal"><div class="panel-head"><div><span class="tiny">FIELD JOURNAL · ${found} / ${ids.length} DOCUMENTED</span><h2>Know your dead</h2></div><button id="back">Back</button></div><div class="journal-grid">${ids
        .map((id) => {
          const j = JOURNAL[id],
            on = !!seen[id];
          return `<div class="journal-card ${on ? "" : "locked"} ${j.kind !== "Zombie" ? "boss" : ""}"><canvas width="72" height="${j.kind === "Zombie" ? 56 : 86}" data-type="${id}" aria-hidden="true"></canvas><span class="tiny">${j.kind.toUpperCase()}${on ? " · SEEN " + seen[id] + "×" : ""}</span><b>${on ? j.name : "???"}</b><small>${on ? j.desc : "Not yet encountered."}</small>${on ? `<small class="tip">TIP · ${j.tip}</small>` : ""}</div>`;
        })
        .join("")}</div></div>`,
    );
    for (const c of this.overlay.querySelectorAll("canvas[data-type]")) {
      const type = c.dataset.type,
        ctx = c.getContext("2d"),
        boss = JOURNAL[type].kind !== "Zombie";
      ctx.imageSmoothingEnabled = false;
      if (!seen[type]) ctx.filter = "brightness(0) opacity(0.55)";
      drawEnemySprite(
        ctx,
        { type, id: 1, boss: boss && !["bomber", "blaster"].includes(type), half: ["bomber", "blaster"].includes(type), color: "#718e65", heads: 3, phase: 0, hit: 0, pose: "walk", poseT: 0 },
        36,
        c.height - 8,
        0.3,
        1,
      );
    }
    this.overlay.querySelector("#back").onclick = () => this.menu();
  }
  /** Settings panel, reachable from the menu and the pause screen. */
  settings(back) {
    const g = this.game,
      st = g.save.data.settings,
      check = (id, on, label) => `<label class="toggle"><input type="checkbox" id="${id}" ${on ? "checked" : ""}> ${label}</label>`;
    this.show(
      `<div class="panel settings" style="max-width:480px"><div class="panel-head"><div><span class="tiny">SIGNAL CALIBRATION</span><h2>Settings</h2></div><button id="back">Back</button></div>
      <label class="slider">MUSIC VOLUME <span id="mv-val">${Math.round(st.musicVolume * 100)}%</span><input type="range" id="music-volume" min="0" max="100" value="${Math.round(st.musicVolume * 100)}"></label>
      <label class="slider">SFX VOLUME <span id="sv-val">${Math.round(st.sfxVolume * 100)}%</span><input type="range" id="sfx-volume" min="0" max="100" value="${Math.round(st.sfxVolume * 100)}"></label>
      ${check("shake", st.shake, "Screen shake")}
      ${check("reduced", st.reduced, "Reduced effects (fewer flashes, no rain overlay)")}
      ${check("weather", st.weather, "Dynamic weather")}
      <p class="muted">Difficulty is chosen on the deploy screen. Settings save on this device.</p></div>`,
    );
    const $ = (q) => this.overlay.querySelector(q);
    $("#music-volume").oninput = (e) => {
      g.save.setting("musicVolume", e.target.value / 100);
      $("#mv-val").textContent = e.target.value + "%";
      g.audio.applyVolumes?.();
    };
    $("#sfx-volume").oninput = (e) => {
      g.save.setting("sfxVolume", e.target.value / 100);
      $("#sv-val").textContent = e.target.value + "%";
      g.audio.applyVolumes?.();
      g.audio.effect("coin");
    };
    for (const id of ["shake", "reduced", "weather"])
      $("#" + id).onchange = (e) => {
        g.save.setting(id, e.target.checked);
        if (id === "weather") g.weather?.onStage?.();
      };
    $("#back").onclick = back;
  }
  levelUp() {
    const g = this.game;
    g.state = "upgrade";
    g.input.clear();
    g.audio.effect("level");
    let choices = g.weapons.choices();
    this.show(
      `<div class="panel"><span class="tiny">EVOLVE OR BE OVERRUN</span><h2>Level ${g.player.level} · Choose an upgrade</h2><p>The horde is paused. Make it count.</p><div class="choices">${choices.map((c, i) => `<button class="upgrade" data-choice="${i}"><span>${c.type.toUpperCase()}<br>LV ${c.level}</span><strong>${c.name}</strong><small>${c.desc}</small></button>`).join("")}</div></div>`,
    );
    for (let b of this.overlay.querySelectorAll("[data-choice]"))
      b.onclick = () => {
        g.weapons.choose(choices[+b.dataset.choice]);
        this.overlay.innerHTML = "";
        g.state = "playing";
        g.input.clear();
        this.update(true);
      };
  }
  pause() {
    this.show(
      `<div class="panel" style="max-width:440px"><span class="tiny">TRANSMISSION ON HOLD</span><h2>Catch your breath.</h2><p>Simulation and mission timer are paused.</p><div class="menu-actions"><button class="primary" id="resume">RESUME →</button><button id="pause-settings">SETTINGS</button><button id="extract">EXTRACT & BANK GOLD</button></div><p>Extracting ends this run and keeps the gold you collected.</p></div>`,
    );
    this.overlay.querySelector("#resume").onclick = () =>
      this.game.togglePause();
    this.overlay.querySelector("#extract").onclick = () =>
      this.game.end(false, true);
    this.overlay.querySelector("#pause-settings").onclick = () => this.settings(() => this.pause());
  }
  result(won, extracted) {
    const g = this.game;
    this.hud.hidden = true;
    document.querySelector("#dash").hidden = true;
    document.querySelector("#skill").hidden = true;
    document.querySelector("#interact").hidden = true;
    document.querySelector("#arena").classList.remove("playing");
    this.show(
      `<div class="panel" style="max-width:550px"><span class="tiny">${won ? "TRANSMISSION RECEIVED" : extracted ? "EVACUATION CONFIRMED" : "SIGNAL LOST"}</span><h2>${won ? "You survived the night." : extracted ? "Live to fight again." : "The forest remembers."}</h2><p>${g.player.hero.name} · ${STAGES[g.world.stage].name} · ${g.mode.name}</p><div class="result-stats"><div><strong>${g.kills}</strong><small>ELIMINATIONS</small></div><div><strong>${clock(g.time)}</strong><small>SURVIVED</small></div><div><strong>+${Math.floor(g.runGold)}</strong><small>GOLD BANKED</small></div></div><div class="menu-actions"><button class="primary" id="retry">DEPLOY AGAIN →</button><button id="home">MAIN MENU</button></div><p>Created by Georgia Rachel · ${g.save.available ? "Progress saved on this device." : "Browser storage unavailable. Keep this tab open to retain progress."}</p></div>`,
    );
    this.overlay.querySelector("#retry").onclick = () => this.select();
    this.overlay.querySelector("#home").onclick = () => this.menu();
  }
  begin() {
    this.overlay.innerHTML = "";
    this.hud.hidden = false;
    document.querySelector("#arena").classList.add("playing");
    document
      .querySelector("#arena")
      .classList.toggle("expanded", this.game.expanded);
    document.querySelector("#dash").hidden = false;
    document.querySelector("#skill").hidden = false;
    document.querySelector("#interact").hidden = false;
    document.querySelector("#hero-label").textContent =
      this.game.player.hero.name.toUpperCase();
    document.querySelector("#mode-label").textContent =
      this.game.mode.name.toUpperCase();
    this.lastLoadout = "";
    requestAnimationFrame(() =>
      document
        .querySelector("#arena")
        .scrollIntoView({ block: "center", behavior: "instant" }),
    );
    this.update(true);
  }
  /** Compact equipment row under the HP bar. Rebuilt only when its visible content changes. */
  gearSlots(p) {
    const slot = (id, label) => {
        const item = p.gear[id];
        if (!item)
          return `<span class="slot empty" title="No ${id}">${label}</span>`;
        const def = GEAR[id][item.tier];
        return `<span class="slot" style="--tier:${TIER_COLORS[item.tier]}" title="${def.name} · T${item.tier} · +${def.armor} armor, -${Math.round(def.reduce * 100)}% damage">${label}<i>${item.tier}</i></span>`;
      },
      potions = Object.entries(p.buffs)
        .map(([id, left]) => {
          const def = POTIONS[id];
          return `<span class="slot potion" style="--tier:${def.color};--left:${Math.max(0, Math.min(1, left / def.time)).toFixed(2)}" title="${def.name} · ${Math.ceil(left)}s"><b>${Math.ceil(left)}</b></span>`;
        })
        .join(""),
      html =
        slot("armor", "AR") +
        slot("helmet", "HM") +
        potions +
        `<span class="loot">KEY ${p.keys}${p.lastLoot ? " · " + p.lastLoot.toUpperCase() : ""}</span>`;
    if (html !== this.lastGear) {
      this.lastGear = html;
      document.querySelector("#gear-slots").innerHTML = html;
    }
  }
  update(force = false) {
    const g = this.game,
      p = g.player;
    if (!p) return;
    document.querySelector("#hp").textContent =
      `${Math.ceil(p.hp)} / ${p.maxHp} HP`;
    document.querySelector("#health-fill").style.width =
      `${(100 * p.hp) / p.maxHp}%`;
    document.querySelector("#timer").textContent = clock(
      g.modeId === "speedrun" ? g.mode.duration - g.time : g.time,
    );
    document.querySelector("#kills").textContent =
      g.modeId === "speedrun" ? `${g.kills}/1000` : g.kills;
    document.querySelector("#gold").textContent = Math.floor(g.runGold);
    document.querySelector("#level").textContent = `LV ${p.level}`;
    document.querySelector("#xp-fill").style.width =
      `${Math.min(100, (100 * p.xp) / p.need)}%`;
    let key =
      g.weapons.weapons
        .map((w) => w.id + w.level + w.evolved + w.disabled)
        .join(",") + JSON.stringify(p.passives);
    if (force || key !== this.lastLoadout) {
      this.lastLoadout = key;
      document.querySelector("#loadout").innerHTML =
        g.weapons.weapons
          .map(
            (w) =>
              `<span>${w.disabled ? "STOLEN: " : ""}${w.evolved ? WEAPONS[w.id].evolved : WEAPONS[w.id].name} ${w.evolved ? "★" : w.level + "/5"}</span>`,
          )
          .join("") +
        Object.entries(p.passives)
          .map(([id, lv]) => `<span>${PASSIVES[id].name} ${lv}</span>`)
          .join("");
    }
    this.gearSlots(p);
    const bosses = g.enemies.pool.filter((e) => e.active && (e.boss || e.half)),
      el = document.querySelector("#boss-hud");
    el.hidden = !bosses.length;
    el.innerHTML = bosses
      .slice(0, 4)
      .map((b) => {
        const name =
          BOSS_SCHEDULE.find((n) => n.type === b.type)?.name ||
          (b.type === "bomber" ? "Megaton Bomber" : "Megaton Blaster");
        return `<div>${name}<progress max="${b.maxHp}" value="${Math.max(0, b.hp)}" aria-label="${name} health"></progress></div>`;
      })
      .join("");
    const skill = document.querySelector("#skill");
    skill.textContent = `[E] ${g.skills.definition.name} · ${g.skills.cooldown > 0 ? Math.ceil(g.skills.cooldown) + "s" : "READY"}`;
    skill.disabled = g.skills.cooldown > 0;
    skill.setAttribute("aria-label", skill.textContent);
    document.querySelector("#interact").textContent =
      `[F] Activate portal · ${p.keys} keys`;
    document.querySelector("#mission-info").textContent =
      `${STAGES[g.world.stage].name} · RUN ${clock(g.time)} · ${g.time >= g.mode.duration ? "FINAL BOSS" : "NEXT BOSS " + clock(g.director.nextSpawn)}${p.fireBuff > 0 ? " · RAPID FIRE" : ""}${p.immunity > 0 ? " · IMMUNE" : ""}${g.multiplayer?.connected ? " · " + g.multiplayer.statusLabel() : ""}`;
    let dash = document.querySelector("#dash");
    dash.textContent =
      p.dashCooldown > 0 ? Math.ceil(p.dashCooldown) + "s" : "Dash";
  }
}

