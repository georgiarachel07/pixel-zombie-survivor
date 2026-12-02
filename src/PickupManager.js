import { GEAR, POTIONS, TIER_COLORS, ESSENCES, ESSENCE_RARITY } from "./data.js?v=3.3.0";
import { baked, drawBakedFrame } from "./FXManager.js?v=3.3.0";
import { DATAPADS } from "./story.js?v=3.3.0";
// Valuable drops are never evicted when the pool is saturated; XP and gold are recycled instead.
export const VALUABLE = new Set(["chest", "rewardChest", "gear", "potion", "key", "essence", "shard", "datapad"]);
export class PickupManager {
  constructor(game) {
    this.game = game;
    this.pool = Array.from({ length: 2500 }, () => ({ active: false }));
    this.cursor = 0;
  }
  drop(x, y, type, value, extra = null) {
    let item = null;
    for (let i = 0; i < this.pool.length; i++) {
      let j = (this.cursor + i) % this.pool.length;
      if (!this.pool[j].active) {
        item = this.pool[j];
        this.cursor = (j + 1) % this.pool.length;
        break;
      }
    }
    if (!item && type !== "xp")
      item =
        this.pool.find((q) => q.type === "xp") ||
        this.pool.find((q) => q.type === "gold") ||
        (VALUABLE.has(type) ? this.pool.find((q) => !VALUABLE.has(q.type)) : null);
    if (!item) {
      if (type === "xp") {
        // Merge XP in a bounded pool instead of allocating more drops.
        let near = this.pool.find(
          (q) =>
            q.active && q.type === "xp" && Math.hypot(q.x - x, q.y - y) < 80,
        );
        if (near) near.value += value;
      }
      return null;
    }
    for (const k of ["item", "slot", "tier", "bundle"]) delete item[k];
    Object.assign(item, {
      active: true,
      x,
      y,
      type,
      value,
      age: 0,
      magnetized: false,
      vx: 0,
      vy: 0,
      lock: 0,
      ...(extra || {}),
    });
    if (type === "gear" && item.tier >= 2) this.game.fx.ring?.(x, y, 20, TIER_COLORS[item.tier], 0.8);
    return item;
  }
  /** Pop an item out with a little velocity and a short pickup lock so spills read on screen. */
  spill(x, y, type, value, extra, angle, speed = 90) {
    return this.drop(x, y, type, value, {
      ...(extra || {}),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      lock: 0.6,
    });
  }
  openRewardChest(q) {
    const g = this.game,
      b = q.bundle || {};
    g.fx.play?.("chest-open", q.x, q.y + 6, { priority: true });
    g.fx.emit("holy", q.x, q.y, 0, 0, true);
    g.fx.shake = 5;
    g.audio.effect("chest");
    let a = Math.random() * Math.PI * 2;
    const step = () => (a += (Math.PI * 2) / 5);
    if (b.gearSlot) this.spill(q.x, q.y, "gear", 0, { slot: b.gearSlot, tier: b.tier }, step());
    if (b.potion) this.spill(q.x, q.y, "potion", 0, { item: b.potion }, step());
    if (b.potion2) this.spill(q.x, q.y, "potion", 0, { item: b.potion2 }, step());
    if (b.key) this.spill(q.x, q.y, "key", 1, null, step());
    if (b.gold) this.spill(q.x, q.y, "gold", b.gold, null, step());
    g.toast(`REWARD CHEST · ${b.tier ? "TIER " + b.tier + " GEAR" : "SUPPLIES"} + RARE POTION`, 3);
  }
  collect(q, who = null) {
    const g = this.game,
      p = who || g.player,
      gain = g.mode.mult * (p.hero.gain || 1);
    if (q.type === "essence") {
      // v3.3 Essence: goes to the collector's satchel; socket it from the Essence panel [TAB]
      const def = ESSENCES[q.item] || ESSENCES.power,
        m = p.member;
      if (m) (m.essences ||= []).push(q.item);
      g.save?.codexAdd?.("essences");
      g.fx.play?.("loot-beam:3", q.x, q.y + 6, { alpha: 0.9 });
      g.fx.ring?.(p.x, p.y, 26, ESSENCE_RARITY[def.rarity].color, 0.7);
      if (!m || m === g.local) g.toast(`ESSENCE · ${def.name.toUpperCase()} (${def.rarity.toUpperCase()}) · [TAB] TO SOCKET`, 3, true);
      g.audio.effect("chest");
      q.active = false;
      return;
    }
    if (q.type === "potion") {
      const def = POTIONS[q.item] || POTIONS.heal,
        healed = p.drink(q.item);
      const PW = p.member?.weapons || g.weapons;
      if (q.item === "recharge" && PW?.shield) PW.shield.charges = PW.shield.max;
      p.lastLoot = def.name;
      g.fx.play?.("collect", p.x, p.y, { scale: 0.7 });
      if (healed) g.fx.text(p.x, p.y, `+${Math.round(healed)} HP`, "#a6db97");
      else {
        g.toast(`${def.name.toUpperCase()} · ${def.desc.toUpperCase()}`, 2.5);
        const until = () => p.buff(q.item) && g.player === p;
        if (q.item === "haste" || q.item === "rage")
          g.fx.play?.(q.item, p.x, p.y, { follow: p, until, behind: q.item === "haste", alpha: 0.85 });
        else g.fx.ring(p.x, p.y, 26, def.color, 0.8);
      }
      g.audio.effect("gem");
    } else if (q.type === "gear") {
      const def = GEAR[q.slot]?.[q.tier];
      if (!def) return;
      const result = p.equip(q.slot, q.tier);
      p.lastLoot = def.name;
      g.fx.play?.("collect", p.x, p.y, { scale: 0.9, priority: true });
      g.fx.ring(p.x, p.y, 30, TIER_COLORS[q.tier], 0.9);
      if (result === "equipped") g.toast(`EQUIPPED · ${def.name.toUpperCase()} (T${q.tier})`, 3);
      else {
        g.runGold += Math.round(10 * q.tier * gain);
        g.toast(`SALVAGED · ${def.name.toUpperCase()} → ${Math.round(10 * q.tier * gain)} GOLD`, 2.5);
      }
      g.audio.effect("chest");
    } else if (q.type === "rewardChest") {
      this.openRewardChest(q);
    }
  }
  update(dt) {
    let g = this.game,
      team = g.player,
      collectors = g.members ? g.members.map((m) => m.player).filter((x) => !x.dead && !x.downed) : [g.player];
    if (!collectors.length) collectors = [g.player];
    for (let q of this.pool) {
      if (!q.active) continue;
      q.age += dt;
      // v3.2: the nearest living squad member collects; XP always feeds the shared team level.
      let p = collectors[0];
      if (collectors.length > 1) {
        let bd = Infinity;
        for (const c of collectors) {
          const cd = (c.x - q.x) ** 2 + (c.y - q.y) ** 2;
          if (cd < bd) {
            bd = cd;
            p = c;
          }
        }
      }
      const W = p.member?.weapons || g.weapons;
      let dx = p.x - q.x,
        dy = p.y - q.y,
        d = Math.hypot(dx, dy);
      if (q.vx || q.vy) {
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        const k = Math.exp(-6 * dt);
        q.vx *= k;
        q.vy *= k;
        if (Math.abs(q.vx) + Math.abs(q.vy) < 2) q.vx = q.vy = 0;
      }
      if (q.lock > 0) {
        q.lock -= dt;
        continue;
      }
      const heavy = q.type === "chest" || q.type === "rewardChest";
      if ((!heavy && d < p.magnet) || (heavy && d < 36)) q.magnetized = true;
      if (q.magnetized && d > 0) {
        q.x += (dx / d) * Math.min(d, dt * (180 + q.age * 5));
        q.y += (dy / d) * Math.min(d, dt * (180 + q.age * 5));
      }
      if (d < 15) {
        q.active = false;
        let gain = g.mode.mult * (p.hero.gain || 1);
        if (q.type === "xp") {
          team.addXP(q.value * gain);
          g.audio.effect("gem");
        } else if (q.type === "gold") {
          g.runGold += Math.round(q.value * gain);
          g.audio.effect("coin");
        } else if (q.type === "heal") {
          p.hp = Math.min(p.maxHp, p.hp + q.value);
          g.fx.text(p.x, p.y, "+15 HP", "#a6db97");
        } else if (q.type === "rapid") {
          p.fireBuff = Math.max(p.fireBuff, 6);
          g.toast("RAPID FIRE · 6 SECONDS");
          g.audio.effect("chest");
        } else if (q.type === "potion" || q.type === "gear" || q.type === "rewardChest" || q.type === "essence") {
          this.collect(q, p);
        } else if (q.type === "datapad") {
          const pad = DATAPADS[q.item];
          if (pad && g.save?.findPad?.(q.item)) g.toast(`DATA-PAD · "${pad.title}" · READ IT IN THE CODEX`, 4);
          else g.toast("DATA-PAD · ALREADY IN YOUR CODEX", 2);
          g.fx.play?.("collect", p.x, p.y, { scale: 0.6 });
          g.audio.effect("chest");
        } else if (q.type === "shard") {
          g.shards = (g.shards || 0) + q.value;
          g.fx.play?.("collect", p.x, p.y, { scale: 0.5 });
          g.toast(`+${q.value} RIFT SHARD${q.value > 1 ? "S" : ""} · ${g.shards} TOTAL`, 1.6);
          g.audio.effect("coin");
        } else if (q.type === "key" && g.expedition) {
          // Expedition portals only open from boss kills — stray keys become Rift Shards
          g.shards = (g.shards || 0) + 1;
          g.toast(`+1 RIFT SHARD · ${g.shards} TOTAL`, 1.6);
          g.audio.effect("coin");
        } else if (q.type === "key") {
          p.keys++;
          if (!g.expedition) g.world.spawnPortalNear(p, g);
          p.lastLoot = "Portal key";
          g.fx.play?.("collect", p.x, p.y, { scale: 0.6 });
          g.toast("KEY ACQUIRED · PORTAL FORMED BESIDE YOU");
        } else {
          p.keys++;
          g.runGold += Math.round(q.value * gain);
          const evo = W.evolve();
          if (evo) g.toast(`EVOLUTION · ${evo}`, 4);
          else {
            W.grantChest();
            g.toast("BOSS CACHE · GOLD + ARSENAL UPGRADE", 3);
          }
          g.audio.effect("chest");
          g.fx.emit("holy", p.x, p.y);
        }
      }
      if (q.age > 180 && q.type === "xp" && !q.magnetized) {
        q.active = false;
        team.addXP(q.value * 0.5 * gainFor(g, team));
      }
    }
  }
  draw(ctx, cx, cy, time, w, h) {
    for (let q of this.pool) {
      if (!q.active) continue;
      let x = Math.round(q.x - cx),
        y = Math.round(q.y - cy);
      if (x < -24 || y < -40 || x > w + 24 || y > h + 24) continue;
      let bob = Math.sin(time * 3 + q.x) * 1;
      if (q.type === "xp") {
        ctx.fillStyle = q.value >= 5 ? "#d1b3f2" : "#66c8ba";
        ctx.beginPath();
        ctx.moveTo(x, y - 4 + bob);
        ctx.lineTo(x + 3, y + bob);
        ctx.lineTo(x, y + 4 + bob);
        ctx.lineTo(x - 3, y + bob);
        ctx.fill();
        ctx.fillStyle = "#c6ffdf";
        ctx.fillRect(x - 1, y - 2 + bob, 1, 2);
      } else if (q.type === "gold") {
        ctx.fillStyle = "#e7ba63";
        ctx.fillRect(x - 3, y - 3 + bob, 6, 6);
        ctx.fillStyle = "#fff3b4";
        ctx.fillRect(x - 1, y - 2 + bob, 1, 4);
      } else if (q.type === "chest") {
        ctx.fillStyle = "#846039";
        ctx.fillRect(x - 9, y - 7, 18, 13);
        ctx.fillStyle = "#f5cd73";
        ctx.fillRect(x - 9, y - 5, 18, 3);
        ctx.fillRect(x - 2, y - 5, 4, 8);
        ctx.strokeStyle = "#f2ce7655";
        ctx.strokeRect(x - 13, y - 12, 26, 23);
      } else if (q.type === "potion") {
        const b = baked("potion:" + q.item);
        if (b) drawBakedFrame(ctx, b, time + q.x * 0.01, x, y + 5);
        else {
          ctx.fillStyle = POTIONS[q.item]?.color || "#e0455a";
          ctx.fillRect(x - 3, y - 4 + bob, 6, 7);
          ctx.fillStyle = "#e8e1c9";
          ctx.fillRect(x - 1, y - 7 + bob, 2, 3);
        }
      } else if (q.type === "gear") {
        drawGear(ctx, q, x, y + bob, time);
      } else if (q.type === "rewardChest") {
        const b = baked("loot-beam:3");
        if (b) drawBakedFrame(ctx, b, time, x, y + 6, { alpha: 0.8 });
        ctx.fillStyle = "#3b2414";
        ctx.fillRect(x - 12, y - 9, 24, 17);
        ctx.fillStyle = "#8a5a2b";
        ctx.fillRect(x - 11, y - 8, 22, 15);
        ctx.fillStyle = "#f2c450";
        ctx.fillRect(x - 12, y - 5, 24, 3);
        ctx.fillRect(x - 12, y - 9, 2, 17);
        ctx.fillRect(x + 10, y - 9, 2, 17);
        ctx.fillStyle = "#fff2b8";
        ctx.fillRect(x - 2, y - 6, 4, 6);
        ctx.strokeStyle = `rgba(242,196,80,${0.4 + 0.3 * Math.sin(time * 5)})`;
        ctx.strokeRect(x - 16, y - 14, 32, 27);
      } else if (q.type === "essence") {
        // faceted gem in its rarity colour, slowly spinning glint
        const col = ESSENCE_RARITY[ESSENCES[q.item]?.rarity || "common"].color,
          w = Math.round(3 + Math.abs(Math.sin(time * 3 + q.x)) * 3);
        ctx.fillStyle = col + "44";
        ctx.fillRect(x - 8, y - 10 + bob, 16, 16);
        ctx.fillStyle = col;
        ctx.fillRect(x - w, y - 4 + bob, w * 2, 6);
        ctx.fillRect(x - 2, y - 8 + bob, 4, 14);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x - 1, y - 6 + bob, 2, 2);
      } else if (q.type === "datapad") {
        ctx.fillStyle = "#2a2f38";
        ctx.fillRect(x - 6, y - 8 + bob, 12, 15);
        ctx.fillStyle = ((time * 2) | 0) % 2 ? "#a3e635" : "#5f8a1f";
        ctx.fillRect(x - 4, y - 6 + bob, 8, 8);
        ctx.fillStyle = "#e8e8e8";
        ctx.fillRect(x - 1, y + 4 + bob, 2, 1);
        ctx.strokeStyle = `rgba(163,230,53,${0.3 + 0.3 * Math.sin(time * 4)})`;
        ctx.strokeRect(x - 10, y - 12 + bob, 20, 23);
      } else if (q.type === "shard") {
        ctx.fillStyle = "#c9a6ff";
        ctx.fillRect(x - 2, y - 7 + bob, 4, 10);
        ctx.fillRect(x - 4, y - 3 + bob, 8, 3);
        ctx.fillStyle = "#f0e2ff";
        ctx.fillRect(x - 1, y - 6 + bob, 1, 4);
      } else if (q.type === "key") {
        ctx.fillStyle = "#f1d48a";
        ctx.fillRect(x - 4, y - 3, 5, 5);
        ctx.fillRect(x, y - 1, 7, 2);
        ctx.fillRect(x + 4, y + 1, 2, 3);
      } else if (q.type === "rapid") {
        ctx.fillStyle = "#99cda8";
        ctx.fillRect(x - 6, y - 5, 12, 10);
        ctx.fillStyle = "#f8dc8e";
        ctx.fillRect(x - 1, y - 5, 3, 10);
      } else {
        ctx.fillStyle = "#e7947f";
        ctx.fillRect(x - 4, y - 3, 8, 6);
        ctx.fillRect(x - 2, y - 5, 4, 10);
      }
    }
  }
}
function drawGear(ctx, q, x, y, time) {
  const c = TIER_COLORS[q.tier] || "#cfcfcf";
  if (q.tier >= 2) {
    const b = baked("loot-beam:" + q.tier);
    if (b) drawBakedFrame(ctx, b, time + q.x * 0.01, x, y + 6, { alpha: 0.75 });
  }
  ctx.fillStyle = "#0b120f";
  if (q.slot === "armor") {
    ctx.fillRect(x - 6, y - 6, 12, 12);
    ctx.fillStyle = c;
    ctx.fillRect(x - 5, y - 5, 10, 10);
    ctx.fillStyle = "#0b120f";
    ctx.fillRect(x - 2, y - 5, 4, 3);
    ctx.fillStyle = "#ffffffaa";
    ctx.fillRect(x - 4, y - 3, 2, 6);
  } else {
    ctx.fillRect(x - 6, y - 5, 12, 10);
    ctx.fillStyle = c;
    ctx.fillRect(x - 5, y - 4, 10, 6);
    ctx.fillRect(x - 6, y + 1, 12, 2);
    ctx.fillStyle = "#1b2a33";
    ctx.fillRect(x - 3, y - 1, 6, 2);
    ctx.fillStyle = "#ffffffaa";
    ctx.fillRect(x - 4, y - 3, 3, 1);
  }
  ctx.fillStyle = c;
  ctx.font = "bold 7px monospace";
  ctx.fillText("T" + q.tier, x + 5, y - 6);
}
function gainFor(g, p) {
  return g.mode.mult * (p.hero.gain || 1);
}

