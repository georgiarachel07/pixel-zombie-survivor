const KEY = "georgia-rachel-deadwood-v1";
export const DEFAULT_SETTINGS = {
  musicVolume: 1,
  sfxVolume: 1,
  shake: true,
  reduced: false,
  weather: true,
  difficulty: "normal",
  squadBots: 2,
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
      // v3.0 kennel: owned pets (id → level 1–5), the pets brought on a run, and loadout slots.
      pets: { owned: { hound: 1 }, loadout: ["hound"], slots: 1 },
      // v3.1 Evacuation Center
      evac: { rescued: 0, scrap: 0, facilities: { walls: 0, infirmary: 0, armory: 0, forge: 0, barracks: 0, workshop: 0, radio: 0 } },
      story: { prologue: false },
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
        const pets = d.pets || {};
        if (pets.owned && typeof pets.owned === "object")
          for (const [k, v] of Object.entries(pets.owned))
            if (/^[a-z]{2,12}$/.test(k)) this.data.pets.owned[k] = Math.min(5, Math.max(1, Math.floor(Number(v) || 1)));
        this.data.pets.slots = Math.min(2, Math.max(1, Math.floor(Number(pets.slots) || 1)));
        if (Array.isArray(pets.loadout))
          this.data.pets.loadout = pets.loadout.filter((k) => this.data.pets.owned[k]).slice(0, this.data.pets.slots);
        if (!this.data.pets.loadout.length) this.data.pets.loadout = ["hound"];
        const ev = d.evac || {};
        this.data.evac.rescued = Math.max(0, Math.floor(Number(ev.rescued) || 0));
        this.data.evac.scrap = Math.max(0, Math.floor(Number(ev.scrap) || 0));
        for (const k in this.data.evac.facilities)
          this.data.evac.facilities[k] = Math.min(5, Math.max(0, Math.floor(Number(ev.facilities?.[k]) || 0)));
        const cx = d.codex || {},
          n = (v) => Math.max(0, Math.floor(Number(v) || 0));
        this.data.codex = { runs: n(cx.runs), sectors: n(cx.sectors), loops: n(cx.loops), bosses: n(cx.bosses), essences: n(cx.essences), extracted: n(cx.extracted), pads: Array.isArray(cx.pads) ? cx.pads.filter((p) => typeof p === "string").slice(0, 64) : [] };
        this.data.story = { prologue: d.story?.prologue === true };
        const st = d.settings || {};
        this.data.settings = {
          musicVolume: clamp01(st.musicVolume, 1),
          sfxVolume: clamp01(st.sfxVolume, 1),
          shake: st.shake !== false,
          reduced: st.reduced === true,
          weather: st.weather !== false,
          difficulty: ["easy", "normal", "hard", "nightmare"].includes(st.difficulty) ? st.difficulty : "normal",
          squadBots: Number.isFinite(Number(st.squadBots)) ? Math.max(0, Math.min(3, Math.floor(Number(st.squadBots)))) : 2,
          callsign: String(st.callsign || "SURVIVOR").replace(/[^\w .'-]/g, "").toUpperCase().slice(0, 12) || "SURVIVOR",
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
  /** v3.3 Codex: lifetime Expedition progress across runs and loops. */
  codexAdd(key, n = 1) {
    const c = (this.data.codex ||= { runs: 0, sectors: 0, loops: 0, bosses: 0, essences: 0, extracted: 0, pads: [] });
    c[key] = (c[key] || 0) + n;
    this.write();
  }
  findPad(id) {
    const c = (this.data.codex ||= { runs: 0, sectors: 0, loops: 0, bosses: 0, essences: 0, extracted: 0, pads: [] });
    if (c.pads.includes(id)) return false;
    c.pads.push(id);
    this.write();
    return true;
  }
  setting(key, value) {
    this.data.settings[key] = value;
    this.write();
  }
  /** Evacuation Center: upgrade a facility if scrap, gold and sheltered survivors allow. */
  upgradeFacility(id, costFn) {
    const ev = this.data.evac,
      lv = ev.facilities[id];
    if (lv === undefined || lv >= 5) return false;
    const c = costFn(lv);
    if (ev.scrap < c.scrap || this.data.gold < c.gold || ev.rescued < c.rescued) return false;
    ev.scrap -= c.scrap;
    this.data.gold -= c.gold;
    ev.facilities[id] = lv + 1;
    this.write();
    return true;
  }
  /** Kennel: buy a pet (level 1). */
  buyPet(id, cost) {
    if (this.data.pets.owned[id] || this.data.gold < cost) return false;
    this.data.gold -= cost;
    this.data.pets.owned[id] = 1;
    if (this.data.pets.loadout.length < this.data.pets.slots) this.data.pets.loadout.push(id);
    this.write();
    return true;
  }
  petUpgradeCost(id, base) {
    const lv = this.data.pets.owned[id] || 0;
    return Math.floor(base * lv ** 1.5);
  }
  upgradePet(id, base) {
    const lv = this.data.pets.owned[id];
    if (!lv || lv >= 5) return false;
    const cost = this.petUpgradeCost(id, base);
    if (this.data.gold < cost) return false;
    this.data.gold -= cost;
    this.data.pets.owned[id] = lv + 1;
    this.write();
    return true;
  }
  buyPetSlot(cost) {
    if (this.data.pets.slots >= 2 || this.data.gold < cost) return false;
    this.data.gold -= cost;
    this.data.pets.slots = 2;
    this.write();
    return true;
  }
  /** Toggle a pet in or out of the run loadout (at least one pet always comes along). */
  togglePet(id) {
    const P = this.data.pets;
    if (!P.owned[id]) return false;
    const i = P.loadout.indexOf(id);
    if (i >= 0) {
      if (P.loadout.length > 1) P.loadout.splice(i, 1);
    } else if (P.loadout.length < P.slots) P.loadout.push(id);
    else P.loadout[P.loadout.length - 1] = id;
    this.write();
    return true;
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
