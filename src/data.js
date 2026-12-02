export const HEROES = [
  {
    id: "soldier",
    name: "Pixel Soldier",
    color: "#84a877",
    weapon: "rifle",
    hp: 110,
    speed: 115,
    rate: 0.78,
    desc: "Balanced survivor. Assault rifle fires 22% faster.",
  },
  {
    id: "warrior",
    name: "Warrior",
    color: "#cf8c68",
    weapon: "slash",
    hp: 165,
    speed: 100,
    desc: "Heavy Greatsword sweeps and a formidable health pool.",
  },
  {
    id: "archer",
    name: "Archer",
    color: "#d6c776",
    weapon: "bow",
    hp: 90,
    speed: 120,
    crit: 0.24,
    shotSpeed: 1.5,
    desc: "Fast arrows and 24% bonus critical chance.",
  },
  {
    id: "rogue",
    name: "Rogue",
    color: "#b48cba",
    weapon: "daggers",
    hp: 85,
    speed: 148,
    dodge: 0.22,
    desc: "Masked dual-blade assassin. Fast movement and 22% dodge.",
  },
  {
    id: "mage",
    name: "Mage",
    color: "#889fd5",
    weapon: "fireball",
    hp: 80,
    speed: 110,
    desc: "Explosive fireballs devastate clustered enemies.",
  },
  {
    id: "paladin",
    name: "Paladin",
    color: "#e3cd89",
    weapon: "sword",
    hp: 130,
    speed: 100,
    armor: 4,
    desc: "Golden sword and tower shield. Heavy armor and a passive holy circle.",
  },
  {
    id: "ninja",
    name: "Ninja",
    color: "#8fbfbd",
    weapon: "shuriken",
    hp: 85,
    speed: 133,
    rate: 0.72,
    desc: "Rapid, piercing shurikens cut through the horde.",
  },
  {
    id: "farmer",
    name: "Farmer",
    color: "#d4a363",
    weapon: "pitchfork",
    hp: 115,
    speed: 110,
    gain: 1.4,
    unlock: 250,
    desc: "Earn 250 total gold to unlock. Gains 40% extra XP and gold.",
  },
  {
    id: "arbalist",
    name: "Arbalist",
    color: "#b4bdd0",
    weapon: "bolt",
    hp: 100,
    speed: 105,
    unlock: 750,
    desc: "Earn 750 total gold to unlock. Heavy bolts pierce five enemies.",
  },
];
export const WEAPONS = {
  rifle: {
    name: "Assault Rifle",
    desc: "Rapid fire at the nearest zombie.",
    cool: 0.48,
    damage: 19,
    speed: 430,
    pierce: 1,
    color: "#ffdf90",
    passive: "cooldown",
    evolved: "Last Transmission",
  },
  slash: {
    name: "Greatsword",
    desc: "A wide, heavy 150° sweep that cleaves the whole front line with crushing knockback.",
    cool: 1,
    damage: 34,
    radius: 76,
    color: "#e4d0ba",
    passive: "armor",
    evolved: "Reaper’s Harvest",
    melee: "arc",
    width: 2.6,
    duration: 0.42,
    knock: 160,
  },
  shield: {
    name: "Aegis Shield",
    desc: "Orbiting shield plates block projectiles, absorb hits and knock zombies back.",
    cool: 4.5,
    damage: 14,
    radius: 30,
    color: "#8de6ff",
    passive: "armor",
    evolved: "Bulwark Aegis",
    shield: true,
  },
  bow: {
    name: "Longbow",
    desc: "Fast arrows with deadly precision.",
    cool: 0.72,
    damage: 29,
    speed: 460,
    pierce: 2,
    color: "#d4e7a0",
    passive: "boots",
    evolved: "Gale Bow",
  },
  knife: {
    name: "Combat Knife",
    desc: "A fast directional stab that causes bleeding.",
    cool: 0.4,
    damage: 25,
    radius: 62,
    melee: "thrust",
    duration: 0.19,
    knock: 55,
    bleed: 12,
    color: "#ddc0ed",
    passive: "boots",
    evolved: "Phantom Blades",
  },
  fireball: {
    name: "Fireball",
    desc: "Explodes in a burning area.",
    cool: 1.4,
    damage: 43,
    speed: 210,
    pierce: 1,
    radius: 58,
    color: "#ff9e5c",
    passive: "battery",
    evolved: "Solar Flare",
  },
  holy: {
    name: "Holy Circle",
    desc: "A protective ring burns nearby zombies.",
    cool: 0.8,
    damage: 14,
    radius: 62,
    color: "#f7dc87",
    passive: "armor",
    evolved: "Sanctuary",
  },
  shuriken: {
    name: "Shuriken",
    desc: "Rapid spinning stars pierce the swarm.",
    cool: 0.5,
    damage: 20,
    speed: 330,
    pierce: 3,
    color: "#b3e5df",
    passive: "cooldown",
    evolved: "Thousand Stars",
  },
  bolt: {
    name: "Heavy Bolt",
    desc: "Pierces five enemies.",
    cool: 1.1,
    damage: 58,
    speed: 350,
    pierce: 5,
    color: "#d9e5f2",
    passive: "magnet",
    evolved: "Siegebreaker",
  },
  tornado: {
    name: "Tornado",
    desc: "Moving twisters drag nearby enemies along their path.",
    cool: 2.8,
    damage: 25,
    speed: 85,
    pierce: 30,
    radius: 25,
    color: "#b9d7c5",
    passive: "boots",
    evolved: "Tempest",
  },
  thunder: {
    name: "Thunderbolt",
    desc: "Strikes a random high-HP enemy visible on screen.",
    cool: 2.4,
    damage: 55,
    radius: 60,
    color: "#a9d9ff",
    passive: "battery",
    evolved: "Mjolnir Strike",
  },
  robot: {
    name: "Pet Robot",
    desc: "Orbiting companion drones continuously fire tracking lasers.",
    cool: 0.35,
    damage: 22,
    speed: 380,
    pierce: 1,
    color: "#93e3de",
    passive: "magnet",
    evolved: "Sentinel Swarm",
  },
  robotSword: {
    name: "Robot Sword",
    desc: "A blade-arm robot dashes to the nearest zombie and carves directional arcs.",
    cool: 1.15,
    damage: 30,
    radius: 46,
    color: "#b9f1ff",
    passive: "armor",
    evolved: "Steel Tempest",
    companion: "sword",
    width: 1.8,
    duration: 0.3,
    knock: 90,
  },
  robotGun: {
    name: "Robot Gun",
    desc: "A hovering gun-bot locks on, recoils and fires bursts of slugs.",
    cool: 0.95,
    damage: 15,
    speed: 470,
    pierce: 1,
    color: "#ffe08a",
    passive: "cooldown",
    evolved: "Sentry Overdrive",
    companion: "gun",
  },
  wunder: {
    name: "Wunderwaffe",
    desc: "Chains lightning through the horde.",
    cool: 1.2,
    damage: 95,
    radius: 110,
    color: "#82e9fa",
    passive: "battery",
    evolved: "Wunderstorm",
  },
  daggers: {
    name: "Dual Daggers",
    desc: "Two rapid cross-slashes. Causes bleeding.",
    cool: 0.48,
    damage: 20,
    radius: 54,
    melee: "arc",
    width: 1.5,
    duration: 0.22,
    knock: 70,
    bleed: 10,
    color: "#d3b8e2",
    passive: "boots",
    evolved: "Shadow Fangs",
  },
  sword: {
    name: "Holy Sword",
    desc: "Shield bash followed by a directional sword thrust.",
    cool: 0.95,
    damage: 35,
    radius: 68,
    melee: "thrust",
    width: 0.8,
    duration: 0.34,
    knock: 150,
    color: "#ffe3a0",
    passive: "armor",
    evolved: "Dawnbringer",
  },
  pitchfork: {
    name: "Pitchfork",
    desc: "Long, narrow directional jabs that push enemies back.",
    cool: 0.65,
    damage: 29,
    radius: 88,
    melee: "thrust",
    duration: 0.28,
    knock: 110,
    color: "#d5c59b",
    passive: "magnet",
    evolved: "Golden Harvest",
  },
  chainsaw: {
    name: "Chain Saw",
    desc: "Continuous frontal cleaving teeth apply heavy bleed.",
    cool: 0.2,
    damage: 10,
    radius: 55,
    melee: "thrust",
    duration: 0.18,
    knock: 45,
    bleed: 22,
    color: "#e5c783",
    passive: "lifesteal",
    evolved: "Blood Engine",
  },
  necro: {
    name: "Necromancy Orb",
    desc: "Dark orbiting souls damage enemies and siphon health.",
    cool: 0.45,
    damage: 17,
    radius: 48,
    color: "#c6a2eb",
    passive: "crit",
    evolved: "Soul Eclipse",
  },
};
export const PASSIVES = {
  armor: {
    name: "Plate Armor",
    desc: "+2 flat damage reduction per rank.",
  },
  boots: {
    name: "Speed Boots",
    desc: "+10% movement speed and +3% dodge per rank.",
  },
  magnet: {
    name: "Compass",
    desc: "+55 XP gem pull radius per rank.",
  },
  cooldown: {
    name: "Hourglass",
    desc: "Cuts weapon and class-skill cooldowns by 8% per rank.",
  },
  battery: {
    name: "Battery",
    desc: "+12% attack power per level. Evolves Thunderbolt.",
  },
  crit: {
    name: "Crit Lens",
    desc: "+7% critical chance and +0.2 critical multiplier per rank.",
  },
  lifesteal: {
    name: "Life Steal Medallion",
    desc: "8% chance per rank to heal 1 HP on each kill.",
  },
};
export const SHOP = {
  hp: {
    name: "Vitality",
    desc: "+10 base HP",
    base: 30,
  },
  attack: {
    name: "Firepower",
    desc: "+5% damage",
    base: 40,
  },
  speed: {
    name: "Endurance",
    desc: "+3% speed",
    base: 35,
  },
  magnet: {
    name: "Scavenger",
    desc: "+12 pickup range",
    base: 25,
  },
  armor: {
    name: "Reinforcement",
    desc: "+1 armor",
    base: 45,
  },
};
export const MODES = {
  // v3.3: Shape of Dreams-style roguelike — chart a route through arena nodes, beat the sector boss,
  // step through its portal into a new biome, and loop the Rift if you dare.
  expedition: {
    name: "Expedition",
    duration: 1e9,
    mult: 1.5,
    pace: 1,
    expedition: true,
    desc: "Roguelike run. Pick your path on each sector's star chart — hordes, elites, forges, shrines, merchants, rescues — then kill the sector boss to open its portal. Four sectors, then extract or loop the Rift.",
  },
  standard: {
    name: "Standard",
    duration: 1200,
    mult: 1,
    pace: 1,
    desc: "Survive 20 minutes. A boss arrives at every 2-minute mark.",
  },
  quick: {
    name: "Quick",
    duration: 600,
    mult: 2,
    pace: 2,
    desc: "10 minutes, double XP and gold. Bosses arrive at 02:00, 04:00, 06:00, 08:00 and 10:00.",
  },
  speedrun: {
    name: "Speedrun",
    duration: 900,
    mult: 1,
    pace: 1.5,
    desc: "Eliminate 1,000 zombies before the 15-minute countdown. Boss intervals use elapsed run time.",
  },
};
export const STAGES = {
  forest: {
    name: "Forest · Open Fields",
    desc: "Scattered trees and rocks. Open terrain rewards mobility.",
  },
  dungeon: {
    name: "Dungeon · Catacombs",
    desc: "Stone corridors, pillars and locked portals. Press F nearby to spend a key.",
  },
  graveyard: {
    name: "Graveyard · Haunted Grounds",
    desc: "Fog and destructible tombstones. The dead rise from graves every 18 seconds.",
  },
  volcano: {
    name: "Volcanic Fortress",
    desc: "Lava burns you and the horde. Cross the rivers at narrow bridges.",
  },
  base: {
    name: "Abandoned Military Base",
    desc: "Industrial rooms and explosive hazard barrels. Shoot barrels to chain blasts.",
  },
  // v3.3 hazardous variants (layout = which map generator they reuse)
  frost: {
    name: "Rift-Frozen Woods",
    desc: "A forest locked in rift ice. Frozen dead chill you on contact.",
    layout: "forest",
    tint: "rgba(150,205,255,0.16)",
    snow: true,
  },
  anomaly: {
    name: "Starry Anomaly",
    desc: "Catacombs folded into the night sky. Stars wheel overhead; the dead don't care.",
    layout: "dungeon",
    tint: "rgba(120,80,200,0.2)",
    stars: true,
  },
  city: {
    name: "Ruined City · Dead Streets",
    desc: "Broken roads, wrecked cars and collapsed blocks. Buildings funnel the horde; streets stay open.",
  },
};
/** Portal transit order; the last stage wraps back to the first. */
export const PORTAL_ROUTE = ["forest", "dungeon", "graveyard", "volcano", "base", "city"];
// v2.3 loot. Potions are timed (or instant) effects; gear sits in two slots on the player.
export const POTIONS = {
  heal: { name: "Health Tonic", desc: "Restore 30 HP.", heal: 30, color: "#e0455a", weight: 40 },
  bigheal: { name: "Grand Elixir", desc: "Restore 50% HP.", healPct: 0.5, color: "#e045b4", weight: 8, rare: true },
  haste: { name: "Haste Draught", desc: "+35% speed for 12s.", time: 12, speed: 0.35, color: "#45e0b4", weight: 18 },
  iron: { name: "Iron Skin", desc: "+40% damage reduction for 10s.", time: 10, reduce: 0.4, color: "#8ea2bd", weight: 14 },
  magnet: { name: "Lodestone Brew", desc: "Pull every gem in range ×4 for 8s.", time: 8, magnet: 4, color: "#4596e0", weight: 14 },
  rage: { name: "Berserker Brew", desc: "+40% damage for 10s.", time: 10, damage: 0.4, color: "#e07a45", weight: 10, rare: true },
  overdrive: { name: "Overdrive Oil", desc: "Pets and robots attack 50% faster for 10s.", time: 10, color: "#e0c045", weight: 12 },
  recharge: { name: "Capacitor Cell", desc: "Refill all shield charges; recharge ×3 for 10s.", time: 10, color: "#45c6e0", weight: 10 },
};
export const GEAR = {
  armor: {
    1: { name: "Padded Vest", armor: 1, reduce: 0.05, hp: 10 },
    2: { name: "Riot Plate", armor: 2, reduce: 0.1, hp: 25 },
    3: { name: "Exo Carapace", armor: 4, reduce: 0.16, hp: 45, regen: 0.6 },
  },
  helmet: {
    1: { name: "Work Helmet", armor: 1, reduce: 0.03, hp: 5 },
    2: { name: "Ballistic Helmet", armor: 1, reduce: 0.07, hp: 15, regen: 0.25 },
    3: { name: "Visor of the Signal", armor: 2, reduce: 0.12, hp: 25, regen: 0.5, magnet: 30 },
  },
};
export const TIER_COLORS = { 1: "#86d48a", 2: "#7cc0f2", 3: "#f2c450" };
/** Gear tier odds shift up as the run goes on; t is run time in seconds (pace-adjusted). */
export function rollTier(t, rand = Math.random, floor = 1) {
  const r = rand(),
    t3 = Math.min(0.25, Math.max(0, (t - 300) / 2400)),
    t2 = Math.min(0.5, 0.15 + t / 1200);
  return Math.max(floor, r < t3 ? 3 : r < t3 + t2 ? 2 : 1);
}
export function rollPotion(rand = Math.random, rareOnly = false) {
  const list = Object.entries(POTIONS).filter(([, p]) => !rareOnly || p.rare),
    total = list.reduce((n, [, p]) => n + p.weight, 0);
  let r = rand() * total;
  for (const [id, p] of list) if ((r -= p.weight) <= 0) return id;
  return list[list.length - 1][0];
}
// Stateless descriptors keep the hot EnemyManager loop allocation-free while making
// enemy composition easy to tune per wave.
/** v3.3 levelling: a hard cap per run and a curve that turns steep after the early game. */
export const LEVEL_CAP = 30;
export function xpNeed(level) {
  const early = Math.floor(9 + level * 5 + level ** 1.35);
  return level < 8 ? early : Math.floor(early * 1.17 ** (level - 7));
}
export const ENEMY_TYPES = {
  normal: { hp: 23, speed: 30, radius: 8, damage: 9, color: "#718e65" },
  thrower: { hp: 30, speed: 25, radius: 8, damage: 8, color: "#a69a6e", range: 175 },
  crawler: { hp: 16, speed: 42, radius: 5, damage: 6, color: "#758c7a" },
  runner: { hp: 20, speed: 76, radius: 7, damage: 8, color: "#b87262" },
  tank: { hp: 94, speed: 19, radius: 11, damage: 15, armor: 5, color: "#697a72" },
  exploder: { hp: 35, speed: 38, radius: 8, damage: 26, color: "#c89055" },
  // v3.3 infected models (biomes: where they shamble in; mutant: appear deeper / later in a run)
  office: { hp: 25, speed: 31, radius: 8, damage: 9, color: "#c9cdbf" },
  soldierz: { hp: 40, speed: 29, radius: 8, damage: 11, armor: 2, color: "#5f6e48" },
  worker: { hp: 34, speed: 28, radius: 8, damage: 10, armor: 1, color: "#5b6f8a", biomes: ["city", "base"] },
  hazmat: { hp: 32, speed: 27, radius: 8, damage: 9, color: "#c9c24a", acid: 1, biomes: ["base", "city"] },
  bloater: { hp: 70, speed: 20, radius: 11, damage: 12, color: "#6f7d48", acid: 2 },
  screamer: { hp: 28, speed: 34, radius: 7, damage: 7, color: "#6e5a7a", scream: true },
  skeleton: { hp: 20, speed: 40, radius: 7, damage: 8, color: "#d9d4c0", biomes: ["graveyard", "dungeon"] },
  scorched: { hp: 34, speed: 36, radius: 8, damage: 11, color: "#3b2d24", burn: true, biomes: ["volcano"] },
  frozen: { hp: 40, speed: 23, radius: 8, damage: 10, color: "#6c8fa3", chill: true, biomes: ["frost"] },
  armored: { hp: 120, speed: 18, radius: 11, damage: 16, armor: 8, color: "#7d8a8f", mutant: true },
  sprinter: { hp: 18, speed: 70, radius: 7, damage: 9, color: "#8a3f38", lunge: true, mutant: true },
  toxic: { hp: 30, speed: 32, radius: 8, damage: 9, color: "#3f6b2e", acid: 1, mutant: true },
};
export const BOSS_TYPES = ["panzer", "margwa", "george", "thief", "megaton"];
export const CLASS_SKILLS = {
  soldier: {
    name: "Tactical Airdrop",
    cool: 22,
    desc: "A supply crate crushes a target area and drops a 6-second rapid-fire buff.",
  },
  warrior: {
    name: "Whirlwind Strike",
    cool: 15,
    desc: "Spin through a full circle, dealing damage and heavy knockback.",
  },
  archer: {
    name: "Arrow Rain",
    cool: 18,
    desc: "Mark a target area; a devastating arrow volley lands after 1 second.",
  },
  rogue: {
    name: "Shadow Dash",
    cool: 14,
    desc: "Teleport forward, become invulnerable for 1.5 seconds, and leave a bleeding trail.",
  },
  paladin: {
    name: "Divine Aegis",
    cool: 24,
    desc: "4 seconds of total immunity and an expanding holy damage aura.",
  },
  mage: {
    name: "Supernova",
    cool: 20,
    desc: "A searing ring expands outwards, incinerating nearby enemies.",
  },
  ninja: {
    name: "Shadow Clones",
    cool: 24,
    desc: "Two shadow clones mirror your movement and attacks for 6 seconds.",
  },
  farmer: {
    name: "Harvest Bounty",
    cool: 18,
    desc: "Mark an area; marked enemies guarantee triple gold and XP on death.",
  },
  arbalist: {
    name: "Ballista Bolt",
    cool: 16,
    desc: "A giant armor-piercing bolt tears through the entire screen.",
  },
};
export const BOSS_SCHEDULE = [
  {
    at: 120,
    type: "panzer",
    name: "Panzersoldat",
  },
  {
    at: 240,
    type: "margwa",
    name: "Margwa",
  },
  {
    at: 360,
    type: "thief",
    name: "Pentagon Thief",
  },
  {
    at: 480,
    type: "megaton",
    name: "Megaton",
  },
  {
    at: 600,
    type: "george",
    name: "George A. Romero",
  },
];


// v2.4 difficulty levels: zombie health, contact/projectile damage, spawn rate, and gold banked.
export const DIFFICULTY = {
  easy: { name: "Easy", hp: 0.7, damage: 0.65, spawn: 0.75, gold: 0.75, desc: "Softer, slower hordes. 75% gold." },
  normal: { name: "Normal", hp: 1, damage: 1, spawn: 1, gold: 1, desc: "The intended night." },
  hard: { name: "Hard", hp: 1.3, damage: 1.25, spawn: 1.2, gold: 1.25, desc: "Tougher, hungrier hordes. 125% gold." },
  nightmare: { name: "Nightmare", hp: 1.7, damage: 1.6, spawn: 1.45, gold: 1.6, desc: "No mercy. 160% gold." },
};
// v2.4 Field Journal: entries unlock the first time each zombie or boss is encountered.
export const JOURNAL = {
  office: { name: "Commuter", kind: "Zombie", desc: "Still in a shirt and tie, still late for something.", tip: "Weak alone; dangerous in the morning rush." },
  soldierz: { name: "Fallen Trooper", kind: "Zombie", desc: "Helmet and vest still on — it shrugs off the first few hits.", tip: "Armour blunts weak hits; use heavy weapons." },
  worker: { name: "Site Worker", kind: "Zombie", desc: "Hard hat, hi-vis, heavy hands. Common in the city and the base.", tip: "Its helmet soaks a little damage." },
  hazmat: { name: "Hazmat Husk", kind: "Zombie", desc: "The suit kept it fresh. When it bursts, it leaks.", tip: "Don't fight on top of its acid pool." },
  bloater: { name: "Bloater", kind: "Zombie", desc: "Swollen with rot. Slow, tough, and pops into a wide acid pool.", tip: "Kill it at range, then walk around the puddle." },
  screamer: { name: "Screamer", kind: "Zombie", desc: "Its shriek sends nearby infected into a frenzy.", tip: "Prioritise it before the horde speeds up." },
  skeleton: { name: "Bone Walker", kind: "Zombie", desc: "Stripped to the bone in the graveyards and catacombs. Quick and brittle.", tip: "Any splash damage shatters them." },
  scorched: { name: "Scorched", kind: "Zombie", desc: "Charred in the Volcanic Fortress, embers still glowing in the cracks.", tip: "Hits harder than it looks." },
  frozen: { name: "Rimed Dead", kind: "Zombie", desc: "Rift-frozen corpses. Their touch chills you to a crawl.", tip: "Keep your distance or you'll be slowed." },
  armored: { name: "Juggernaut", kind: "Mutant", desc: "Plated in scrap metal. Appears deeper into an expedition.", tip: "Armour-piercing and burn ignore its plates." },
  sprinter: { name: "Sprinter", kind: "Mutant", desc: "Lean and fast — it lunges when you get close.", tip: "Dash sideways the moment it coils." },
  toxic: { name: "Toxic Mutant", kind: "Mutant", desc: "Glows green and leaves acid where it dies.", tip: "Pull the horde away before you kill it." },
  normal: { name: "Shambler", kind: "Zombie", desc: "The backbone of every horde. Slow, relentless, and never alone.", tip: "Keep moving; they only win when you stop." },
  thrower: { name: "Rock Thrower", kind: "Zombie", desc: "Hangs back and lobs debris at range.", tip: "Close the gap or sidestep the arc." },
  crawler: { name: "Crawler", kind: "Zombie", desc: "Low, fast and easy to miss in a crowd.", tip: "Area weapons catch them before they reach your ankles." },
  runner: { name: "Runner", kind: "Zombie", desc: "Sprints straight at you, outpacing the pack.", tip: "Dash sideways, not backwards." },
  tank: { name: "Brute", kind: "Zombie", desc: "Armored and heavy. Drops gear and potions more often.", tip: "Armor-piercing and bleed shred them." },
  exploder: { name: "Bloater", kind: "Zombie", desc: "Bursts on contact, hurting everything nearby (zombies too).", tip: "Pop them early, inside the crowd." },
  panzer: { name: "Panzersoldat", kind: "Boss", desc: "A flame-trooper corpse in welded armor. Claw lunges and a flamethrower cone.", tip: "Leave the red lane before it locks; stay out of the cone." },
  margwa: { name: "Margwa", kind: "Boss", desc: "Three heads, one appetite. Only open, glowing mouths can be hurt.", tip: "Dash through the slam shockwave ring." },
  thief: { name: "Pentagon Thief", kind: "Boss", desc: "Steals your primary weapon and blinks across the field.", tip: "Move off the X before it reappears." },
  megaton: { name: "Megaton", kind: "Boss", desc: "A walking reactor. Splits into Bomber and Blaster halves.", tip: "Toxic shockwaves telegraph green: time a dash." },
  george: { name: "George A. Romero", kind: "Boss", desc: "Swings a stage spotlight and enrages when struck. Drops the Wunderwaffe.", tip: "Watch the spotlight rise and leave the circle." },
  bomber: { name: "Megaton Bomber", kind: "Boss half", desc: "The left half of Megaton, still radioactive.", tip: "Defeat both halves for the reward chest." },
  blaster: { name: "Megaton Blaster", kind: "Boss half", desc: "The right half of Megaton, firing toxic bursts.", tip: "Defeat both halves for the reward chest." },
};

// v3.0 companions. Every weapon and skill is mounted on a companion; the survivor never attacks directly.
// Weapon families decide which companion suits a mount (affinity) and how the mount is drawn.
export const WEAPON_FAMILY = {
  rifle: "gun", bow: "gun", bolt: "gun", shuriken: "gun", knife: "gun", robotGun: "gun",
  slash: "melee", daggers: "melee", sword: "melee", pitchfork: "melee", chainsaw: "melee", robotSword: "melee",
  fireball: "magic", holy: "magic", thunder: "magic", tornado: "magic", necro: "magic", wunder: "magic", robot: "magic",
  shield: "shield",
};
export const PETS = {
  hound: {
    name: "Scrap Hound",
    cost: 0,
    trait: "melee",
    traitDesc: "Mounted melee weapons attack 15% faster (+3% per level).",
    desc: "A loyal junkyard hound with a welded harness. Lunges at anything that gets close.",
    affinity: ["melee"],
    speed: 150,
  },
  cat: {
    name: "Rift Cat",
    cost: 250,
    trait: "crit",
    traitDesc: "Mounted guns gain +1 pierce and +8% crit chance (+2% per level).",
    desc: "Slipped through a rift and never left. Blinks short distances to keep a clean line of fire.",
    affinity: ["gun"],
    speed: 160,
  },
  tortoise: {
    name: "Iron Tortoise",
    cost: 300,
    trait: "shield",
    traitDesc: "Aegis Shield gains +1 charge and 20% radius (+5% per level).",
    desc: "A plated war-tortoise carrying a shield projector on its shell. Slow, unshakeable.",
    affinity: ["shield", "melee"],
    speed: 95,
  },
  crow: {
    name: "Ember Crow",
    cost: 350,
    trait: "burn",
    traitDesc: "Hits from mounted weapons ignite zombies (burn grows with level).",
    desc: "A smouldering crow that circles overhead, carrying sparks from the volcanic sector.",
    affinity: ["magic", "gun"],
    speed: 170,
    flying: true,
  },
  golem: {
    name: "Mini Golem",
    cost: 450,
    trait: "area",
    traitDesc: "Mounted area weapons +20% radius and knockback; +30 pickup range (+5% per level).",
    desc: "A knee-high stone guardian with a glowing core. Shoves the horde away from you.",
    affinity: ["magic", "melee"],
    speed: 110,
  },
};
// v3.1 utility pets: they still carry weapon mounts, plus a signature behaviour.
Object.assign(PETS, {
  guarddog: {
    name: "Tactical Hound",
    cost: 200,
    trait: "guard",
    traitDesc: "Tackles fast zombies (stun + damage). Barks when a boss or a stranded survivor is near.",
    desc: "A vested guard dog trained by the quarantine units. Hates runners.",
    affinity: ["melee"],
    speed: 165,
  },
  scavenger: {
    name: "Scavenger Drone",
    cost: 280,
    trait: "scavenge",
    traitDesc: "Hauls in distant gems, coins and potions; flashes to blind nearby zombies.",
    desc: "A crow-shaped salvage drone. Shiny things go missing around it.",
    affinity: ["gun"],
    speed: 180,
    flying: true,
  },
  fairy: {
    name: "Medic Fairy",
    cost: 380,
    trait: "medic",
    traitDesc: "Pulses a healing aura for you and squad bots; drops a medkit when you fall below 35% HP.",
    desc: "A tiny winged medi-bot from the Evac Center infirmary. Hums lullabies.",
    affinity: ["magic"],
    speed: 170,
    flying: true,
  },
  fox: {
    name: "Ember Fox",
    cost: 320,
    trait: "pyro",
    traitDesc: "Dashes through crowds, leaving a trail of pixel fire that burns over time.",
    desc: "A fox from the fortress vent. Its tail never quite stops smouldering.",
    affinity: ["magic", "melee"],
    speed: 175,
  },
});
// v3.1 Evacuation Center facilities: bought with scrap (from rescues) + gold, gated by survivors sheltered.
export const FACILITIES = {
  walls: { name: "Walls & Watchtower", desc: "+1 armor for you and squad bots per level.", icon: "🛡" },
  infirmary: { name: "Infirmary", desc: "+10 max HP per level; healing potions +10% per level.", icon: "✚" },
  armory: { name: "Armory", desc: "+4% weapon damage per level.", icon: "⚔" },
  forge: { name: "Forge", desc: "Better armor/helmet tiers drop; Lv5 starts runs in Tier 1 gear.", icon: "⚒" },
  barracks: { name: "Barracks", desc: "Squad bots +15% HP and damage per level; Lv2 unlocks a 3rd bot; Lv3 issues them armor.", icon: "⛺" },
  workshop: { name: "Kennel Workshop", desc: "Pets and robots attack 5% faster per level.", icon: "⚙" },
  radio: { name: "Radio Tower", desc: "Distress calls 12% more often per level; Lv3 adds +1 scrap per rescue.", icon: "📡" },
};
export const facilityCost = (level) => ({ scrap: 2 + level * 2, gold: 60 * (level + 1), rescued: level * 2 });
export const PET_SLOT_COST = 400;
export const PET_UPGRADE_BASE = 120;
export const STANCES = {
  guard: { name: "GUARD", leash: 70, chase: 90, desc: "Companions stay tight and protect you." },
  hunt: { name: "HUNT", leash: 150, chase: 220, desc: "Companions range out and hunt nearby zombies." },
};

// ───────────── v3.3 Expedition (Shape of Dreams-style run structure) ─────────────
export const EXPEDITION = { sectors: 4, layers: 7, startBiomes: ["forest", "city", "graveyard", "base"] };
export const BIOME_POOL = ["forest", "dungeon", "graveyard", "volcano", "base", "city", "frost", "anomaly"];
/** Star-chart node types. weight = how often they appear in the middle layers. */
export const NODE_TYPES = {
  combat: { name: "Horde Arena", icon: "⚔", color: "#c9d1c3", desc: "Clear a wave of the dead. Gold and XP.", weight: 5 },
  elite: { name: "Elite Arena", icon: "☠", color: "#ff8a6a", desc: "Mutant champions. Guaranteed Essence.", weight: 2, minLayer: 2 },
  forge: { name: "Rift Forge", icon: "⚒", color: "#ffb05e", desc: "Spend Rift Shards to upgrade weapons or refine Essences.", weight: 1.2, minLayer: 1 },
  shrine: { name: "Healing Shrine", icon: "✚", color: "#7cf08a", desc: "Restore the squad — or bargain for a blessing.", weight: 1.2, minLayer: 1 },
  merchant: { name: "Scrap Merchant", icon: "$", color: "#ffe08a", desc: "Trade gold for Essences and potions.", weight: 1.1, minLayer: 1 },
  altar: { name: "Rift Altar", icon: "♆", color: "#c9a6ff", desc: "Offer blood for power.", weight: 0.8, minLayer: 2 },
  rescue: { name: "Medical Camp", icon: "⛑", color: "#ff6b6b", desc: "Defend the field hospital until the evac flare. Big rewards.", weight: 1, minLayer: 1 },
  boss: { name: "Sector Boss", icon: "♛", color: "#ff4d6d", desc: "The sector's warden. Its death opens the way on.", weight: 0 },
};
/**
 * Essences: gems socketed into a weapon (3 sockets each) that change how it fights. Rearrange any time
 * from the Essence panel [TAB]. Rarity sets drop odds and merchant price.
 */
export const ESSENCE_RARITY = { common: { color: "#c9d1c3", price: 40 }, rare: { color: "#6ec6ff", price: 75 }, epic: { color: "#c9a6ff", price: 120 }, legendary: { color: "#ffb05e", price: 200 } };
export const ESSENCES = {
  power: { name: "Ruby of Power", rarity: "common", desc: "+25% damage.", dmg: 0.25 },
  swift: { name: "Quicksilver", rarity: "common", desc: "-18% cooldown.", cd: 0.18 },
  fury: { name: "Fury Shard", rarity: "rare", desc: "+15% critical chance.", crit: 0.15 },
  giant: { name: "Titan Stone", rarity: "rare", desc: "+30% area and reach.", area: 0.3 },
  leech: { name: "Blood Garnet", rarity: "rare", desc: "Kills have a 12% chance to heal 2 HP.", leech: 0.12 },
  storm: { name: "Storm Core", rarity: "epic", desc: "25% chance per attack to arc lightning to a nearby zombie.", storm: 0.25 },
  venom: { name: "Venom Pearl", rarity: "epic", desc: "Attacks poison the target (bleed).", venom: 0.4 },
  echo: { name: "Echo Prism", rarity: "legendary", desc: "20% chance to attack again instantly.", echo: 0.2 },
  overclock: { name: "Overclock Heart", rarity: "legendary", desc: "+40% damage and -10% cooldown.", dmg: 0.4, cd: 0.1 },
};
export function rollEssence(rand = Math.random, minRarity = "common") {
  const order = ["common", "rare", "epic", "legendary"],
    min = order.indexOf(minRarity),
    r = rand(),
    rarity = order[Math.max(min, r < 0.5 ? 0 : r < 0.8 ? 1 : r < 0.95 ? 2 : 3)],
    pool = Object.keys(ESSENCES).filter((k) => ESSENCES[k].rarity === rarity);
  return pool[(rand() * pool.length) | 0];
}
