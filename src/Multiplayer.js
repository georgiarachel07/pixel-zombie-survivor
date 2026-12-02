// Presence co-op for Deadwood Signal. Each browser runs its own horde; survivors in the same room see
// each other as named ghosts in real time. No backend is required:
//   • LOCAL: same browser, other tabs/windows — BroadcastChannel, falling back to localStorage events.
//   • DIRECT: WebRTC DataChannel with copy/paste offer and answer codes (works on a shared LAN with no
//     server; over the internet it needs ICE servers and may fail behind strict NAT).
//   • ROOM-CODE ONLINE: needs a signaling server. When none is configured the lobby says so explicitly.
export const PROTOCOL = 1;
export const MAX_PLAYERS = 4;
export const SNAPSHOT_HZ = 10;
export const ERRORS = {
  SIGNALING_UNCONFIGURED:
    "Online room codes need a signaling server, and none is configured. Use LOCAL (same browser) or DIRECT (copy/paste codes) instead.",
  WEBRTC_UNSUPPORTED: "This browser does not support WebRTC data channels.",
  CONNECTION_FAILED:
    "Direct connection failed. Both players must be reachable (same network, or ICE servers configured).",
  SIGNALING_OFFLINE: "The configured signaling server could not be reached. Check the URL or play LOCAL / DIRECT.",
  ROOM_NOT_FOUND: "No host answered on that room code in this browser.",
  ROOM_FULL: "That room is full (4 survivors).",
  BAD_CODE: "That code is not valid. Copy the whole code and try again.",
  NO_CHANNEL: "This browser cannot open a local channel between tabs.",
};
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function makeRoomCode(rand = Math.random) {
  let s = "";
  for (let i = 0; i < 5; i++) s += ALPHABET[(rand() * ALPHABET.length) | 0];
  return s;
}
export function normalizeCode(code) {
  return String(code || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 5);
}
const enc = (o) =>
  typeof btoa === "function"
    ? btoa(unescape(encodeURIComponent(JSON.stringify(o))))
    : Buffer.from(JSON.stringify(o)).toString("base64");
const dec = (s) =>
  JSON.parse(
    typeof atob === "function"
      ? decodeURIComponent(escape(atob(String(s).trim())))
      : Buffer.from(String(s).trim(), "base64").toString(),
  );

/** Same-browser transport. */
export class LocalTransport {
  constructor(code, onMessage, env = globalThis) {
    this.code = code;
    this.onMessage = onMessage;
    this.env = env;
    this.kind = null;
    const BC = env.BroadcastChannel;
    if (BC) {
      this.channel = new BC("deadwood-room-" + code);
      this.channel.onmessage = (e) => this.onMessage(e.data);
      this.kind = "broadcast";
    } else if (env.localStorage && env.addEventListener) {
      this.key = "deadwood-mp-" + code;
      this.listener = (e) => {
        if (e.key === this.key && e.newValue)
          try {
            this.onMessage(JSON.parse(e.newValue).m);
          } catch {}
      };
      env.addEventListener("storage", this.listener);
      this.kind = "storage";
    } else throw new Error("NO_CHANNEL");
  }
  send(m) {
    if (this.channel) this.channel.postMessage(m);
    else this.env.localStorage.setItem(this.key, JSON.stringify({ m, n: Math.random() }));
  }
  close() {
    if (this.channel) this.channel.close();
    if (this.listener) this.env.removeEventListener("storage", this.listener);
  }
}

/** WebRTC transport with manual (copy/paste) signaling. */
export class DirectTransport {
  constructor(onMessage, onState, env = globalThis, iceServers = []) {
    const RTC = env.RTCPeerConnection;
    if (!RTC) throw new Error("WEBRTC_UNSUPPORTED");
    this.kind = "direct";
    this.onMessage = onMessage;
    this.onState = onState;
    this.pc = new RTC({ iceServers });
    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState;
      if (s === "failed") this.onState("error", "CONNECTION_FAILED");
      else if (s === "disconnected" || s === "closed") this.onState("closed");
    };
    this.pc.ondatachannel = (e) => this.bind(e.channel);
  }
  bind(ch) {
    this.channel = ch;
    ch.onopen = () => this.onState("open");
    ch.onclose = () => this.onState("closed");
    ch.onmessage = (e) => {
      try {
        this.onMessage(JSON.parse(e.data));
      } catch {}
    };
  }
  gathered(timeout = 4000) {
    return new Promise((resolve) => {
      if (this.pc.iceGatheringState === "complete") return resolve();
      const t = setTimeout(resolve, timeout);
      this.pc.onicegatheringstatechange = () => {
        if (this.pc.iceGatheringState === "complete") {
          clearTimeout(t);
          resolve();
        }
      };
    });
  }
  async createOffer() {
    this.bind(this.pc.createDataChannel("deadwood", { ordered: false, maxRetransmits: 0 }));
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await this.gathered();
    return enc({ v: PROTOCOL, t: "offer", sdp: this.pc.localDescription.sdp });
  }
  async acceptOffer(code) {
    const o = dec(code);
    if (o.t !== "offer") throw new Error("BAD_CODE");
    await this.pc.setRemoteDescription({ type: "offer", sdp: o.sdp });
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    await this.gathered();
    return enc({ v: PROTOCOL, t: "answer", sdp: this.pc.localDescription.sdp });
  }
  async acceptAnswer(code) {
    const o = dec(code);
    if (o.t !== "answer") throw new Error("BAD_CODE");
    await this.pc.setRemoteDescription({ type: "answer", sdp: o.sdp });
  }
  send(m) {
    if (this.channel?.readyState === "open") this.channel.send(JSON.stringify(m));
  }
  close() {
    try {
      this.channel?.close();
      this.pc.close();
    } catch {}
  }
}

export class Multiplayer {
  constructor(game, env = globalThis) {
    this.game = game;
    this.env = env;
    this.id = makeRoomCode() + makeRoomCode();
    this.name = "SURVIVOR";
    this.state = "offline"; // offline | hosting | joining | joined | direct-wait | error
    this.mode = null; // local | direct
    this.role = null; // host | guest
    this.code = "";
    this.peers = new Map();
    this.error = "";
    this.sendClock = 0;
    this.listeners = new Set();
    this.joinTimer = null;
  }
  get connected() {
    return this.state === "hosting" || this.state === "joined";
  }
  /** Signaling URL for room-code online play. Nothing ships configured. */
  get signalingUrl() {
    try {
      return this.env.DEADWOOD_SIGNALING_URL || this.env.localStorage?.getItem?.("deadwood-signaling-url") || "";
    } catch {
      return "";
    }
  }
  get iceServers() {
    return this.env.DEADWOOD_ICE_SERVERS || [];
  }
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit() {
    // Iterate a copy: listeners may re-subscribe while being notified.
    for (const fn of [...this.listeners]) fn(this);
  }
  fail(code) {
    this.state = "error";
    this.error = ERRORS[code] || String(code);
    this.errorCode = code;
    this.emit();
    return false;
  }
  /** Hidden tabs throttle requestAnimationFrame; a 1 s timer keeps presence alive (it is unref'd in Node). */
  startHeartbeat() {
    clearInterval(this.heartbeat);
    this.heartbeat = setInterval(() => {
      if (this.connected && this.transport) this.transport.send(this.envelope("snap", this.snapshot()));
    }, 1000);
    this.heartbeat?.unref?.();
  }
  envelope(type, payload = {}) {
    return { v: PROTOCOL, room: this.code, from: this.id, type, payload };
  }
  open(code) {
    this.leave(true);
    this.code = code;
    try {
      this.transport = new LocalTransport(code, (m) => this.receive(m), this.env);
      this.mode = "local";
      this.startHeartbeat();
      return true;
    } catch (e) {
      return this.fail("NO_CHANNEL");
    }
  }
  host(name = this.name) {
    this.name = name;
    if (!this.open(makeRoomCode())) return false;
    this.role = "host";
    this.state = "hosting";
    this.emit();
    return this.code;
  }
  join(code, name = this.name, timeout = 2500) {
    this.name = name;
    code = normalizeCode(code);
    if (code.length !== 5) return this.fail("BAD_CODE");
    if (!this.open(code)) return false;
    this.role = "guest";
    this.state = "joining";
    this.transport.send(this.envelope("hello", this.profile()));
    this.joinTimer = setTimeout(() => {
      if (this.state === "joining") {
        this.leave(true);
        this.fail("ROOM_NOT_FOUND");
      }
    }, timeout);
    this.emit();
    return true;
  }
  /**
   * Online room-code play over WebRTC. Requires a signaling relay (any WebSocket server that forwards each
   * message to the other sockets in `?room=CODE`). With none configured this fails explicitly.
   */
  online(role, code = makeRoomCode()) {
    const url = this.signalingUrl,
      WS = this.env.WebSocket;
    if (!url) return this.fail("SIGNALING_UNCONFIGURED");
    if (!WS) return this.fail("SIGNALING_OFFLINE");
    code = normalizeCode(code);
    if (code.length !== 5) return this.fail("BAD_CODE");
    if (!this.direct()) return false;
    this.role = role;
    this.code = code;
    this.state = "direct-wait";
    let ws;
    try {
      ws = new WS(`${url}${url.includes("?") ? "&" : "?"}room=${code}`);
    } catch {
      return this.fail("SIGNALING_OFFLINE");
    }
    this.socket = ws;
    const send = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
    ws.onopen = () => send({ t: role === "host" ? "host" : "join" });
    ws.onerror = () => this.state === "direct-wait" && this.fail("SIGNALING_OFFLINE");
    ws.onmessage = async (e) => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      try {
        if (role === "host" && m.t === "join") send({ t: "offer", code: await this.transport.createOffer() });
        else if (role === "guest" && m.t === "offer") send({ t: "answer", code: await this.transport.acceptOffer(m.code) });
        else if (role === "host" && m.t === "answer") await this.transport.acceptAnswer(m.code);
      } catch {
        this.fail("CONNECTION_FAILED");
      }
    };
    this.emit();
    return code;
  }
  direct() {
    this.leave(true);
    try {
      this.transport = new DirectTransport(
        (m) => this.receive(m),
        (s, err) => {
          if (s === "open") {
            this.state = this.role === "host" ? "hosting" : "joined";
            this.transport.send(this.envelope("hello", this.profile()));
          } else if (s === "error") return this.fail(err);
          else if (s === "closed" && this.connected) {
            this.peers.clear();
            this.state = "offline";
          }
          this.emit();
        },
        this.env,
        this.iceServers,
      );
      this.mode = "direct";
      this.code = "DIRECT";
      this.startHeartbeat();
      return true;
    } catch (e) {
      return this.fail(e.message);
    }
  }
  async createOffer() {
    if (!this.direct()) return null;
    this.role = "host";
    this.state = "direct-wait";
    this.emit();
    try {
      return await this.transport.createOffer();
    } catch {
      this.fail("CONNECTION_FAILED");
      return null;
    }
  }
  async acceptOffer(code) {
    if (!this.direct()) return null;
    this.role = "guest";
    this.state = "direct-wait";
    this.emit();
    try {
      return await this.transport.acceptOffer(code);
    } catch (e) {
      this.fail("BAD_CODE");
      return null;
    }
  }
  async acceptAnswer(code) {
    try {
      await this.transport.acceptAnswer(code);
      return true;
    } catch {
      return this.fail("BAD_CODE");
    }
  }
  leave(silent = false) {
    clearTimeout(this.joinTimer);
    clearInterval(this.heartbeat);
    if (this.transport) {
      try {
        this.transport.send(this.envelope("bye"));
      } catch {}
      this.transport.close();
    }
    this.transport = null;
    try {
      this.socket?.close();
    } catch {}
    this.socket = null;
    this.peers.clear();
    this.state = "offline";
    this.mode = this.role = null;
    this.error = "";
    if (!silent) this.emit();
  }
  profile() {
    const g = this.game,
      p = g.player;
    return {
      name: this.name,
      hero: p?.hero?.id || g.ui?.hero || "soldier",
    };
  }
  snapshot() {
    const g = this.game,
      p = g.player;
    return {
      ...this.profile(),
      stage: g.world?.stage,
      playing: g.state === "playing",
      x: p ? Math.round(p.x) : 0,
      y: p ? Math.round(p.y) : 0,
      hp: p ? Math.ceil(p.hp) : 0,
      maxHp: p?.maxHp || 0,
      level: p?.level || 0,
      aim: p ? +p.aimAngle.toFixed(2) : 0,
      moving: !!p?.moving,
      kills: g.kills || 0,
      gear: p?.gear ? { armor: p.gear.armor?.tier || 0, helmet: p.gear.helmet?.tier || 0 } : null,
      weapons: g.weapons?.weapons?.map((w) => w.id) || [],
    };
  }
  receive(m) {
    if (!m || m.v !== PROTOCOL || m.from === this.id) return;
    if (this.mode === "local" && m.room !== this.code) return;
    const wall = Date.now();
    if (m.type === "hello") {
      if (this.role === "host" && this.peers.size + 1 >= MAX_PLAYERS)
        return this.transport.send(this.envelope("full", { to: m.from }));
      this.touch(m.from, m.payload, wall);
      if (this.role === "host")
        this.transport.send(this.envelope("welcome", { to: m.from, ...this.profile(), peers: this.peers.size + 1 }));
      this.game.toast?.(`${(m.payload?.name || "SURVIVOR").toUpperCase()} JOINED THE SIGNAL`, 2.5);
      this.emit();
    } else if (m.type === "welcome" && m.payload?.to === this.id) {
      clearTimeout(this.joinTimer);
      this.state = "joined";
      this.touch(m.from, m.payload, wall);
      this.emit();
    } else if (m.type === "full" && m.payload?.to === this.id) {
      this.leave(true);
      this.fail("ROOM_FULL");
    } else if (m.type === "snap") {
      if (this.state === "joining") return;
      this.touch(m.from, m.payload, wall);
    } else if (m.type === "bye") {
      if (this.peers.delete(m.from)) this.emit();
    }
  }
  touch(id, data, wall) {
    const prev = this.peers.get(id) || { rx: data?.x ?? 0, ry: data?.y ?? 0 };
    this.peers.set(id, { ...prev, ...data, seen: wall });
  }
  update(dt) {
    if (!this.connected || !this.transport) return;
    const wall = Date.now();
    for (const [id, peer] of this.peers)
      if (wall - peer.seen > 4500) {
        this.peers.delete(id);
        this.emit();
      }
    this.sendClock -= dt;
    if (this.sendClock <= 0) {
      this.sendClock = 1 / SNAPSHOT_HZ;
      this.transport.send(this.envelope("snap", this.snapshot()));
    }
    // Smooth remote positions between 10 Hz snapshots.
    const k = Math.min(1, dt * 12);
    for (const peer of this.peers.values()) {
      peer.rx += ((peer.x ?? 0) - peer.rx) * k;
      peer.ry += ((peer.y ?? 0) - peer.ry) * k;
    }
  }
  /** Ghosts of survivors on the same stage. drawHero is injected to keep this module DOM-free. */
  draw(ctx, cx, cy, time, drawHero, heroes) {
    const stage = this.game.world?.stage;
    for (const peer of this.peers.values()) {
      if (!peer.playing || peer.stage !== stage) continue;
      const hero = heroes.find((h) => h.id === peer.hero) || heroes[0],
        x = peer.rx - cx,
        y = peer.ry - cy;
      ctx.globalAlpha = 0.72;
      drawHero(ctx, hero, x, y, time, peer.moving, 1, peer.aim, false);
      ctx.globalAlpha = 1;
      const label = `${peer.name} · LV${peer.level}`;
      ctx.font = "bold 8px monospace";
      ctx.fillStyle = "#0b1410cc";
      ctx.fillRect(x - label.length * 2.5 - 2, y - 33, label.length * 5 + 4, 9);
      ctx.fillStyle = "#9fe3d5";
      ctx.fillText(label, x - label.length * 2.5, y - 26);
      ctx.fillStyle = "#18261f";
      ctx.fillRect(x - 10, y - 22, 20, 2);
      ctx.fillStyle = "#a6db97";
      ctx.fillRect(x - 10, y - 22, 20 * Math.max(0, peer.hp / (peer.maxHp || 1)), 2);
    }
  }
  statusLabel() {
    const n = this.peers.size;
    if (this.state === "hosting") return `HOSTING ${this.code} · ${n + 1}/${MAX_PLAYERS}`;
    if (this.state === "joined") return `ROOM ${this.code} · ${n + 1} SURVIVORS`;
    if (this.state === "joining") return `JOINING ${this.code}…`;
    if (this.state === "direct-wait") return "DIRECT · WAITING FOR PARTNER CODE";
    if (this.state === "error") return "SIGNAL ERROR";
    return "SOLO";
  }
}
