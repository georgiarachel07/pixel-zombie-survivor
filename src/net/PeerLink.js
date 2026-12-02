// v3.2 network links. Two transports with one interface:
//   • PeerLink  — internet play. Signaling through the free PeerJS Cloud server (wss://0.peerjs.com,
//     PeerJS wire protocol: OPEN / HEARTBEAT / OFFER / ANSWER / CANDIDATE / LEAVE / EXPIRE), then a direct
//     WebRTC connection with two data channels: "ctrl" (reliable, JSON) and "state" (unreliable, binary).
//   • LocalLink — same-browser tabs via BroadcastChannel (local play and automated tests).
// Both expose: open() → Promise, connect(roomId) → Promise<Conn>, onConnection(cb), close().
// Conn: { peerId, sendCtrl(obj), sendState(ArrayBuffer), onCtrl(cb), onState(cb), onClose(cb), close() }.

export const PEER_SERVER = { host: "0.peerjs.com", port: 443, path: "/", key: "peerjs", secure: true };
/** Local QA only (?qa&peer=host:port on a localhost dev server): a mock signaling server. */
export function signalingServer(loc = globalThis.location) {
  try {
    const q = new URLSearchParams(loc?.search || ""),
      peer = q.get("peer");
    if (q.has("qa") && peer && ["127.0.0.1", "localhost"].includes(loc.hostname)) {
      const [host, port] = peer.split(":");
      return { host, port: Number(port) || 9000, path: "/", key: "peerjs", secure: false };
    }
  } catch {}
  return PEER_SERVER;
}
// Same public ICE servers the official PeerJS client uses by default (Google STUN + PeerJS TURN relays).
export const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478"], username: "peerjs", credential: "peerjsp" },
];
export const roomPeerId = (code) => `deadwood-v3-${String(code).toLowerCase()}`;
const token = () => Math.random().toString(36).slice(2, 12);
const browserName = (ua = globalThis.navigator?.userAgent || "") => (/firefox/i.test(ua) ? "firefox" : /safari/i.test(ua) && !/chrome|chromium|edg/i.test(ua) ? "safari" : "chrome");
/** The PeerJS cloud closes the socket on offers/answers without the official client's fields. */
const sdpPayload = (d, cid) => ({ sdp: { type: d.type, sdp: d.sdp }, type: "data", connectionId: cid, label: cid, reliable: true, serialization: "binary", browser: browserName(), metadata: null });

class Conn {
  constructor(peerId, close) {
    this.peerId = peerId;
    this._ctrl = new Set();
    this._state = new Set();
    this._close = new Set();
    this._closer = close;
    this.open = false;
  }
  onCtrl(fn) {
    this._ctrl.add(fn);
  }
  onState(fn) {
    this._state.add(fn);
  }
  onClose(fn) {
    this._close.add(fn);
  }
  emitCtrl(m) {
    for (const f of this._ctrl) f(m);
  }
  emitState(b) {
    for (const f of this._state) f(b);
  }
  emitClose() {
    if (!this.open && this._closed) return;
    this._closed = true;
    this.open = false;
    for (const f of this._close) f();
  }
  close() {
    this._closer?.();
    this.emitClose();
  }
}

/** Internet transport over PeerJS Cloud signaling + WebRTC data channels. */
export class PeerLink {
  constructor({ id, server = signalingServer(), iceServers = ICE_SERVERS, env = globalThis } = {}) {
    this.id = id || `deadwood-v3-p-${token()}`;
    this.server = server;
    this.iceServers = iceServers;
    this.env = env;
    this.peers = new Map(); // peerId → { pc, conn, ctrl, state, pending: [] }
    this._onConn = null;
    this.kind = "online";
  }
  open(timeout = 9000) {
    const { WebSocket: WS, RTCPeerConnection: RTC } = this.env;
    if (!WS || !RTC) return Promise.reject(new Error("WEBRTC_UNSUPPORTED"));
    const s = this.server,
      url = `${s.secure ? "wss" : "ws"}://${s.host}:${s.port}${s.path}peerjs?key=${s.key}&id=${encodeURIComponent(this.id)}&token=${token()}&version=1.5.4`;
    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        err ? reject(err) : resolve(this);
      };
      const timer = setTimeout(() => done(new Error("SIGNALING_OFFLINE")), timeout);
      let ws;
      try {
        ws = new WS(url);
      } catch {
        return done(new Error("SIGNALING_OFFLINE"));
      }
      this.ws = ws;
      ws.onerror = () => done(new Error("SIGNALING_OFFLINE"));
      ws.onclose = () => {
        clearInterval(this.beat);
        if (!settled) return done(new Error("SIGNALING_OFFLINE"));
        // Lost the matchmaking socket after opening: keep the room joinable by reconnecting.
        // (Players already connected talk directly over WebRTC and are unaffected.)
        if (!this.closed) setTimeout(() => this.reopen(), 2000);
      };
      ws.onmessage = (e) => {
        let m;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        if (m.type === "OPEN") {
          this.beat = setInterval(() => this.signal({ type: "HEARTBEAT" }), 5000);
          done();
        } else if (m.type === "ID-TAKEN") done(new Error("ROOM_TAKEN"));
        else if (m.type === "ERROR" || m.type === "INVALID-KEY") done(new Error("SIGNALING_OFFLINE"));
        else this.onSignal(m);
      };
    });
  }
  /**
   * Signaling messages are queued and spaced out: the public cloud server can drop messages that arrive in
   * a burst. Offers/answers are also re-sent until acknowledged (see connect / onSignal).
   */
  async reopen(tries = 0) {
    if (this.closed) return;
    try {
      await this.open();
    } catch (e) {
      if (tries < 30) setTimeout(() => this.reopen(tries + 1), e.message === "ROOM_TAKEN" ? 3000 : 5000);
    }
  }
  signal(m) {
    (this.outbox ||= []).push(JSON.stringify(m));
    if (this.pumping) return;
    this.pumping = true;
    const pump = () => {
      const next = this.outbox.shift();
      if (next === undefined || this.ws?.readyState !== 1) {
        this.pumping = false;
        if (next !== undefined) this.outbox.length = 0;
        return;
      }
      this.ws.send(next);
      setTimeout(pump, 120);
    };
    pump();
  }
  /** Wait for ICE gathering so the offer/answer carries every candidate (one message instead of a burst). */
  gather(pc, ms = 2500) {
    return new Promise((resolve) => {
      if (pc.iceGatheringState === "complete") return resolve();
      const t = setTimeout(resolve, ms);
      pc.addEventListener("icegatheringstatechange", () => {
        if (pc.iceGatheringState === "complete") {
          clearTimeout(t);
          resolve();
        }
      });
    });
  }
  onConnection(cb) {
    this._onConn = cb;
  }
  makePeer(peerId) {
    const pc = new this.env.RTCPeerConnection({ iceServers: this.iceServers }),
      rec = { pc, conn: new Conn(peerId, () => this.drop(peerId)), pending: [], opened: 0, expired: 0 };
    pc.onconnectionstatechange = () => {
      if (["failed", "closed", "disconnected"].includes(pc.connectionState)) {
        // "disconnected" can recover; give it a moment before giving up
        clearTimeout(rec.dropTimer);
        rec.dropTimer = setTimeout(() => {
          if (pc.connectionState !== "connected") this.drop(peerId);
        }, pc.connectionState === "disconnected" ? 4000 : 0);
      }
    };
    this.peers.set(peerId, rec);
    return rec;
  }
  bind(rec, ch) {
    ch.binaryType = "arraybuffer";
    if (ch.label === "ctrl") rec.ctrl = ch;
    else rec.state = ch;
    ch.onopen = () => {
      if (++rec.opened === 2) {
        rec.conn.open = true;
        rec.ready?.(rec.conn);
      }
    };
    ch.onmessage = (e) => {
      if (ch.label === "ctrl") {
        try {
          rec.conn.emitCtrl(JSON.parse(e.data));
        } catch {}
      } else rec.conn.emitState(e.data);
    };
    ch.onclose = () => this.drop(rec.conn.peerId);
    rec.conn.sendCtrl = (o) => rec.ctrl?.readyState === "open" && rec.ctrl.send(JSON.stringify(o));
    rec.conn.sendState = (b) => {
      // drop state frames when the buffer backs up instead of building lag
      if (rec.state?.readyState === "open" && rec.state.bufferedAmount < 256 * 1024) rec.state.send(b);
    };
  }
  /** Guest side: connect to a room's host. */
  async connect(hostId, timeout = 12000) {
    const rec = this.makePeer(hostId);
    this.bind(rec, rec.pc.createDataChannel("ctrl", { ordered: true }));
    this.bind(rec, rec.pc.createDataChannel("state", { ordered: false, maxRetransmits: 0 }));
    rec.cid = "dc_" + token();
    await rec.pc.setLocalDescription(await rec.pc.createOffer());
    await this.gather(rec.pc);
    const d = rec.pc.localDescription,
      offer = { type: "OFFER", dst: hostId, payload: sdpPayload(d, rec.cid) };
    this.signal(offer);
    // re-send until the host answers (the cloud relay is best-effort)
    rec.retry = setInterval(() => !rec.answered && this.signal(offer), 2000);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        clearInterval(rec.retry);
        this.drop(hostId);
        reject(new Error(rec.answered ? "CONNECTION_FAILED" : "ROOM_NOT_FOUND"));
      }, timeout);
      rec.ready = (conn) => {
        clearTimeout(timer);
        clearInterval(rec.retry);
        resolve(conn);
      };
      rec.fail = (err) => {
        if (rec.answered) return; // a late EXPIRE for an earlier copy of the offer
        clearTimeout(timer);
        clearInterval(rec.retry);
        this.drop(hostId);
        reject(new Error(err));
      };
    });
  }
  async onSignal(m) {
    const from = m.src;
    if (m.type === "OFFER") {
      const cid = m.payload?.connectionId,
        old = this.peers.get(from);
      if (old && old.cid === cid) {
        // a repeated offer: our answer was lost on the way, send it again
        if (old.answerMsg) this.signal(old.answerMsg);
        return;
      }
      if (old) this.drop(from);
      const rec = this.makePeer(from);
      rec.cid = cid;
      rec.pc.ondatachannel = (e) => this.bind(rec, e.channel);
      rec.ready = (conn) => this._onConn?.(conn);
      await rec.pc.setRemoteDescription(m.payload.sdp);
      for (const c of rec.pending.splice(0)) await rec.pc.addIceCandidate(c).catch(() => {});
      await rec.pc.setLocalDescription(await rec.pc.createAnswer());
      await this.gather(rec.pc);
      const d = rec.pc.localDescription;
      rec.answerMsg = { type: "ANSWER", dst: from, payload: sdpPayload(d, cid) };
      this.signal(rec.answerMsg);
    } else if (m.type === "ANSWER") {
      const rec = this.peers.get(from);
      if (!rec || rec.answered) return;
      rec.answered = true;
      await rec.pc.setRemoteDescription(m.payload.sdp);
      for (const c of rec.pending.splice(0)) await rec.pc.addIceCandidate(c).catch(() => {});
    } else if (m.type === "CANDIDATE") {
      const rec = this.peers.get(from);
      if (!rec) return;
      if (rec.pc.remoteDescription) await rec.pc.addIceCandidate(m.payload.candidate).catch(() => {});
      else rec.pending.push(m.payload.candidate);
    } else if (m.type === "EXPIRE") {
      // our OFFER could not be delivered: the room's host is not online (wait for a second report —
      // a single one can be a stray copy of a re-sent offer)
      const rec = this.peers.get(from);
      if (rec && ++rec.expired >= 2) rec.fail?.("ROOM_NOT_FOUND");
    } else if (m.type === "LEAVE") this.drop(from);
  }
  drop(peerId) {
    const rec = this.peers.get(peerId);
    if (!rec) return;
    this.peers.delete(peerId);
    clearInterval(rec.retry);
    try {
      rec.pc.close();
    } catch {}
    rec.conn.emitClose();
  }
  close() {
    this.closed = true;
    for (const id of [...this.peers.keys()]) {
      this.signal({ type: "LEAVE", dst: id });
      this.drop(id);
    }
    clearInterval(this.beat);
    try {
      this.ws?.close();
    } catch {}
  }
}

/** Same-browser transport (other tabs/windows) with the same interface as PeerLink. */
export class LocalLink {
  constructor({ id, env = globalThis } = {}) {
    this.id = id || `local-${token()}`;
    this.env = env;
    this.kind = "local";
    this.conns = new Map();
  }
  open() {
    const BC = this.env.BroadcastChannel;
    if (!BC) return Promise.reject(new Error("NO_CHANNEL"));
    this.bus = new BC("deadwood-v3-net");
    this.bus.onmessage = (e) => this.onBus(e.data);
    return Promise.resolve(this);
  }
  onConnection(cb) {
    this._onConn = cb;
  }
  makeConn(peerId) {
    const conn = new Conn(peerId, () => {
      this.bus?.postMessage({ to: peerId, from: this.id, kind: "bye" });
      this.conns.delete(peerId);
    });
    conn.open = true;
    conn.sendCtrl = (o) => this.bus?.postMessage({ to: peerId, from: this.id, kind: "ctrl", data: o });
    conn.sendState = (b) => this.bus?.postMessage({ to: peerId, from: this.id, kind: "state", data: b });
    this.conns.set(peerId, conn);
    return conn;
  }
  connect(hostId, timeout = 2500) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting = null;
        reject(new Error("ROOM_NOT_FOUND"));
      }, timeout);
      this.waiting = { hostId, resolve: (c) => (clearTimeout(timer), resolve(c)) };
      this.bus.postMessage({ to: hostId, from: this.id, kind: "hello" });
    });
  }
  onBus(m) {
    if (!m || m.to !== this.id) return;
    if (m.kind === "hello") {
      const conn = this.makeConn(m.from);
      this.bus.postMessage({ to: m.from, from: this.id, kind: "welcome" });
      this._onConn?.(conn);
    } else if (m.kind === "welcome" && this.waiting?.hostId === m.from) {
      const conn = this.makeConn(m.from);
      this.waiting.resolve(conn);
      this.waiting = null;
    } else if (m.kind === "ctrl") this.conns.get(m.from)?.emitCtrl(m.data);
    else if (m.kind === "state") this.conns.get(m.from)?.emitState(m.data);
    else if (m.kind === "bye") {
      const c = this.conns.get(m.from);
      this.conns.delete(m.from);
      c?.emitClose();
    }
  }
  close() {
    for (const c of [...this.conns.values()]) c.close();
    this.bus?.close();
  }
}
