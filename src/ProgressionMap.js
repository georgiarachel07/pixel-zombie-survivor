// v3.3 sector star chart (Shape of Dreams-style constellation map). A seeded layered graph: one entry
// node, several middle layers of 2–4 connected nodes, and the Sector Boss at the end. The player picks a
// path one node at a time; only nodes linked from the current one can be chosen.
import { NODE_TYPES } from "./data.js?v=3.3.0";
import { seeded } from "./World.js?v=3.3.0";

export class ProgressionMap {
  constructor(seed, { layers = 7, sector = 1 } = {}) {
    this.seed = seed >>> 0;
    this.sector = sector;
    const rand = seeded(this.seed);
    this.nodes = [];
    this.layers = [];
    for (let L = 0; L < layers; L++) {
      const n = L === 0 || L === layers - 1 ? 1 : 2 + ((rand() * 3) | 0),
        row = [];
      for (let i = 0; i < n; i++) {
        const node = {
          id: this.nodes.length,
          layer: L,
          x: (i + 1) / (n + 1) + (L && L < layers - 1 ? (rand() - 0.5) * 0.08 : 0),
          type: L === layers - 1 ? "boss" : L === 0 ? "combat" : this.pickType(L, layers, rand),
          next: [],
          done: false,
        };
        this.nodes.push(node);
        row.push(node);
      }
      this.layers.push(row);
    }
    // guarantee variety: a shrine or merchant right before the boss, and at least one rescue + forge
    const pre = this.layers[layers - 2];
    if (!pre.some((n) => n.type === "shrine" || n.type === "merchant")) pre[(rand() * pre.length) | 0].type = rand() < 0.5 ? "shrine" : "merchant";
    const mids = this.nodes.filter((n) => n.layer > 0 && n.layer < layers - 2);
    for (const need of ["rescue", "forge"])
      if (mids.length && !this.nodes.some((n) => n.type === need)) mids[(rand() * mids.length) | 0].type = need;
    // edges: each node links to the 1–2 nearest nodes on the next layer; every next-layer node gets a parent
    for (let L = 0; L < layers - 1; L++) {
      const row = this.layers[L],
        nxt = this.layers[L + 1];
      for (const a of row) {
        const sorted = [...nxt].sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x));
        a.next.push(sorted[0].id);
        if (sorted[1] && rand() < 0.55) a.next.push(sorted[1].id);
      }
      for (const b of nxt)
        if (!row.some((a) => a.next.includes(b.id))) {
          const a = [...row].sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
          a.next.push(b.id);
        }
    }
    this.current = null; // id of the node being played / last cleared
  }
  pickType(L, layers, rand) {
    const pool = Object.entries(NODE_TYPES).filter(([id, t]) => t.weight > 0 && L >= (t.minLayer || 0));
    let r = rand() * pool.reduce((s, [, t]) => s + t.weight, 0);
    for (const [id, t] of pool) if ((r -= t.weight) <= 0) return id;
    return "combat";
  }
  get(id) {
    return this.nodes[id] || null;
  }
  /** Nodes the squad may travel to next. */
  choices() {
    if (this.current === null) return this.layers[0];
    const cur = this.get(this.current);
    return cur.done ? cur.next.map((id) => this.get(id)) : [];
  }
  canChoose(id) {
    return this.choices().some((n) => n.id === id);
  }
  choose(id) {
    if (!this.canChoose(id)) return null;
    this.current = id;
    return this.get(id);
  }
  complete() {
    const n = this.get(this.current);
    if (n) n.done = true;
    return n;
  }
  get finished() {
    const n = this.get(this.current);
    return !!n && n.type === "boss" && n.done;
  }
  /** Compact form for the network (types + edges are derived from the seed, so seed + progress suffice). */
  state() {
    return { seed: this.seed, sector: this.sector, layers: this.layers.length, current: this.current, done: this.nodes.filter((n) => n.done).map((n) => n.id) };
  }
  static from(st) {
    const m = new ProgressionMap(st.seed, { layers: st.layers, sector: st.sector });
    m.current = st.current;
    for (const id of st.done) if (m.nodes[id]) m.nodes[id].done = true;
    return m;
  }
}
