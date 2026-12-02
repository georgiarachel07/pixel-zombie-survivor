import { HEROES, WEAPONS, WEAPON_FAMILY } from "./data.js?v=3.3.0";
import { LINES, CLASS_LINES, pick } from "./story.js?v=3.3.0";
import { drawHero } from "./Sprites.js?v=3.3.0";
import { drawHeldWeapon } from "./WeaponVisuals.js?v=3.3.0";
// v3.1 Left 4 Dead-style survivor bots. Each bot is another survivor class with its own signature
// weapon (fired through WeaponSystem.fire), health, downed/revive state and voice. They never idle:
// they hold formation, kite or engage, focus bosses, revive the downed (you included), toss potions
// when you're low, loot what you've outgrown, and talk when it's quiet ([E] to talk).
export const REVIVE_TIME = 2.5;
export const BOT_BLEEDOUT = 30;
export const PLAYER_BLEEDOUT = 25;
const MELEE = new Set(["slash", "sword", "daggers", "pitchfork"]);

export class BotManager {
  constructor(game, count = 2, rand = Math.random) {
    this.game = game;
    this.rand = rand;
    const p = game.player,
      evac = game.save?.data?.evac?.facilities || {},
      taken = new Set((game.members || [{ player: p }]).map((m) => m.player.hero.id)),
      pool = HEROES.filter((h) => !taken.has(h.id));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = (rand() * (i + 1)) | 0;
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.barracks = evac.barracks || 0;
    this.list = pool.slice(0, Math.max(0, Math.min(3, count))).map((hero, i) => this.make(hero, i));
    this.chatter = 18 + rand() * 10;
    this.lastHorde = 0;
  }
  make(hero, i) {
    const p = this.game.player,
      a = Math.PI * 0.6 + i * ((Math.PI * 0.8) / 2),
      boost = 1 + this.barracks * 0.15,
      maxHp = Math.round(hero.hp * 0.9 * boost);
    return {
      id: "bot:" + hero.id,
      isBot: true,
      hero,
      name: hero.name,
      x: p.x + Math.cos(a) * 44,
      y: p.y + Math.sin(a) * 44,
      radius: 8,
      hp: maxHp,
      maxHp,
      armor: (hero.armor || 0) + (this.barracks >= 3 ? 2 : 0),
      speed: hero.speed * 0.95,
      facing: 1,
      aimAngle: 0,
      moving: false,
      invul: 0,
      downed: false,
      downTime: 0,
      reviveBy: null,
      revive: 0,
      dead: false,
      weapon: { id: hero.weapon, level: 1, cool: 0.5 + i * 0.2, evolved: false, mount: "bot:" + hero.id },
      slotAngle: a,
      animSeed: i * 1.7 + 0.5,
      speech: null,
      tossCool: 20,
      lowCool: 0,
      talkIndex: (Math.random() * LINES.talk.length) | 0,
      boost,
    };
  }
  get alive() {
    return this.list.filter((b) => !b.dead && !b.downed);
  }
  say(b, text, seconds = 3.2) {
    if (!b || b.dead) return;
    b.speech = { text: text.replace("{name}", b.name).replace("{player}", this.game.player.hero.name), t: seconds };
  }
  sayAny(category, chance = 1) {
    const b = this.alive[(this.rand() * this.alive.length) | 0];
    if (b && this.rand() < chance) this.say(b, pick(LINES[category], this.rand));
    return b;
  }
  /** Event hooks from other systems. */
  onBoss() {
    this.sayAny("boss");
  }
  onRescue() {
    this.sayAny("rescue");
  }
  onRescued() {
    this.sayAny("rescued");
  }
  /** Can a bot still come and pick the survivor up? */
  canRevivePlayer() {
    return this.alive.length > 0;
  }
  /** v3.2: the downed squad member (survivor or teammate) closest to a bot, if any. */
  downedMember(b) {
    const players = this.game.members ? this.game.members.map((m) => m.player) : [this.game.player];
    let best = null,
      bd = Infinity;
    for (const pl of players)
      if (pl.downed && !pl.dead) {
        const d = Math.hypot(pl.x - b.x, pl.y - b.y);
        if (d < bd) {
          bd = d;
          best = pl;
        }
      }
    return best;
  }
  /** The bot the survivor can talk to: close by and no zombies nearby. */
  talkTarget(who = null) {
    const g = this.game,
      p = who || g.player;
    if (g.enemies?.hash?.nearest?.(p.x, p.y, 120)) return null;
    return this.list.find((b) => !b.dead && !b.downed && Math.hypot(b.x - p.x, b.y - p.y) < 36) || null;
  }
  talk(b) {
    const lines = [...LINES.talk, ...LINES.memories, ...LINES.quiet, CLASS_LINES[b.hero.id]];
    b.talkIndex = (b.talkIndex + 1) % lines.length;
    this.say(b, lines[b.talkIndex], 4.5);
    this.game.audio?.effect?.("coin");
  }
  hurtBot(b, amount) {
    if (b.dead || b.downed || b.invul > 0) return;
    const g = this.game;
    b.hp -= Math.max(1, amount * (g.difficulty?.damage || 1) - b.armor);
    b.invul = 0.6;
    b.hurtT = 0.25;
    if (b.hp <= 0) {
      b.hp = 0;
      b.downed = true;
      b.downTime = BOT_BLEEDOUT;
      b.revive = 0;
      this.say(b, pick(LINES.downed, this.rand), 3);
      g.fx?.burst?.(b.x, b.y, "#c0392b", 10);
    } else if (b.hp < b.maxHp * 0.35 && b.lowCool <= 0) {
      b.lowCool = 20;
      this.say(b, pick(LINES.lowHp, this.rand));
    }
  }
  /** Hostile projectile check (called by EnemyManager); returns true if a bot absorbed it. */
  hitByProjectile(q) {
    for (const b of this.list)
      if (!b.dead && !b.downed && Math.hypot(q.x - b.x, q.y - b.y) < b.radius + q.r) {
        this.hurtBot(b, q.damage);
        return true;
      }
    return false;
  }
  update(dt) {
    const g = this.game,
      p = g.player,
      W = g.weapons,
      level = Math.min(5, 1 + Math.floor(p.level / 4));
    const bossNear = g.enemies?.pool?.find?.((e) => e.active && (e.boss || e.half) && Math.hypot(e.x - p.x, e.y - p.y) < 420);
    // Horde callout when a lot of zombies are near.
    this.lastHorde -= dt;
    if (this.lastHorde <= 0 && (g.enemies?.count || 0) > 120) {
      this.lastHorde = 35;
      this.sayAny("horde", 0.8);
    }
    for (const b of this.list) {
      if (b.dead) continue;
      if (b.speech && (b.speech.t -= dt) <= 0) b.speech = null;
      b.invul = Math.max(0, b.invul - dt);
      b.hurtT = Math.max(0, (b.hurtT || 0) - dt);
      b.tossCool -= dt;
      b.lowCool -= dt;
      if (b.weaponAnimation) b.weaponAnimation.age += dt;
      if (b.downed) {
        b.downTime -= dt;
        // the survivor can revive a downed bot by standing next to it
        // (v3.2: any squad member standing next to it)
        const helper = (g.members ? g.members.map((m) => m.player) : [p]).find((q) => !q.downed && !q.dead && Math.hypot(q.x - b.x, q.y - b.y) < 26);
        if (helper) {
          b.revive += dt;
          if (b.revive >= REVIVE_TIME) this.reviveBot(b);
        } else if (!this.list.some((o) => o.reviveBy === b)) b.revive = Math.max(0, b.revive - dt);
        if (b.downTime <= 0) {
          b.dead = true;
          g.toast?.(`${b.name.toUpperCase()} DIDN'T MAKE IT`, 3);
        }
        continue;
      }
      // ---- choose a goal ----
      let gx, gy, task = "formation";
      const downedBot = this.list.find((o) => o !== b && o.downed && !o.dead && Math.hypot(o.x - b.x, o.y - b.y) < 450);
      const downedPl = this.downedMember(b);
      if (downedPl) {
        task = "revive-player";
        gx = downedPl.x;
        gy = downedPl.y;
      } else if (downedBot) {
        task = "revive-bot";
        gx = downedBot.x;
        gy = downedBot.y;
      } else {
        const loot = this.lootFor(b);
        const t = bossNear || g.enemies?.hash?.nearest?.(b.x, b.y, 220);
        const melee = MELEE.has(b.weapon.id);
        const slot = { x: p.x + Math.cos(b.slotAngle + p.facing * 0) * 44, y: p.y + Math.sin(b.slotAngle) * 34 };
        gx = slot.x;
        gy = slot.y;
        if (loot) {
          task = "loot";
          gx = loot.x;
          gy = loot.y;
        } else if (t) {
          const d = Math.hypot(t.x - b.x, t.y - b.y),
            a = Math.atan2(t.y - b.y, t.x - b.x);
          if (melee && Math.hypot(t.x - p.x, t.y - p.y) < 170) {
            task = "engage";
            gx = t.x - Math.cos(a) * (t.radius + 12);
            gy = t.y - Math.sin(a) * (t.radius + 12);
          } else if (!melee && d < 80) {
            task = "kite";
            gx = b.x - Math.cos(a) * 60;
            gy = b.y - Math.sin(a) * 60;
          }
        }
        // toss a healing potion to a hurt survivor
        const hurt = (g.members ? g.members.map((m) => m.player) : [p]).find((pl) => !pl.downed && !pl.dead && pl.hp < pl.maxHp * 0.4 && Math.hypot(pl.x - b.x, pl.y - b.y) < 200);
        if (hurt && b.tossCool <= 0) {
          b.tossCool = 45;
          g.pickups?.drop?.(hurt.x + 10, hurt.y + 6, "potion", 0, { item: "heal" });
          g.fx?.ring?.(hurt.x, hurt.y, 16, "#e0455a", 0.5);
          this.say(b, pick(LINES.toss, this.rand));
        }
      }
      // never stray too far from the survivor (kiting stays near the squad)
      const leash = 190;
      if (Math.hypot(gx - p.x, gy - p.y) > leash) {
        const a = Math.atan2(gy - p.y, gx - p.x);
        gx = p.x + Math.cos(a) * leash;
        gy = p.y + Math.sin(a) * leash;
      }
      // separation: don't body-block the survivor or each other (reviving needs to stand close)
      const reviving = task === "revive-player" || task === "revive-bot";
      for (const o of [p, ...this.list])
        if (o !== b && !o.dead && !reviving) {
          const dx = b.x - o.x,
            dy = b.y - o.y,
            d = Math.hypot(dx, dy) || 1;
          if (d < 18) {
            gx += (dx / d) * 14;
            gy += (dy / d) * 14;
          }
        }
      let dx = gx - b.x,
        dy = gy - b.y,
        d = Math.hypot(dx, dy);
      // far from the squad on a structured map: follow the same flow field the horde uses
      if (d > 70 && g.world?.steer && Math.hypot(p.x - b.x, p.y - b.y) > 70) {
        const r = g.world.steer(b, p);
        if (r) {
          const l = Math.hypot(r.x, r.y) || 1;
          dx = (r.x / l) * d;
          dy = (r.y / l) * d;
        }
      }
      b.moving = d > 4;
      const bx = b.x,
        by = b.y;
      if (b.moving) {
        const step = Math.min(d, b.speed * dt * (d > 120 ? 1.35 : 1));
        if (g.world?.move) g.world.move(b, (dx / d) * step, (dy / d) * step);
        else {
          b.x += (dx / d) * step;
          b.y += (dy / d) * step;
        }
        if (Math.abs(dx) > 1) b.facing = Math.sign(dx);
      }
      // stuck behind cover for a moment while far away (or needed for a revive): catch up like a squadmate
      const progressed = Math.hypot(b.x - bx, b.y - by) > b.speed * dt * 0.25;
      b.stuck = b.moving && !progressed ? (b.stuck || 0) + dt : 0;
      const far = Math.hypot(p.x - b.x, p.y - b.y);
      if (far > 420 || (b.stuck > 1.2 && far > 90) || (task === "revive-player" && downedPl === p && far > 240)) {
        const s2 = g.world?.safePoint ? g.world.safePoint(p.x - p.facing * 26, p.y + 14, b.radius) : { x: p.x - 26, y: p.y + 14 };
        b.x = s2.x;
        b.y = s2.y;
        b.stuck = 0;
        g.fx?.burst?.(b.x, b.y, "#7cc0f2", 6);
      }
      // revive progress (bots standing on the downed)
      b.reviveBy = null;
      if (task === "revive-player" && downedPl && Math.hypot(downedPl.x - b.x, downedPl.y - b.y) < 24) {
        b.reviveBy = downedPl;
        downedPl.revive = (downedPl.revive || 0) + dt;
        if (downedPl.revive === dt) this.say(b, pick(LINES.reviving, this.rand));
        if (downedPl.revive >= REVIVE_TIME) this.revivePlayer(b, downedPl);
      } else if (task === "revive-bot" && downedBot && Math.hypot(downedBot.x - b.x, downedBot.y - b.y) < 24) {
        b.reviveBy = downedBot;
        downedBot.revive += dt;
        if (downedBot.revive >= REVIVE_TIME) this.reviveBot(downedBot);
      }
      // contact damage from zombies
      g.enemies?.hash?.query?.(b.x, b.y, 30, (e) => {
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.radius + b.radius) this.hurtBot(b, e.damage * (e.phase2 ? 1.3 : 1));
      });
      // weapon: always firing when something is in reach (bosses get focus)
      const w = b.weapon;
      w.level = level;
      w.cool -= dt;
      const t = bossNear && Math.hypot(bossNear.x - b.x, bossNear.y - b.y) < 400 ? bossNear : g.enemies?.hash?.nearest?.(b.x, b.y, 380);
      if (t) b.aimAngle = Math.atan2(t.y - b.y, t.x - b.x);
      if (w.cool <= 0 && t && W?.fire) {
        const fired = W.fire(w, b, { target: t });
        if (fired) w.cool *= 1 / b.boost;
        else w.cool = 0.15;
      }
    }
    // quiet-time chatter
    this.chatter -= dt;
    if (this.chatter <= 0) {
      this.chatter = 22 + this.rand() * 20;
      if (!g.enemies?.hash?.nearest?.(p.x, p.y, 170)) {
        const b = this.alive[(this.rand() * this.alive.length) | 0];
        if (b) {
          const r = this.rand();
          this.say(b, r < 0.15 ? CLASS_LINES[b.hero.id] : pick(r < 0.55 ? LINES.quiet : r < 0.85 ? LINES.memories : LINES.pets, this.rand), 4);
        }
      }
    }
  }
  /** Bots heal from potions when hurt, and equip gear the survivor has already outgrown. */
  lootFor(b) {
    const g = this.game,
      p = g.player,
      pool = g.pickups?.pool || [];
    for (const q of pool) {
      if (!q.active || q.lock > 0) continue;
      const d = Math.hypot(q.x - b.x, q.y - b.y);
      if (d > 140) continue;
      if (q.type === "potion" && (q.item === "heal" || q.item === "bigheal") && b.hp < b.maxHp * 0.6 && p.hp > p.maxHp * 0.5) {
        if (d < 12) {
          q.active = false;
          b.hp = Math.min(b.maxHp, b.hp + (q.item === "bigheal" ? b.maxHp * 0.5 : 30));
          g.fx?.ring?.(b.x, b.y, 14, "#e0455a", 0.4);
          return null;
        }
        return q;
      }
      if (q.type === "gear" && (p.gear?.[q.slot]?.tier || 0) >= q.tier && (b.gear?.[q.slot] || 0) < q.tier) {
        if (d < 12) {
          q.active = false;
          b.gear = { ...(b.gear || {}), [q.slot]: q.tier };
          b.armor += q.tier;
          this.say(b, "Thanks, I'll wear this.", 2);
          return null;
        }
        return q;
      }
    }
    return null;
  }
  reviveBot(b) {
    b.downed = false;
    b.revive = 0;
    b.hp = Math.round(b.maxHp * 0.4);
    b.invul = 1.5;
    this.say(b, pick(LINES.revived, this.rand));
    this.game.fx?.ring?.(b.x, b.y, 22, "#a6db97", 0.6);
  }
  revivePlayer(bot, who = null) {
    const g = this.game,
      p = who || g.player;
    p.downed = false;
    p.revive = 0;
    p.hp = Math.round(p.maxHp * 0.35);
    p.invulnerable = 2;
    g.toast?.(`${bot.name.toUpperCase()} GOT ${p === g.player ? "YOU" : (p.member?.name || "A TEAMMATE").toUpperCase()} UP`, 2.5);
    g.fx?.ring?.(p.x, p.y, 26, "#a6db97", 0.7);
  }
  draw(ctx, cx, cy, time) {
    let talking = 0;
    for (const b of this.list) {
      if (b.dead) continue;
      const x = b.x - cx,
        y = b.y - cy;
      if (b.downed) {
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y));
        ctx.rotate(Math.PI / 2);
        ctx.globalAlpha = 0.85;
        drawHero(ctx, b.hero, 0, 0, time, false, 1, 0);
        ctx.restore();
        // bleed-out and revive bars
        ctx.fillStyle = "#18261f";
        ctx.fillRect(x - 12, y - 24, 24, 3);
        ctx.fillStyle = "#c0392b";
        ctx.fillRect(x - 12, y - 24, 24 * (b.downTime / BOT_BLEEDOUT), 3);
        if (b.revive > 0) {
          ctx.fillStyle = "#a6db97";
          ctx.fillRect(x - 12, y - 20, 24 * Math.min(1, b.revive / REVIVE_TIME), 2);
        }
        if (((time * 3) | 0) % 2) {
          ctx.font = "bold 8px monospace";
          ctx.fillStyle = "#ffd4cc";
          ctx.fillText("HELP!", x - 11, y - 28);
        }
      } else {
        drawHero(ctx, b.hero, x, y, time, b.moving, 1, b.aimAngle, b.invul > 0.3 && ((time * 12) | 0) % 2 === 0, { entity: b, holding: true, hurt: b.hurtT > 0 ? b.hurtT / 0.25 : 0 });
        drawHeldWeapon(ctx, b, x, y, time);
        ctx.fillStyle = "#18261f";
        ctx.fillRect(x - 10, y - 30, 20, 2);
        ctx.fillStyle = b.hp < b.maxHp * 0.35 ? "#e8806c" : "#9fd6a0";
        ctx.fillRect(x - 10, y - 30, 20 * (b.hp / b.maxHp), 2);
      }
      // stagger simultaneous bubbles so overlapping squadmates stay readable
      if (b.speech) this.bubble(ctx, x, y - (b.downed ? 40 : 36) - talking++ * 22, b.speech.text, b.speech.t);
    }
  }
  bubble(ctx, x, y, text, t) {
    drawBubble(ctx, x, y, text, t);
  }
}
export function botWeaponFamily(id) {
  return WEAPON_FAMILY[id] || (WEAPONS[id]?.melee ? "melee" : "gun");
}

/** Pixel speech bubble (dark charcoal-purple panel, lime border) centred above (x, y). */
export function drawBubble(ctx, x, y, text, t = 1) {
  ctx.font = "8px monospace";
  const words = text.split(" "),
    lines = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > 28) {
      lines.push(line.trim());
      line = w;
    } else line += " " + w;
  }
  lines.push(line.trim());
  const w = Math.max(...lines.map((l) => l.length)) * 5 + 8,
    h = lines.length * 9 + 5,
    bx = Math.round(Math.max(4, Math.min(ctx.canvas.width - w - 4, x - w / 2))),
    by = Math.round(y - h);
  ctx.globalAlpha = Math.min(1, t * 3);
  ctx.fillStyle = "#1e1b24ee";
  ctx.fillRect(bx, by, w, h);
  ctx.strokeStyle = "#a3e635";
  ctx.strokeRect(bx + 0.5, by + 0.5, w - 1, h - 1);
  ctx.fillStyle = "#1e1b24ee";
  ctx.fillRect(Math.round(x) - 2, by + h, 4, 3);
  ctx.fillStyle = "#ebece0";
  lines.forEach((l, i) => ctx.fillText(l, bx + 4, by + 10 + i * 9));
  ctx.globalAlpha = 1;
}
