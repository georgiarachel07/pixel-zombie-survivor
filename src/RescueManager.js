import { CIVILIAN_NAMES, pick } from "./story.js?v=3.3.0";
import { rollTier, rollPotion } from "./data.js?v=3.3.0";
import { drawBubble } from "./BotManager.js?v=3.3.0";
import { drawHero } from "./Sprites.js?v=3.3.0";
// v3.1 dynamic rescue missions. A stranded survivor calls for help while surrounded; clear the
// threat, press [E] to rescue, escort them (they follow the squad) into the green evac beacon to
// deliver them to the Evacuation Center for immediate rewards and permanent progress.
export const RESCUE_RADIUS = 100;
export const EVAC_RADIUS = 46;

export class RescueManager {
  constructor(game, rand = Math.random) {
    this.game = game;
    this.rand = rand;
    const radio = game.save?.data?.evac?.facilities?.radio || 0;
    this.interval = [100 * (1 - radio * 0.12), 150 * (1 - radio * 0.12)];
    this.timer = 55 + rand() * 20;
    this.civilians = [];
    this.evac = null;
    this.delivered = 0;
    this.callClock = 0;
    this.bonusScrap = radio >= 3 ? 1 : 0;
  }
  get trapped() {
    return this.civilians.find((c) => c.state === "trapped") || null;
  }
  get following() {
    return this.civilians.filter((c) => c.state === "following");
  }
  /** Start a distress mission now (also used by QA/tests). */
  spawn(at = null) {
    const g = this.game,
      p = g.player,
      a = this.rand() * Math.PI * 2,
      d = 330 + this.rand() * 90,
      pt = at || g.world.safePoint(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 10);
    const c = {
      name: pick(CIVILIAN_NAMES, this.rand),
      x: pt.x,
      y: pt.y,
      radius: 7,
      hp: 50,
      maxHp: 50,
      state: "trapped",
      invul: 0,
      look: (this.rand() * 4) | 0,
      t: 0,
    };
    this.civilians.push(c);
    const n = 8 + Math.min(10, Math.floor(g.time / 60));
    for (let i = 0; i < n; i++) {
      const b = (i / n) * Math.PI * 2,
        r = 60 + this.rand() * 45;
      g.enemies?.spawn?.(i % 4 === 0 ? "runner" : "normal", c.x + Math.cos(b) * r, c.y + Math.sin(b) * r);
    }
    g.toast?.(`DISTRESS CALL · ${c.name.toUpperCase()} IS TRAPPED · FOLLOW THE HELP MARKER`, 3.5);
    g.bots?.onRescue?.();
    g.pets?.onDistress?.(c);
    return c;
  }
  /** v3.3: a patient placed by an event (medical camp) — no ambush, no announcement. */
  spawnQuiet(at) {
    const c = { name: pick(CIVILIAN_NAMES, this.rand), x: at.x, y: at.y, radius: 7, hp: 50, maxHp: 50, state: "camp", invul: 0, look: (this.rand() * 4) | 0, t: 0 };
    this.civilians.push(c);
    return c;
  }
  /** Zombies still threatening a trapped civilian. */
  threats(c) {
    let n = 0;
    this.game.enemies?.hash?.query?.(c.x, c.y, RESCUE_RADIUS, (e) => {
      if (Math.hypot(e.x - c.x, e.y - c.y) < RESCUE_RADIUS) n++;
    });
    return n;
  }
  canRescue(c, who = null) {
    const p = who || this.game.player;
    return c && c.state === "trapped" && this.threats(c) <= 1 && Math.hypot(p.x - c.x, p.y - c.y) < 36;
  }
  /** [E] near a cleared civilian. Returns true if it consumed the press. */
  interact(who = null) {
    const c = this.trapped;
    if (!this.canRescue(c, who)) return false;
    c.state = "following";
    const g = this.game,
      p = g.player,
      a = this.rand() * Math.PI * 2,
      d = 380 + this.rand() * 100,
      pt = g.world.safePoint(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, EVAC_RADIUS * 0.6);
    this.evac = { x: pt.x, y: pt.y, t: 0 };
    g.toast?.(`${c.name.toUpperCase()} RESCUED · ESCORT THEM TO THE GREEN EVAC BEACON`, 3.5);
    g.fx?.ring?.(c.x, c.y, 24, "#a6db97", 0.7);
    g.audio?.effect?.("chest");
    g.bots?.onRescued?.();
    return true;
  }
  /** Rewards for one delivered survivor. Returns a description for the toast. */
  reward(c) {
    const g = this.game,
      gain = g.mode?.mult || 1,
      gold = Math.round(40 * gain),
      scrap = 2 + this.bonusScrap,
      r = this.rand(),
      p = g.player;
    g.runGold = (g.runGold || 0) + gold;
    const ev = g.save?.data?.evac;
    if (ev) {
      ev.rescued = (ev.rescued || 0) + 1;
      ev.scrap = (ev.scrap || 0) + scrap;
      g.save.write?.();
    }
    let extra;
    if (r < 0.4) {
      g.pickups?.drop?.(p.x + 12, p.y, "potion", 0, { item: rollPotion(this.rand, true) });
      extra = "RARE POTION";
    } else if (r < 0.7) {
      g.pickups?.drop?.(p.x + 12, p.y, "gear", 0, { slot: this.rand() < 0.5 ? "armor" : "helmet", tier: rollTier((g.time || 0) + 600, this.rand, 2) });
      extra = "TIER GEAR";
    } else {
      g.weapons?.grantChest?.();
      extra = "ARSENAL UPGRADE";
    }
    this.delivered++;
    return `+${gold} GOLD · +${scrap} SCRAP · ${extra}`;
  }
  update(dt) {
    const g = this.game,
      p = g.player,
      boss = g.director?.suppressing || g.enemies?.pool?.some?.((e) => e.active && e.boss);
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = this.interval[0] + this.rand() * (this.interval[1] - this.interval[0]);
      if (!boss && !this.trapped && this.following.length < 3) this.spawn();
    }
    let lead = p;
    for (const c of this.civilians) {
      c.t += dt;
      c.invul = Math.max(0, c.invul - dt);
      if (c.state === "dead" || c.state === "delivered") continue;
      // zombies hurt civilians
      g.enemies?.hash?.query?.(c.x, c.y, 26, (e) => {
        if (c.invul <= 0 && Math.hypot(e.x - c.x, e.y - c.y) < e.radius + c.radius) {
          c.hp -= e.damage * 0.8;
          c.invul = 0.7;
          g.fx?.burst?.(c.x, c.y, "#c0392b", 4);
        }
      });
      if (c.hp <= 0) {
        c.state = "dead";
        g.toast?.(`${c.name.toUpperCase()} WAS LOST · RESCUE FAILED`, 3);
        continue;
      }
      if (c.state === "trapped") {
        this.callClock -= dt;
        if (this.callClock <= 0) {
          this.callClock = 4;
          c.call = 2.2;
        }
      } else if (c.state === "following") {
        // follow in a short chain behind the survivor
        const tx = lead.x - (lead === p ? p.facing * 20 : 0),
          ty = lead.y + 14,
          dx = tx - c.x,
          dy = ty - c.y,
          d = Math.hypot(dx, dy);
        if (d > 14) {
          const step = Math.min(d - 10, 112 * dt * (d > 90 ? 1.6 : 1));
          if (g.world?.move) g.world.move(c, (dx / d) * step, (dy / d) * step);
          else {
            c.x += (dx / d) * step;
            c.y += (dy / d) * step;
          }
          c.moving = true;
        } else c.moving = false;
        if (d > 360) {
          c.x = tx;
          c.y = ty;
        }
        lead = c;
        if (this.evac && Math.hypot(c.x - this.evac.x, c.y - this.evac.y) < EVAC_RADIUS) {
          c.state = "delivered";
          const msg = this.reward(c);
          g.toast?.(`${c.name.toUpperCase()} EVACUATED · ${msg}`, 3.5);
          g.fx?.play?.("warp-out", c.x, c.y, { scale: 0.6 });
          g.audio?.effect?.("level");
        }
      }
      if (c.call) c.call = Math.max(0, c.call - dt);
    }
    if (this.evac) {
      this.evac.t += dt;
      if (!this.following.length) this.evac = null;
    }
    this.civilians = this.civilians.filter((c) => c.state === "trapped" || c.state === "following" || c.state === "camp" || c.t < 3);
  }
  /** On a successful run end, survivors still following are evacuated too. */
  extractFollowers() {
    let n = 0;
    for (const c of this.following) {
      c.state = "delivered";
      this.reward(c);
      n++;
    }
    return n;
  }
  /** Markers for the minimap and off-screen indicators. */
  markers() {
    const out = [];
    const c = this.trapped;
    if (c) out.push({ x: c.x, y: c.y, kind: "help", color: "#ffd166", label: "HELP" });
    if (this.evac) out.push({ x: this.evac.x, y: this.evac.y, kind: "evac", color: "#7cf08a", label: "EVAC" });
    return out;
  }
  draw(ctx, cx, cy, time) {
    if (this.evac) {
      const x = this.evac.x - cx,
        y = this.evac.y - cy,
        pulse = 1 + Math.sin(time * 4) * 0.06;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "rgba(124,240,138,0.12)";
      ctx.beginPath();
      ctx.ellipse(x, y, EVAC_RADIUS * pulse, EVAC_RADIUS * 0.6 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(124,240,138,0.35)";
      ctx.fillRect(x - 3, y - 90, 6, 90);
      ctx.fillStyle = "rgba(220,255,220,0.6)";
      ctx.fillRect(x - 1, y - 90, 2, 90);
      ctx.restore();
      ctx.strokeStyle = "#7cf08a";
      ctx.beginPath();
      ctx.ellipse(x, y, EVAC_RADIUS, EVAC_RADIUS * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = "bold 8px monospace";
      ctx.fillStyle = "#7cf08a";
      ctx.fillText("EVAC", x - 10, y - 94);
    }
    const p = this.game.player;
    for (const c of this.civilians) {
      if (c.state === "dead" || c.state === "delivered") continue;
      const x = Math.round(c.x - cx),
        y = Math.round(c.y - cy),
        step = c.moving ? ((time * 8) | 0) % 2 : 0,
        shirt = ["#c9a227", "#5b8bd6", "#c45b7a", "#7aa35b"][c.look],
        wave = c.state === "trapped" ? Math.round(Math.sin(time * 10) * 2) : 0;
      // v3.3: full-height voxel-proportioned survivors (same rig as the squad): injured limp, waving,
      // and running once secured
      const R = (a, b, w, h, col) => {
        ctx.fillStyle = col;
        ctx.fillRect(x + a, y + b, w, h);
      };
      c.hero ||= { id: "civilian", name: c.name, color: shirt, animSeed: c.look * 1.3 };
      c.animSeed = c.look * 1.3 + 0.4;
      drawHero(ctx, c.hero, x, y, time, c.moving || c.state === "following", 1, c.facing ?? 0, false, { wave: c.state === "trapped" || c.state === "camp", injured: c.hp < c.maxHp * 0.6, hair: ["#3b2a20", "#d8b25a", "#1a1a1a", "#8a3a2a"][c.look] });
      // health bar
      R(-8, -44, 16, 2, "#18261f");
      R(-8, -44, (16 * c.hp) / c.maxHp, 2, "#ffd166");
      if (c.state === "camp" && ((c.t + c.look * 3) % 9) < 2.2) drawBubble(ctx, x, y - 50, ["Hold them off!", "Is the flare up yet?", "Don't let them in!", "Thank god you're here."][c.look], 1);
      if (c.state === "trapped") {
        if (c.call > 0) drawBubble(ctx, x, y - 50, "Help! Over here!", c.call);
        if (this.canRescue(c) && ((time * 3) | 0) % 2) {
          ctx.font = "bold 8px monospace";
          ctx.fillStyle = "#ffd166";
          ctx.fillText("[E] RESCUE", x - 22, y + 16);
        } else if (Math.hypot(p.x - c.x, p.y - c.y) < 140 && this.threats(c) > 1) {
          ctx.font = "8px monospace";
          ctx.fillStyle = "#ffd4cc";
          ctx.fillText(`CLEAR ${this.threats(c)} ZOMBIES`, x - 30, y + 16);
        }
      }
    }
  }
}
