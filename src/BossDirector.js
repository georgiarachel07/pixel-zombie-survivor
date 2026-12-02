import { BOSS_SCHEDULE, rollPotion } from "./data.js?v=3.2.0";
// This clock deliberately uses elapsed simulation time, never mode.pace or the countdown display.
export class BossDirector {
  constructor(game) {
    this.game = game;
    this.nextSpawn = 120;
    this.index = 0;
    this.suppressUntil = 0;
    this.events = [];
  }
  update() {
    const g = this.game;
    while (
      g.time + 1e-6 >= this.nextSpawn &&
      this.nextSpawn <= g.mode.duration
    ) {
      const timestamp = this.nextSpawn,
        entry = BOSS_SCHEDULE[this.index % BOSS_SCHEDULE.length];
      for (let e of g.enemies.pool)
        if (e.active && !e.boss && !e.half) g.enemies.remove(e);
      for (let p of g.enemies.projectiles) p.active = false;
      if (g.world.rising) g.world.rising.length = 0;
      this.suppressUntil = timestamp + 6;
      const boss = g.enemies.spawn(entry.type);
      if (boss) {
        g.bots?.onBoss?.();
        boss.timed = true;
        boss.encounter = ++this.index;
        this.events.push({
          at: timestamp,
          type: entry.type,
          id: boss.encounter,
        });
      }
      this.nextSpawn += 120;
      g.toast(
        `${String(timestamp / 60).padStart(2, "0")}:00 · ${entry.name.toUpperCase()}`,
        4,
      );
    }
    const active = g.enemies.pool.some((e) => e.active && (e.boss || e.half));
    g.audio.setBoss?.(active);
    g.audio.setBossPhase?.(g.enemies.pool.some((e) => e.active && (e.boss || e.half) && e.phase2) ? 2 : 1);
  }
  /**
   * Guaranteed boss bundle: a reward chest (tiered gear, rare potions, a key, gold) plus an XP burst ring.
   * Tier 2 gear early; Tier 3 from the third encounter or when the fight reached phase two.
   */
  reward(boss, rand = Math.random) {
    const g = this.game,
      encounter = boss.encounter || this.index || 1,
      tier = encounter >= 3 || boss.phase2 ? 3 : 2,
      ox = boss.x + 26,
      oy = boss.y + 8;
    const bundle = {
      gearSlot: rand() < 0.5 ? "armor" : "helmet",
      tier,
      potion: rollPotion(rand, true),
      potion2: rollPotion(rand),
      key: true,
      gold: 30 + encounter * 10,
    };
    g.pickups.drop(ox, oy, "rewardChest", 0, { bundle });
    const gems = 12 + Math.min(12, encounter * 2),
      // About one level's worth in total, so the burst feels big without chaining several level-up screens.
      each = Math.max(3, Math.round(((g.player?.need || 20) * 1.1) / gems));
    for (let i = 0; i < gems; i++) {
      const a = (i / gems) * Math.PI * 2;
      if (g.pickups.spill) g.pickups.spill(boss.x, boss.y, "xp", each, null, a, 120);
      else g.pickups.drop(boss.x + Math.cos(a) * 30, boss.y + Math.sin(a) * 30, "xp", each);
    }
    g.fx.ring?.(boss.x, boss.y, 60, "#f2c450", 1);
    this.rewards = (this.rewards || 0) + 1;
    return bundle;
  }
  get suppressing() {
    return this.game.time < this.suppressUntil;
  }
}

