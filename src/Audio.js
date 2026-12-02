// Original generative dark chiptune score, three tracks (menu, stage, boss) on separate buses with
// smooth crossfades. No audio downloads, samples, copyrighted songs, or autoplay: a user gesture starts Web Audio.
export const TRACKS = ["menu", "stage", "boss"];
export const FADE_SECONDS = 1.6;
export class AudioManager {
  constructor(save) {
    this.save = save;
    this.music = save.data.music;
    this.sfx = save.data.sound;
    this.ctx = null;
    this.step = 0;
    this.next = 0;
    this.last = {};
    this.intensity = 0;
    this.suspended = false;
    this.interval = null;
    this.boss = false;
    this.bossPhase = 1;
    this.track = "menu";
    // per-track sequencer state; a fading-out track keeps playing until its fade ends
    this.seq = Object.fromEntries(TRACKS.map((t) => [t, { step: 0, next: 0, until: t === "menu" ? Infinity : 0 }]));
  }
  async unlock() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.music ? 0.23 * this.musicVolume : 0;
      this.musicGain.connect(this.master);
      this.buses = {};
      for (const t of TRACKS) {
        const g = this.ctx.createGain();
        g.gain.value = t === this.track ? 1 : 0;
        g.connect(this.musicGain);
        this.buses[t] = g;
        this.seq[t].next = this.ctx.currentTime;
        this.seq[t].until = t === this.track ? Infinity : 0;
      }
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.24 * this.sfxVolume;
      this.sfxGain.connect(this.master);
      let n = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      let a = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;
      this.next = this.ctx.currentTime;
      this.interval = setInterval(() => this.schedule(), 80);
    }
    if (this.ctx.state === "suspended") await this.ctx.resume();
  }
  /** Crossfade to a track. The outgoing track keeps sequencing until it has faded out. */
  setTrack(name) {
    if (!TRACKS.includes(name) || name === this.track) return;
    const prev = this.track;
    this.track = name;
    this.boss = name === "boss";
    if (!this.boss) this.bossPhase = 1;
    if (!this.ctx) {
      this.seq[prev].until = 0;
      this.seq[name].until = Infinity;
      return;
    }
    const now = this.ctx.currentTime;
    const s = this.seq[name];
    if (s.until <= now) {
      s.step = 0;
      s.next = now + 0.05;
    }
    s.until = Infinity;
    this.seq[prev].until = now + FADE_SECONDS;
    for (const t of TRACKS) {
      const g = this.buses[t].gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(t === name ? 1 : 0, now + FADE_SECONDS);
    }
  }
  setBoss(active) {
    if (this.track === "menu") return;
    this.setTrack(active ? "boss" : "stage");
  }
  setBossPhase(phase) {
    if (this.bossPhase === phase) return;
    this.bossPhase = phase;
  }
  get musicVolume() {
    return this.save.data.settings?.musicVolume ?? 1;
  }
  get sfxVolume() {
    return this.save.data.settings?.sfxVolume ?? 1;
  }
  /** Re-apply the saved volume sliders (v2.4 settings panel). */
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(this.music ? 0.23 * this.musicVolume : 0, t, 0.08);
    this.sfxGain.gain.setTargetAtTime(0.24 * this.sfxVolume, t, 0.08);
  }
  setMusic(on) {
    this.music = on;
    this.save.data.music = on;
    this.save.write();
    if (this.ctx)
      this.musicGain.gain.setTargetAtTime(
        on ? 0.23 * this.musicVolume : 0,
        this.ctx.currentTime,
        0.12,
      );
  }
  setSound(on) {
    this.sfx = on;
    this.save.data.sound = on;
    this.save.write();
  }
  tone(freq, type, time, duration, volume, dest, slide = 0) {
    let o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, time);
    if (slide)
      o.frequency.exponentialRampToValueAtTime(
        Math.max(20, slide),
        time + duration,
      );
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    o.connect(g);
    g.connect(dest);
    o.start(time);
    o.stop(time + duration + 0.02);
    o.onended = () => {
      o.disconnect();
      g.disconnect();
    };
  }
  hiss(time, duration, volume, dest) {
    let b = this.ctx.createBufferSource(),
      g = this.ctx.createGain(),
      filter = this.ctx.createBiquadFilter();
    b.buffer = this.noise;
    filter.type = "highpass";
    filter.frequency.value = 5000;
    b.connect(filter);
    filter.connect(g);
    g.connect(dest);
    g.gain.setValueAtTime(volume, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    b.start(time);
    b.stop(time + duration);
    b.onended = () => {
      b.disconnect();
      filter.disconnect();
      g.disconnect();
    };
  }
  schedule() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    for (const t of TRACKS) {
      const q = this.seq[t];
      if (this.suspended || !this.music || q.until <= now) {
        q.next = now;
        continue;
      }
      if (q.next < now) q.next = now;
      while (q.next < now + 0.2 && q.next < q.until) {
        const dur = t === "menu" ? this.menuStep(q) : this.gameStep(q, t === "boss");
        q.step++;
        q.next += dur;
      }
    }
  }
  /** Menu theme: slow 76 BPM, hollow pad chords, a sparse plucked motif, heartbeat sub and radio static. */
  menuStep(q) {
    const s = q.step % 32,
      bar = Math.floor(q.step / 32) % 4,
      root = [45, 41, 36, 43][bar],
      hz = (n) => 440 * 2 ** ((n - 69) / 12),
      bus = this.buses.menu,
      at = q.next,
      motif = [12, null, 15, null, 19, 17, null, 15, 12, null, null, 10, 12, null, null, null];
    if (s === 0) {
      this.tone(hz(root), "sine", at, 4.6, 0.32, bus);
      this.tone(hz(root + 7), "sine", at, 4.6, 0.12, bus);
      this.tone(hz(root + 15), "triangle", at, 4.2, 0.06, bus);
    }
    if (s % 2 === 0) {
      const m = motif[(s / 2 + bar * 3) % 16];
      if (m !== null && (bar !== 3 || s < 16)) this.tone(hz(root + 12 + m), "triangle", at, 0.5, 0.12, bus, hz(root + 12 + m) * 0.995);
    }
    if (s === 0 || s === 3) this.tone(70, "sine", at, 0.22, s ? 0.35 : 0.55, bus, 38);
    if (s === 24 && bar % 2 === 1) this.hiss(at, 0.6, 0.025, bus);
    return 60 / 76 / 4;
  }
  gameStep(q, boss) {
    let s = q.step % 32,
      bar = Math.floor(q.step / 32) % 4,
      root = (boss ? (this.bossPhase > 1 ? [34, 37, 32, 39] : [38, 38, 41, 37]) : [45, 41, 48, 43])[bar],
      hz = (n) => 440 * 2 ** ((n - 69) / 12),
      arp = boss ? [0, 1, 7, 12, 13, 7, 1, 7] : [0, 7, 12, 15, 12, 7, 3, 7],
      bus = this.buses[boss ? "boss" : "stage"],
      at = q.next;
    if (s % 4 === 0) this.tone(hz(root), "triangle", at, 0.38, 0.6, bus);
    if (s % 2 === 0)
      this.tone(hz(root + 12 + arp[((s / 2) | 0) % 8]), "square", at, 0.15, 0.1 + this.intensity * 0.06, bus);
    if (s % (boss ? 4 : 8) === 0) this.tone(120, "sine", at, 0.15, 0.8, bus, 34);
    if (s % 4 === 2) this.hiss(at, 0.055, 0.09, bus);
    if (s === 0) {
      this.tone(hz(root + 12), "sine", at, 3.2, 0.12, bus);
      this.tone(hz(root + 19), "sine", at, 3.2, 0.07, bus);
    }
    if (this.intensity > 0.5 && s % 4 === 1) this.hiss(at, 0.025, 0.05, bus);
    return 60 / (boss ? (this.bossPhase > 1 ? 166 : 142) : 106) / 4;
  }
  effect(type) {
    if (!this.ctx || !this.sfx || this.ctx.state !== "running") return;
    let t = this.ctx.currentTime;
    if (
      t - (this.last[type] ?? -10) <
      ({ gem: 0.09, shot: 0.08, explosion: 0.18 }[type] || 0.07)
    )
      return;
    this.last[type] = t;
    const d = this.sfxGain;
    if (type === "shot") {
      this.tone(170, "square", t, 0.045, 0.12, d, 60);
    } else if (type === "gem" || type === "coin") {
      this.tone(type === "gem" ? 960 : 1250, "sine", t, 0.075, 0.12, d, 1500);
    } else if (type === "hurt") {
      this.tone(100, "sawtooth", t, 0.18, 0.4, d, 35);
    } else if (type === "explosion") {
      this.hiss(t, 0.3, 0.6, d);
      this.tone(90, "sawtooth", t, 0.35, 0.5, d, 20);
    } else if (type === "lightning") {
      this.hiss(t, 0.22, 0.35, d);
      this.tone(330, "sawtooth", t, 0.15, 0.2, d, 70);
    } else if (type === "boss") {
      [0, 0.16, 0.32].forEach((v, i) =>
        this.tone(110 - i * 15, "sawtooth", t + v, 0.3, 0.4, d),
      );
    } else if (type === "portal") {
      this.tone(220, "sine", t, 0.6, 0.25, d, 880);
      this.hiss(t, 0.5, 0.12, d);
    } else if (type === "chest" || type === "level") {
      [0, 4, 7, 12].forEach((n, i) =>
        this.tone(440 * 2 ** (n / 12), "triangle", t + i * 0.09, 0.25, 0.25, d),
      );
    } else {
      this.tone(230, "triangle", t, 0.12, 0.18, d, 60);
    }
  }
}

