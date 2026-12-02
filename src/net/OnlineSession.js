// v3.2 online co-op: one shared world for 2–4 survivors.
// The HOST runs the whole simulation (horde, bosses, loot, bots, every member's weapons and pets) and streams
// binary snapshots ~20×/s. GUESTS move their own survivor locally (no input lag), send their position ~30×/s,
// send button presses (E / F / Q / level-up picks) reliably, and render the host's world with smoothing.
import { PeerLink, LocalLink, roomPeerId } from "./PeerLink.js?v=3.3.0";
import { encodeSnapshot, decodeSnapshot, encodeInput, decodeInput } from "./NetCodec.js?v=3.3.0";
import { HEROES, WEAPONS, GEAR, STAGES, MODES } from "../data.js?v=3.3.0";
import { enemyColor } from "../EnemyManager.js?v=3.3.0";

export const MAX_PLAYERS = 4;
export const SNAPSHOT_HZ = 20;
export const INPUT_HZ = 30;
export const PICK_SECONDS = 20;
export const TIMEOUT_MS = 9000; // silence before a peer counts as disconnected
export const PROTOCOL = "deadwood-3.2";
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const makeCode = (rand = Math.random) => Array.from({ length: 5 }, () => CODE_ALPHABET[(rand() * CODE_ALPHABET.length) | 0]).join("");
export const ERRORS = {
  SIGNALING_OFFLINE: "Couldn't reach the online matchmaking server (0.peerjs.com). Check your connection, or try LOCAL TABS.",
  ROOM_NOT_FOUND: "No room with that code. Check the code, and that the host still has the lobby open.",
  ROOM_TAKEN: "That room code is busy. Try hosting again.",
  ROOM_FULL: "That room is full (4 survivors max).",
  IN_PROGRESS: "That squad has already deployed. Ask the host to open a new room.",
  VERSION: "The host is running a different version of the game. Both players should refresh the page.",
  CONNECTION_FAILED: "Found the room but couldn't open a direct connection (a strict firewall or VPN can block it).",
  WEBRTC_UNSUPPORTED: "This browser doesn't support WebRTC, which online co-op needs.",
  NO_CHANNEL: "This browser can't link tabs. Use ONLINE instead.",
};
const errText = (e) => ERRORS[e?.message] || ERRORS[e] || String(e?.message || e || "Unknown error");

/** Stand-in for Input on the host for a teammate who plays on another screen. */
export class RemoteInput {
  constructor() {
    this.keys = new Set();
    this.dash = false;
    this.skill = false;
    this.interact = false;
    this.touchX = 0;
    this.touchY = 0;
    this.net = null;
  }
  clear() {
    this.dash = this.skill = this.interact = false;
  }
}

const FX_METHODS = ["emit", "play", "ring", "text", "bolt", "burst"];
// fx arguments: numbers rounded; option objects keep only plain values (no follow targets / callbacks)
const round = (v) => {
  if (typeof v === "number") return Math.round(v * 10) / 10;
  if (v && typeof v === "object") {
    const o = {};
    for (const k in v) if (["number", "string", "boolean"].includes(typeof v[k])) o[k] = v[k];
    return o;
  }
  return typeof v === "function" ? null : v;
};
const smooth = (o, k) => {
  if (o.tx === undefined) return;
  o.x += (o.tx - o.x) * k;
  o.y += (o.ty - o.y) * k;
};

export class OnlineSession {
  /**
   * @param game   the Game
   * @param role   "host" | "guest"
   * @param kind   "online" (PeerJS + WebRTC) | "local" (BroadcastChannel tabs)
   * @param opts   { name, hero, linkFactory, now }
   */
  constructor(game, role, kind = "online", opts = {}) {
    this.game = game;
    this.role = role;
    this.kind = kind;
    this.name = (opts.name || "SURVIVOR").toUpperCase().slice(0, 12);
    this.hero = opts.hero || "soldier";
    this.linkFactory = opts.linkFactory || ((id) => (kind === "local" ? new LocalLink({ id }) : new PeerLink({ id })));
    this.now = opts.now || (() => performance.now());
    this.phase = "connecting"; // connecting → lobby → playing → lobby … | error | closed
    this.error = "";
    this.listeners = new Set();
    this.roster = []; // [{ slot, name, hero, ready, host, conn?, profile }]
    this.stage = opts.stage || "forest";
    this.mode = opts.mode || "quick";
    this.tick = 0;
    this.snapClock = 0;
    this.inputClock = 0;
    this.fxQueue = [];
    this.sfxQueue = new Set();
    this.pending = new Map();
    this.lastSnap = null;
  }
  get isHost() {
    return this.role === "host";
  }
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit() {
    for (const f of [...this.listeners]) f(this);
  }
  fail(err) {
    clearInterval(this.beat);
    this.phase = "error";
    this.error = errText(err);
    this.emit();
  }
  profile() {
    const p = this.game.localProfile ? this.game.localProfile(this.hero) : { hero: this.hero };
    p.name = this.name;
    p.hero = this.hero;
    return p;
  }

  // ───────────────────────────── lobby ─────────────────────────────
  /** Host: claim a room code on the signaling server (retrying if a code is taken). */
  async host() {
    for (let attempt = 0; attempt < 4; attempt++) {
      this.code = makeCode();
      this.link = this.linkFactory(roomPeerId(this.code));
      try {
        await this.link.open();
        break;
      } catch (e) {
        this.link.close?.();
        this.link = null;
        if (e.message !== "ROOM_TAKEN" || attempt === 3) return this.fail(e), false;
      }
    }
    this.roster = [{ slot: 0, name: this.name, hero: this.hero, ready: true, host: true, profile: this.profile() }];
    this.link.onConnection((conn) => this.welcome(conn));
    this.startHeartbeat();
    this.phase = "lobby";
    this.emit();
    return true;
  }
  welcome(conn) {
    let timer = setTimeout(() => conn.close(), 8000);
    conn.heard = this.now();
    conn.onCtrl((m) => {
      conn.heard = this.now();
      if (m.t === "ping") return;
      if (m.t === "hello") {
        clearTimeout(timer);
        if (m.v !== PROTOCOL) return this.reject(conn, "VERSION");
        if (this.phase !== "lobby") return this.reject(conn, "IN_PROGRESS");
        if (this.roster.length >= MAX_PLAYERS) return this.reject(conn, "ROOM_FULL");
        const slot = [1, 2, 3].find((s) => !this.roster.some((r) => r.slot === s));
        const r = { slot, name: clean(m.profile?.name), hero: validHero(m.profile?.hero), ready: false, conn, profile: sanitizeProfile(m.profile) };
        this.roster.push(r);
        this.roster.sort((a, b) => a.slot - b.slot);
        conn.sendCtrl({ t: "welcome", slot });
        conn.onClose(() => this.dropGuest(r));
        this.broadcastLobby();
        this.game.audio?.effect?.("coin");
      } else this.fromGuest(conn, m);
    });
    conn.onState((buf) => {
      conn.heard = this.now();
      const r = this.roster.find((x) => x.conn === conn),
        m = r && this.game.members?.[r.slot];
      if (!m || !m.remote) return;
      try {
        m.input.net = decodeInput(buf);
        m.lastHeard = this.now();
      } catch {}
    });
  }
  reject(conn, reason) {
    conn.sendCtrl({ t: "reject", reason });
    setTimeout(() => conn.close(), 300);
  }
  lobbyState() {
    return {
      t: "lobby",
      code: this.code,
      stage: this.stage,
      mode: this.mode,
      players: this.roster.map(({ slot, name, hero, ready, host }) => ({ slot, name, hero, ready: !!ready, host: !!host })),
    };
  }
  broadcastLobby() {
    const s = this.lobbyState();
    for (const r of this.roster) r.conn?.sendCtrl(s);
    this.emit();
  }
  /** Host: lobby settings. */
  setRoute(stage, mode) {
    if (STAGES[stage]) this.stage = stage;
    if (MODES[mode]) this.mode = mode;
    if (this.isHost) this.broadcastLobby();
  }
  /** Either side: change your survivor / ready flag. */
  setMine(hero, ready) {
    if (hero) this.hero = validHero(hero);
    if (this.isHost) {
      const me = this.roster[0];
      me.hero = this.hero;
      me.profile = this.profile();
      this.broadcastLobby();
    } else {
      if (ready !== undefined) this.ready = !!ready;
      this.conn?.sendCtrl({ t: "profile", profile: this.profile(), ready: this.ready });
    }
  }
  /** Guest: connect to a host's room by code. */
  async join(code) {
    this.code = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    if (this.code.length !== 5) return this.fail("ROOM_NOT_FOUND"), false;
    this.link = this.linkFactory();
    try {
      await this.link.open();
      this.conn = await this.link.connect(roomPeerId(this.code));
    } catch (e) {
      this.link?.close?.();
      return this.fail(e), false;
    }
    const conn = this.conn;
    conn.heard = this.now();
    conn.onCtrl((m) => {
      conn.heard = this.now();
      if (m.t !== "ping") this.fromHost(m);
    });
    conn.onState((buf) => {
      conn.heard = this.now();
      this.onSnapshot(buf);
    });
    this.startHeartbeat();
    conn.onClose(() => this.hostGone());
    this.ready = false;
    conn.sendCtrl({ t: "hello", v: PROTOCOL, profile: this.profile() });
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.fail("CONNECTION_FAILED");
        resolve(false);
      }, 8000);
      this.joined = (ok) => {
        clearTimeout(timer);
        resolve(ok);
      };
    });
  }

  // ───────────────────────────── host side ─────────────────────────────
  fromGuest(conn, m) {
    const r = this.roster.find((x) => x.conn === conn);
    if (!r) return;
    const member = this.game.members?.[r.slot];
    if (m.t === "profile") {
      if (this.phase !== "lobby") return;
      r.profile = sanitizeProfile(m.profile);
      r.hero = r.profile.hero;
      r.name = r.profile.name;
      r.ready = !!m.ready;
      this.broadcastLobby();
    } else if (m.t === "press" && member?.remote) {
      if (m.k === "skill") member.input.skill = true;
      else if (m.k === "interact") member.input.interact = true;
      else if (m.k === "stance") member.stance = m.v === "hunt" ? "hunt" : "guard";
    } else if (m.t === "pick" && member) {
      // v3.3 dock pick (no pause): apply the offered card, the next queued offer follows automatically
      const c = member.offer?.[m.i];
      if (c) this.game.applyPick(member, c, m.mount);
    } else if (m.t === "mount" && member) {
      const w = member.weapons.weapons.find((x) => x.id === m.id);
      if (w && w.mount !== "self" && (m.mount === "player" || member.pets.byId(m.mount))) member.pets.assign(w, m.mount);
    } else if (m.t === "evt" && member && this.game.expedition) {
      // v3.3 station / essence action from a guest's panel
      const msg = this.game.expedition.eventAction(member, m.a, m.arg);
      conn.sendCtrl({ t: "toast", text: msg || "NOT ENOUGH SHARDS / GOLD, OR ALREADY USED", seconds: 2.5 });
    } else if (m.t === "leave") conn.close();
  }
  dropGuest(r) {
    const i = this.roster.indexOf(r);
    if (i < 0) return;
    this.roster.splice(i, 1);
    const g = this.game,
      m = g.members?.[r.slot];
    if (this.phase === "playing" && m && !m.gone) {
      // A squad bot takes over the disconnected survivor's spot.
      m.gone = true;
      const pl = m.player,
        wasDown = pl.dead;
      pl.dead = true;
      pl.downed = false;
      if (g.bots && !wasDown && g.bots.list.length < 3) {
        const b = g.bots.make(pl.hero, g.bots.list.length);
        b.id = "bot:" + pl.hero.id + ":" + r.slot;
        b.x = pl.x;
        b.y = pl.y;
        b.hp = Math.max(1, Math.round(b.maxHp * Math.max(0.3, pl.hp / pl.maxHp)));
        g.bots.list.push(b);
        g.bots.say?.(b, "I've got their spot. Keep moving!");
      }
      this.pending.delete(r.slot);
      this.say(`${r.name} DISCONNECTED · A SQUAD BOT TAKES THEIR PLACE`);
      this.checkResume();
      if (!g.members.some((x) => x.remote && !x.gone)) g.toast("YOUR SQUADMATES LEFT · THE RUN CONTINUES", 3);
    }
    this.broadcastLobby();
  }
  /** Host: deploy the squad. */
  start() {
    if (!this.isHost || this.phase !== "lobby") return;
    const g = this.game,
      seed = (Math.random() * 2 ** 31) | 0,
      profiles = [];
    this.roster.sort((a, b) => a.slot - b.slot);
    // compact slots 0..n-1 in join order
    this.roster.forEach((r, i) => {
      r.slot = i;
      r.profile.name = r.name;
      r.profile.hero = r.hero;
      r.profile.id = "p" + i;
      profiles.push(r.profile);
    });
    const deploy = { t: "start", seed, stage: this.stage, mode: this.mode, profiles, difficulty: g.save.data.settings.difficulty, bots: g.save.data.settings.squadBots ?? 2 };
    for (const r of this.roster) r.conn?.sendCtrl({ ...deploy, slot: r.slot });
    this.phase = "playing";
    this.tick = 0;
    this.emit();
    g.start(this.roster[0].hero, this.stage, this.mode, { profiles, localSlot: 0, seed, net: this, bots: deploy.bots, difficulty: deploy.difficulty });
  }
  /** Called by Game.start once the world exists. */
  onStart(g) {
    this.phase = "playing";
    this.pending.clear();
    this.fxQueue.length = 0;
    this.sfxQueue.clear();
    if (this.isHost) this.recordFx(g);
    else {
      g.weather.timer = 1e9;
      g.weather.lightning = 1e9;
    }
    this.startBackgroundTicker(g);
  }
  /** Mirror the host's effects and sounds on every guest screen. */
  recordFx(g) {
    const fx = g.fx,
      q = this.fxQueue;
    for (const k of FX_METHODS) {
      const orig = fx[k]?.bind(fx);
      if (!orig) continue;
      fx[k] = (...a) => {
        if (q.length < 120 && !(k === "text" && q.length > 60)) q.push([k, ...a.map(round)]);
        return orig(...a);
      };
    }
    const audio = g.audio;
    audio._effect = audio._effect || audio.effect.bind(audio);
    audio.effect = (name, ...rest) => {
      if (g.net === this) this.sfxQueue.add(name);
      return audio._effect(name, ...rest);
    };
    delete g.toast; // drop a wrapper left by an earlier session
    const toast = g.toast.bind(g);
    g.toast = (text, seconds, local = false) => {
      if (!local && this.phase === "playing") this.broadcast({ t: "toast", text, seconds });
      return toast(text, seconds);
    };
  }
  broadcast(m) {
    for (const r of this.roster) r.conn?.sendCtrl(m);
  }
  conns() {
    return this.roster.filter((r) => r.conn);
  }
  /** A message to one player, and a different one to everyone else. */
  tell(member, selfText, othersText) {
    const g = this.game;
    for (const r of this.conns()) r.conn.sendCtrl({ t: "toast", text: g.members[r.slot] === member ? selfText : othersText, seconds: 3 });
    g.toast(member === g.local ? selfText : othersText, 3, true);
  }
  say(text) {
    this.game.toast(text, 3);
  }
  /** Host: apply a teammate's reported position (validated against their speed and the map's walls). */
  applyRemoteMove(m, dt) {
    const n = m.input.net,
      pl = m.player;
    if (!n || pl.downed || pl.dead) {
      pl.moving = false;
      return;
    }
    if ((n.seq & 255) !== ((m.tp || 0) & 255)) return; // still on the far side of a teleport
    const dx = n.x - pl.x,
      dy = n.y - pl.y,
      d = Math.hypot(dx, dy),
      max = pl.speed * (n.dashing ? 3.6 : 1.2) * dt + 2;
    if (d > 0.01) {
      const k = Math.min(1, max / d);
      this.game.world.move(pl, dx * k, dy * k);
    }
    pl.moving = n.moving;
    pl.facing = n.facing;
    if (n.dashing && pl.dashCooldown <= 0) {
      pl.dashCooldown = 3;
      pl.invulnerable = Math.max(pl.invulnerable, 0.25);
    }
  }
  /** Host: every frame — stream snapshots, enforce level-up timers, drop silent players. */
  hostFrame(dt) {
    if (!this.isHost || this.phase !== "playing") return;
    const g = this.game;
    if (!["playing", "upgrade", "chart", "cutscene"].includes(g.state)) return;
    // v3.3: level-up offers go to each teammate's own dock (the game never pauses)
    for (const r of this.conns()) {
      const m = g.members?.[r.slot];
      if (!m || m.gone || m.player.dead) continue;
      if (m.pendingPicks > 0 && !m.offer) {
        m.offer = m.weapons.choices();
        r.conn.sendCtrl({ t: "offer", queue: m.pendingPicks, choices: m.offer.map((c) => JSON.parse(JSON.stringify(c))) });
      } else if (!(m.pendingPicks > 0) && r.offerOpen) r.conn.sendCtrl({ t: "offer", queue: 0, choices: [] });
      r.offerOpen = m.pendingPicks > 0;
    }
    this.snapClock += dt;
    if (this.snapClock < 1 / SNAPSHOT_HZ) return;
    this.snapClock = 0;
    const conns = this.conns();
    if (!conns.length) return;
    const fx = this.fxQueue.splice(0);
    if (this.sfxQueue.size) {
      fx.push(["sfx", ...this.sfxQueue]);
      this.sfxQueue.clear();
    }
    const buf = encodeSnapshot(g, ++this.tick, fx);
    for (const r of conns) r.conn.sendState(buf);
  }
  /** Host: the team levelled up. Everyone picks their own upgrade while the horde waits (20 s auto-pick). */
  levelUp() {
    const g = this.game;
    g.state = "upgrade";
    g.input.clear();
    this.pending.clear();
    const now = this.now();
    for (const r of this.conns()) {
      const m = g.members[r.slot];
      if (!m || m.gone || m.player.dead) continue;
      const choices = m.weapons.choices();
      this.pending.set(r.slot, { choices, at: now });
      r.conn.sendCtrl({ t: "levelup", level: g.player.level, seconds: PICK_SECONDS, choices: choices.map((c) => JSON.parse(JSON.stringify(c))) });
    }
    if (g.local.player.dead) {
      this.hostPicked = true;
      g.ui.waiting?.(this);
      this.checkResume();
    } else {
      this.hostPicked = false;
      g.ui.levelUp({
        timeout: PICK_SECONDS,
        onDone: () => {
          this.hostPicked = true;
          if (this.pending.size) g.ui.waiting?.(this);
          this.checkResume();
        },
      });
    }
  }
  applyPick(m, c, mount) {
    if (!m || !c) return;
    const isNew = c.type === "weapon" && !m.weapons.weapons.some((w) => w.id === c.id);
    m.weapons.choose(c);
    if (isNew && mount && mount !== "auto") {
      const w = m.weapons.weapons.find((x) => x.id === c.id);
      if (w && w.mount !== "self" && (mount === "player" || m.pets.byId(mount))) m.pets.assign(w, mount);
    }
  }
  checkResume() {
    const g = this.game;
    if (g.state !== "upgrade" || !this.hostPicked || this.pending.size) return;
    g.state = "playing";
    g.ui.overlay.innerHTML = "";
    g.input.clear();
    g.accumulator = 0;
    g.ui.update(true);
    this.broadcast({ t: "resume" });
  }
  onEnd(won, extracted) {
    if (!this.isHost || this.phase !== "playing") return;
    const g = this.game;
    this.broadcast({ t: "end", won, extracted, kills: g.kills, time: g.time, runGold: g.runGold });
    this.phase = "lobby";
    for (const r of this.roster) if (!r.host) r.ready = false;
    this.broadcastLobby();
  }

  // ───────────────────────────── guest side ─────────────────────────────
  fromHost(m) {
    const g = this.game;
    if (m.t === "welcome") {
      this.slot = m.slot;
      this.phase = "lobby";
      this.emit();
      this.joined?.(true);
    } else if (m.t === "reject") {
      this.fail(m.reason);
      this.joined?.(false);
      this.link.close();
    } else if (m.t === "lobby") {
      this.lobby = m;
      this.stage = m.stage;
      this.mode = m.mode;
      this.roster = m.players;
      this.emit();
    } else if (m.t === "start") {
      this.slot = m.slot;
      this.phase = "playing";
      this.lastSnap = null;
      this.tp = 0;
      this.emit();
      const me = m.profiles[m.slot];
      g.start(me.hero, m.stage, m.mode, { profiles: m.profiles, localSlot: m.slot, seed: m.seed, net: this, guest: true, bots: m.bots, difficulty: m.difficulty });
    } else if (m.t === "toast") g.toast(m.text, m.seconds || 2.5);
    else if (m.t === "station") g.ui.station?.(m.type);
    else if (m.t === "offer") {
      this.offer = m.queue > 0 && m.choices.length ? m : null;
      g.ui.dock?.(true);
    } else if (m.t === "levelup") {
      if (this.phase !== "playing") return;
      g.state = "upgrade";
      g.audio.effect("level");
      g.player.level = m.level;
      g.ui.levelUp({
        choices: m.choices,
        timeout: m.seconds,
        remote: (i, mount) => {
          this.conn.sendCtrl({ t: "pick", i, mount: mount || null });
          g.ui.waiting?.(this);
        },
      });
    } else if (m.t === "resume") {
      if (g.state === "upgrade") {
        g.state = "playing";
        g.ui.overlay.innerHTML = "";
        g.input.clear();
        g.ui.update(true);
      }
    } else if (m.t === "end") {
      if (this.phase !== "playing") return;
      this.phase = "lobby";
      this.ready = false;
      g.kills = m.kills;
      g.time = m.time;
      g.runGold = m.runGold;
      g.end(m.won, m.extracted);
      this.emit();
    } else if (m.t === "hostleft") this.hostGone();
  }
  hostGone() {
    if (this.phase === "closed") return;
    const g = this.game,
      wasPlaying = this.phase === "playing" && (g.state === "playing" || g.state === "upgrade");
    this.phase = "error";
    this.error = "The host closed the room.";
    this.emit();
    if (wasPlaying) {
      g.net = null;
      g.isGuest = false;
      g.end(false, true);
      g.toast("HOST LEFT · YOUR GOLD WAS BANKED", 5);
    }
    this.close(true);
  }
  /** Guest: local movement + presses, then smoothing of everything the host sent. */
  guestFrame(dt) {
    const g = this.game,
      me = g.local,
      p = me.player,
      In = g.input;
    if (g.state === "playing" && !p.dead && !p.downed) p.update(dt, In, g.world);
    else In.dash = false;
    for (const k of ["skill", "interact"])
      if (In[k]) {
        In[k] = false;
        if (g.state === "playing" && !p.dead) this.conn?.sendCtrl({ t: "press", k });
      }
    this.inputClock += dt;
    if (this.inputClock >= 1 / INPUT_HZ) {
      this.inputClock = 0;
      this.conn?.sendState(encodeInput(p, { seq: this.tp || 0 }));
    }
    // Interpolate toward the latest snapshot (and keep fast shots flying between snapshots).
    const k = 1 - Math.exp(-dt * 14);
    for (const m of g.members) {
      if (m !== me) smooth(m.player, k);
      for (const c of [...m.robots.list, ...m.pets.list]) smooth(c, k);
      for (const r of Object.values(m.weapons.robots)) smooth(r, k);
      for (const b of m.weapons.projectiles)
        if (b.active) {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
        }
      for (const a of m.weapons.melee) if (a.active) a.age = Math.min(a.duration, a.age + dt);
      for (const l of m.weapons.lasers) if (l.life > 0) l.life -= dt;
      const anim = m.player.weaponAnimation;
      if (anim) anim.age += dt;
    }
    for (const e of g.enemies.pool)
      if (e.active) {
        const ox = e.x,
          oy = e.y;
        smooth(e, k);
        e.walk = (e.walk || 0) + Math.hypot(e.x - ox, e.y - oy) * 0.16 + dt * 0.6;
        if (e.rise > 0) e.rise -= dt;
        if (e.transformT > 0) e.transformT -= dt;
      }
    for (const c of g.enemies.corpses) if (c.t < 1) c.t += dt;
    for (const b of g.bots.list) {
      smooth(b, k);
      if (b.speech) b.speech.t -= dt;
    }
    for (const c of g.rescue.civilians) smooth(c, k);
    for (const q of g.pickups.pool) if (q.active) smooth(q, k);
    // nearest portal for the waypoint arrow
    let best = null,
      bd = Infinity;
    for (const o of g.world.obstacles)
      if (o.active && o.kind === "portal") {
        const d = Math.hypot(p.x - o.x - o.w / 2, p.y - o.y - o.h / 2);
        if (d < bd) {
          bd = d;
          best = o;
        }
      }
    g.world.waypoint = best;
    g.fx.update(dt);
    g.weather.update(dt);
    try {
      g.ambient.update(dt);
    } catch {}
  }
  onSnapshot(buf) {
    if (this.phase !== "playing" || !this.game.isGuest) return;
    let s;
    try {
      s = decodeSnapshot(buf);
    } catch {
      return;
    }
    if (this.lastSnap && s.tick <= this.lastSnap) return; // late / duplicate datagram
    this.lastSnap = s.tick;
    this.apply(s);
  }
  /** Guest: write a decoded snapshot into the local managers so the normal renderer draws it. */
  apply(s) {
    const g = this.game;
    if (!g.members || !g.world) return;
    // world / stage (portal transit)
    if (s.stage !== (g.world.biome || g.world.stage) || s.seed !== g.world.seed) {
      g.world = g.newWorld(s.stage, s.seed);
      g.ambient?.reset();
      g.weather?.onStage();
      g.story?.banner(s.stage);
      g.fx.flash = 0.35;
      g.fx.play?.("warp-in", g.player.x, g.player.y, { priority: true });
    }
    g.time = s.time;
    g.kills = s.kills;
    g.runGold = s.runGold;
    if (s.state === "upgrade" && g.state === "playing") g.state = "upgrade";
    if (g.expedition && s.exp) g.expedition.applyNet(s.exp);
    fill(g.enemies.pools, s.pools, (q, sq) => Object.assign(q, sq), (q) => (q.life = 0));
    const team = g.player;
    team.level = Math.max(team.level, s.level);
    team.xp = s.xp;
    team.need = s.need;
    g.director.nextSpawn = s.bossNext;
    g.director.index = s.bossIndex;
    if (g.weather) {
      g.weather.kind = s.weather;
      g.weather.target = s.weather === "clear" ? 0 : s.weatherK || (s.weather === "storm" ? 1 : 0.75);
    }
    for (const sm of s.members) this.applyMember(g.members[sm.slot], sm);
    // enemies (same pool slots as the host)
    const pool = g.enemies.pool,
      live = new Uint8Array(pool.length);
    for (const se of s.enemies) {
      const e = pool[se.slot];
      if (!e) continue;
      live[se.slot] = 1;
      if (!e.active || e.type !== se.type) {
        e.x = se.x;
        e.y = se.y;
        e.poseT = 0;
        // fresh spawn: dig up out of the ground on guest screens too
        e.rise = se.boss || se.half ? 0 : 0.45;
        e.walk = Math.random() * 6;
      }
      e.active = true;
      e.id = se.slot;
      e.type = se.type;
      e.tx = se.x;
      e.ty = se.y;
      e.color = enemyColor(se.type);
      e.maxHp = 1000;
      e.hp = se.hpk * 1000;
      e.boss = se.boss;
      e.half = se.half;
      e.phase2 = se.phase2;
      e.hit = se.hit;
      e.stun = se.stun;
      e.radius = e.boss ? 18 : 8;
      if (se.boss || se.half) {
        e.pose = se.pose;
        e.poseT = se.poseT;
        e.heads = se.heads;
        e.phase = se.phase;
        e.enrage = se.enrage;
        e.aim = se.aim;
        e.move = se.move || null;
      } else e.move = null;
    }
    let count = 0;
    for (let i = 0; i < pool.length; i++)
      if (!live[i]) {
        // gone since the last snapshot: play the collapse (unless it walked off-screen)
        if (pool[i].active && Math.hypot(pool[i].x - g.player.x, pool[i].y - g.player.y) < 500) g.enemies.addCorpse(pool[i]);
        pool[i].active = false;
      } else count++;
    g.enemies.count = count;
    g.enemies.hash?.rebuild?.(pool);
    fill(g.enemies.projectiles, s.eproj, (q, sq) => Object.assign(q, sq, { active: true }));
    fill(g.pickups.pool, s.pickups, (q, sq) => {
      if (!q.active || q.type !== sq.type) {
        q.x = sq.x;
        q.y = sq.y;
      }
      Object.assign(q, { active: true, type: sq.type, tx: sq.x, ty: sq.y, value: sq.value || 1, item: sq.item, slot: sq.slot, tier: sq.tier });
    });
    // squad bots
    const bots = g.bots;
    s.bots.forEach((sb, i) => {
      let b = bots.list[i];
      if (!b || b.hero.id !== sb.hero) {
        b = bots.list[i] = bots.make(HEROES.find((h) => h.id === sb.hero) || HEROES[0], i);
        b.x = sb.x;
        b.y = sb.y;
      }
      Object.assign(b, { tx: sb.x, ty: sb.y, hp: sb.hpk * b.maxHp, downed: sb.downed, dead: sb.dead, moving: sb.moving, invul: sb.invul, facing: sb.facing, aimAngle: sb.aim, downTime: sb.downTime, revive: sb.revive });
      b.speech = sb.speech ? { text: sb.speech, t: sb.speechT } : null;
    });
    bots.list.length = s.bots.length;
    // rescue missions
    const civs = g.rescue.civilians;
    s.civs.forEach((sc, i) => {
      const c = civs[i] || (civs[i] = { maxHp: 100, x: sc.x, y: sc.y });
      Object.assign(c, { tx: sc.x, ty: sc.y, state: sc.state, look: sc.look, hp: sc.hpk * 100, maxHp: 100, call: sc.call, moving: sc.moving, name: sc.name });
    });
    civs.length = s.civs.length;
    g.rescue.evac = s.evac ? { x: s.evac[0], y: s.evac[1] } : null;
    // destroyed props and portals
    const W = g.world;
    for (const i of s.gone) {
      const o = W.base?.[i];
      if (o?.active) W.removeObstacle(o);
    }
    const seen = new Set();
    for (const sp of s.portals) {
      let o = W.obstacles.find((x) => x.active && x.kind === "portal" && Math.abs(x.x - sp.x) < 2 && Math.abs(x.y - sp.y) < 2);
      if (!o) {
        o = W.add("portal", sp.x, sp.y, sp.w, sp.h, Infinity);
        o.dynamic = true;
        o.spawnedAt = g.time;
      }
      o.state = sp.state;
      o.unlocked = sp.unlocked;
      seen.add(o);
    }
    for (const o of W.obstacles) if (o.active && o.kind === "portal" && !seen.has(o)) o.active = false;
    // effects + sounds
    for (const ev of s.fx) {
      const [k, ...a] = ev;
      if (k === "sfx") for (const n of a) g.audio.effect(n);
      else if (FX_METHODS.includes(k)) {
        try {
          g.fx[k]?.(...a);
        } catch {}
      }
    }
  }
  applyMember(m, sm) {
    if (!m) return;
    const g = this.game,
      pl = m.player,
      local = m === g.local,
      tp = (sm.tp ?? 0) & 255;
    if (local) {
      // our own survivor: we move it, but the host owns health, downs and teleports (portals)
      if (sm.dead || sm.downed || Math.hypot(pl.x - sm.x, pl.y - sm.y) > 160) {
        pl.x = sm.x;
        pl.y = sm.y;
      }
      if (sm.hp < pl.hp - 0.5 && !sm.downed) {
        g.fx.flash = 0.14;
        g.fx.shake = 4;
        g.audio.effect("hurt");
      }
    } else {
      if (pl.tx === undefined || Math.hypot(pl.x - sm.x, pl.y - sm.y) > 220) {
        pl.x = sm.x;
        pl.y = sm.y;
      }
      pl.tx = sm.x;
      pl.ty = sm.y;
      pl.moving = sm.moving;
      pl.facing = sm.facing;
      m.stance = sm.stance;
    }
    if (local && sm.tp !== undefined && tp !== (this.tp || 0)) {
      this.tp = tp;
      pl.x = sm.x;
      pl.y = sm.y;
    }
    pl.hp = sm.hp;
    pl.maxHp = sm.maxHp;
    pl.downed = sm.downed;
    pl.dead = sm.dead;
    if (sm.invul) pl.invulnerable = Math.max(pl.invulnerable, 0.2);
    pl.aimAngle = sm.aim;
    pl.downTime = sm.downTime;
    pl.revive = sm.revive;
    pl.keys = sm.keys;
    if (!local) pl.level = sm.level;
    pl.gear.armor = sm.armor ? { tier: sm.armor, name: GEAR.armor?.[sm.armor]?.name || "Armor" } : null;
    pl.gear.helmet = sm.helmet ? { tier: sm.helmet, name: GEAR.helmet?.[sm.helmet]?.name || "Helmet" } : null;
    pl.buffs = sm.buffs;
    for (const k of Object.keys(pl.passives)) if (!(k in sm.passives)) delete pl.passives[k];
    Object.assign(pl.passives, sm.passives);
    pl.weaponAnimation = sm.anim ? { id: sm.anim.id, angle: sm.anim.angle, duration: 0.3, age: sm.anim.k * 0.3, kind: sm.anim.kind } : null;
    m.skills.cooldown = sm.skillCool;
    m.skills.level = sm.skillLevel || m.skills.level;
    const W = m.weapons;
    Object.assign(W.shield, sm.shield);
    // arsenal (+ who carries each weapon)
    const squad = [...m.robots.list, ...m.pets.list],
      old = W.weapons;
    m.essences = sm.essences;
    W.weapons = sm.weapons.map((x) => {
      const w = old.find((o) => o.id === x.id) || { id: x.id, cool: 0 };
      w.mods = x.mods;
      w.level = x.level;
      w.evolved = x.evolved;
      w.disabled = x.disabled;
      w.mount = x.mountCode === 254 ? "player" : x.mountCode === 255 ? "self" : squad[x.mountCode]?.id || null;
      return w;
    });
    sm.squad.forEach((sc, i) => {
      const c = squad[i];
      if (!c) return;
      if (c.tx === undefined) {
        c.x = sc.x;
        c.y = sc.y;
      }
      Object.assign(c, { tx: sc.x, ty: sc.y, pose: sc.pose, frame: sc.frame, aim: sc.aim, facing: sc.facing, fired: sc.fired, blink: sc.blink, level: sc.level });
    });
    const bodies = {};
    for (const b of sm.bodies) {
      const r = W.robots[b.kind] || { x: b.x, y: b.y };
      Object.assign(r, b, { tx: b.x, ty: b.y, x: r.x ?? b.x, y: r.y ?? b.y });
      bodies[b.kind] = r;
    }
    W.robots = bodies;
    fill(W.projectiles, sm.shots, (b, x) => {
      Object.assign(b, { active: true, id: x.id, x: x.x, y: x.y, vx: Math.cos(x.angle) * x.speed, vy: Math.sin(x.angle) * x.speed, color: WEAPONS[x.id]?.color || "#fff", ballista: x.ballista });
    });
    fill(W.melee, sm.swings, (a, x) => {
      Object.assign(a, { active: true, id: x.id, x: x.x, y: x.y, angle: x.angle, width: x.width, reach: x.reach, duration: 0.3, age: x.k * 0.3, kind: x.kind, owner: x.self ? pl : W, color: WEAPONS[x.id]?.color || "#ffffff", hitCount: x.hit ? 1 : 0 });
    });
    fill(W.lasers, sm.lasers, (l, x) => Object.assign(l, x), (l) => (l.life = 0));
  }

  // ───────────────────────────── shared ─────────────────────────────
  /** Both sides ping every 2 s; a peer silent for TIMEOUT_MS is treated as gone (tab closed, PC asleep). */
  startHeartbeat() {
    clearInterval(this.beat);
    this.beat = setInterval(() => {
      const now = this.now();
      if (this.isHost) {
        for (const r of this.conns()) {
          r.conn.sendCtrl({ t: "ping" });
          if (now - (r.conn.heard || now) > TIMEOUT_MS) r.conn.close();
        }
      } else if (this.conn) {
        this.conn.sendCtrl({ t: "ping" });
        if (now - (this.conn.heard || now) > TIMEOUT_MS) this.hostGone();
      }
    }, 2000);
    this.beat?.unref?.(); // (node test runner: never keep the process alive)
  }
  sendEvent(a, arg) {
    this.conn?.sendCtrl({ t: "evt", a, arg });
  }
  /** Host: open a station panel on the guest who pressed [E] next to it. */
  tellStation(member, type) {
    const r = this.roster.find((x) => this.game.members?.[x.slot] === member);
    r?.conn?.sendCtrl({ t: "station", type });
  }
  sendPick(i) {
    this.offer = null;
    this.conn?.sendCtrl({ t: "pick", i });
  }
  sendMount(id, mount) {
    this.conn?.sendCtrl({ t: "mount", id, mount });
  }
  /** Guest presses that the host must apply (stance, from Game.cycleStance). */
  press(k, v) {
    if (!this.isHost && this.phase === "playing") this.conn?.sendCtrl({ t: "press", k, v });
  }
  /** Keep the host simulating while its tab is in the background (rAF pauses there). */
  startBackgroundTicker(g) {
    if (!this.isHost || this.ticker || typeof Worker === "undefined" || typeof Blob === "undefined" || typeof document === "undefined") return;
    try {
      const src = "setInterval(() => postMessage(0), 16);",
        url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
      this.ticker = new Worker(url);
      this.ticker.onmessage = () => {
        // run the simulation here whenever the page stops painting (hidden, minimised or occluded window)
        const now = performance.now();
        if (g.net === this && (document.hidden || now - (g.lastPaint || 0) > 120)) g.backgroundTick(now);
      };
    } catch {
      this.ticker = null;
    }
  }
  /** Leave the room (both roles). */
  close(silent = false) {
    if (this.phase === "closed") return;
    if (!silent) {
      if (this.isHost) this.broadcast({ t: "hostleft" });
      else this.conn?.sendCtrl({ t: "leave" });
    }
    this.phase = this.phase === "error" ? "error" : "closed";
    this.ticker?.terminate?.();
    clearInterval(this.beat);
    this.ticker = null;
    const link = this.link;
    setTimeout(() => link?.close?.(), silent ? 0 : 150);
    if (this.game.net === this) {
      this.game.net = null;
      this.game.isGuest = false;
    }
    this.emit();
  }
  statusLabel() {
    const n = this.isHost ? this.roster.length : this.roster?.length || 1;
    return `${this.kind === "local" ? "LOCAL" : "ONLINE"} · ROOM ${this.code || "…"} · ${n}/${MAX_PLAYERS}`;
  }
}
/** Copy a list of plain records into a fixed object pool. */
function fill(pool, items, set, clear = (o) => (o.active = false)) {
  const n = Math.min(pool.length, items.length);
  for (let i = 0; i < n; i++) set(pool[i], items[i]);
  for (let i = n; i < pool.length; i++) clear(pool[i]);
}
const clean = (s) => String(s || "SURVIVOR").replace(/[^\w .'-]/g, "").toUpperCase().slice(0, 12) || "SURVIVOR";
const validHero = (id) => (HEROES.some((h) => h.id === id) ? id : "soldier");
/** Never trust a remote profile: clamp everything the host feeds into the simulation. */
export function sanitizeProfile(p = {}) {
  const num = (v, max) => Math.max(0, Math.min(max, Number(v) || 0)),
    obj = (o, max) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).slice(0, 40).map(([k, v]) => [String(k).slice(0, 24), num(v, max)]));
  return {
    id: "",
    name: clean(p.name),
    hero: validHero(p.hero),
    shop: obj(p.shop, 10),
    facilities: obj(p.facilities, 5),
    pets: (Array.isArray(p.pets) ? p.pets : ["hound"]).slice(0, 3).map(String),
    petLevels: obj(p.petLevels, 10),
  };
}
