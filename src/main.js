import { Player } from "./Player.js?v=3.1.0";
import { EnemyManager } from "./EnemyManager.js?v=3.1.0";
import { WeaponSystem } from "./WeaponSystem.js?v=3.1.0";
import { PickupManager } from "./PickupManager.js?v=3.1.0";
import { FXManager } from "./FXManager.js?v=3.1.0";
import { World } from "./World.js?v=3.1.0";
import { Save } from "./Save.js?v=3.1.0";
import { UI } from "./UI.js?v=3.1.0";
import { AudioManager } from "./Audio.js?v=3.1.0";
import { Input } from "./Input.js?v=3.1.0";
import { ClassSkills } from "./ClassSkills.js?v=3.1.0";
import { BossDirector } from "./BossDirector.js?v=3.1.0";
import { drawHero, drawSprite } from "./Sprites.js?v=3.1.0";
import { HEROES, MODES, PORTAL_ROUTE, DIFFICULTY } from "./data.js?v=3.1.0";
import { AmbientManager } from "./AmbientManager.js?v=3.1.0";
import { Multiplayer } from "./Multiplayer.js?v=3.1.0";
import { Weather } from "./Weather.js?v=3.1.0";
import { PetManager } from "./PetManager.js?v=3.1.0";
import { RobotManager } from "./RobotManager.js?v=3.1.0";
import { STANCES } from "./data.js?v=3.1.0";
import { StoryManager } from "./StoryManager.js?v=3.1.0";
import { BotManager, PLAYER_BLEEDOUT } from "./BotManager.js?v=3.1.0";
import { RescueManager } from "./RescueManager.js?v=3.1.0";
import { prewarm, PREWARM_KEYS } from "./FXManager.js?v=3.1.0";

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
    window.addEventListener("beforeunload", () => this.multiplayer.leave(true));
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
  async start(heroId, stage, modeId) {
    let hero = HEROES.find((h) => h.id === heroId);
    if (!hero || (hero.unlock && this.save.data.totalGold < hero.unlock))
      return;
    this.modeId = modeId;
    this.mode = MODES[modeId];
    this.difficulty = DIFFICULTY[this.save.data.settings.difficulty] || DIFFICULTY.normal;
    this.player = new Player(hero, this.save.data.shop);
    // v3.1 Evacuation Center facilities feed permanent run bonuses.
    const fac = this.save.data.evac?.facilities || {};
    this.facilities = fac;
    this.player.maxHp += (fac.infirmary || 0) * 10;
    this.player.hp = this.player.maxHp;
    this.player.healBonus = 1 + (fac.infirmary || 0) * 0.1;
    this.player.attack *= 1 + (fac.armory || 0) * 0.04;
    this.player.baseArmor += fac.walls || 0;
    this.forgeBonus = fac.forge || 0;
    if (fac.forge >= 5) {
      this.player.equip("armor", 1);
      this.player.equip("helmet", 1);
    }
    this.world = new World(stage);
    const spawn = this.world.safePoint(2048, 2048, this.player.radius);
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.fx = new FXManager();
    this.fx.settings = this.save.data.settings;
    this.enemies = new EnemyManager(this);
    this.pickups = new PickupManager(this);
    // v3.0 squad: the Assistant Robot and your Kennel pets deploy first so every weapon has a wielder.
    this.stance = this.stance || "guard";
    this.robots = new RobotManager(this);
    this.pets = new PetManager(this);
    this.weapons = new WeaponSystem(this);
    const maxBots = (fac.barracks || 0) >= 2 ? 3 : 2;
    this.bots = new BotManager(this, Math.min(maxBots, this.save.data.settings.squadBots ?? 2));
    for (const b of this.bots.list) b.armor += fac.walls || 0;
    this.rescue = new RescueManager(this);
    if (hero.id === "paladin") this.weapons.add("holy");
    this.skills = new ClassSkills(this);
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
    this.toast(this.story.dispatch(), 5);
    this.story.banner(stage);
    try {
      await this.audio.unlock();
    } catch {
      this.toast("AUDIO UNAVAILABLE · THE GAME IS STILL PLAYABLE", 3);
    }
  }
  enterPortal(world, portal) {
    const activeBoss = this.enemies.pool.find((e) => e.active && (e.boss || e.half));
    if (activeBoss) {
      const point = world.safePoint(2048, 1024, this.player.radius);
      this.player.x = point.x; this.player.y = point.y;
      activeBoss.x = 2048; activeBoss.y = 900;
      world.arenaActive = true;
      this.toast("PORTAL TRANSIT · BOSS ARENA", 3);
    } else {
      const next = PORTAL_ROUTE[(PORTAL_ROUTE.indexOf(world.stage) + 1) % PORTAL_ROUTE.length];
      this.world = new World(next);
      const point = this.world.safePoint(2048, 2048, this.player.radius);
      this.player.x = point.x; this.player.y = point.y;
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
    const st = STANCES[this.stance];
    this.toast(`COMMAND · ${st.name} · ${st.desc.toUpperCase()}`, 2);
    this.fx.ring(this.player.x, this.player.y, st.leash, this.stance === "hunt" ? "#ffb05e" : "#8de6ff", 0.6);
    this.audio.effect("coin");
  }
  togglePause() {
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
  toast(text, seconds = 2.5) {
    document.querySelector("#toast").textContent = text;
    this.toastTime = seconds;
  }
  end(won, extracted = false) {
    if (this.banked || !this.player) return;
    this.banked = true;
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
    this.player.update(dt, this.input, this.world);
    this.director.update();
    this.world.update(dt, this);
    if (this.state !== "playing") return;
    this.robots.update(dt);
    this.pets.update(dt);
    this.bots.update(dt);
    this.rescue.update(dt);
    if (this.player.downed) {
      this.player.downTime -= dt;
      if (this.player.downTime <= 0 || !this.bots.canRevivePlayer()) {
        this.end(false);
        return;
      }
    }
    // [E] is context-sensitive: rescue a cleared survivor, talk to a nearby bot, else class skill.
    if (this.input.skill) {
      if (this.rescue.interact()) this.input.skill = false;
      else {
        const b = this.bots.talkTarget();
        if (b) {
          this.bots.talk(b);
          this.input.skill = false;
        }
      }
    }
    if (this.player.downed) this.input.skill = false;
    this.skills.update(dt);
    this.enemies.update(dt);
    if (this.state !== "playing") return;
    this.weapons.update(dt);
    if (this.state !== "playing") return;
    this.pickups.update(dt);
    this.ambient.update(dt);
    this.weather.update(dt);
    if (this.state !== "playing") return;
    this.fx.update(dt);
    if (this.player.xp >= this.player.need) {
      this.player.levelUp();
      this.ui.levelUp();
    }
    if (
      this.time >= this.mode.duration &&
      this.state === "playing" &&
      (this.modeId === "speedrun" ||
        !this.enemies.pool.some((e) => e.active && (e.boss || e.half)))
    )
      this.end(this.modeId !== "speedrun");
    this.audio.intensity = Math.min(1, this.enemies.count / 350);
  }
  frame(now) {
    let dt = this.lastTime ? Math.min(0.1, (now - this.lastTime) / 1000) : 0;
    this.lastTime = now;
    this.ambientTime += dt;
    if (this.toastTime > 0) {
      this.toastTime -= dt;
      if (this.toastTime <= 0)
        document.querySelector("#toast").textContent = "";
    }
    try {
      this.multiplayer.update(dt);
      if (this.state === "playing") {
        this.accumulator += dt;
        let steps = 0;
        while (
          this.accumulator >= 1 / 60 &&
          steps++ < 5 &&
          this.state === "playing"
        ) {
          this.update(1 / 60);
          this.accumulator -= 1 / 60;
        }
        if (this.state !== "playing" || steps >= 5) this.accumulator = 0;
        this.uiClock += dt;
        if (this.uiClock > 0.1) {
          this.uiClock = 0;
          this.ui.update();
        }
      }
      this.draw();
    } catch (error) {
      console.error(error);
      this.errors.push(error.message);
      if (this.state === "playing") {
        this.state = "paused";
        this.toast("GAME PAUSED · SEE CONSOLE FOR DIAGNOSTICS", 8);
        this.ui.pause();
      }
    }
    requestAnimationFrame(this.frame);
  }
  draw() {
    const ctx = this.ctx,
      w = this.canvas.width,
      h = this.canvas.height;
    let p = this.player,
      ambient = this.state === "menu",
      cx = ambient
        ? 1800 + Math.sin(this.ambientTime * 0.06) * 15
        : p
          ? p.x - w / 2
          : 1800,
      cy = ambient ? 1850 : p ? p.y - h / 2 : 1850;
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
      this.rescue.draw(ctx, cx, cy, this.ambientTime);
      this.fx.drawPlayed(ctx, cx, cy, true);
      this.enemies.draw(ctx, cx, cy, this.ambientTime, w, h);
      this.multiplayer.draw(ctx, cx, cy, this.time, drawHero, HEROES);
      this.pets.draw(ctx, cx, cy, this.time);
      this.bots.draw(ctx, cx, cy, this.time);
      if (this.weapons.weapons.some((x) => x.id === "holy")) {
        ctx.strokeStyle = "#e4d89766";
        ctx.lineWidth = 1;
        ctx.beginPath();
        let radius =
          62 *
          (1 +
            (this.weapons.weapons.find((x) => x.id === "holy").level - 1) *
              0.1);
        ctx.ellipse(
          p.x - cx,
          p.y - cy,
          radius,
          radius * 0.72,
          0,
          0,
          Math.PI * 2,
        );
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
        ctx.fillRect(p.x - cx - 14, p.y - cy - 22, 28 * Math.min(1, (p.revive || 0) / 2.5), 2);
      } else
      drawHero(
        ctx,
        p.hero,
        p.x - cx,
        p.y - cy,
        this.time,
        p.moving,
        1,
        p.aimAngle,
        p.invulnerable > 0.1 && ((this.time * 12) | 0) % 2 === 0,
      );
      this.weapons.draw(ctx, cx, cy, this.time);
      this.robots.draw(ctx, cx, cy, this.time);
      this.skills.draw(ctx, cx, cy, this.time);
      this.ambient.draw(ctx, cx, cy, this.ambientTime, w, h);
      this.fx.draw(ctx, cx, cy);
      if (p.dashCooldown <= 0) {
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
      for (const m of this.rescue?.markers() || []) drawIndicator(ctx, m, cx, cy, w, h, this.ambientTime);
    }
    if (this.fx.flash > 0 && !this.fx.reduced) {
      ctx.fillStyle = `rgba(255,240,218,${this.fx.flash * 1.5})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }
}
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
    stage: game.world?.stage,
    gear: game.player ? { ...game.player.gear } : null,
    buffs: game.player ? { ...game.player.buffs } : null,
    critters: game.ambient?.count || 0,
    bots: game.bots ? game.bots.list.map((b) => ({ id: b.id, hp: Math.ceil(b.hp), downed: b.downed, dead: b.dead })) : [],
    rescue: game.rescue ? { trapped: !!game.rescue.trapped, following: game.rescue.following.length, delivered: game.rescue.delivered, evac: !!game.rescue.evac } : null,
    downed: !!game.player?.downed,
    squad: game.pets ? game.pets.all().map((c) => ({ id: c.id, mounts: game.weapons.mountsOf(c).map((w) => w.id) })) : [],
    stance: game.stance,
    weather: game.weather ? { kind: game.weather.kind, intensity: +game.weather.intensity.toFixed(2) } : null,
    coop: game.multiplayer?.statusLabel(),
    weapons:
      game.weapons?.weapons.map((w) => ({
        id: w.id,
        level: w.level,
        evolved: w.evolved,
      })) || [],
  }),
});

