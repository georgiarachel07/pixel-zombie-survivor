import { Player } from "./Player.js?v=3.3.0";
import { EnemyManager } from "./EnemyManager.js?v=3.3.0";
import { WeaponSystem } from "./WeaponSystem.js?v=3.3.0";
import { PickupManager } from "./PickupManager.js?v=3.3.0";
import { FXManager } from "./FXManager.js?v=3.3.0";
import { World } from "./World.js?v=3.3.0";
import { Save } from "./Save.js?v=3.3.0";
import { UI } from "./UI.js?v=3.3.0";
import { AudioManager } from "./Audio.js?v=3.3.0";
import { Input } from "./Input.js?v=3.3.0";
import { ClassSkills } from "./ClassSkills.js?v=3.3.0";
import { BossDirector } from "./BossDirector.js?v=3.3.0";
import { drawHero, drawSprite } from "./Sprites.js?v=3.3.0";
import { HEROES, MODES, PORTAL_ROUTE, DIFFICULTY } from "./data.js?v=3.3.0";
import { AmbientManager } from "./AmbientManager.js?v=3.3.0";
import { Multiplayer } from "./Multiplayer.js?v=3.3.0";
import { Weather } from "./Weather.js?v=3.3.0";
import { PetManager } from "./PetManager.js?v=3.3.0";
import { RobotManager } from "./RobotManager.js?v=3.3.0";
import { STANCES } from "./data.js?v=3.3.0";
import { StoryManager } from "./StoryManager.js?v=3.3.0";
import { BotManager, PLAYER_BLEEDOUT, REVIVE_TIME } from "./BotManager.js?v=3.3.0";
import { OnlineSession, RemoteInput } from "./net/OnlineSession.js?v=3.3.0";
import { Expedition } from "./Expedition.js?v=3.3.0";
import { RescueManager } from "./RescueManager.js?v=3.3.0";
import { prewarm, PREWARM_KEYS } from "./FXManager.js?v=3.3.0";

export class Game {
  constructor() {
    this.canvas = document.querySelector("#game");
    this.ctx = this.canvas.getContext("2d", { alpha: false });
    this.canvas.width = 640;
    this.canvas.height = 360;
    this.ctx.imageSmoothingEnabled = false;
    this.state = "menu";
    this.save = new Save();
    this.audio = new AudioManager(this.save);
    this.input = new Input(this);
    this.fx = new FXManager();
    this.fx.settings = this.save.data.settings;
    this.world = new World("forest");
    this.ui = new UI(this);
    this.expanded = false;
    this.time = 0;
    this.kills = 0;
    this.runGold = 0;
    this.lastTime = 0;
    this.accumulator = 0;
    this.uiClock = 0;
    this.ambientTime = 0;
    this.toastTime = 0;
    this.errors = [];
    this.multiplayer = new Multiplayer(this);
    this.story = new StoryManager(this);
    this.ui.menu();
    // Loading screen: bake PixelFX animations behind a progress bar so the first potion/robot/portal
    // never hitches. The splash also hides after 6 s no matter what, so the menu is never blocked.
    const splash = document.querySelector("#splash"),
      bar = splash?.querySelector("i"),
      hide = () => splash?.classList.add("is-gone");
    setTimeout(hide, 6000);
    prewarm(PREWARM_KEYS, (done, total) => {
      if (bar) bar.style.width = `${Math.round((100 * done) / total)}%`;
      if (done >= total) setTimeout(hide, 250);
    });
    // Installable/offline play: register the service worker on https or localhost only.
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "127.0.0.1" || location.hostname === "localhost"))
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    // Browsers require a gesture before audio; the menu theme starts on the first click or key press.
    const wake = () => {
      if (this.audio.music) this.audio.unlock().catch(() => {});
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    const bye = () => {
      this.multiplayer.leave(true);
      this.net?.close();
      if (this.lobbyNet !== this.net) this.lobbyNet?.close();
    };
    window.addEventListener("beforeunload", bye);
    window.addEventListener("pagehide", bye);
    this.resizeObserver = new ResizeObserver((entries) => {
      let { width, height } = entries[0].contentRect;
      let ratio = width / height;
      this.canvas.width = ratio < 1 ? 480 : 640;
      this.canvas.height = Math.round(this.canvas.width / ratio);
      this.ctx.imageSmoothingEnabled = false;
    });
    this.resizeObserver.observe(document.querySelector("#arena"));
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }
  /** v3.2: what a survivor brings into a run (online guests send this to the host). */
  localProfile(heroId) {
    const d = this.save.data;
    return {
      id: "local",
      name: (this.netName || "Survivor").toUpperCase(),
      hero: heroId,
      shop: d.shop,
      facilities: d.evac?.facilities || {},
      pets: [...(d.pets?.loadout || ["hound"])],
      petLevels: { ...(d.pets?.owned || {}) },
    };
  }
  newWorld(stage, seed) {
    const w = new World(stage, seed);
    w.base = w.obstacles.slice(); // generation-time props (online: destroyed ones are synced by index)
    return w;
  }
  /** A squad member: a survivor plus everything they bring (Unit-7, kennel pets, arsenal, class skill). */
  makeMember(slot, prof, remote = false) {
    const hero = HEROES.find((h) => h.id === prof.hero) || HEROES[0],
      fac = prof.facilities || {},
      pl = new Player(hero, prof.shop || {});
    // v3.1 Evacuation Center facilities feed permanent run bonuses.
    pl.maxHp += (fac.infirmary || 0) * 10;
    pl.hp = pl.maxHp;
    pl.healBonus = 1 + (fac.infirmary || 0) * 0.1;
    pl.attack *= 1 + (fac.armory || 0) * 0.04;
    pl.baseArmor += fac.walls || 0;
    if (fac.forge >= 5) {
      pl.equip("armor", 1);
      pl.equip("helmet", 1);
    }
    const m = {
      id: prof.id || `p${slot}`,
      slot,
      name: prof.name || hero.name,
      profile: prof,
      player: pl,
      input: remote ? new RemoteInput() : this.input,
      remote,
      stance: "guard",
      petLevels: prof.petLevels || null,
    };
    pl.member = m;
    return m;
  }
  attachSystems(m) {
    // v3.0 squad: the Assistant Robot and the kennel pets deploy first so every weapon has a wielder.
    m.robots = new RobotManager(this, m);
    m.pets = new PetManager(this, m.profile.pets || null, m);
    m.weapons = new WeaponSystem(this, m);
    if (m.player.hero.id === "paladin") m.weapons.add("holy");
    m.skills = new ClassSkills(this, m);
  }
  /** The local survivor's systems are also reachable as game.player / game.weapons / … (HUD, tests, tools). */
  alias() {
    const m = this.local;
    this.player = m.player;
    this.robots = m.robots;
    this.pets = m.pets;
    this.weapons = m.weapons;
    this.skills = m.skills;
  }
  /** Players the horde can chase (downed survivors still draw aggro; the fallen do not). */
  targetPlayers() {
    const t = this.members ? this.members.filter((m) => !m.player.dead).map((m) => m.player) : [];
    return t.length ? t : [this.player];
  }
  /** Can anyone still pick this survivor up? A standing teammate or a standing squad bot. */
  canRevive(pl) {
    return (this.members || []).some((m) => m.player !== pl && !m.player.downed && !m.player.dead) || !!this.bots?.canRevivePlayer?.();
  }
  onDowned(pl) {
    if (this.net?.isHost && this.members.length > 1)
      return this.net.tell(pl.member, "YOU'RE DOWN · HOLD ON, YOUR SQUAD IS COMING", `${pl.member?.name || "A TEAMMATE"} IS DOWN · STAND OVER THEM TO REVIVE`);
    if (pl === this.player) this.toast("YOU'RE DOWN · HOLD ON, YOUR SQUAD IS COMING", 3);
    else this.toast(`${pl.member?.name || "A TEAMMATE"} IS DOWN · GET TO THEM [STAND CLOSE]`, 3);
  }
  /** A survivor bled out (or went down with no one left to help). Solo: the run ends. Co-op: they spectate. */
  playerDied(pl) {
    if (!this.members || this.members.length < 2) return this.end(false);
    pl.dead = true;
    pl.downed = false;
    pl.hp = 0;
    if (this.net?.isHost) this.net.tell(pl.member, "YOU FELL · SPECTATING YOUR SQUAD", `${pl.member?.name || "A TEAMMATE"} FELL`);
    else this.toast(pl === this.player ? "YOU FELL · SPECTATING YOUR SQUAD" : `${pl.member?.name || "A TEAMMATE"} FELL`, 3);
    this.fx.ring(pl.x, pl.y, 30, "#c0392b", 0.8);
    if (!this.members.some((m) => !m.player.dead && !(m.player.downed && !this.canRevive(m.player)))) this.end(false);
  }
  reviveMember(pl, helper) {
    pl.downed = false;
    pl.revive = 0;
    pl.hp = Math.round(pl.maxHp * 0.35);
    pl.invulnerable = 2;
    if (this.net?.isHost) this.net.tell(pl.member, `${helper.name} GOT YOU UP`, `${helper.name} GOT ${pl.member?.name || "A TEAMMATE"} UP`);
    else this.toast(`${helper.name} GOT ${pl === this.player ? "YOU" : pl.member?.name || "A TEAMMATE"} UP`, 2.5);
    this.fx.ring(pl.x, pl.y, 26, "#a6db97", 0.7);
  }
  /** Team XP is shared: everyone levels together and each survivor picks their own upgrade. */
  teamLevelUp() {
    this.player.levelUp();
    for (const m of this.members)
      if (m.player !== this.player) {
        m.player.level = this.player.level;
        if (!m.player.dead && !m.player.downed) m.player.hp = Math.min(m.player.maxHp, m.player.hp + 8);
      }
    // v3.3: no pause — each survivor gets a pick queued in the side dock and chooses on the move
    for (const m of this.members) if (!m.gone && !m.player.dead) m.pendingPicks = (m.pendingPicks || 0) + 1;
    this.audio.effect("level");
    this.fx.ring(this.player.x, this.player.y, 34, "#a3e635", 0.6);
    this.fx.emit("holy", this.player.x, this.player.y, 0, 0, true);
    this.toast(`LEVEL ${this.player.level}${this.player.capped ? " · MAX" : ""} · PICK AN UPGRADE [1] [2] [3]`, 2);
    this.ui.dock?.(true);
  }
  /** Apply an upgrade pick for a squad member (local dock, or a guest's pick relayed to the host). */
  applyPick(m, c, mount = null) {
    if (!m || !c) return null;
    const isNew = c.type === "weapon" && !m.weapons.weapons.some((w) => w.id === c.id);
    m.weapons.choose(c);
    const w = isNew ? m.weapons.weapons.find((x) => x.id === c.id) : null;
    if (w && mount && mount !== "auto" && w.mount !== "self" && (mount === "player" || m.pets.byId(mount))) m.pets.assign(w, mount);
    m.pendingPicks = Math.max(0, (m.pendingPicks || 0) - 1);
    m.offer = null;
    return w;
  }
  /**
   * opts (v3.2 co-op): { profiles, localSlot, seed, net, guest, bots, difficulty }.
   * Without opts this is the classic solo run.
   */
  async start(heroId, stage, modeId, opts = {}) {
    let hero = HEROES.find((h) => h.id === heroId);
    if (!hero || (!opts.profiles && hero.unlock && this.save.data.totalGold < hero.unlock)) return;
    this.modeId = modeId;
    this.mode = MODES[modeId];
    this.difficulty = DIFFICULTY[opts.difficulty || this.save.data.settings.difficulty] || DIFFICULTY.normal;
    this.net = opts.net || null;
    this.isGuest = !!opts.guest;
    const profiles = opts.profiles || [this.localProfile(heroId)],
      localSlot = opts.localSlot || 0;
    this.members = profiles.map((pr, i) => this.makeMember(i, pr, i !== localSlot));
    this.local = this.members[localSlot];
    this.player = this.local.player;
    const fac = this.local.profile.facilities || {};
    this.facilities = fac;
    this.forgeBonus = fac.forge || 0;
    // More survivors → a thicker horde and tougher bosses.
    this.coopScale = 1 + (this.members.length - 1) * 0.45;
    // v3.3 Expedition (roguelike node chart) or Classic timed modes
    this.scaling = null;
    this.shards = 0;
    this.camPan = null;
    this.expedition = this.mode.expedition ? new Expedition(this, stage, opts.seed !== undefined ? seededRand(opts.seed) : Math.random) : null;
    this.world = this.newWorld(stage, opts.seed);
    const n = this.members.length;
    this.members.forEach((m, i) => {
      const s = this.world.safePoint(2048 + (i - (n - 1) / 2) * 30, 2048, m.player.radius);
      m.player.x = s.x;
      m.player.y = s.y;
    });
    const spawn = this.player;
    this.fx = new FXManager();
    this.fx.settings = this.save.data.settings;
    this.enemies = new EnemyManager(this);
    this.pickups = new PickupManager(this);
    this.stance = this.stance || "guard";
    for (const m of this.members) this.attachSystems(m);
    this.local.stance = this.stance;
    this.alias();
    // Squad bots fill the empty slots of a four-survivor team.
    const maxBots = (fac.barracks || 0) >= 2 ? 3 : 2,
      wanted = Math.min(maxBots, opts.bots ?? this.save.data.settings.squadBots ?? 2);
    this.bots = new BotManager(this, Math.max(0, Math.min(wanted, 4 - n)));
    for (const b of this.bots.list) b.armor += fac.walls || 0;
    this.rescue = new RescueManager(this);
    if (this.expedition) this.rescue.timer = Infinity;
    this.director = new BossDirector(this);
    this.ambient = new AmbientManager(this);
    this.weather = new Weather(this);
    this.audio.setTrack("stage");
    this.fx.play("warp-in", spawn.x, spawn.y, { priority: true });
    this.kills = 0;
    this.runGold = 0;
    this.time = 0;
    this.accumulator = 0;
    this.banked = false;
    this.state = "playing";
    this.input.clear();
    this.ui.begin();
    this.net?.onStart?.(this);
    if (this.expedition) this.save.codexAdd?.("runs");
    if (this.expedition && !this.isGuest) this.expedition.openChart();
    this.toast(n > 1 ? `SQUAD OF ${n} SURVIVORS · STICK TOGETHER` : this.story.dispatch(), 5);
    this.story.banner(stage);
    try {
      await this.audio.unlock();
    } catch {
      this.toast("AUDIO UNAVAILABLE · THE GAME IS STILL PLAYABLE", 3);
    }
  }
  enterPortal(world, portal) {
    const activeBoss = this.enemies.pool.find((e) => e.active && (e.boss || e.half)),
      players = this.members.map((m) => m.player);
    let point;
    if (activeBoss) {
      point = world.safePoint(2048, 1024, this.player.radius);
      activeBoss.x = 2048;
      activeBoss.y = 900;
      world.arenaActive = true;
      this.toast("PORTAL TRANSIT · BOSS ARENA", 3);
    } else {
      const next = PORTAL_ROUTE[(PORTAL_ROUTE.indexOf(world.stage) + 1) % PORTAL_ROUTE.length];
      this.world = this.newWorld(next);
      point = this.world.safePoint(2048, 2048, this.player.radius);
      this.ambient?.reset();
      this.weather?.onStage();
      this.toast(`PORTAL TRANSIT · ${next.toUpperCase()}`, 3);
      this.story.banner(next);
      // the squad and anyone being escorted come through the rift too
      for (const b of this.bots?.list || []) {
        b.x = point.x + (Math.random() - 0.5) * 40;
        b.y = point.y + 20;
      }
      for (const c of this.rescue?.following || []) {
        c.x = point.x;
        c.y = point.y + 26;
      }
      if (this.rescue) this.rescue.evac = null;
    }
    // every survivor (and their companions) transits together
    for (const m of this.members) m.tp = ((m.tp || 0) + 1) & 255; // guests snap to their new spot
    players.forEach((pl, i) => {
      const s = (activeBoss ? world : this.world).safePoint(point.x + (i - (players.length - 1) / 2) * 26, point.y, pl.radius);
      pl.x = s.x;
      pl.y = s.y;
    });
    for (const m of this.members)
      for (const c of [...(m.robots?.list || []), ...(m.pets?.list || [])]) {
        c.x = m.player.x + (c.slot?.x || 0);
        c.y = m.player.y + (c.slot?.y || 0);
      }
    // Stage transition: white-out flash, warp-in beam at the arrival point.
    this.fx.flash = 0.35;
    this.fx.play("warp-in", this.player.x, this.player.y, { priority: true });
    this.fx.emit("holy", this.player.x, this.player.y, 0, 0, true);
    this.fx.shake = 3;
    this.audio.effect("portal");
  }
  /** Q: tactical command. GUARD keeps the squad tight; HUNT sends companions after nearby zombies. */
  cycleStance() {
    if (this.state !== "playing") return;
    this.stance = this.stance === "guard" ? "hunt" : "guard";
    if (this.local) this.local.stance = this.stance;
    this.net?.press?.("stance", this.stance);
    const st = STANCES[this.stance];
    this.toast(`COMMAND · ${st.name} · ${st.desc.toUpperCase()}`, 2);
    this.fx.ring(this.player.x, this.player.y, st.leash, this.stance === "hunt" ? "#ffb05e" : "#8de6ff", 0.6);
    this.audio.effect("coin");
  }
  togglePause(auto = false) {
    // Online the world keeps running for everyone: Esc only opens the menu, and focus loss is ignored.
    if (this.net) {
      if (auto) return;
      if (this.ui.overlay.querySelector(".net-menu")) this.ui.overlay.innerHTML = "";
      else if (this.state === "playing") this.ui.netMenu();
      return;
    }
    if (this.state === "playing") {
      this.state = "paused";
      this.input.clear();
      this.ui.pause();
    } else if (this.state === "paused") {
      this.ui.overlay.innerHTML = "";
      this.state = "playing";
      this.input.clear();
      this.accumulator = 0;
    }
    this.audio.suspended = this.state === "paused";
  }
  toast(text, seconds = 2.5, local = false) {
    document.querySelector("#toast").textContent = text;
    this.toastTime = seconds;
  }
  end(won, extracted = false) {
    if (this.banked || !this.player) return;
    this.banked = true;
    this.net?.onEnd?.(won, extracted);
    this.state = "ended";
    this.input.clear();
    if (won || extracted) this.evacuated = this.rescue?.extractFollowers() || 0;
    this.blackbox = this.story?.blackbox(won, extracted);
    this.runGold = Math.floor((this.runGold + (won ? 100 * this.mode.mult : 0)) * (this.difficulty?.gold || 1));
    this.save.bank(this.runGold, this.kills);
    this.audio.suspended = false;
    this.audio.setBoss(false);
    this.ui.result(won, extracted);
    this.toastTime = 0;
    document.querySelector("#toast").textContent = "";
  }
  update(dt) {
    this.time += dt;
    for (const m of this.members) {
      if (m.player.dead) continue;
      m.player.update(dt, m.input, this.world);
      // online teammates move on their own screens; the host validates and applies their position
      if (m.remote) this.net?.applyRemoteMove?.(m, dt);
    }
    if (!this.expedition) this.director.update();
    this.world.update(dt, this);
    if (this.state !== "playing") return;
    this.expedition?.update(dt);
    if (this.state !== "playing") return;
    for (const m of this.members) {
      if (m.player.dead) continue;
      m.robots.update(dt);
      m.pets.update(dt);
    }
    this.bots.update(dt);
    this.rescue.update(dt);
    for (const m of this.members) {
      const p = m.player;
      if (!p.downed || p.dead) continue;
      p.downTime -= dt;
      // teammates revive by standing over a downed survivor
      const helper = this.members.find((o) => o !== m && !o.player.downed && !o.player.dead && Math.hypot(o.player.x - p.x, o.player.y - p.y) < 26);
      if (helper) {
        p.revive = (p.revive || 0) + dt;
        if (p.revive >= REVIVE_TIME) this.reviveMember(p, helper);
      }
      if (p.downed && (p.downTime <= 0 || !this.canRevive(p))) {
        this.playerDied(p);
        if (this.state !== "playing") return;
      }
    }
    // [E] is context-sensitive: rescue a cleared survivor, talk to a nearby bot, else class skill.
    for (const m of this.members) {
      const In = m.input,
        p = m.player;
      if (p.downed || p.dead) {
        In.skill = false;
        continue;
      }
      if (In.skill) {
        if (this.expedition?.interact(m)) In.skill = false;
        else if (this.rescue.interact(p)) In.skill = false;
        else {
          const b = this.bots.talkTarget(p);
          if (b) {
            this.bots.talk(b);
            In.skill = false;
          }
        }
      }
    }
    for (const m of this.members) if (!m.player.dead) m.skills.update(dt);
    this.enemies.update(dt);
    if (this.state !== "playing") return;
    for (const m of this.members) {
      if (m.player.dead) continue;
      m.weapons.update(dt);
      if (this.state !== "playing") return;
    }
    this.pickups.update(dt);
    this.ambient.update(dt);
    this.weather.update(dt);
    if (this.state !== "playing") return;
    this.fx.update(dt);
    if (this.player.xp >= this.player.need) this.teamLevelUp();
    if (
      this.time >= this.mode.duration &&
      this.state === "playing" &&
      (this.modeId === "speedrun" ||
        !this.enemies.pool.some((e) => e.active && (e.boss || e.half)))
    )
      this.end(this.modeId !== "speedrun");
    this.audio.intensity = Math.min(1, this.enemies.count / 350);
  }
  /** One frame of simulation (separate from drawing so an online host keeps ticking in a background tab). */
  step(dt) {
    if (this.toastTime > 0) {
      this.toastTime -= dt;
      if (this.toastTime <= 0) document.querySelector("#toast").textContent = "";
    }
    if (this.isGuest) {
      if (this.state === "playing" || this.state === "upgrade") this.net?.guestFrame(dt);
    } else if (this.state === "playing") {
      this.accumulator += dt;
      let steps = 0;
      while (this.accumulator >= 1 / 60 && steps++ < 5 && this.state === "playing") {
        this.update(1 / 60);
        this.accumulator -= 1 / 60;
      }
      if (this.state !== "playing" || steps >= 5) this.accumulator = 0;
    }
    this.net?.hostFrame?.(dt);
    if (this.state !== "menu") this.ui.dock?.();
    const charting = this.state === "chart" || this.state === "cutscene" || (this.state === "playing" && !!this.ui.overlay.childElementCount);
    if (charting !== this.charting) {
      this.charting = charting;
      document.querySelector("#arena")?.classList.toggle("charting", charting);
    }
    if (this.state === "playing" || (this.net && this.state === "upgrade")) {
      this.uiClock += dt;
      if (this.uiClock > 0.1) {
        this.uiClock = 0;
        this.ui.update();
      }
    }
  }
  frame(now) {
    now = performance.now();
    this.lastPaint = now;
    let dt = this.lastTime ? Math.min(0.1, Math.max(0, now - this.lastTime) / 1000) : 0;
    this.lastTime = now;
    this.ambientTime += dt;
    try {
      this.step(dt);
      this.draw();
    } catch (error) {
      console.error(error);
      this.errors.push(error.message);
      if (this.state === "playing" && !this.net) {
        this.state = "paused";
        this.toast("GAME PAUSED · SEE CONSOLE FOR DIAGNOSTICS", 8);
        this.ui.pause();
      }
    }
    requestAnimationFrame(this.frame);
  }
  /** Background-tab tick for an online host (requestAnimationFrame stops when the tab is hidden). */
  backgroundTick(now) {
    let dt = this.lastTime ? Math.min(0.1, Math.max(0, now - this.lastTime) / 1000) : 0;
    this.lastTime = now;
    this.ambientTime += dt;
    try {
      this.step(dt);
    } catch (error) {
      console.error(error);
      this.errors.push(error.message);
    }
  }
  draw() {
    const ctx = this.ctx,
      w = this.canvas.width,
      h = this.canvas.height;
    let p = this.player,
      ambient = this.state === "menu",
      view = p?.dead ? this.members?.find((m) => !m.player.dead)?.player || p : p,
      cx = ambient
        ? 1800 + Math.sin(this.ambientTime * 0.06) * 15
        : view
          ? view.x - w / 2
          : 1800,
      cy = ambient ? 1850 : view ? view.y - h / 2 : 1850;
    // cutscene camera pan (eases up toward the portal and holds)
    if (this.camPan && !ambient) {
      this.camPan.t = Math.min(1, this.camPan.t + 1 / 90);
      const k = 1 - (1 - this.camPan.t) ** 3;
      cy += this.camPan.dy * k;
    }
    ctx.save();
    let shake = this.fx.reduced || this.save.data.settings.shake === false ? 0 : this.fx.shake;
    if (shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * shake,
        (Math.random() - 0.5) * shake,
      );
    }
    this.world.draw(ctx, cx, cy, w, h, this.ambientTime);
    if (!ambient && p) this.weather?.drawGround(ctx, cx, cy, w, h);
    if (!ambient && p) {
      this.pickups.draw(ctx, cx, cy, this.ambientTime, w, h);
      this.expedition?.draw(ctx, cx, cy, this.ambientTime);
      this.rescue.draw(ctx, cx, cy, this.ambientTime);
      this.fx.drawPlayed(ctx, cx, cy, true);
      this.enemies.draw(ctx, cx, cy, this.ambientTime, w, h);
      const live = this.members.filter((m) => !m.player.dead);
      for (const m of live) m.pets.draw(ctx, cx, cy, this.time);
      this.bots.draw(ctx, cx, cy, this.time);
      for (const m of live) this.drawSurvivor(ctx, m, cx, cy);
      for (const m of live) {
        m.weapons.draw(ctx, cx, cy, this.time);
        m.robots.draw(ctx, cx, cy, this.time);
        m.skills.draw(ctx, cx, cy, this.time);
      }
      this.ambient.draw(ctx, cx, cy, this.ambientTime, w, h);
      this.fx.draw(ctx, cx, cy);
      if (!p.dead && p.dashCooldown <= 0) {
        ctx.fillStyle = "#e1c681";
        ctx.fillRect(p.x - cx - 5, p.y - cy + 11, 10, 1);
      }
    } else {
      for (let i = 0; i < 10; i++) {
        let x = 370 + ((i * 89) % 220),
          y = 100 + ((i * 59) % 225);
        drawSprite(
          ctx,
          "zombie",
          ["#617656", "#84906b", "#637e6b"][i % 3],
          x + Math.sin(this.ambientTime * 0.3 + i) * 10,
          y + Math.cos(this.ambientTime * 0.2 + i) * 6,
          this.ambientTime + i,
          true,
          0.9,
          -1,
        );
      }
      drawSprite(
        ctx,
        "hero",
        "#84a877",
        410,
        225,
        this.ambientTime,
        false,
        1,
        1,
      );
      ctx.strokeStyle = "#e3cc7c44";
      ctx.beginPath();
      ctx.ellipse(410, 224, 48, 20, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#d6d2a155";
      for (let i = 0; i < 5; i++) ctx.fillRect(430 + i * 18, 210 - i * 4, 3, 1);
    }
    this.world.drawAtmosphere(ctx, cx, cy, w, h, this.ambientTime);
    if (!ambient && p) this.weather?.drawOverlay(ctx, w, h, this.ambientTime);
    const v = ctx.createRadialGradient(
      w / 2,
      h / 2,
      h * 0.2,
      w / 2,
      h / 2,
      w * 0.65,
    );
    v.addColorStop(0, "#08120c00");
    v.addColorStop(1, "#030a08c9");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    if (!ambient && p) {
      this.world.drawWaypoint(ctx, cx, cy, w, h, this.ambientTime);
      for (const m of [...(this.rescue?.markers() || []), ...(this.expedition?.markers() || [])]) drawIndicator(ctx, m, cx, cy, w, h, this.ambientTime);
      for (const m of this.members || [])
        if (m !== this.local && !m.player.dead)
          drawIndicator(ctx, { x: m.player.x, y: m.player.y, color: m.player.downed ? "#ff7a6a" : SLOT_COLORS[m.slot % 4], label: m.player.downed ? m.name + " DOWN" : m.name }, cx, cy, w, h, this.ambientTime);
    }
    if (this.fx.flash > 0 && !this.fx.reduced) {
      ctx.fillStyle = `rgba(255,240,218,${this.fx.flash * 1.5})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }
  drawSurvivor(ctx, m, cx, cy) {
    const p = m.player,
      W = m.weapons;
    const holy = W.weapons.find((x) => x.id === "holy");
    if (holy) {
      ctx.strokeStyle = "#e4d89766";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const radius = 62 * (1 + (holy.level - 1) * 0.1);
      ctx.ellipse(p.x - cx, p.y - cy, radius, radius * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (p.downed) {
      ctx.save();
      ctx.translate(Math.round(p.x - cx), Math.round(p.y - cy));
      ctx.rotate(Math.PI / 2);
      drawHero(ctx, p.hero, 0, 0, this.time, false, 1, 0);
      ctx.restore();
      ctx.fillStyle = "#18261f";
      ctx.fillRect(p.x - cx - 14, p.y - cy - 26, 28, 3);
      ctx.fillStyle = "#c0392b";
      ctx.fillRect(p.x - cx - 14, p.y - cy - 26, 28 * Math.max(0, p.downTime / PLAYER_BLEEDOUT), 3);
      ctx.fillStyle = "#a6db97";
      ctx.fillRect(p.x - cx - 14, p.y - cy - 22, 28 * Math.min(1, (p.revive || 0) / REVIVE_TIME), 2);
      if (m !== this.local && ((this.time * 3) | 0) % 2) {
        ctx.font = "bold 8px monospace";
        ctx.fillStyle = "#ffd4cc";
        ctx.fillText("REVIVE ME!", p.x - cx - 22, p.y - cy - 30);
      }
    } else {
      const prim = W.primary,
        holding = !!prim && prim.mount === "player" && !prim.disabled;
      drawHero(ctx, p.hero, p.x - cx, p.y - cy, this.time, p.moving, 1, p.aimAngle, p.invulnerable > 0.1 && p.invulnerable < 0.4 && ((this.time * 12) | 0) % 2 === 0, {
        entity: p,
        holding,
        hurt: p.invulnerable > 0.4 ? (p.invulnerable - 0.4) / 0.25 : 0,
        dash: p.dashTimer > 0 ? [p.lastX, p.lastY] : null,
      });
    }
    if (this.members.length > 1) {
      // teammate tag: callsign + health
      const x = Math.round(p.x - cx),
        y = Math.round(p.y - cy) - (p.downed ? 40 : 34),
        label = m === this.local ? "YOU" : m.name;
      ctx.font = "bold 8px monospace";
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = "#0c1410aa";
      ctx.fillRect(x - tw / 2 - 2, y - 7, tw + 4, 9);
      ctx.fillStyle = SLOT_COLORS[m.slot % SLOT_COLORS.length];
      ctx.fillText(label, x - tw / 2, y);
      if (!p.downed) {
        ctx.fillStyle = "#18261f";
        ctx.fillRect(x - 10, y + 3, 20, 2);
        ctx.fillStyle = p.hp < p.maxHp * 0.35 ? "#e8806c" : "#9fd6a0";
        ctx.fillRect(x - 10, y + 3, 20 * Math.max(0, p.hp / p.maxHp), 2);
      }
    }
  }
}
/** Seeded RNG so every co-op client builds the same expedition from the shared seed. */
function seededRand(seed) {
  let a = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const SLOT_COLORS = ["#ffe08a", "#8de6ff", "#ff9ecf", "#b4f08a"];
/** Edge-of-screen arrow + label for an off-screen objective (rescues, evac beacons). */
function drawIndicator(ctx, m, cx, cy, w, h, time) {
  const tx = m.x - cx,
    ty = m.y - cy;
  if (tx > 20 && ty > 20 && tx < w - 20 && ty < h - 20) return;
  const mx = w / 2,
    my = h / 2,
    a = Math.atan2(ty - my, tx - mx),
    k = Math.min((w / 2 - 26) / Math.abs(Math.cos(a) || 1e-6), (h / 2 - 26) / Math.abs(Math.sin(a) || 1e-6)),
    ax = mx + Math.cos(a) * k,
    ay = my + Math.sin(a) * k,
    pulse = 1 + Math.sin(time * 7) * 0.18;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(a);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = "#1e1b24dd";
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(-8, -9);
  ctx.lineTo(-8, 9);
  ctx.fill();
  ctx.fillStyle = m.color;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-6, -6);
  ctx.lineTo(-6, 6);
  ctx.fill();
  ctx.restore();
  ctx.font = "bold 8px monospace";
  ctx.fillStyle = m.color;
  const dist = Math.round(Math.hypot(tx - mx, ty - my) / 16);
  ctx.fillText(`${m.label} ${dist}m`, Math.max(4, Math.min(w - 54, ax - 22)), Math.max(10, Math.min(h - 4, ay + (ay > h / 2 ? -14 : 18))));
}
const game = new Game();
// Local QA hook (only on a localhost dev server with ?qa): lets automated two-tab tests drive the game.
if (/[?&]qa\b/.test(location.search) && ["127.0.0.1", "localhost"].includes(location.hostname)) window.__deadwood = game;
// Read-only diagnostic snapshot for local QA; no debug cheats exposed to public play.
Object.defineProperty(window, "deadwoodDiagnostics", {
  get: () => ({
    state: game.state,
    time: game.time,
    kills: game.kills,
    enemies: game.enemies?.count || 0,
    level: game.player?.level || 0,
    hp: game.player?.hp || 0,
    errors: [...game.errors],
    stage: game.world?.biome || game.world?.stage,
    expedition: game.expedition ? game.expedition.diag() : null,
    gear: game.player ? { ...game.player.gear } : null,
    buffs: game.player ? { ...game.player.buffs } : null,
    critters: game.ambient?.count || 0,
    bots: game.bots ? game.bots.list.map((b) => ({ id: b.id, hp: Math.ceil(b.hp), downed: b.downed, dead: b.dead })) : [],
    rescue: game.rescue ? { trapped: !!game.rescue.trapped, following: game.rescue.following.length, delivered: game.rescue.delivered, evac: !!game.rescue.evac } : null,
    downed: !!game.player?.downed,
    squad: game.pets ? game.pets.all().map((c) => ({ id: c.id, mounts: game.weapons.mountsOf(c).map((w) => w.id) })) : [],
    stance: game.stance,
    weather: game.weather ? { kind: game.weather.kind, intensity: +game.weather.intensity.toFixed(2) } : null,
    coop: game.net ? game.net.statusLabel() : null,
    guest: !!game.isGuest,
    members: (game.members || []).map((m) => ({ slot: m.slot, name: m.name, hero: m.player.hero.id, x: Math.round(m.player.x), y: Math.round(m.player.y), hp: Math.ceil(m.player.hp), downed: !!m.player.downed, dead: !!m.player.dead, remote: m.remote, weapons: m.weapons?.weapons.map((w) => w.id + ":" + w.mount) })),
    weapons:
      game.weapons?.weapons.map((w) => ({
        id: w.id,
        level: w.level,
        evolved: w.evolved,
      })) || [],
  }),
});

