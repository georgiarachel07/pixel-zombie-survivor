const KEY = "georgia-rachel-deadwood-v1";
export const DEFAULT_SETTINGS = {
  musicVolume: 1,
  sfxVolume: 1,
  shake: true,
  reduced: false,
  weather: true,
  difficulty: "normal",
};
const clamp01 = (v, d) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(1, Number(v))) : d);
export class Save {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.data = {
      gold: 0,
      totalGold: 0,
      bestKills: 0,
      runs: 0,
      shop: { hp: 0, attack: 0, speed: 0, magnet: 0, armor: 0 },
      music: false,
      sound: true,
      // v2.4 additions; older saves load with these defaults, and the save key is unchanged.
      journal: {},
      settings: { ...DEFAULT_SETTINGS },
    };
    try {
      let d = JSON.parse(storage.getItem(KEY));
      if (d && typeof d === "object") {
        for (let k of ["gold", "totalGold", "bestKills", "runs"])
          this.data[k] = Math.max(0, Number(d[k]) || 0);
        for (let k in this.data.shop)
          this.data.shop[k] = Math.min(
            10,
            Math.max(0, Math.floor(Number(d.shop?.[k]) || 0)),
          );
        this.data.music = d.music === true;
        this.data.sound = d.sound !== false;
        if (d.journal && typeof d.journal === "object")
          for (const [k, v] of Object.entries(d.journal))
            if (/^[a-z]{2,16}$/.test(k)) this.data.journal[k] = Math.max(1, Math.floor(Number(v) || 1));
        const st = d.settings || {};
        this.data.settings = {
          musicVolume: clamp01(st.musicVolume, 1),
          sfxVolume: clamp01(st.sfxVolume, 1),
          shake: st.shake !== false,
          reduced: st.reduced === true,
          weather: st.weather !== false,
          difficulty: ["easy", "normal", "hard", "nightmare"].includes(st.difficulty) ? st.difficulty : "normal",
        };
      }
    } catch {}
    this.available = true;
  }
  write() {
    try {
      this.storage.setItem(KEY, JSON.stringify(this.data));
      return true;
    } catch {
      this.available = false;
      return false;
    }
  }
  bank(gold, kills) {
    this.data.gold += gold;
    this.data.totalGold += gold;
    this.data.bestKills = Math.max(this.data.bestKills, kills);
    this.data.runs++;
    return this.write();
  }
  /** Record a Field Journal sighting. Returns true the first time this type is ever seen. */
  discover(type) {
    const first = !this.data.journal[type];
    this.data.journal[type] = (this.data.journal[type] || 0) + 1;
    if (first) this.write();
    return first;
  }
  setting(key, value) {
    this.data.settings[key] = value;
    this.write();
  }
  purchase(key, base) {
    let lv = this.data.shop[key];
    if (lv === undefined || lv >= 10) return false;
    let cost = Math.floor(base * (lv + 1) ** 1.45);
    if (this.data.gold < cost) return false;
    this.data.gold -= cost;
    this.data.shop[key]++;
    this.write();
    return true;
  }
}
