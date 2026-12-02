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
  PETS,
  PET_SLOT_COST,
  PET_UPGRADE_BASE,
  WEAPON_FAMILY,
  FACILITIES,
  facilityCost,
} from "./data.js?v=3.3.0";
import { BACKSTORIES, DATAPADS } from "./story.js?v=3.3.0";
import { OnlineSession, PICK_SECONDS, MAX_PLAYERS } from "./net/OnlineSession.js?v=3.3.0";
import { NODE_TYPES, ESSENCES, ESSENCE_RARITY } from "./data.js?v=3.3.0";
const TEAM_COLORS = ["#ffe08a", "#8de6ff", "#ff9ecf", "#b4f08a"];
import { voxelFrame, drawVoxel } from "./VoxelModels.js?v=3.3.0";
import { drawHeldWeapon } from "./WeaponVisuals.js?v=3.3.0";
import { drawHero, drawEnemySprite } from "./Sprites.js?v=3.3.0";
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
    this.mode = "expedition";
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
    document.querySelector("#command").hidden = true;
    document.querySelector("#arena").classList.remove("playing", "expanded");
    this.show(
      `<div class="menu"><div class="eyeline">NO RESCUE IS COMING</div><h1>DEADWOOD<br><span>SIGNAL.</span></h1><p class="intro">The last transmission went silent.<br>Now the dead are listening.<br>Build your arsenal. Survive the night.</p><div class="menu-actions"><button class="primary" id="deploy">DEPLOY SURVIVOR →</button><button id="shop">UPGRADE SHOP</button><button id="guide">FIELD GUIDE</button><button id="journal">FIELD JOURNAL · ${Object.keys(g.save.data.journal).filter((k) => JOURNAL[k]).length}/${Object.keys(JOURNAL).length}</button><button id="evac">EVACUATION CENTER · ${g.save.data.evac?.rescued || 0} SHELTERED</button><button id="settings">SETTINGS</button><button id="prologue">PROLOGUE</button><button id="codex">CODEX</button><button id="coop">ONLINE CO-OP${this.session && this.session.phase === "lobby" ? " · ROOM " + this.session.code : ""}</button></div><div class="meta-line">${g.save.data.runs} RUNS &nbsp; / &nbsp; <b>${g.save.data.gold} GOLD</b> &nbsp; / &nbsp; BEST ${g.save.data.bestKills} KILLS</div></div>`,
    );
    this.overlay.querySelector("#deploy").onclick = () => this.select();
    this.overlay.querySelector("#shop").onclick = () => this.shop();
    this.overlay.querySelector("#guide").onclick = () => this.guide();
    this.overlay.querySelector("#coop").onclick = () => this.lobby();
    this.overlay.querySelector("#codex").onclick = () => this.codex();
    this.overlay.querySelector("#journal").onclick = () => this.journal();
    this.overlay.querySelector("#evac").onclick = () => this.evacCenter();
    this.overlay.querySelector("#prologue").onclick = () => g.story.prologue(() => this.menu());
    this.overlay.querySelector("#settings").onclick = () => this.settings(() => this.menu());
    g.audio.setTrack?.("menu");
  }
  /**
   * v3.2 co-op lobby. ONLINE: room code over the internet (PeerJS matchmaking + direct WebRTC).
   * LOCAL TABS: the same room flow between tabs/windows of this browser.
   */
  lobby() {
    const g = this.game,
      S = this.session,
      esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]),
      unlocked = HEROES.filter((h) => !h.unlock || g.save.data.totalGold >= h.unlock),
      heroOpts = (sel) => unlocked.map((h) => `<option value="${h.id}" ${h.id === sel ? "selected" : ""}>${h.name}</option>`).join("");
    this.netName = this.netName || g.save.data.settings.callsign || "SURVIVOR";
    g.netName = this.netName;
    let body;
    if (!S || S.phase === "closed" || S.phase === "error") {
      body = `${S?.phase === "error" ? `<div class="lobby-status error"><b>Connection problem</b><p>${esc(S.error)}</p></div>` : ""}
        <div class="select-row"><label class="lobby-name">CALLSIGN<input id="mp-name" maxlength="12" value="${esc(this.netName)}"></label><label>SURVIVOR<select id="mp-hero">${heroOpts(this.hero)}</select></label></div>
        <div class="lobby-grid">
          <div class="lobby-card"><span class="tiny">ONLINE · ANYWHERE</span><p>Host a room and send the 5-letter code to up to 3 friends. Everyone fights in the <b>same world</b>.</p><div class="menu-actions"><button class="primary" id="online-host">HOST ONLINE ROOM</button></div><label>ROOM CODE<input id="code" maxlength="5" placeholder="ABCDE" autocomplete="off"></label><button id="online-join">JOIN ONLINE</button></div>
          <div class="lobby-card"><span class="tiny">LOCAL TABS · THIS DEVICE</span><p>Same thing between tabs or windows of this browser — handy for couch play on one PC with two windows.</p><div class="menu-actions"><button id="local-host">HOST LOCAL ROOM</button><button id="local-join">JOIN LOCAL</button></div></div>
        </div>
        <p class="muted">Shared team XP — each survivor picks their own upgrades. Revive each other by standing over a downed teammate. Squad bots fill empty slots (4 survivors max).</p>
        <div class="menu-actions"><button id="back">Back</button></div>`;
    } else if (S.phase === "connecting") {
      body = `<div class="lobby-status"><b>${S.isHost ? "Opening a room…" : "Joining room " + esc(S.code) + "…"}</b><p>${S.kind === "online" ? "Contacting the matchmaking server and opening a direct link." : "Looking for the other tab."}</p></div><div class="menu-actions"><button id="leave">Cancel</button></div>`;
    } else {
      const players = (S.isHost ? S.roster : S.roster || []).slice().sort((a, b) => a.slot - b.slot),
        mine = S.isHost ? 0 : S.slot,
        rows = players
          .map((p) => {
            const h = HEROES.find((x) => x.id === p.hero);
            return `<li class="${p.slot === mine ? "me" : ""}"><b>${esc(p.name)}${p.host ? " · HOST" : ""}${p.slot === mine ? " · YOU" : ""}</b><span>${esc(h?.name || p.hero)}</span><i class="${p.ready || p.host ? "ready" : ""}">${p.host ? "LEADER" : p.ready ? "READY" : "NOT READY"}</i></li>`;
          })
          .join(""),
        empty = Math.max(0, MAX_PLAYERS - players.length),
        bots = Math.min(empty, g.save.data.settings.squadBots ?? 2);
      body = `<div class="room-code"><span class="tiny">${S.kind === "online" ? "ONLINE ROOM CODE" : "LOCAL ROOM CODE"}</span><strong id="room-code">${esc(S.code)}</strong><button id="copy-code">Copy</button></div>
        <ul class="roster-list">${rows}${Array.from({ length: empty }, (_, i) => `<li class="empty">${i < bots ? "Squad bot will fill this slot" : "Open slot"}</li>`).join("")}</ul>
        <div class="select-row"><label>YOUR SURVIVOR<select id="mp-hero">${heroOpts(S.hero)}</select></label>
        ${S.isHost ? `<label>STAGE<select id="mp-stage">${Object.entries(STAGES).map(([id, st]) => `<option value="${id}" ${S.stage === id ? "selected" : ""}>${st.name}</option>`).join("")}</select></label><label>MODE<select id="mp-mode">${Object.entries(MODES).map(([id, m]) => `<option value="${id}" ${S.mode === id ? "selected" : ""}>${m.name}</option>`).join("")}</select></label>` : `<p class="muted">Stage: <b>${esc(STAGES[S.stage]?.name || S.stage)}</b> · Mode: <b>${esc(MODES[S.mode]?.name || S.mode)}</b><br>The host picks the route and deploys the squad.</p>`}</div>
        <div class="menu-actions">${S.isHost ? `<button class="primary" id="mp-start">DEPLOY SQUAD (${players.length}) →</button>` : `<button class="primary" id="mp-ready">${S.ready ? "READY ✓ (TAP TO UNREADY)" : "I'M READY"}</button>`}<button id="leave">Leave room</button></div>
        <p class="muted">${S.isHost ? (players.length < 2 ? "Share the code — friends join from ONLINE CO-OP → JOIN. You can also deploy solo with bots." : "Everyone's in? Deploy when ready.") : "Waiting for the host to deploy…"}</p>`;
    }
    this.show(`<div class="panel lobby"><div class="panel-head"><div><span class="tiny">SIGNAL BOOSTER</span><h2>Online co-op</h2></div></div>${body}</div>`, !S || S.phase !== "lobby");
    const $ = (q) => this.overlay.querySelector(q),
      name = () => {
        const v = ($("#mp-name")?.value || this.netName).trim().toUpperCase().replace(/[^\w .'-]/g, "").slice(0, 12) || "SURVIVOR";
        this.netName = g.netName = v;
        g.save.setting?.("callsign", v);
        return v;
      };
    if (this.unlisten) this.unlisten();
    this.unlisten = null;
    if (S) {
      this.unlisten = S.onChange(() => {
        if (this.lobbyQueued) return;
        this.lobbyQueued = true;
        requestAnimationFrame(() => {
          this.lobbyQueued = false;
          if (this.overlay.querySelector(".lobby") && g.state !== "playing" && g.state !== "upgrade") this.lobby();
        });
      });
    }
    const open = async (role, kind) => {
      const hero = $("#mp-hero")?.value || this.hero,
        code = $("#code")?.value || "";
      this.hero = hero;
      this.session?.close(true);
      const s = (this.session = new OnlineSession(g, role, kind, { name: name(), hero, stage: this.stage, mode: this.mode }));
      g.lobbyNet = s;
      this.lobby();
      if (role === "host") await s.host();
      else await s.join(code);
      if (this.session === s && g.state !== "playing") this.lobby();
    };
    $("#online-host")?.addEventListener("click", () => open("host", "online"));
    $("#online-join")?.addEventListener("click", () => open("guest", "online"));
    $("#local-host")?.addEventListener("click", () => open("host", "local"));
    $("#local-join")?.addEventListener("click", () => {
      const c = $("#code");
      if (c && !c.value) {
        c.focus();
        g.toast("TYPE THE ROOM CODE FROM THE OTHER TAB", 2.5, true);
        return;
      }
      open("guest", "local");
    });
    $("#code")?.addEventListener("keydown", (e) => e.key === "Enter" && open("guest", "online"));
    $("#mp-hero")?.addEventListener("change", (e) => {
      this.hero = e.target.value;
      if (S && S.phase === "lobby") S.setMine(e.target.value);
    });
    $("#mp-stage")?.addEventListener("change", (e) => S.setRoute(e.target.value, S.mode));
    $("#mp-mode")?.addEventListener("change", (e) => S.setRoute(S.stage, e.target.value));
    $("#mp-ready")?.addEventListener("click", () => {
      S.setMine(null, !S.ready);
      this.lobby();
    });
    $("#mp-start")?.addEventListener("click", () => {
      this.unlisten?.();
      this.unlisten = null;
      S.start();
    });
    $("#copy-code")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(S.code).catch(() => {});
      g.toast("ROOM CODE COPIED · " + S.code, 2, true);
    });
    $("#leave")?.addEventListener("click", () => {
      S?.close();
      this.session = null;
      g.lobbyNet = null;
      this.lobby();
    });
    $("#back")?.addEventListener("click", () => {
      this.unlisten?.();
      this.unlisten = null;
      this.menu();
    });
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
      )}</div><div class="hero-info"><div><strong>${hero.name}</strong><p>${hero.desc}</p><p class="backstory">“${BACKSTORIES[hero.id] || ""}”</p><p class="class-skill-preview">Signature weapon: <b>${WEAPONS[hero.weapon].name}</b> (in your hands). Squad: Unit-7 + ${g.save.data.pets.loadout.map((id) => PETS[id].name).join(" + ")}.</p><p class="class-skill-preview"><b>[E] ${CLASS_SKILLS[hero.id].name}</b> · ${CLASS_SKILLS[hero.id].cool}s<br>${CLASS_SKILLS[hero.id].desc}</p></div><small class="muted">${hero.hp} HP<br>${hero.speed} SPEED</small></div><div class="select-row"><label>STAGE<select id="stage">${Object.entries(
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
    this.overlay.querySelector("#start").onclick = () => {
      if (!g.story.seenPrologue) g.story.prologue(() => g.start(this.hero, this.stage, this.mode));
      else g.start(this.hero, this.stage, this.mode);
    };
  }
  shop(tab = "upgrades") {
    const g = this.game,
      tabs = `<div class="shop-tabs"><button id="tab-upgrades" class="${tab === "upgrades" ? "primary" : ""}">UPGRADES</button><button id="tab-kennel" class="${tab === "kennel" ? "primary" : ""}">PET KENNEL</button></div>`;
    if (tab === "kennel") return this.kennel(tabs);
    this.show(
      `<div class="panel"><div class="panel-head"><div><span class="tiny">BETWEEN THE TRANSMISSIONS</span><h2>Upgrade shop</h2></div><button id="back">Back</button></div>${tabs}<p>Permanent upgrades for every survivor. Wallet: <b style="color:var(--amber)">${g.save.data.gold} gold</b></p><div class="shop-grid">${Object.entries(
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
    this.overlay.querySelector("#tab-kennel").onclick = () => this.shop("kennel");
    for (let b of this.overlay.querySelectorAll("[data-buy]"))
      b.onclick = () => {
        g.save.purchase(b.dataset.buy, SHOP[b.dataset.buy].base);
        this.shop();
        g.audio.effect("coin");
      };
  }
  /** v3.0 Pet Kennel: buy, upgrade and choose which voxel combat pets deploy with you. */
  kennel(tabs) {
    const g = this.game,
      P = g.save.data.pets;
    this.show(
      `<div class="panel kennel"><div class="panel-head"><div><span class="tiny">PET KENNEL · ${P.loadout.length}/${P.slots} DEPLOYED</span><h2>Combat companions</h2></div><button id="back">Back</button></div>${tabs}<p>Pets carry and wield the weapons you unlock. Wallet: <b style="color:var(--amber)">${g.save.data.gold} gold</b>${P.slots < 2 ? ` · <button id="buy-slot" ${g.save.data.gold < PET_SLOT_COST ? "disabled" : ""}>Unlock 2nd pet slot · ${PET_SLOT_COST} gold</button>` : ""}</p><div class="kennel-grid">${Object.entries(
        PETS,
      )
        .map(([id, d]) => {
          const lv = P.owned[id],
            on = P.loadout.includes(id),
            up = lv ? g.save.petUpgradeCost(id, PET_UPGRADE_BASE) : 0;
          return `<div class="pet-card ${on ? "deployed" : ""} ${lv ? "" : "locked"}"><canvas width="96" height="72" data-pet="${id}" aria-hidden="true"></canvas><b>${d.name}${lv ? ` · LV ${lv}/5` : ""}</b><small>${d.desc}</small><small class="trait">${d.traitDesc}</small><div class="pet-actions">${
            lv
              ? `<button data-deploy="${id}" class="${on ? "primary" : ""}">${on ? "DEPLOYED ✓" : "DEPLOY"}</button><button data-upgrade="${id}" ${lv >= 5 || g.save.data.gold < up ? "disabled" : ""}>${lv >= 5 ? "MAX" : "Upgrade · " + up}</button>`
              : `<button data-adopt="${id}" ${g.save.data.gold < d.cost ? "disabled" : ""}>Adopt · ${d.cost} gold</button>`
          }</div></div>`;
        })
        .join("")}</div><p class="muted">Unit-7, your Assistant Robot, always deploys.</p></div>`,
    );
    const canvases = [...this.overlay.querySelectorAll("canvas[data-pet]")];
    for (const c of canvases) c.getContext("2d").imageSmoothingEnabled = false;
    const t0 = performance.now(),
      spin = (now) => {
        if (!canvases[0]?.isConnected) return;
        const t = (now - t0) / 1000;
        for (const c of canvases) {
          const ctx = c.getContext("2d"),
            id = c.dataset.pet,
            view = Math.floor(t / 1.4) % 4,
            fr = voxelFrame(id, view % 2 ? "run" : "idle", (t * (view % 2 ? 10 : 4)) | 0, 3, view >= 2 ? 2 : 0);
          ctx.clearRect(0, 0, c.width, c.height);
          ctx.fillStyle = "#06100a66";
          ctx.beginPath();
          ctx.ellipse(48, 64, 22, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          if (!P.owned[id]) ctx.filter = "brightness(0.35) saturate(0.4)";
          drawVoxel(ctx, fr, 48, 64 - (PETS[id].flying ? 6 + Math.sin(t * 4) * 2 : 0), view === 1);
          ctx.filter = "none";
        }
        requestAnimationFrame(spin);
      };
    requestAnimationFrame(spin);
    const $ = (q) => this.overlay.querySelector(q);
    $("#back").onclick = () => this.menu();
    $("#tab-upgrades").onclick = () => this.shop("upgrades");
    $("#buy-slot")?.addEventListener("click", () => {
      if (g.save.buyPetSlot(PET_SLOT_COST)) g.audio.effect("chest");
      this.shop("kennel");
    });
    for (const b of this.overlay.querySelectorAll("[data-adopt]"))
      b.onclick = () => {
        if (g.save.buyPet(b.dataset.adopt, PETS[b.dataset.adopt].cost)) {
          g.audio.effect("chest");
          g.toast(`${PETS[b.dataset.adopt].name.toUpperCase()} JOINED THE SQUAD`, 2);
        }
        this.shop("kennel");
      };
    for (const b of this.overlay.querySelectorAll("[data-upgrade]"))
      b.onclick = () => {
        if (g.save.upgradePet(b.dataset.upgrade, PET_UPGRADE_BASE)) g.audio.effect("coin");
        this.shop("kennel");
      };
    for (const b of this.overlay.querySelectorAll("[data-deploy]"))
      b.onclick = () => {
        g.save.togglePet(b.dataset.deploy);
        this.shop("kennel");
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
        )}</p><p><b>The Ashen Rift</b><br>A collider accident tore open a rift over Deadwood Ridge; the ash it shed raised the dead. Six sectors are quarantined. The Evacuation Center at the valley's edge is the last safe zone. Rescue anyone you can.</p><p><b>Squad bots &amp; rescues</b><br>Up to three AI survivors fight beside you (Settings → Squad bots). They kite, focus bosses, toss you potions below 40% HP, revive anyone downed (stand next to a downed bot to revive it), and talk: press <b>E</b> next to a bot when no zombies are close. If you fall while a bot still stands, you go down instead of dying. Distress calls appear on the minimap and screen edge: clear the zombies, press <b>E</b> to rescue, then escort the survivor into the green EVAC beacon for gold, scrap and loot.</p><p><b>Squad &amp; companions</b><br>You wield your class's signature weapon yourself. Unit-7 (your Assistant Robot) and the pets you deploy from the Pet Kennel can carry any weapon you unlock: at level-up, choose yourself or a companion, and matching a pet's trait adds a bonus. <b>Q</b> switches stance: GUARD keeps the squad close, HUNT sends them after nearby zombies. The Aegis Shield orbits plates that block shots and spends charges to absorb hits.</p><p><b>Loot &amp; gear</b><br>Zombies drop potions (Health Tonic, Grand Elixir, Haste, Iron Skin, Lodestone, Berserker) and Tier 1–3 armor and helmets. Higher tiers grow more common as the night goes on; tanks drop more. Better gear equips automatically, and duplicates are salvaged for gold. Bosses always leave a reward chest (Tier 2–3 gear, rare potions, a key and gold) plus a burst of XP. Equipment and active potions show under your HP bar.</p><p><b>Portals</b><br>Holding a key forms a portal beside you. It glows <b>[F]</b> when you're in range, and an edge arrow points to the nearest portal off-screen. Spending a key opens the rift. Transit follows the route Forest → Dungeon → Graveyard → Volcano → Base → Ruined City.</p><p><b>Bosses &amp; weather</b><br>Every boss attack is telegraphed on the ground (red, or green for toxic): leave the zone or dash through shockwave rings. Rain and storms come and go on outdoor stages and are purely visual; turn weather off in Settings.</p><p><b>Critters</b><br>Bats, birds and butterflies are scenery. Flying skulls and eyeballs flash before they swoop: dodge or dash through them to pop them for XP.</p><p>Carry up to six weapons. Weapons and passives reach level 5. Collect a boss chest with a max-level weapon and its matching passive to evolve it.</p><p><b>Evolution recipes</b><br>${Object.values(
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
  /** v3.1 Evacuation Center: the safe-zone hub. Spend scrap + gold to upgrade facilities. */
  evacCenter() {
    const g = this.game,
      ev = g.save.data.evac;
    this.show(
      `<div class="panel evac"><div class="panel-head"><div><span class="tiny">THE LAST SAFE ZONE · ${ev.rescued} SURVIVORS SHELTERED</span><h2>Evacuation Center</h2></div><button id="back">Back</button></div><canvas id="evac-scene" width="320" height="140" aria-label="Evacuation Center base"></canvas><p>Scrap <b class="lime">${ev.scrap}</b> · Gold <b style="color:var(--amber)">${g.save.data.gold}</b> · Rescue survivors in the field to earn scrap and unlock higher facility levels.</p><div class="evac-grid">${Object.entries(
        FACILITIES,
      )
        .map(([id, f]) => {
          const lv = ev.facilities[id],
            c = facilityCost(lv),
            gated = ev.rescued < c.rescued,
            afford = ev.scrap >= c.scrap && g.save.data.gold >= c.gold && !gated;
          return `<div class="facility"><b>${f.icon} ${f.name} · LV ${lv}/5</b><small>${f.desc}</small><div class="pips">${"■".repeat(lv)}${"□".repeat(5 - lv)}</div>${
            lv >= 5
              ? `<button disabled>MAXED</button>`
              : `<button data-fac="${id}" ${afford ? "" : "disabled"}>${gated ? `Needs ${c.rescued} sheltered` : `Upgrade · ${c.scrap} scrap · ${c.gold} gold`}</button>`
          }</div>`;
        })
        .join("")}</div></div>`,
    );
    this.overlay.querySelector("#back").onclick = () => this.menu();
    for (const b of this.overlay.querySelectorAll("[data-fac]"))
      b.onclick = () => {
        if (g.save.upgradeFacility(b.dataset.fac, facilityCost)) {
          g.audio.effect("chest");
          g.toast(`${FACILITIES[b.dataset.fac].name.toUpperCase()} UPGRADED`, 2);
        }
        this.evacCenter();
      };
    this.drawEvacScene(this.overlay.querySelector("#evac-scene"));
  }
  drawEvacScene(c) {
    const g = this.game,
      ev = g.save.data.evac,
      F = ev.facilities,
      ctx = c.getContext("2d"),
      people = Array.from({ length: Math.min(16, ev.rescued) }, (_, i) => ({ x: 40 + ((i * 53) % 240), y: 96 + ((i * 17) % 30), v: (i % 2 ? 1 : -1) * (6 + (i % 3) * 3), look: i % 4 }));
    ctx.imageSmoothingEnabled = false;
    const plan = [
      ["infirmary", 40, 64, "#e8e4dc", "#c0392b"],
      ["armory", 96, 60, "#6b6f6a", "#3a3f3a"],
      ["forge", 150, 64, "#5a4a3a", "#ff8a3a"],
      ["barracks", 204, 60, "#5d6b4a", "#3f5a3a"],
      ["workshop", 258, 64, "#5d6670", "#8de6ff"],
    ];
    const t0 = performance.now(),
      loop = (now) => {
        if (!c.isConnected) return;
        const t = (now - t0) / 1000;
        ctx.fillStyle = "#1e1b24";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "#2c3a2e";
        ctx.fillRect(0, 78, c.width, 62);
        ctx.fillStyle = "#35463a";
        for (let i = 0; i < 40; i++) ctx.fillRect((i * 37) % 320, 82 + ((i * 13) % 54), 2, 1);
        // walls & watchtower grow with level
        const wl = F.walls;
        ctx.fillStyle = "#4a4f4a";
        ctx.fillRect(0, 70, c.width, 6 + wl * 2);
        ctx.fillStyle = "#6b716a";
        for (let x = 0; x < c.width; x += 10) ctx.fillRect(x, 66 - wl, 6, 4 + wl);
        if (wl > 0) {
          ctx.fillStyle = "#3a3f3a";
          ctx.fillRect(8, 30 - wl * 4, 12, 44 + wl * 4);
          ctx.fillStyle = "#8a6a3a";
          ctx.fillRect(4, 26 - wl * 4, 20, 5);
          ctx.fillStyle = ((t * 2) | 0) % 2 ? "#ffd27a" : "#a3e635";
          ctx.fillRect(13, 22 - wl * 4, 2, 2);
        }
        // radio tower with a blinking light
        const rl = F.radio;
        ctx.fillStyle = "#5d6670";
        ctx.fillRect(300, 20 - rl * 3, 3, 58 + rl * 3);
        for (let y = 24 - rl * 3; y < 76; y += 8) ctx.fillRect(296, y, 11, 1);
        ctx.fillStyle = ((t * 1.5) | 0) % 2 ? "#ff5a4a" : "#5a1a1a";
        ctx.fillRect(299, 17 - rl * 3, 5, 3);
        // facility buildings: taller and busier with each level
        for (const [id, x, y, wallCol, accent] of plan) {
          const lv = F[id],
            h = 12 + lv * 5,
            w = 30;
          ctx.fillStyle = "#06100a66";
          ctx.fillRect(x - w / 2 + 3, y + 4, w, 4);
          ctx.fillStyle = wallCol;
          ctx.fillRect(x - w / 2, y - h + 8, w, h);
          ctx.fillStyle = accent;
          ctx.fillRect(x - w / 2 - 2, y - h + 4, w + 4, 5);
          ctx.fillStyle = "#1a1d1a";
          ctx.fillRect(x - 3, y - 2, 6, 10);
          for (let k = 0; k < lv; k++) {
            ctx.fillStyle = ((t * 2 + k + x) | 0) % 3 ? "#ffd27a" : "#c9a227";
            ctx.fillRect(x - 11 + (k % 3) * 9, y - h + 12 + Math.floor(k / 3) * 7, 4, 3);
          }
          if (id === "forge" && lv > 0) {
            ctx.fillStyle = "#7d786c88";
            ctx.fillRect(x + 8, y - h - 2 - ((t * 10) % 8), 3, 3);
          }
          ctx.font = "7px monospace";
          ctx.fillStyle = "#cfd8c0";
          ctx.fillText(FACILITIES[id].name.split(" ")[0].toUpperCase(), x - 15, y + 18);
        }
        // sheltered survivors wandering the yard
        for (const pp of people) {
          let x = pp.x + Math.sin(t * 0.5 + pp.x) * 20 * Math.sign(pp.v);
          const step = ((t * 6 + pp.x) | 0) % 2;
          ctx.fillStyle = ["#c9a227", "#5b8bd6", "#c45b7a", "#7aa35b"][pp.look];
          ctx.fillRect(x - 2, pp.y - 6, 4, 5);
          ctx.fillStyle = "#e0b892";
          ctx.fillRect(x - 2, pp.y - 10, 4, 4);
          ctx.fillStyle = "#3a3f4a";
          ctx.fillRect(x - 2, pp.y - 1 + step, 1, 2);
          ctx.fillRect(x + 1, pp.y - 1 + (1 - step), 1, 2);
        }
        if (!ev.rescued) {
          ctx.font = "8px monospace";
          ctx.fillStyle = "#abb4a6";
          ctx.fillText("The yard is empty. Bring survivors home.", 70, 118);
        }
        requestAnimationFrame(loop);
      };
    requestAnimationFrame(loop);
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
      <label class="slider">SQUAD BOTS <span id="sb-val">${st.squadBots ?? 2}</span><input type="range" id="squad-bots" min="0" max="3" value="${st.squadBots ?? 2}"></label>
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
    $("#squad-bots").oninput = (e) => {
      g.save.setting("squadBots", Number(e.target.value));
      $("#sb-val").textContent = e.target.value + (Number(e.target.value) === 3 && (g.save.data.evac?.facilities?.barracks || 0) < 2 ? " (3rd needs Barracks Lv2)" : "");
    };
    for (const id of ["shake", "reduced", "weather"])
      $("#" + id).onchange = (e) => {
        g.save.setting(id, e.target.checked);
        if (id === "weather") g.weather?.onStage?.();
      };
    $("#back").onclick = back;
  }
  /**
   * Level-up picker. opt (v3.2 co-op): { choices, timeout, onDone, remote(i, mount) }.
   * remote = a guest's pick that the host applies; onDone replaces the solo "resume".
   */
  levelUp(opt = {}) {
    const g = this.game;
    g.state = "upgrade";
    g.input.clear();
    if (!opt.remote) g.audio.effect("level");
    const choices = opt.choices || g.weapons.choices(),
      co = g.members?.length > 1;
    this.show(
      `<div class="panel"><span class="tiny">EVOLVE OR BE OVERRUN</span><h2>Level ${g.player.level} · Choose an upgrade</h2><p>${co ? "The whole squad picks while the horde waits" : "The horde is paused. Make it count."}${opt.timeout ? ` · <b class="pick-clock">${opt.timeout}s</b>` : ""}</p><div class="choices">${choices.map((c, i) => `<button class="upgrade" data-choice="${i}"><span>${c.type.toUpperCase()}<br>LV ${c.level}</span><strong>${c.name}</strong><small>${c.desc}</small></button>`).join("")}</div></div>`,
    );
    const resume =
      opt.onDone ||
      (() => {
        this.overlay.innerHTML = "";
        g.state = "playing";
        g.input.clear();
        this.update(true);
      });
    let picked = false,
      finished = false,
      pendingAssign = null;
    const finish = (fn) => {
      if (finished) return;
      finished = true;
      clearInterval(this.pickTimer);
      fn();
    };
    const pick = (i) => {
      if (picked) return;
      picked = true;
      const c = choices[i],
        isNew = c.type === "weapon" && !g.weapons.weapons.some((w) => w.id === c.id);
      if (opt.remote) {
        // guest: the host applies the pick; we only choose who carries a new weapon
        const self = c.id === "robotSword" || c.id === "robotGun";
        if (isNew && g.pets && !self) {
          pendingAssign = (mount) => finish(() => opt.remote(i, mount));
          this.assign({ id: c.id, mount: null }, pendingAssign, true);
        } else finish(() => opt.remote(i, null));
        return;
      }
      g.weapons.choose(c);
      const w = isNew && g.weapons.weapons.find((x) => x.id === c.id);
      if (w && g.pets && w.mount !== "self") {
        pendingAssign = () => finish(resume);
        this.assign(w, pendingAssign);
      } else finish(resume);
    };
    for (let b of this.overlay.querySelectorAll("[data-choice]")) b.onclick = () => pick(+b.dataset.choice);
    clearInterval(this.pickTimer);
    if (opt.timeout) {
      // co-op: auto-pick so one idle player never stalls the squad
      const until = performance.now() + opt.timeout * 1000;
      this.pickTimer = setInterval(() => {
        const left = Math.max(0, Math.ceil((until - performance.now()) / 1000));
        for (const el of this.overlay.querySelectorAll(".pick-clock")) el.textContent = left + "s";
        if (left > 0) return;
        if (!picked) pick(0);
        if (pendingAssign) pendingAssign("auto");
        finish(() => {});
      }, 250);
    }
  }
  /**
   * v3.3 non-pausing level-up dock (left side). The fight never stops: click a card or press 1 / 2 / 3.
   * Queued level-ups stack (badge). A new weapon then offers a quick "who carries it?" row (1–4, auto in 6 s).
   */
  dock(force = false) {
    const g = this.game,
      el = document.querySelector("#level-dock");
    if (!el) return;
    const m = g.local,
      // panels (stations, essences, chart) take the screen; the dock waits until they close
      live = m && !m.player.dead && (g.state === "playing" || g.state === "upgrade") && !this.overlay.childElementCount;
    let html = "";
    if (live && this.dockAssign) {
      const a = this.dockAssign;
      if (performance.now() > a.until) {
        this.dockAssign = null;
        return this.dock(true);
      }
      const squad = [{ id: "player", name: "You" }, ...(g.pets?.all() || [])].slice(0, 4),
        cur = a.w?.mount;
      a.squad = squad;
      html = `<div class="dock-head"><b>WHO CARRIES IT?</b><small>${WEAPONS[a.id]?.name || ""} · auto in ${Math.ceil((a.until - performance.now()) / 1000)}s</small></div>${squad
        .map((c, i) => `<button class="dock-card mini ${c.id === cur ? "on" : ""}" data-mount="${i}"><kbd>${i + 1}</kbd><span>${c.name}${c.id === cur ? " ✓" : ""}</span></button>`)
        .join("")}`;
    } else if (live) {
      let offer = null,
        queue = 0;
      if (g.isGuest) {
        offer = g.net?.offer?.choices;
        queue = g.net?.offer?.queue || 0;
      } else if (m.pendingPicks > 0) {
        if (!m.offer) m.offer = m.weapons.choices();
        offer = m.offer;
        queue = m.pendingPicks;
      }
      if (offer?.length)
        html = `<div class="dock-head"><b>LEVEL UP${queue > 1 ? ` <i class="dock-q">×${queue}</i>` : ""}</b><small>Keep moving · press 1 / 2 / 3</small></div>${offer
          .slice(0, 3)
          .map(
            (c, i) =>
              `<button class="dock-card t-${c.type}" data-pick="${i}"><kbd>${i + 1}</kbd><canvas width="16" height="16" data-icon="${c.type}:${c.id || ""}"></canvas><span><b>${c.name}</b><small>${c.type.toUpperCase()} · LV ${c.level}</small></span></button>`,
          )
          .join("")}`;
    }
    if (!force && html === this.lastDock) return;
    this.lastDock = html;
    el.hidden = !html;
    el.innerHTML = html;
    for (const cv of el.querySelectorAll("canvas[data-icon]")) drawIcon(cv, cv.dataset.icon);
    for (const b of el.querySelectorAll("[data-pick]")) b.onclick = () => this.dockKey(+b.dataset.pick + 1);
    for (const b of el.querySelectorAll("[data-mount]")) b.onclick = () => this.dockKey(+b.dataset.mount + 1);
  }
  /** Hotkeys 1–4 (and dock clicks). */
  dockKey(n) {
    const g = this.game,
      m = g.local;
    if (!m || m.player.dead || n < 1) return false;
    const i = n - 1;
    if (this.dockAssign) {
      const a = this.dockAssign,
        c = a.squad?.[i];
      if (!c) return false;
      if (g.isGuest) g.net?.sendMount(a.id, c.id);
      else if (a.w) g.pets.assign(a.w, c.id);
      g.toast(`${WEAPONS[a.id]?.name.toUpperCase()} → ${c.id === "player" ? "YOU" : c.name.toUpperCase()}`, 1.6, true);
      this.dockAssign = null;
      this.dock(true);
      return true;
    }
    let c;
    if (g.isGuest) {
      c = g.net?.offer?.choices?.[i];
      if (!c) return false;
      g.net.sendPick(i);
      const isNew = c.type === "weapon" && !g.weapons.weapons.some((w) => w.id === c.id);
      if (isNew && c.id !== "robotSword" && c.id !== "robotGun") this.dockAssign = { id: c.id, until: performance.now() + 6000 };
    } else {
      if (!(m.pendingPicks > 0)) return false;
      if (!m.offer) m.offer = m.weapons.choices();
      c = m.offer[i];
      if (!c) return false;
      const w = g.applyPick(m, c);
      if (w && g.pets && w.mount !== "self") this.dockAssign = { id: c.id, w, until: performance.now() + 6000 };
    }
    g.audio.effect("coin");
    g.fx.ring?.(g.player.x, g.player.y, 22, "#a3e635", 0.35);
    this.update(true);
    this.dock(true);
    return true;
  }
  /**
   * v3.3 Expedition star chart (Shape of Dreams-style constellation). Cleared nodes are lit, the current
   * node pulses, and only nodes linked from it can be chosen. In co-op the host charts the route.
   */
  chart() {
    const g = this.game,
      X = g.expedition;
    if (!X) return;
    const map = X.map,
      can = new Set(map.choices().map((n) => n.id)),
      chooser = !g.isGuest,
      W = 560,
      H = 300,
      L = map.layers.length,
      pos = (n) => [30 + n.x * (W - 60), H - 24 - (n.layer / (L - 1)) * (H - 48)];
    let lines = "",
      nodes = "";
    for (const n of map.nodes)
      for (const id of n.next) {
        const m = map.get(id),
          [x1, y1] = pos(n),
          [x2, y2] = pos(m),
          lit = n.done && (m.done || can.has(m.id));
        lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${lit ? "lit" : ""}"/>`;
      }
    for (const n of map.nodes) {
      const [x, y] = pos(n),
        t = NODE_TYPES[n.type],
        cls = n.done ? "done" : can.has(n.id) ? "open" : n.id === map.current ? "cur" : "";
      nodes += `<g class="node ${cls}" data-node="${n.id}" transform="translate(${x},${y})"><circle r="${n.type === "boss" ? 15 : 11}" style="--c:${t.color}"/><text y="4">${t.icon}</text></g>`;
    }
    const stars = Array.from({ length: 50 }, (_, i) => `<rect x="${(i * 97.3) % W}" y="${(i * 53.1) % H}" width="${i % 7 ? 1 : 2}" height="${i % 7 ? 1 : 2}" class="star" style="animation-delay:${(i % 9) * 0.3}s"/>`).join("");
    this.show(
      `<div class="panel star-chart"><div class="chart-head"><div><span class="tiny">SECTOR ${X.sector} / ${X.sectors}${X.loop ? ` · RIFT LOOP ${X.loop}` : ""} · ${STAGES[X.biome]?.name || X.biome}</span><h2>Star chart</h2></div><div class="chart-stats"><span>◆ ${g.shards || 0} SHARDS</span><span>● ${Math.floor(g.runGold)} GOLD</span><span>LV ${g.player.level}${g.player.capped ? " MAX" : ""}</span></div></div>
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Star chart">${stars}${lines}${nodes}</svg>
      <div class="chart-info" id="chart-info">${chooser ? "Choose a lit node to travel there. Hover a node to read it." : "The host is charting the route…"}</div>
      <div class="chart-legend">${Object.entries(NODE_TYPES).map(([id, t]) => `<span><b style="color:${t.color}">${t.icon}</b> ${t.name}</span>`).join("")}</div>
      <div class="menu-actions"><button id="chart-ess">ESSENCES [TAB]</button></div></div>`,
      false,
    );
    const info = this.overlay.querySelector("#chart-info");
    for (const el of this.overlay.querySelectorAll(".node")) {
      const n = map.get(+el.dataset.node),
        t = NODE_TYPES[n.type];
      el.onmouseenter = () => (info.innerHTML = `<b style="color:${t.color}">${t.icon} ${t.name}</b> — ${t.desc}${can.has(n.id) && chooser ? " <i>Click to travel.</i>" : ""}`);
      if (chooser && can.has(n.id))
        el.onclick = () => {
          g.audio.effect("portal");
          X.choose(n.id);
        };
    }
    this.overlay.querySelector("#chart-ess").onclick = () => this.essences(() => this.chart());
  }
  /** After the final sector boss: extract (victory) or loop the Rift. */
  finale() {
    const g = this.game,
      X = g.expedition,
      host = !g.isGuest;
    this.show(
      `<div class="panel finale" style="max-width:520px"><span class="tiny">${X.loop ? `RIFT LOOP ${X.loop} CLEARED` : "ALL SECTORS CLEARED"}</span><h2>The way out — or the way down.</h2><p>Evac is standing by. Or loop the Rift: back to Sector 1, enemies and bosses far stronger, and <b>no level cap</b> for your build.</p><div class="menu-actions">${host ? `<button class="primary" id="fin-extract">COMPLETE THE EXTRACTION · VICTORY</button><button id="fin-loop">ENTER THE RIFT LOOP ↻</button>` : "<p class='muted'>The host is deciding…</p>"}</div></div>`,
    );
    this.overlay.querySelector("#fin-extract")?.addEventListener("click", () => X.extract());
    this.overlay.querySelector("#fin-loop")?.addEventListener("click", () => X.enterLoop());
  }
  /** Station panels: forge, shrine, merchant, altar. Actions go through Expedition.eventAction. */
  station(type) {
    const g = this.game,
      X = g.expedition,
      m = g.local,
      t = NODE_TYPES[type],
      act = (a, arg) => {
        const msg = g.isGuest ? (g.net?.sendEvent(a, arg), "…") : X.eventAction(m, a, arg);
        if (msg === null) g.toast("NOT ENOUGH SHARDS / GOLD, OR ALREADY USED", 2, true);
        else {
          if (msg !== "…") g.toast(msg, 2.5, true);
          g.audio.effect("chest");
        }
        setTimeout(() => this.station(type), g.isGuest ? 250 : 0);
      };
    const used = X.used?.[m.slot || 0] || {};
    let body = "";
    if (type === "forge")
      body =
        `<p>Rift Shards: <b>${g.shards || 0}</b>. Upgrade costs 2 shards (level 5 evolves). Refine an Essence into a higher rarity for 3 shards.</p><div class="station-grid">` +
        g.weapons.weapons.map((w) => `<button data-a="upgrade" data-arg="${w.id}" ${w.level >= 5 || (g.shards || 0) < 2 ? "disabled" : ""}><b>${WEAPONS[w.id].name}</b><small>LV ${w.level}${w.evolved ? " ★" : ""} → ${Math.min(5, w.level + 1)}</small></button>`).join("") +
        (m.essences || []).map((id) => `<button data-a="refine" data-arg="${id}" ${(g.shards || 0) < 3 || ESSENCES[id].rarity === "legendary" ? "disabled" : ""}><b style="color:${ESSENCE_RARITY[ESSENCES[id].rarity].color}">Refine ${ESSENCES[id].name}</b><small>${ESSENCES[id].rarity}</small></button>`).join("") +
        `</div>`;
    else if (type === "shrine")
      body = used.shrine
        ? `<p>The shrine's light has faded for you.</p>`
        : `<p>Choose one gift.</p><div class="station-grid"><button data-a="heal"><b>Restore</b><small>Full HP and shields for the whole squad</small></button><button data-a="bless"><b>Blessing</b><small>+12% damage · level cap +3</small></button><button data-a="curse"><b style="color:#c9a6ff">Cursed Bargain</b><small>-22% max HP → a Legendary Essence</small></button></div>`;
    else if (type === "merchant")
      body =
        `<p>Gold: <b>${Math.floor(g.runGold)}</b></p><div class="station-grid">` +
        X.stock()
          .map((it, i) => {
            const sold = X.sold?.includes(i),
              name = it.kind === "essence" ? ESSENCES[it.id].name : POTIONS[it.id]?.name || it.id,
              col = it.kind === "essence" ? ESSENCE_RARITY[ESSENCES[it.id].rarity].color : "#e8806c",
              desc = it.kind === "essence" ? ESSENCES[it.id].desc : POTIONS[it.id]?.desc || "Potion";
            return `<button data-a="buy" data-arg="${i}" ${sold || g.runGold < it.price ? "disabled" : ""}><b style="color:${col}">${name}</b><small>${desc}</small><i>${sold ? "SOLD" : it.price + " gold"}</i></button>`;
          })
          .join("") +
        `</div>`;
    else if (type === "altar")
      body = `<p>The altar hungers.</p><div class="station-grid"><button data-a="blood" ${used.altarBlood ? "disabled" : ""}><b style="color:#ff6b6b">Blood offering</b><small>Lose 35% of your current HP → an Epic Essence</small></button><button data-a="tithe" ${used.altarShard || (g.shards || 0) < 2 ? "disabled" : ""}><b style="color:#c9a6ff">Shard tithe</b><small>2 Rift Shards → a Rare Essence</small></button></div>`;
    this.show(`<div class="panel station"><div class="panel-head"><div><span class="tiny">${t.icon} ${t.name.toUpperCase()}</span><h2>${t.name}</h2></div><button id="st-close">Leave</button></div>${body}<div class="menu-actions"><button id="st-ess">ESSENCES [TAB]</button></div></div>`);
    for (const b of this.overlay.querySelectorAll("[data-a]")) b.onclick = () => act(b.dataset.a, b.dataset.a === "buy" ? +b.dataset.arg : b.dataset.arg);
    this.overlay.querySelector("#st-close").onclick = () => (this.overlay.innerHTML = "");
    this.overlay.querySelector("#st-ess").onclick = () => this.essences(() => this.station(type));
  }
  /**
   * Essence satchel [TAB]: socket gems into weapons (3 sockets each) and rearrange them any time.
   * Click a gem in the satchel, then a weapon to socket it; click a socketed gem to take it out.
   */
  essences(back = null) {
    const g = this.game,
      m = g.local;
    if (!m) return;
    const inv = m.essences || [],
      sel = this.essSel ?? -1,
      gem = (id, extra = "") => {
        const e = ESSENCES[id],
          c = ESSENCE_RARITY[e.rarity].color;
        return `<span class="gem" style="--c:${c}" title="${e.name} — ${e.desc}" ${extra}>${e.name}<small>${e.desc}</small></span>`;
      };
    this.show(
      `<div class="panel essences"><div class="panel-head"><div><span class="tiny">MEMORIES OF THE RIFT</span><h2>Essences</h2></div><button id="es-close">Close [TAB]</button></div>
      <p class="muted">Each weapon holds up to 3 Essences. ${sel >= 0 ? "<b>Now click a weapon to socket the selected gem.</b>" : "Select a gem from your satchel, then a weapon."}</p>
      <div class="ess-weapons">${g.weapons.weapons
        .map(
          (w) =>
            `<div class="ess-weapon" data-w="${w.id}"><b>${WEAPONS[w.id].name}</b><small>LV ${w.level}${w.evolved ? " ★" : ""}</small><div class="sockets">${[0, 1, 2]
              .map((s) => (w.mods?.[s] ? gem(w.mods[s], `data-un="${w.id}:${s}"`) : `<span class="socket empty">empty</span>`))
              .join("")}</div></div>`,
        )
        .join("")}</div>
      <h3>Satchel</h3><div class="ess-inv">${inv.length ? inv.map((id, i) => gem(id, `data-i="${i}" class="gem ${i === sel ? "sel" : ""}"`)).join("") : "<p class='muted'>No loose Essences. Elites, bosses, merchants and altars give them.</p>"}</div></div>`,
    );
    const act = (a, arg) => {
      const msg = g.isGuest ? (g.net?.sendEvent(a, arg), "…") : g.expedition ? g.expedition.eventAction(m, a, arg) : null;
      if (msg && msg !== "…") g.toast(msg, 2, true);
      this.essSel = -1;
      setTimeout(() => this.essences(back), g.isGuest ? 250 : 0);
    };
    for (const el of this.overlay.querySelectorAll("[data-i]"))
      el.onclick = (e) => {
        e.stopPropagation();
        this.essSel = +el.dataset.i;
        this.essences(back);
      };
    for (const el of this.overlay.querySelectorAll("[data-un]"))
      el.onclick = (e) => {
        e.stopPropagation();
        const [w, s] = el.dataset.un.split(":");
        act("unsocket", { w, s: +s });
      };
    for (const el of this.overlay.querySelectorAll("[data-w]"))
      el.onclick = () => {
        if (sel >= 0) act("socket", { i: sel, w: el.dataset.w });
      };
    this.overlay.querySelector("#es-close").onclick = () => {
      this.essSel = -1;
      if (back) back();
      else this.overlay.innerHTML = "";
    };
  }
  toggleEssences() {
    if (this.overlay.querySelector(".essences")) {
      this.essSel = -1;
      if (this.game.state === "chart") return this.chart();
      this.overlay.innerHTML = "";
    } else if (this.game.expedition && !this.overlay.querySelector(".cutscene")) this.essences(this.game.state === "chart" ? () => this.chart() : null);
  }
  /** v3.3 Codex: lifetime Expedition progress and the data-pads you've found. */
  codex() {
    const g = this.game,
      c = g.save.data.codex || { pads: [] },
      stat = (v, l) => `<div><strong>${v || 0}</strong><small>${l}</small></div>`;
    this.show(
      `<div class="panel codex"><div class="panel-head"><div><span class="tiny">EXPEDITION RECORDS</span><h2>Codex</h2></div><button id="back">Back</button></div><div class="result-stats">${stat(c.runs, "EXPEDITIONS")}${stat(c.sectors, "SECTORS CLEARED")}${stat(c.bosses, "WARDENS SLAIN")}${stat(c.loops, "RIFT LOOPS")}${stat(c.extracted, "EXTRACTIONS")}${stat(c.essences, "ESSENCES FOUND")}</div><h3>Data-pads · ${c.pads.length}/${Object.keys(DATAPADS).length}</h3><div class="codex-pads">${Object.entries(DATAPADS)
        .map(([id, p]) => (c.pads.includes(id) ? `<div class="pad"><b>${p.title}</b><p>${p.text}</p></div>` : `<div class="pad locked"><b>??? · undiscovered</b><p>Found in Expedition arenas.</p></div>`))
        .join("")}</div></div>`,
    );
    this.overlay.querySelector("#back").onclick = () => this.menu();
  }
  /** Co-op: shown after you pick while teammates are still choosing. */
  waiting(net) {
    const g = this.game;
    if (g.state !== "upgrade") return;
    this.show(`<div class="panel waiting" style="max-width:420px"><span class="tiny">SQUAD LEVEL ${g.player.level}</span><h2>Waiting for your squad…</h2><p>Teammates are choosing their upgrades. Anyone who takes longer than ${PICK_SECONDS} seconds gets an automatic pick.</p></div>`);
  }
  /** Co-op Esc menu: the world keeps running for everyone. */
  netMenu() {
    const g = this.game,
      host = g.net?.isHost;
    this.show(
      `<div class="panel net-menu" style="max-width:440px"><span class="tiny">${g.net ? g.net.statusLabel() : "CO-OP"}</span><h2>Squad menu</h2><p>The fight continues while this menu is open — online games can't pause.</p><div class="menu-actions"><button class="primary" id="nm-resume">BACK TO THE FIGHT →</button><button id="nm-settings">SETTINGS</button><button id="nm-leave">${host ? "END RUN FOR THE SQUAD (BANK GOLD)" : "LEAVE GAME (BANK GOLD)"}</button></div></div>`,
    );
    const $ = (q) => this.overlay.querySelector(q);
    $("#nm-resume").onclick = () => (this.overlay.innerHTML = "");
    $("#nm-settings").onclick = () => this.settings(() => this.netMenu());
    $("#nm-leave").onclick = () => {
      const net = g.net;
      if (host) g.end(false, true);
      else {
        net?.close();
        this.session = null;
        g.end(false, true);
      }
    };
  }
  /** v3.0: choose which companion wields a newly unlocked weapon (best match pre-selected). */
  assign(w, done, preview = false) {
    const g = this.game,
      you = { id: "player", kind: "player", name: "You (Survivor)", affinity: [] },
      squad = [you, ...g.pets.all()],
      fam = WEAPON_FAMILY[w.id],
      best = g.pets.bestFor(w.id, w);
    this.show(
      `<div class="panel assign"><span class="tiny">EQUIP THE SQUAD · ${fam.toUpperCase()} WEAPON</span><h2>Who wields the ${WEAPONS[w.id].name}?</h2><p>Wield it yourself, or mount it on a companion. Matching a companion's trait adds a bonus.</p><div class="assign-grid">${squad
        .map((c) => {
          const mounts = (c.kind === "player" ? g.weapons.weapons.filter((m) => m.mount === "player") : g.weapons.mountsOf(c)).filter((m) => m !== w).map((m) => WEAPONS[m.id].name),
            match = c.affinity?.includes(fam),
            trait = c.kind === "pet" ? PETS[c.petId].traitDesc : c.kind === "player" ? "Wield it in your own hands, fired from your position." : "Assistant robot: steady aim, never strays.";
          return `<button class="assign-card ${c === best ? "best" : ""}" data-id="${c.id}"><canvas width="64" height="54" aria-hidden="true"></canvas>${c === best ? '<span class="tiny">RECOMMENDED</span>' : ""}<b>${c.name}${c.kind === "pet" ? " · LV" + c.level : ""}</b><small>${match ? "✓ AFFINITY · " : ""}${trait}</small><small class="muted">${mounts.length ? "Carries: " + mounts.join(", ") : "No mounts yet"}</small></button>`;
        })
        .join("")}</div></div>`,
    );
    for (const cv of this.overlay.querySelectorAll(".assign-card canvas")) {
      const c = squad.find((x) => x.id === cv.parentElement.dataset.id),
        ctx = cv.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      if (c.kind === "player") drawHero(ctx, g.player.hero, 32, 48, 0, false, 1, 0);
      else drawVoxel(ctx, voxelFrame(c.model, "idle", 0, 2), 32, 50);
    }
    for (const b of this.overlay.querySelectorAll(".assign-card"))
      b.onclick = () => {
        if (!preview) g.pets.assign(w, b.dataset.id);
        g.toast(`${WEAPONS[w.id].name.toUpperCase()} → ${b.dataset.id === "player" ? "YOU" : g.pets.byId(b.dataset.id).name.toUpperCase()}`, 2, true);
        done(b.dataset.id);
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
    document.querySelector("#command").hidden = true;
    document.querySelector("#arena").classList.remove("playing");
    this.show(
      `<div class="panel" style="max-width:550px"><span class="tiny">${won ? "TRANSMISSION RECEIVED" : extracted ? "EVACUATION CONFIRMED" : "SIGNAL LOST"}</span><h2>${won ? "You survived the night." : extracted ? "Live to fight again." : "The forest remembers."}</h2><p>${g.player.hero.name} · ${STAGES[g.world.biome || g.world.stage].name} · ${g.mode.name}</p><div class="result-stats"><div><strong>${g.kills}</strong><small>ELIMINATIONS</small></div><div><strong>${clock(g.time)}</strong><small>SURVIVED</small></div><div><strong>+${Math.floor(g.runGold)}</strong><small>GOLD BANKED</small></div></div><p class="blackbox">${g.blackbox || ""}</p>${g.rescue ? `<p class="muted">Survivors evacuated this run: <b>${g.rescue.delivered}</b> · Evac Center shelters ${g.save.data.evac?.rescued || 0} · Scrap ${g.save.data.evac?.scrap || 0}</p>` : ""}<div class="menu-actions">${this.session && this.session.phase === "lobby" ? '<button class="primary" id="to-lobby">BACK TO SQUAD LOBBY →</button>' : ""}<button class="${this.session && this.session.phase === "lobby" ? "" : "primary"}" id="retry">DEPLOY AGAIN →</button><button id="to-evac">EVACUATION CENTER</button><button id="home">MAIN MENU</button></div><p>Created by Georgia Rachel · ${g.save.available ? "Progress saved on this device." : "Browser storage unavailable. Keep this tab open to retain progress."}</p></div>`,
    );
    this.overlay.querySelector("#retry").onclick = () => this.select();
    this.overlay.querySelector("#to-lobby")?.addEventListener("click", () => this.lobby());
    this.overlay.querySelector("#to-evac").onclick = () => this.evacCenter();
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
    document.querySelector("#command").hidden = false;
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
  /** v3.1 minimap: squad, bots, bosses, rescue/evac markers and portals within ~700 px. */
  minimap() {
    const g = this.game,
      c = document.querySelector("#minimap");
    if (!c || !g.player) return;
    const ctx = c.getContext("2d"),
      p = g.player,
      R = 700,
      s = c.width / 2 / R,
      dot = (x, y, col, r = 1.5) => {
        const dx = (x - p.x) * s,
          dy = (y - p.y) * s;
        if (Math.abs(dx) > c.width / 2 || Math.abs(dy) > c.height / 2) return;
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(c.width / 2 + dx - r), Math.round(c.height / 2 + dy - r), r * 2, r * 2);
      };
    ctx.fillStyle = "#1e1b24e6";
    ctx.fillRect(0, 0, c.width, c.height);
    let n = 0;
    for (const e of g.enemies.pool)
      if (e.active && (e.boss || e.half)) dot(e.x, e.y, "#ff5a4a", 3);
      else if (e.active && n++ < 180) dot(e.x, e.y, "#7f8a7a88", 0.5);
    for (const o of g.world.obstacles) if (o.active && o.kind === "portal") dot(o.x + o.w / 2, o.y + o.h / 2, "#8de6e0", 2);
    for (const b of g.bots?.list || []) if (!b.dead) dot(b.x, b.y, b.downed ? "#ff9a8a" : "#7cc0f2", 2);
    for (const c2 of g.rescue?.civilians || []) if (c2.state === "following") dot(c2.x, c2.y, "#ffd166", 1.5);
    const blink = ((performance.now() / 300) | 0) % 2;
    for (const m of g.rescue?.markers() || []) if (blink || m.kind === "evac") dot(m.x, m.y, m.color, 3);
    for (const m of g.members || []) if (m.player !== p && !m.player.dead) dot(m.player.x, m.player.y, m.player.downed ? (blink ? "#ff7a6a" : "#ffffff") : TEAM_COLORS[m.slot % 4], 2.5);
    dot(p.x, p.y, "#ffffff", 2);
    ctx.strokeStyle = "#a3e635";
    ctx.strokeRect(0.5, 0.5, c.width - 1, c.height - 1);
  }
  /** v3.2: teammates' health under your own (co-op only). */
  teamHud() {
    const g = this.game,
      el = document.querySelector("#team-hud");
    if (!el) return;
    const mates = (g.members || []).filter((m) => m !== g.local);
    el.hidden = !mates.length;
    if (!mates.length) return;
    const html = mates
      .map((m) => {
        const p = m.player,
          k = Math.max(0, p.hp / p.maxHp),
          tag = m.gone ? "LEFT" : p.dead ? "FALLEN" : p.downed ? `DOWN ${Math.ceil(p.downTime)}s` : `${Math.ceil(p.hp)}`;
        return `<div class="mate ${p.downed ? "down" : ""} ${p.dead ? "dead" : ""}"><b style="color:${TEAM_COLORS[m.slot % 4]}">${m.name}</b><span class="bar"><i style="width:${p.dead ? 0 : Math.round(k * 100)}%"></i></span><small>${tag}</small></div>`;
      })
      .join("");
    if (html !== this.lastTeam) el.innerHTML = this.lastTeam = html;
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
      sh = this.game.weapons?.shield,
      shield = sh?.max ? `<span class="slot shield-pips" title="Aegis Shield charges" style="--tier:#8de6ff">${"◆".repeat(sh.charges)}${"◇".repeat(Math.max(0, sh.max - sh.charges))}</span>` : "",
      html =
        slot("armor", "AR") +
        slot("helmet", "HM") +
        shield +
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
    document.querySelector("#level").textContent = `LV ${p.level}${p.capped ? " · MAX" : ""}`;
    document.querySelector("#xp-fill").style.width =
      `${Math.min(100, (100 * p.xp) / p.need)}%`;
    let key =
      g.weapons.weapons
        .map((w) => w.id + w.level + w.evolved + w.disabled + w.mount)
        .join(",") + JSON.stringify(p.passives);
    if (force || key !== this.lastLoadout) {
      this.lastLoadout = key;
      const holder = (w) => {
        if (w.mount === "self") return "BOT";
        if (w.mount === "player") return "YOU";
        const c = g.pets?.ownerOf(w);
        return c ? c.name.split(" ").pop().toUpperCase() : "";
      };
      document.querySelector("#loadout").innerHTML =
        g.weapons.weapons
          .map(
            (w) =>
              `<span>${w.disabled ? "STOLEN: " : ""}${w.evolved ? WEAPONS[w.id].evolved : WEAPONS[w.id].name} ${w.evolved ? "★" : w.level + "/5"}${holder(w) ? ` <i>· ${holder(w)}</i>` : ""}</span>`,
          )
          .join("") +
        Object.entries(p.passives)
          .map(([id, lv]) => `<span>${PASSIVES[id].name} ${lv}</span>`)
          .join("");
    }
    this.gearSlots(p);
    this.minimap();
    this.teamHud();
    this.dock();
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
    document.querySelector("#command").textContent = `[Q] Stance: ${g.stance === "hunt" ? "HUNT" : "GUARD"}`;
    document.querySelector("#interact").textContent = g.expedition ? `[F] Interact · ◆ ${g.shards || 0} shards` : `[F] Activate portal · ${p.keys} keys`;
    document.querySelector("#mission-info").textContent =
      `${g.expedition ? g.expedition.hudLine() : `${STAGES[g.world.biome || g.world.stage].name} · RUN ${clock(g.time)} · ${g.time >= g.mode.duration ? "FINAL BOSS" : "NEXT BOSS " + clock(g.director.nextSpawn)}`}${p.fireBuff > 0 ? " · RAPID FIRE" : ""}${p.immunity > 0 ? " · IMMUNE" : ""}${g.net ? " · " + g.net.statusLabel() : ""}`;
    let dash = document.querySelector("#dash");
    dash.textContent =
      p.dashCooldown > 0 ? Math.ceil(p.dashCooldown) + "s" : "Dash";
  }
}


/** 16×16 pixel icons for dock cards (weapon / passive / class skill / heal / gold). */
function drawIcon(cv, key) {
  const ctx = cv.getContext("2d"),
    [type, id] = key.split(":"),
    R = (x, y, w, h, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };
  ctx.clearRect(0, 0, 16, 16);
  const col = WEAPONS[id]?.color || "#a3e635";
  if (type === "weapon") {
    R(2, 7, 11, 2, col);
    R(11, 5, 2, 6, col);
    R(3, 9, 3, 4, "#5b4a3a");
    R(12, 6, 3, 1, "#ffffff");
  } else if (type === "passive") {
    R(6, 2, 4, 12, "#8de6ff");
    R(2, 6, 12, 4, "#8de6ff");
    R(7, 3, 2, 10, "#e8fbff");
  } else if (type === "class") {
    R(4, 2, 8, 12, "#ffb05e");
    R(6, 4, 4, 4, "#fff0bd");
    R(5, 10, 6, 2, "#c46a2a");
  } else if (type === "heal") {
    R(6, 2, 4, 12, "#e8806c");
    R(2, 6, 12, 4, "#e8806c");
  } else {
    R(4, 4, 8, 8, "#e3c26b");
    R(6, 6, 4, 4, "#fff3b8");
  }
}
