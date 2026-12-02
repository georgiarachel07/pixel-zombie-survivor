import { WEAPONS, PASSIVES, WEAPON_FAMILY, ESSENCES } from "./data.js?v=3.3.0";
import { inArc, inThrust } from "./Combat.js?v=3.3.0";
import { drawHeldWeapon, drawRobot, drawChainsaw, drawBuckler } from "./WeaponVisuals.js?v=3.3.0";
import { SLASH_FACING } from "./FXManager.js?v=3.3.0";
const d_shield = (w) => w.id === "shield";
export class WeaponSystem {
  // v3.2 online co-op: each system serves one squad member (falls back to the single local player).
  get player() {
    return this.member?.player || this.game.player;
  }
  get W() {
    return this.member?.weapons || this.game.weapons;
  }
  get P() {
    return this.member?.pets || this.game.pets;
  }
  get Rb() {
    return this.member?.robots || this.game.robots;
  }
  get S() {
    return this.member?.skills || this.game.skills;
  }
  get In() {
    return this.member?.input || this.game.input;
  }
  get stanceName() {
    return this.member?.stance || this.game.stance;
  }
  constructor(game, member = null) {
    this.game = game;
    this.member = member;
    this.weapons = [];
    this.passives = this.player.passives;
    this.projectiles = Array.from({ length: 500 }, () => ({
      active: false,
      hitIds: new Int32Array(1800),
    }));
    this.attackId = 0;
    this.melee = Array.from({ length: 32 }, () => ({
      active: false,
      hitIds: new Int32Array(1800),
    }));
    this.lasers = Array.from({ length: 32 }, () => ({ life: 0 }));
    this.orbHeal = 0;
    this.stolen = null;
    this.robots = {};
    // v3.0 Aegis Shield state (charges absorb hits; plates orbit the survivor and block projectiles).
    this.shield = { charges: 0, max: 0, recharge: 0, flash: 0, plates: 0, radius: 0 };
    this.add(this.player.hero.weapon);
  }
  add(id) {
    let existing = this.weapons.find((w) => w.id === id);
    if (existing) {
      existing.level = Math.min(5, existing.level + 1);
      return;
    }
    if (id === "wunder" && this.weapons.length >= 6) this.weapons.pop();
    if (this.weapons.length < 6) {
      const w = { id, level: 1, cool: 0, evolved: false, disabled: false, mount: null };
      this.weapons.push(w);
      this.P?.autoAssign(w);
      return w;
    }
  }
  /** The companion that wields a weapon (falls back to the survivor only when no squad exists, e.g. tests). */
  ownerOf(w) {
    return this.P?.ownerOf(w) || this.player;
  }
  mountsOf(c) {
    return this.weapons.filter((w) => w.mount === c.id && !w.disabled);
  }
  get primary() {
    return this.weapons[0];
  }
  steal() {
    if (this.stolen || !this.primary) return false;
    this.stolen = { level: this.primary.level, evolved: this.primary.evolved };
    this.primary.disabled = true;
    return true;
  }
  restore(escaped) {
    if (!this.stolen) return;
    if (escaped) {
      this.primary.level = 1;
      this.primary.evolved = false;
    }
    this.primary.disabled = false;
    this.stolen = null;
  }
  evolve() {
    let w = this.weapons.find(
      (w) =>
        !w.disabled &&
        w.level === 5 &&
        !w.evolved &&
        this.passives[WEAPONS[w.id].passive],
    );
    if (w) {
      w.evolved = true;
      return WEAPONS[w.id].evolved;
    }
    return null;
  }
  grantChest() {
    let w = this.weapons.find((w) => w.level < 5);
    if (w) w.level++;
    else
      this.player.hp = Math.min(
        this.player.maxHp,
        this.player.hp + 40,
      );
  }
  choices() {
    let options = [];
    for (let id in WEAPONS) {
      if (id === "wunder") continue;
      let w = this.weapons.find((w) => w.id === id);
      if ((w && w.level < 5) || (!w && this.weapons.length < 6))
        options.push({
          type: "weapon",
          id,
          name: WEAPONS[id].name,
          desc: WEAPONS[id].desc,
          level: w ? w.level + 1 : 1,
        });
    }
    for (let id in PASSIVES)
      if ((this.passives[id] || 0) < 5)
        options.push({
          type: "passive",
          id,
          name: PASSIVES[id].name,
          desc: PASSIVES[id].desc,
          level: (this.passives[id] || 0) + 1,
        });
    if (this.S && this.S.level < 5)
      options.push({
        type: "class",
        id: "class",
        name: this.S.definition.name,
        desc: "Class skill deals 15% more damage and recharges 10% faster.",
        level: this.S.level + 1,
      });
    for (let i = options.length - 1; i > 0; i--) {
      let j = (Math.random() * (i + 1)) | 0;
      [options[i], options[j]] = [options[j], options[i]];
    }
    if (options.length < 3)
      options.push(
        {
          type: "heal",
          id: "heal",
          name: "Field Rations",
          desc: "Recover 45 health.",
          level: 1,
        },
        {
          type: "gold",
          id: "gold",
          name: "Supply Cache",
          desc: "Gain 25 gold.",
          level: 1,
        },
      );
    return options.slice(0, 3);
  }
  choose(c) {
    if (c.type === "class") {
      this.S.level++;
      return;
    }
    if (c.type === "weapon") this.add(c.id);
    else if (c.type === "passive")
      this.passives[c.id] = (this.passives[c.id] || 0) + 1;
    else if (c.type === "heal")
      this.player.hp = Math.min(
        this.player.maxHp,
        this.player.hp + 45,
      );
    else this.game.runGold += 25;
  }

  damageValue(base, level = 1, evolved = false, owner = null) {
    const p = this.player,
      trait = owner ? this.P?.traitOf(owner) : null;
    let d = base * (1 + (level - 1) * 0.3) * (evolved ? 2.4 : 1) * p.damage;
    if (Math.random() < p.critChance + (trait?.crit || 0)) d *= p.critMultiplier;
    return d;
  }
  /** Storm arcs, venom and echo from socketed Essences. */
  essenceProcs(w, ess, target, damage, o) {
    const g = this.game;
    if (ess.storm && Math.random() < ess.storm) {
      let best = null,
        bd = 150 * 150;
      g.enemies.hash.query(target.x, target.y, 150, (e) => {
        const dd = (e.x - target.x) ** 2 + (e.y - target.y) ** 2;
        if (e.active && e !== target && dd < bd) {
          bd = dd;
          best = e;
        }
      });
      if (best) {
        g.enemies.hit(best, damage * 0.6);
        const l = this.lasers.find((q) => q.life <= 0);
        if (l) Object.assign(l, { x: target.x, y: target.y, tx: best.x, ty: best.y, life: 0.12, color: "#9fe7ff" });
        g.fx.emit?.("lightning", best.x, best.y);
      }
    }
    if (ess.venom) g.enemies.hit(target, 1, { bleed: damage * ess.venom });
    if (ess.echo && Math.random() < ess.echo) w.cool = Math.min(w.cool, 0.06);
  }
  onKill() {
    let p = this.player;
    const leech = this.weapons.reduce((s, w) => s + essenceStats(w).leech, 0);
    if (leech && Math.random() < leech) p.hp = Math.min(p.maxHp, p.hp + 2);
    if (Math.random() < (p.passives.lifesteal || 0) * 0.08)
      p.hp = Math.min(p.maxHp, p.hp + 1);
  }
  target(highHP = false, from = null) {
    const g = this.game,
      p = from || this.player;
    if (!highHP) return g.enemies.hash.nearest(p.x, p.y, 600);
    const candidates = [];
    for (let e of g.enemies.pool) {
      if (
        !e.active ||
        Math.abs(e.x - p.x) > g.canvas.width / 2 ||
        Math.abs(e.y - p.y) > g.canvas.height / 2
      )
        continue;
      candidates.push(e);
    }
    candidates.sort((a, b) => b.hp - a.hp);
    return (
      candidates[Math.floor(Math.random() * Math.min(5, candidates.length))] ||
      null
    );
  }
  area(x, y, r, damage, options = {}) {
    this.game.enemies.hash.query(x, y, r + 30, (e) => {
      if (Math.hypot(e.x - x, e.y - y) <= r + e.radius)
        this.game.enemies.hit(e, damage, {
          ...options,
          angle: Math.atan2(e.y - y, e.x - x),
        });
    });
  }
  laser(x, y, tx, ty, color = "#a4fff1") {
    let l = this.lasers.find((l) => l.life <= 0);
    if (l) Object.assign(l, { x, y, tx, ty, color, life: 0.13 });
  }
  beginMelee(w, angle, damage, reach, owner = this.player) {
    let a = this.melee.find((a) => !a.active);
    if (!a) return;
    let d = WEAPONS[w.id];
    Object.assign(a, {
      active: true,
      owner,
      x: owner.x,
      y: owner.y,
      angle,
      age: 0,
      duration: d.duration || 0.3,
      kind: d.melee || (d.companion === "sword" ? "arc" : "thrust"),
      reach,
      width: Math.min(Math.PI, (d.width || 0.65) * (1 + (w.level - 1) * 0.04) * (w.evolved ? 1.15 : 1)),
      damage,
      bleed: (d.bleed || 0) + (this.P?.traitOf(owner)?.burn || 0),
      knock: (d.knock || 70) * (this.P?.traitOf(owner)?.knock || 1),
      color: d.color,
      hitCount: 0,
      id: w.id,
    });
    if ((owner === this.player && w === this.primary) || owner.isBot)
      owner.weaponAnimation = {
        id: w.id,
        angle,
        age: 0,
        duration: a.duration,
        kind: a.kind,
      };
  }
  updateMelee(dt) {
    const g = this.game;
    for (let a of this.melee) {
      if (!a.active) continue;
      a.age += dt;
      a.x = a.owner.x;
      a.y = a.owner.y;
      const t = Math.min(1, a.age / a.duration),
        angle =
          a.kind === "arc" ? a.angle - a.width / 2 + a.width * t : a.angle;
      g.enemies.hash.query(a.x, a.y, a.reach + 30, (e) => {
        const key = e.id + (e.generation || 1) * 2048;
        for (let i = 0; i < a.hitCount; i++) if (a.hitIds[i] === key) return;
        const hit =
          a.kind === "arc"
            ? inArc(e.x, e.y, a.x, a.y, angle, a.reach, 0.6, e.radius)
            : inThrust(
                e.x,
                e.y,
                a.x,
                a.y,
                angle,
                a.reach * Math.sin(Math.PI * Math.min(0.95, t + 0.15)),
                a.id === "chainsaw" ? 17 : 10,
                e.radius,
              );
        if (hit) {
          a.hitIds[a.hitCount++] = key;
          g.enemies.hit(e, a.damage, {
            knock: a.knock,
            angle: a.angle,
            bleed: a.bleed,
          });
          g.fx.burst(e.x, e.y, a.color, 3);
        }
      });
      if (a.age >= a.duration) a.active = false;
    }
  }
  update(dt) {
    const g = this.game,
      p = this.player;
    this.orbHeal = Math.max(0, this.orbHeal - dt);
    if (p.weaponAnimation) p.weaponAnimation.age += dt;
    let near = this.target();
    if (near) p.aimAngle = Math.atan2(near.y - p.y, near.x - p.x);
    for (let l of this.lasers) l.life = Math.max(0, l.life - dt);
    this.updateRobots(dt);
    this.updateShield(dt);
    for (let w of this.weapons) {
      if (w.disabled) continue;
      w.cool -= dt;
      if (w.cool > 0) continue;
      if (d_shield(w)) continue; // the Aegis Shield is passive: handled by updateShield
      this.fire(w);
    }
    this.updateMelee(dt);
    const orb = this.weapons.find((w) => w.id === "necro" && !w.disabled);
    if (orb) {
      const oo = this.ownerOf(orb);
      let count = 2 + Math.floor(orb.level / 2) + (orb.evolved ? 2 : 0);
      for (let i = 0; i < count; i++) {
        let a = g.time * 2.2 + (i * Math.PI * 2) / count,
          x = oo.x + Math.cos(a) * 40,
          y = oo.y + Math.sin(a) * 40;
        g.enemies.hash.query(x, y, 30, (e) => {
          if (
            (e.orbUntil || 0) > g.time ||
            Math.hypot(e.x - x, e.y - y) > 16 + e.radius
          )
            return;
          e.orbUntil = g.time + 0.4;
          if (
            g.enemies.hit(e, this.damageValue(17, orb.level, orb.evolved)) &&
            this.orbHeal <= 0
          ) {
            p.hp = Math.min(p.maxHp, p.hp + 1);
            this.orbHeal = 0.3;
            this.laser(x, y, oo.x, oo.y, "#c5a0ef");
          }
        });
      }
    }
    for (let b of this.projectiles) {
      if (!b.active) continue;
      b.life -= dt;
      let ox = b.x,
        oy = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const obstruction =
        g.world.damageSegment?.(
          ox,
          oy,
          b.x,
          b.y,
          b.damage,
          g,
          b.radius,
          b.ballista,
        ) || false;
      if (
        b.life <= 0 ||
        (!b.ballista && (obstruction || g.world.blocked(b.x, b.y, b.radius)))
      ) {
        if (b.id === "fireball") this.explode(b);
        b.active = false;
        continue;
      }
      if (b.id === "tornado") {
        g.enemies.hash.query(b.x, b.y, b.radius + 42, (e) => {
          let dx = b.x - e.x,
            dy = b.y - e.y,
            d = Math.hypot(dx, dy);
          if (d < b.radius + 35 && !e.boss)
            g.world.move(e, (dx * 4 + b.vx) * dt, (dy * 4 + b.vy) * dt);
        });
      }
      let mx = (ox + b.x) / 2,
        my = (oy + b.y) / 2,
        r = Math.hypot(b.x - ox, b.y - oy) / 2 + b.radius + 30;
      g.enemies.hash.query(mx, my, r, (e) => {
        if (!b.active || b.hitCount >= b.hitIds.length) return;
        let vx = b.x - ox,
          vy = b.y - oy,
          l2 = vx * vx + vy * vy,
          t = l2
            ? Math.max(0, Math.min(1, ((e.x - ox) * vx + (e.y - oy) * vy) / l2))
            : 0;
        if (
          (e.x - ox - vx * t) ** 2 + (e.y - oy - vy * t) ** 2 >
          (e.radius + b.radius) ** 2
        )
          return;
        let key = e.id + (e.generation || 1) * 2048;
        for (let i = 0; i < b.hitCount; i++) if (b.hitIds[i] === key) return;
        b.hitIds[b.hitCount++] = key;
        g.enemies.hit(e, b.damage, {
          ignoreArmor: b.ballista,
          knock: b.ballista ? 140 : 0,
          angle: Math.atan2(b.vy, b.vx),
          bleed: b.burn || 0,
        });
        if (b.id === "fireball") {
          this.explode(b);
          b.active = false;
        } else if (--b.pierce <= 0) b.active = false;
        g.fx.burst(e.x, e.y, b.color, 3);
        if (Math.random() < 0.03) g.fx.emit("impact", e.x, e.y);
      });
    }
  }
  /** Lazily created companion body; persists while the run lasts. */
  robot(kind) {
    const p = this.player;
    return (this.robots[kind] ??= {
      kind,
      x: p.x - 20,
      y: p.y - 10,
      angle: 0,
      swing: -1,
      swingTime: 0.3,
      recoil: 0,
      dash: null,
      combo: null,
      burst: null,
      level: 1,
      evolved: false,
    });
  }
  updateRobots(dt) {
    const g = this.game,
      p = this.player;
    for (const kind of ["sword", "gun"]) {
      const w = this.weapons.find((x) => WEAPONS[x.id]?.companion === kind && !x.disabled);
      if (!w) continue;
      const r = this.robot(kind);
      r.level = w.level;
      r.evolved = w.evolved;
      r.recoil = Math.max(0, r.recoil - dt * 7);
      if (r.swing >= 0) {
        r.swing += dt / r.swingTime;
        if (r.swing >= 1) r.swing = -1;
      }
      if (r.dash) {
        const D = r.dash,
          dx = D.tx - r.x,
          dy = D.ty - r.y,
          d = Math.hypot(dx, dy);
        D.t += dt;
        if (d > 10 && D.t < 0.35) {
          const step = Math.min(d, 380 * dt);
          r.x += (dx / d) * step;
          r.y += (dy / d) * step;
        } else {
          const t = D.target?.active ? D.target : null,
            angle = t ? Math.atan2(t.y - r.y, t.x - r.x) : D.angle;
          r.tool = D.tool || "blade";
          if (r.tool === "chainsaw") this.robotGrind(r, D.w, angle, D.damage);
          else this.robotStrike(r, D.w, angle, D.damage, D.reach);
          if (D.w.evolved && r.tool !== "chainsaw") r.combo = { at: 0.16, w: D.w, angle: angle + Math.PI * 0.15, damage: D.damage * 0.8, reach: D.reach };
          r.dash = null;
        }
        continue;
      }
      if (r.combo && (r.combo.at -= dt) <= 0) {
        const c = r.combo;
        r.combo = null;
        this.robotStrike(r, c.w, c.angle, c.damage, c.reach);
      }
      if (r.grind && (r.grind.gap -= dt) <= 0) {
        const G = r.grind,
          t = g.enemies.hash.nearest(r.x, r.y, 80),
          angle = t ? Math.atan2(t.y - r.y, t.x - r.x) : G.angle;
        r.angle = angle;
        this.beginMelee({ id: "chainsaw", level: G.level, evolved: false }, angle, G.damage, 40, r);
        g.fx.burst(r.x + Math.cos(angle) * 22, r.y + Math.sin(angle) * 22, "#ffd27a", 3);
        G.gap = 0.16;
        if (--G.left <= 0) r.grind = null;
      }
      if (r.burst && (r.burst.gap -= dt) <= 0) {
        const B = r.burst,
          t = g.enemies.hash.nearest(r.x, r.y, 360),
          angle = t ? Math.atan2(t.y - r.y, t.x - r.x) : B.angle,
          tipX = r.x + Math.cos(angle) * 17,
          tipY = r.y - 1 + Math.sin(angle) * 17;
        r.angle = angle;
        r.recoil = 1;
        this.shoot(B.w, tipX, tipY, angle + (Math.random() - 0.5) * 0.08, B.damage);
        g.fx.play?.("muzzle", tipX, tipY, { angle });
        g.audio.effect("shot");
        B.gap = 0.075;
        if (--B.left <= 0) r.burst = null;
      }
      // Hover home: sword-bot flanks low behind, gun-bot floats over the opposite shoulder.
      const hx = p.x - p.facing * (kind === "sword" ? 24 : 12),
        hy = p.y + (kind === "sword" ? 4 : -22),
        k = 1 - Math.exp(-7 * dt);
      r.x += (hx - r.x) * k;
      r.y += (hy - r.y) * k;
      if (kind === "sword" && r.swing < 0 && !r.grind) r.angle = p.aimAngle;
      if (kind === "sword" && !this.weapons.some((x) => x.id === "chainsaw" && !x.disabled)) r.tool = "blade";
    }
  }
  robotStrike(r, w, angle, damage, reach) {
    const g = this.game;
    r.angle = angle;
    r.swing = 0;
    r.swingTime = WEAPONS[w.id].duration || 0.3;
    this.beginMelee(w, angle, damage, reach, r);
    g.fx.play?.("sword-slash", r.x, r.y, {
      follow: r,
      angle: angle - SLASH_FACING,
      scale: reach / 46,
    });
    g.audio.effect("slash");
  }
  /** The sword-bot's mirror mount: alternates its blade with the player's chainsaw while one is owned. */
  mountTool(r) {
    const saw = this.weapons.find((x) => x.id === "chainsaw" && !x.disabled);
    if (!saw) return "blade";
    r.mountToggle = !r.mountToggle;
    return r.mountToggle ? "chainsaw" : "blade";
  }
  robotGrind(r, w, angle, damage) {
    const g = this.game,
      saw = this.weapons.find((x) => x.id === "chainsaw" && !x.disabled);
    r.angle = angle;
    r.swing = 0;
    r.swingTime = 0.5;
    // Three quick grinding thrusts that inherit the chainsaw's bleed, scaled by the robot's level.
    r.grind = { left: 3, gap: 0, angle, damage: damage * 0.55, level: saw ? saw.level : 1 };
    g.audio.effect("slash");
  }
  robotSwing(w, damage, reach) {
    const g = this.game,
      r = this.robot("sword"),
      t = g.enemies.hash.nearest(r.x, r.y, 260);
    if (!t) {
      w.cool = 0.2;
      return;
    }
    const a = Math.atan2(t.y - r.y, t.x - r.x),
      stand = Math.max(10, reach * 0.55);
    r.dash = {
      tx: t.x - Math.cos(a) * stand,
      ty: t.y - Math.sin(a) * stand,
      t: 0,
      w,
      damage,
      reach,
      target: t,
      angle: a,
      tool: this.mountTool(r),
    };
  }
  robotFire(w, damage) {
    const g = this.game,
      r = this.robot("gun"),
      t = g.enemies.hash.nearest(r.x, r.y, 340);
    if (!t) {
      w.cool = 0.2;
      return;
    }
    r.burst = {
      w,
      damage,
      angle: Math.atan2(t.y - r.y, t.x - r.x),
      left: 1 + Math.floor(w.level / 2) + (w.evolved ? 2 : 0),
      gap: 0,
    };
  }
  /**
   * Fire one ready weapon from its wielder (survivor, companion, or a squad bot passing itself as
   * `owner`). Returns false when it could not fire (no target / out of melee range).
   */
  fire(w, owner = null, opts = {}) {
    const g = this.game,
      p = this.player;
    // Fires from the weapon's wielder: the survivor, a companion, or a squad bot.
    const o = owner || this.ownerOf(w),
      trait = o === p ? null : this.P?.traitOf(o),
      fam = WEAPON_FAMILY[w.id];
    if (o === p && p.downed) return false;
    const d = WEAPONS[w.id],
      target = opts.target?.active ? opts.target : w.id === "thunder" ? this.target(true, o) : this.target(false, o);
    if (!target && w.id !== "holy" && w.id !== "necro") return false;
    if (
      d.melee &&
      target &&
      Math.hypot(target.x - o.x, target.y - o.y) > d.radius * 1.5
    )
      return false;
    w.cool =
      (d.cool *
        ((o.isBot ? o.hero.rate : p.hero.rate) || 1) *
        Math.max(0.35, 1 - (o.isBot ? 0 : this.passives.cooldown || 0) * 0.08) *
        (fam === "melee" && trait?.cooldown ? trait.cooldown : 1)) /
      (1 + (w.level - 1) * 0.09) /
      (p.fireBuff > 0 ? 1.8 : 1) /
      (p.buff?.("overdrive") && o !== p ? 1.5 : 1) *
      (o !== p && !o.isBot ? 1 - (g.facilities?.workshop || 0) * 0.05 : 1);
    if (o !== p) o.fired = 0.18;
    // v3.3 Essences socketed into this weapon
    const ess = essenceStats(w);
    w.cool *= 1 - Math.min(0.6, ess.cd);
    let damage = this.damageValue(d.damage, w.level, w.evolved, o === p ? null : o) * (1 + ess.dmg) * (Math.random() < ess.crit ? p.critMultiplier : 1),
      radius =
        (d.radius || 0) * (1 + (w.level - 1) * 0.1) * (w.evolved ? 1.4 : 1) * (fam === "magic" && trait?.area ? trait.area : 1) * (1 + ess.area),
      angle = target
        ? Math.atan2(target.y - o.y, target.x - o.x)
        : p.aimAngle;
    if (w === this.primary) this.S?.mirrorAttack(w, angle, damage, radius);
    if (ess.any && target) this.essenceProcs(w, ess, target, damage, o);
    if (d.melee) {
      this.beginMelee(w, angle, damage, radius, o);
      if (w.id === "slash") g.fx.play?.("sword-slash:steel", o.x, o.y - 6, { follow: o, dy: -6, angle: angle - SLASH_FACING, scale: (radius / 60) * (w.evolved ? 1.2 : 1) });
      g.audio.effect("slash");
    } else if (w.id === "holy") {
      this.area(o.x, o.y, radius, damage, { knock: trait?.knock ? 60 : 0 });
      g.fx.ring(o.x, o.y, radius, d.color, 0.5);
      if (Math.random() < 0.12) g.fx.emit("holy", o.x, o.y);
    } else if (w.id === "thunder" || w.id === "wunder") {
      this.area(target.x, target.y, radius, damage);
      g.fx.emit("lightning", target.x, target.y);
      g.fx.bolt(target.x, target.y);
      if (w.evolved || w.id === "wunder") {
        let n = 0;
        g.enemies.hash.query(target.x, target.y, 180, (e) => {
          if (++n < 9) g.enemies.hit(e, damage * 0.6);
        });
      }
      g.audio.effect("lightning");
    } else if (w.id === "robot") {
      let n = 1 + Math.floor(w.level / 2) + (w.evolved ? 1 : 0);
      for (let i = 0; i < n; i++) {
        let a = g.time * 2 + (i * Math.PI * 2) / n,
          x = o.x + Math.cos(a) * 34,
          y = o.y + Math.sin(a) * 34,
          t = g.enemies.hash.nearest(x, y, 500);
        if (t) {
          g.enemies.hit(t, damage);
          this.laser(x, y, t.x, t.y);
        }
      }
      g.audio.effect("shot");
    } else if (d.companion === "sword") {
      this.robotSwing(w, damage, 46 * (1 + (w.level - 1) * 0.1) * (w.evolved ? 1.3 : 1));
    } else if (d.companion === "gun") {
      this.robotFire(w, damage);
    } else if (w.id === "necro") {
      /* Orbiting souls are resolved below at fixed contact intervals. */
    } else {
      if (o === p && w === this.primary)
        p.weaponAnimation = { id: w.id, angle, age: 0, duration: w.id === "bow" ? 0.4 : 0.22, kind: "ranged" };
      let n = w.evolved ? 3 : w.level >= 4 ? 2 : 1;
      for (let i = 0; i < n; i++)
        this.shoot(
          w,
          o.x,
          o.y - (o === p ? 0 : 6),
          angle + (i - (n - 1) / 2) * 0.13,
          damage,
          radius,
          { pierce: trait?.pierce ? WEAPONS[w.id].pierce + (w.evolved ? 4 : 0) + trait.pierce : 0, burn: trait?.burn || 0 },
        );
      g.audio.effect(w.id === "fireball" ? "fire" : "shot");
    }
    return true;
  }
  /** v3.0 Aegis Shield: charges recharge over time; plates orbit the survivor. */
  updateShield(dt) {
    const g = this.game,
      w = this.weapons.find((x) => x.id === "shield" && !x.disabled),
      S = this.shield;
    S.flash = Math.max(0, S.flash - dt);
    if (!w) {
      S.max = S.charges = S.plates = 0;
      return;
    }
    const trait = this.P?.traitOf(this.ownerOf(w));
    S.level = w.level;
    S.evolved = w.evolved;
    S.max = 1 + Math.floor(w.level / 2) + (w.evolved ? 2 : 0) + (trait?.charges || 0);
    S.plates = 2 + Math.floor(w.level / 2) + (w.evolved ? 2 : 0);
    S.radius = (26 + w.level * 3) * (trait?.radius || 1) * (w.evolved ? 1.2 : 1);
    S.reflect = w.level >= 3 || w.evolved ? this.damageValue(WEAPONS.shield.damage, w.level, w.evolved) : 0;
    const rate = (WEAPONS.shield.cool * Math.max(0.35, 1 - (this.passives.cooldown || 0) * 0.08)) / (1 + (w.level - 1) * 0.12);
    if (S.charges < S.max) {
      S.recharge += dt * (this.player.buff?.("recharge") ? 3 : 1);
      if (S.recharge >= rate) {
        S.recharge = 0;
        S.charges++;
        g.fx.ring?.(this.player.x, this.player.y, S.radius, "#8de6ff", 0.4);
      }
    } else S.recharge = 0;
    if (S.charges > S.max) S.charges = S.max;
  }
  plateAt(i, time) {
    const p = this.player,
      S = this.shield,
      a = time * 2.4 + (i * Math.PI * 2) / Math.max(1, S.plates);
    return { x: p.x + Math.cos(a) * S.radius, y: p.y + Math.sin(a) * S.radius * 0.7 - 6, a };
  }
  /** Called by EnemyManager for each hostile projectile; plates destroy (and at Lv3+ reflect) it. */
  blockProjectile(q) {
    const S = this.shield,
      g = this.game;
    if (!S.plates) return false;
    for (let i = 0; i < S.plates; i++) {
      const pl = this.plateAt(i, g.time);
      if (Math.hypot(q.x - pl.x, q.y - pl.y) < 9 + q.r) {
        S.flash = 0.15;
        g.fx.play?.("shield-block", pl.x, pl.y + 6, { angle: Math.atan2(q.vy, q.vx) + Math.PI, scale: 0.6 });
        if (S.reflect) {
          const t = g.enemies.hash.nearest(pl.x, pl.y, 260);
          if (t) {
            g.enemies.hit(t, S.reflect);
            this.laser(pl.x, pl.y, t.x, t.y, "#8de6ff");
          }
        }
        return true;
      }
    }
    return false;
  }
  /** Called by Player.hurt; spends a charge to absorb the hit and shove nearby zombies away. */
  absorbHit() {
    const S = this.shield,
      g = this.game,
      p = this.player;
    if (S.charges < 1) return false;
    S.charges--;
    S.flash = 0.25;
    this.area(p.x, p.y, S.radius + 26, WEAPONS.shield.damage * (1 + (S.level - 1) * 0.3), { knock: 260 });
    g.fx.play?.("shield-block", p.x, p.y + 4, { priority: true, scale: 0.8 });
    g.fx.ring?.(p.x, p.y, S.radius + 20, "#c6f6ff", 0.5);
    g.audio.effect("chest");
    return true;
  }
  drawShield(ctx, cx, cy, time) {
    const S = this.shield,
      p = this.player;
    if (!S.plates) return;
    if (S.charges >= S.max && S.max > 0) {
      const b = this.game.fx?.domeFrame?.();
      if (b) this.game.fx.drawDome(ctx, p.x - cx, p.y - cy + 6, S.radius / 34, time);
    }
    const lit = S.charges > 0;
    for (let i = 0; i < S.plates; i++) {
      const pl = this.plateAt(i, time);
      ctx.globalAlpha = lit ? 1 : 0.45;
      drawBuckler(ctx, pl.x - cx, pl.y - cy, S.evolved, S.flash);
    }
    ctx.globalAlpha = 1;
  }
  shoot(w, x, y, angle, damage, radius = 0, options = {}) {
    let b = this.projectiles.find((b) => !b.active);
    if (!b) return;
    let d = WEAPONS[w.id],
      speed = options.speed || d.speed * (this.player.hero.shotSpeed || 1);
    Object.assign(b, {
      active: true,
      id: w.id,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      damage,
      radius:
        options.radius ||
        (w.id === "tornado" ? radius : w.id === "fireball" ? 6 : 3),
      explosionRadius: radius,
      pierce: options.pierce || d.pierce + (w.evolved ? 4 : 0),
      burn: options.burn || 0,
      life: options.life || (w.id === "tornado" ? 5 : 2.2),
      color: d.color,
      hitCount: 0,
      ballista: !!options.ballista,
    });
    if (w.id === "tornado") this.game.fx.emit("tornado", x, y, b.vx, b.vy);
    return b;
  }
  explode(b) {
    this.area(b.x, b.y, b.explosionRadius, b.damage * 0.8);
    this.game.fx.emit("explosion", b.x, b.y);
    this.game.fx.ring(b.x, b.y, b.explosionRadius, "#ffa65f", 0.4);
    this.game.fx.shake = 2;
    this.game.audio.effect("explosion");
    for (let o of this.game.world.obstacles)
      if (o.active && Math.hypot(o.x - b.x, o.y - b.y) < b.explosionRadius)
        this.game.world.damageObject?.(o, b.damage, this.game);
  }
  draw(ctx, cx, cy, time) {
    const p = this.player;
    for (let a of this.melee) {
      if (!a.active) continue;
      ctx.save();
      ctx.translate(a.x - cx, a.y - cy);
      ctx.rotate(a.angle);
      ctx.strokeStyle = a.color + "88";
      ctx.lineWidth = 3;
      let t = a.age / a.duration;
      if (a.kind === "arc") {
        ctx.beginPath();
        ctx.arc(0, 0, a.reach * 0.85, -a.width / 2, -a.width / 2 + a.width * t);
        ctx.stroke();
      } else if (a.id !== "chainsaw") {
        ctx.fillStyle = a.color + "55";
        ctx.fillRect(
          6,
          -8,
          a.reach * Math.sin(Math.PI * Math.min(0.95, t + 0.15)),
          16,
        );
      }
      // Pixel models for level-up melee skills, not merely hitbox shadows.
      if (a.owner !== p) {
        /* Companion-held melee is drawn on the companion's mount. */
      } else if (a.id === "knife") {
        const reach = a.reach * Math.sin(Math.PI * Math.min(.95, t + .15));
        ctx.fillStyle = "#5d485f"; ctx.fillRect(5, -3, 9, 6);
        ctx.fillStyle = "#dfe7ed"; ctx.fillRect(14, -3, reach, 6);
        ctx.fillStyle = "#ffffff"; ctx.fillRect(17, -2, Math.max(2, reach - 4), 2);
      } else if (a.id === "pitchfork") {
        const reach = a.reach * Math.sin(Math.PI * Math.min(.95, t + .15));
        ctx.fillStyle = "#775037"; ctx.fillRect(4, -3, reach, 6);
        ctx.fillStyle = "#e1eee5";
        for (let prong = -8; prong <= 8; prong += 8) ctx.fillRect(reach, prong, 14, 3);
        ctx.fillStyle = "#99aab0"; ctx.fillRect(reach + 10, -10, 3, 20);
      } else if (a.id === "slash") {
        // Restored Greatsword: a heavy metallic blade sweeping through the full arc.
        const sweep = -a.width / 2 + a.width * t;
        ctx.save();
        ctx.rotate(sweep);
        ctx.fillStyle = "#63747e";
        ctx.fillRect(5, -5, a.reach, 10);
        ctx.fillStyle = "#dce9e6";
        ctx.fillRect(12, -3, a.reach - 9, 6);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(18, -2, a.reach - 24, 2);
        ctx.restore();
      } else if (a.id === "chainsaw" && a.owner === p) {
        // v2.4 pixel chainsaw model; the robot's mounted saw is drawn by drawRobot instead.
        const reach = a.reach * (0.55 + 0.35 * Math.sin(Math.PI * Math.min(0.95, t + 0.15)));
        if (Math.cos(a.angle) < 0) ctx.scale(1, -1);
        ctx.translate(6, 0);
        drawChainsaw(ctx, reach - 12, time, a.hitCount > 0 || t < 0.6);
      }
      ctx.restore();
    }
    for (let b of this.projectiles) {
      if (!b.active) continue;
      let x = b.x - cx,
        y = b.y - cy;
      ctx.fillStyle = b.color;
      if (b.id === "tornado") {
        for (let i = 0; i < 7; i++) {
          let a = time * 9 + i * 1.7;
          ctx.fillRect(
            x + Math.cos(a) * (14 - i) - 2,
            y - i * 4 + Math.sin(a) * 3,
            9 - i,
            3,
          );
        }
      } else if (b.id === "shuriken") {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(time * 20);
        ctx.fillRect(-5, -1, 10, 2);
        ctx.fillRect(-1, -5, 2, 10);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(b.vy, b.vx));
        ctx.fillRect(
          b.ballista ? -24 : -6,
          b.ballista ? -4 : -1,
          b.ballista ? 48 : b.id === "fireball" ? 11 : 8,
          b.ballista ? 8 : b.id === "fireball" ? 6 : 2,
        );
        ctx.fillStyle = "#fff7ce";
        ctx.fillRect(0, -1, b.ballista ? 18 : 3, 2);
        ctx.restore();
      }
    }
    for (let l of this.lasers)
      if (l.life > 0) {
        ctx.strokeStyle = l.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(l.x - cx, l.y - cy - 8);
        ctx.lineTo(l.tx - cx, l.ty - cy - 8);
        ctx.stroke();
      }
    const robot = this.weapons.find((w) => w.id === "robot" && !w.disabled);
    if (robot) {
      const ro = this.ownerOf(robot);
      let n = 1 + Math.floor(robot.level / 2) + (robot.evolved ? 1 : 0);
      for (let i = 0; i < n; i++) {
        let a = time * 2 + (i * Math.PI * 2) / n,
          x = ro.x - cx + Math.cos(a) * 34,
          y = ro.y - cy + Math.sin(a) * 34;
        ctx.fillStyle = "#869e96";
        ctx.fillRect(x - 6, y - 12, 12, 10);
        ctx.fillStyle = "#a1ffee";
        ctx.fillRect(x - 4, y - 10, 8, 3);
      }
    }
    const orb = this.weapons.find((w) => w.id === "necro" && !w.disabled);
    if (orb) {
      const oo = this.ownerOf(orb);
      let n = 2 + Math.floor(orb.level / 2) + (orb.evolved ? 2 : 0);
      for (let i = 0; i < n; i++) {
        let a = time * 2.2 + (i * Math.PI * 2) / n,
          x = oo.x - cx + Math.cos(a) * 40,
          y = oo.y - cy + Math.sin(a) * 40;
        ctx.fillStyle = "#79639c55";
        ctx.fillRect(x - 7, y - 7, 14, 14);
        ctx.fillStyle = "#b599df";
        ctx.fillRect(x - 4, y - 4, 8, 8);
        ctx.fillStyle = "#e0d0ff";
        ctx.fillRect(x - 1, y - 2, 3, 3);
      }
    }
    for (const kind of ["sword", "gun"]) {
      const r = this.robots[kind];
      if (r && this.weapons.some((x) => WEAPONS[x.id]?.companion === kind && !x.disabled))
        drawRobot(ctx, kind, r, r.x - cx, r.y - cy, time);
    }
    this.drawShield(ctx, cx, cy, time);
    // v3.0: the survivor holds no weapon; only a solo harness without a squad (tests/tools) shows one.
    if (!this.P || this.primary?.mount === "player")
      drawHeldWeapon(ctx, p, p.x - cx, p.y - cy, time, this.primary?.disabled);
  }
}
/** Sum the effects of the Essences socketed into a weapon (cached per socket layout). */
export function essenceStats(w) {
  const mods = w.mods || [],
    key = mods.join(",");
  if (w._essKey === key && w._ess) return w._ess;
  const t = { dmg: 0, cd: 0, crit: 0, area: 0, leech: 0, storm: 0, venom: 0, echo: 0, any: mods.length > 0 };
  for (const id of mods) {
    const e = ESSENCES[id];
    if (e) for (const k of ["dmg", "cd", "crit", "area", "leech", "storm", "venom", "echo"]) t[k] += e[k] || 0;
  }
  w._essKey = key;
  w._ess = t;
  return t;
}
