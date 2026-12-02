import { GEAR, POTIONS, LEVEL_CAP, xpNeed } from "./data.js?v=3.3.0";
export class Player {
  constructor(hero, meta) {
    this.hero = hero;
    this.x = 2048;
    this.y = 2048;
    this.radius = 9;
    this.maxHp = hero.hp + meta.hp * 10;
    this.hp = this.maxHp;
    this.baseSpeed = hero.speed * (1 + meta.speed * 0.03);
    this.attack = 1 + meta.attack * 0.05;
    this.baseArmor = (hero.armor || 0) + meta.armor;
    this.baseMagnet = 52 + meta.magnet * 12;
    this.passives = {};
    this.level = 1;
    this.xp = 0;
    this.need = 9;
    this.invulnerable = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.facing = 1;
    this.moving = false;
    this.aimAngle = 0;
    this.immunity = 0;
    this.fireBuff = 0;
    this.spinTime = 0;
    this.keys = 2;
    this.lastX = 1;
    this.lastY = 0;
    // v2.3 equipment and timed potion buffs.
    this.gear = { armor: null, helmet: null };
    this.buffs = {};
    this.regenBank = 0;
    this.lastLoot = "";
  }
  gearStat(stat) {
    let n = 0;
    for (const slot of ["armor", "helmet"]) {
      const g = this.gear[slot];
      if (g) n += GEAR[slot][g.tier][stat] || 0;
    }
    return n;
  }
  buff(id) {
    return (this.buffs[id] || 0) > 0;
  }
  get damageReduction() {
    return Math.min(0.75, this.gearStat("reduce") + (this.buff("iron") ? POTIONS.iron.reduce : 0));
  }
  /**
   * Equip gear if it is an upgrade. Returns "equipped" or "salvaged" (duplicate / lower tier → gold).
   */
  equip(slot, tier) {
    const current = this.gear[slot];
    if (current && current.tier >= tier) return "salvaged";
    const before = this.gearStat("hp");
    this.gear[slot] = { tier, name: GEAR[slot][tier].name };
    const gained = this.gearStat("hp") - before;
    this.maxHp += gained;
    this.hp = Math.min(this.maxHp, this.hp + gained);
    return "equipped";
  }
  /** Apply a potion. Instant heals return the HP restored; timed potions refresh (not stack) duration. */
  drink(id) {
    const def = POTIONS[id];
    if (!def) return 0;
    if (def.heal || def.healPct) {
      const before = this.hp;
      this.hp = Math.min(this.maxHp, this.hp + (def.heal || this.maxHp * def.healPct) * (this.healBonus || 1));
      return this.hp - before;
    }
    this.buffs[id] = Math.max(this.buffs[id] || 0, def.time);
    return 0;
  }
  get speed() {
    return (
      this.baseSpeed *
      (1 + (this.passives.boots || 0) * 0.1 + (this.buff("haste") ? POTIONS.haste.speed : 0))
    );
  }
  get armor() {
    return this.baseArmor + (this.passives.armor || 0) * 2 + this.gearStat("armor");
  }
  get magnet() {
    return (
      (this.baseMagnet + (this.passives.magnet || 0) * 55 + this.gearStat("magnet") + (this.petMagnet || 0)) *
      (this.buff("magnet") ? POTIONS.magnet.magnet : 1)
    );
  }
  get damage() {
    return (
      this.attack *
      (1 + (this.passives.battery || 0) * 0.12) *
      (1 + (this.buff("rage") ? POTIONS.rage.damage : 0))
    );
  }
  get critChance() {
    return Math.min(
      0.9,
      0.05 + (this.hero.crit || 0) + (this.passives.crit || 0) * 0.07,
    );
  }
  get critMultiplier() {
    return 2 + (this.passives.crit || 0) * 0.2;
  }
  update(dt, input, world) {
    if (this.downed) {
      this.moving = false;
      input.dash = false;
      return;
    }
    this.immunity = Math.max(0, this.immunity - dt);
    this.fireBuff = Math.max(0, this.fireBuff - dt);
    this.spinTime = Math.max(0, this.spinTime - dt);
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.dashTimer = Math.max(0, this.dashTimer - dt);
    for (const id in this.buffs) {
      this.buffs[id] -= dt;
      if (this.buffs[id] <= 0) delete this.buffs[id];
    }
    const regen = this.gearStat("regen");
    if (regen > 0 && this.hp > 0 && this.hp < this.maxHp) {
      this.regenBank += regen * dt;
      if (this.regenBank >= 1) {
        const whole = Math.floor(this.regenBank);
        this.hp = Math.min(this.maxHp, this.hp + whole);
        this.regenBank -= whole;
      }
    }
    let x =
        Number(input.keys.has("d") || input.keys.has("arrowright")) -
        Number(input.keys.has("a") || input.keys.has("arrowleft")) +
        input.touchX,
      y =
        Number(input.keys.has("s") || input.keys.has("arrowdown")) -
        Number(input.keys.has("w") || input.keys.has("arrowup")) +
        input.touchY;
    let len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    this.moving = len > 0.05;
    if (this.moving) {
      this.lastX = x;
      this.lastY = y;
      if (x) this.facing = Math.sign(x);
    }
    if (input.dash && this.dashCooldown <= 0) {
      this.dashTimer = 0.18;
      this.dashCooldown = 3;
      this.invulnerable = 0.25;
    }
    input.dash = false;
    let speed = this.speed;
    // v3.3 frozen infected chill you on contact
    if (this.chill > 0) {
      this.chill -= dt;
      speed *= 0.68;
    }
    if (this.dashTimer > 0) {
      x = this.lastX;
      y = this.lastY;
      speed *= 3.5;
    }
    world.move(this, x * speed * dt, y * speed * dt);
  }
  hurt(amount, game) {
    if (this.invulnerable > 0 || this.immunity > 0) return;
    if (this.downed) {
      // hits while downed shorten the bleed-out instead of dealing damage
      this.downTime -= 1.5;
      this.invulnerable = 0.65;
      return;
    }
    // v3.0 Aegis Shield: a stored charge absorbs the hit outright.
    if ((this.member?.weapons || game.weapons)?.absorbHit?.()) {
      this.invulnerable = 0.35;
      return;
    }
    if (
      Math.random() <
      Math.min(0.7, (this.hero.dodge || 0) + (this.passives.boots || 0) * 0.03)
    ) {
      game.fx.text(this.x, this.y, "DODGE", "#b7e4db");
      this.invulnerable = 0.25;
      return;
    }
    amount *= game.difficulty?.damage || 1;
    const taken = Math.max(1, (amount - this.armor) * (1 - this.damageReduction));
    this.hp = Math.max(0, this.hp - taken);
    this.invulnerable = 0.65;
    game.fx.flash = 0.14;
    game.fx.shake = 4;
    game.audio.effect("hurt");
    if (this.hp <= 0) {
      // v3.1: with a squad bot still standing you go down instead of dying, and can be revived.
      if ((game.canRevive ? game.canRevive(this) : game.bots?.canRevivePlayer?.()) && !this.downed) {
        this.downed = true;
        this.downTime = 25;
        this.revive = 0;
        this.hp = 0;
        game.onDowned ? game.onDowned(this) : game.toast?.("YOU'RE DOWN · HOLD ON, YOUR SQUAD IS COMING", 3);
      } else if (game.playerDied) game.playerDied(this);
      else game.end(false);
    }
  }
  /** v3.3: hard level cap per run (shrine / loop blessings can raise it). */
  get capped() {
    return this.level >= (this.levelCap ?? LEVEL_CAP);
  }
  addXP(value) {
    if (this.capped) return false;
    this.xp += value;
    return this.xp >= this.need;
  }
  levelUp() {
    this.xp -= this.need;
    this.level++;
    this.need = xpNeed(this.level);
    if (this.capped) this.xp = 0;
    this.hp = Math.min(this.maxHp, this.hp + 8);
  }
}
