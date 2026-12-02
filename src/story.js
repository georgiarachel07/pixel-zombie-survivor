// v3.1 narrative: the Ashen Rift outbreak, the push toward the Evacuation Center, and the survivors.
export const PROLOGUE = [
  {
    title: "DAY 0 · DEADWOOD RIDGE",
    text: "The Ashen Rift collider was supposed to open a door to clean, endless power. The whole valley came out to watch the first test.",
  },
  {
    title: "03:12 · CONTAINMENT FAILURE",
    text: "The field collapsed. A purple tear opened over the ridge, and the grey ash that fell from it did not stay still.",
  },
  {
    title: "THE FIRST NIGHT",
    text: "Everyone the ash touched went quiet, then got back up. By morning the radios had stopped answering, one town at a time.",
  },
  {
    title: "QUARANTINE",
    text: "Six sectors were sealed: forest, catacombs, graveyard, the fortress vent, Fort Halversen and the city of New Ashford. Strike teams went in. Few came out.",
  },
  {
    title: "THE SIGNAL",
    text: "One broadcast still repeats from the Evacuation Center at the valley's edge: “We have walls, food and room. Bring anyone you can find.” You are going in.",
  },
];

export const STAGE_LORE = {
  forest: { title: "SECTOR 1 · DEADWOOD FOREST", text: "Where the ash fell first. The trees still hum at night." },
  frost: { title: "RIFT-FROZEN WOODS", text: "The rift froze this forest mid-breath. The dead here are cold to the touch." },
  anomaly: { title: "STARRY ANOMALY", text: "Catacombs folded into the night sky. The stars are close enough to hear." },
  dungeon: { title: "SECTOR 2 · THE CATACOMBS", text: "Old tunnels under the ridge. The rift drags the dead down here." },
  graveyard: { title: "SECTOR 3 · ST. ANSELM'S GROUNDS", text: "They buried the first victims here. The graves didn't hold." },
  volcano: { title: "SECTOR 4 · THE FORTRESS VENT", text: "The collider's heat sink cracked the mountain open." },
  base: { title: "SECTOR 5 · FORT HALVERSEN", text: "The army's last stand. Their barricades are yours now." },
  city: { title: "SECTOR 6 · NEW ASHFORD", text: "Forty thousand people lived here. Listen for anyone still calling." },
};

export const BACKSTORIES = {
  soldier: "Corporal on the first quarantine line. Watched the wall fall in a single night and swore she'd get someone, anyone, out.",
  warrior: "A blacksmith who forged a greatsword for a festival that never happened. Now he swings it for the people who would have danced there.",
  archer: "A park ranger who knows every trail in the Deadwood. She hasn't missed a shot since the ash came, because she can't afford to.",
  rogue: "A courier who ran contraband past the quarantine. Fast, quiet and done running away.",
  mage: "A collider physicist who was in the control room at 03:12. She's the only one who understands the rift, and the only one who feels responsible.",
  paladin: "Chaplain of St. Anselm's. He buried the first victims and was there when they rose. He still prays for them, between swings.",
  ninja: "A stunt performer from New Ashford's film lot. The choreography is real now, and the extras bite.",
  farmer: "Third-generation valley farmer. The ash took her fields and her neighbours. She's taking the pitchfork to whatever's left of them.",
  arbalist: "A siege engineer from Fort Halversen. He built the walls that failed and means to build better ones at the Evacuation Center.",
};

export const DISPATCHES = [
  "DISPATCH · Evac Center reports walls holding. They need more hands. Bring survivors home.",
  "DISPATCH · Distress calls rising in the sector. Listen for voices; follow the HELP markers.",
  "DISPATCH · Rift readings spike every two minutes. Something big comes through each time.",
  "DISPATCH · Squad bots report low supplies. Grab potions where you can and share them.",
  "DISPATCH · Keys stabilise the rift portals. Use them to move deeper or reach a boss arena.",
  "DISPATCH · Engineers at the Evac Center can upgrade your gear if you bring scrap and survivors.",
];

export const BLACKBOX = {
  won: [
    "BLACK BOX · Sector quiet. Squad intact. The signal reaches a little further tonight.",
    "BLACK BOX · Final rift surge contained. Evac Center logs another night survived.",
  ],
  extracted: [
    "BLACK BOX · Extraction confirmed. Live, regroup, return. The rift isn't going anywhere.",
    "BLACK BOX · Pulled out under fire. Supplies banked for the next push.",
  ],
  lost: [
    "BLACK BOX · Signal lost. Last coordinates recorded. Another team will finish this.",
    "BLACK BOX · Vital signs flatlined. The Evac Center keeps your name on the wall.",
  ],
};

// Survivor bot lines. {name} = the bot's class name, {player} = the player's class name.
export const LINES = {
  quiet: [
    "Too quiet. I hate when it's quiet.",
    "Do you think the Evac Center's walls are really holding?",
    "I keep counting the ammo. It never adds up to enough.",
    "If the rift keeps growing… where do we even run?",
    "Sometimes I hear them breathing, even when they're gone.",
    "We should keep moving. Standing still feels like waiting to be eaten.",
    "How many of them used to be people we knew?",
    "I haven't slept properly since the ash came.",
  ],
  memories: [
    "Before all this, Sundays were pancakes and cartoons. Feels like someone else's life.",
    "My sister had a radio. I keep hoping I'll hear her on it.",
    "I used to complain about traffic. I'd give anything for traffic.",
    "There was a bakery on Ashford Street. The whole block smelled of cinnamon.",
    "I left my front door unlocked that night. Funny what you remember.",
    "My dog hated thunderstorms. I wonder if he got out.",
  ],
  horde: [
    "Here they come! Stay close!",
    "That's a lot of them. That's a LOT of them!",
    "Back to back! Don't let them circle us!",
    "Keep the line! Don't get surrounded!",
  ],
  lowHp: ["I'm hurt bad!", "Patch me up, I'm bleeding!", "Can't take many more hits!", "I need a medkit, now!"],
  boss: [
    "Something big just came through the rift!",
    "That thing's huge! Watch the ground for its tells!",
    "Big one incoming! Focus fire!",
    "Oh no. Oh no no no. Boss!",
  ],
  rescue: ["Someone's calling for help!", "Survivor over there! Let's move!", "Hear that? Someone's still alive!"],
  rescued: ["Welcome to the squad. Stick close.", "Got you. We're getting you to the Evac Center.", "You're safe now. Mostly."],
  downed: ["I'm down! Help me!", "Can't get up! Someone!", "They got me, I'm down!"],
  revived: ["Thanks, I owe you one.", "Back on my feet. Let's go.", "That was too close."],
  reviving: ["Hang on, I've got you!", "Stay with me!", "Getting you up, hold still!"],
  toss: ["Take this, you need it more than me!", "Catch! Health potion!", "Heal up, I'll cover you!"],
  pets: ["Good dog. Good, good dog.", "That robot's got better aim than me.", "Never thought I'd be grateful for a crow.", "Our pets are the real MVPs."],
  talk: [
    "You lead, {player}. I'll follow. Just… don't leave me behind.",
    "Promise me if I turn, you won't hesitate.",
    "I'm scared. I'm just not going to stop.",
    "When this is over, I'm going to sleep for a week.",
    "The Evac Center said there's hot food. Real food. Imagine that.",
    "Every survivor we bring back makes the walls a little stronger. Keep going.",
  ],
};
export const CLASS_LINES = {
  soldier: "I held the quarantine line for three days. I can hold this one.",
  warrior: "This blade was meant for a festival. Now it's meant for them.",
  archer: "I know these trails. Follow my arrows.",
  rogue: "I've outrun worse. Okay, maybe not worse. Different.",
  mage: "I was in the control room. I should have stopped it.",
  paladin: "I buried them once. I'll lay them to rest again.",
  ninja: "Just like rehearsal. Except the extras bite.",
  farmer: "These were my neighbours' fields. I'll take them back.",
  arbalist: "Next walls I build, nothing gets through.",
};
export const CIVILIAN_NAMES = ["Mara", "Theo", "Ines", "Rafael", "June", "Omar", "Priya", "Lev", "Hana", "Cole", "Ada", "Nico"];
export const pick = (list, rand = Math.random) => list[(rand() * list.length) | 0];

/** v3.3 collectible data-pads (Expedition). Found ones are kept in the Codex. */
export const DATAPADS = {
  pad1: { title: "Field log · Dr. Imani Osei", text: "The collider didn't fail. It opened. Every reading after 03:14 is a reading of somewhere else." },
  pad2: { title: "Radio transcript · Evac 4", text: "They hear the generators. Kill the lights, kill the engines, keep your voice down. They hear everything." },
  pad3: { title: "Note pinned to a tent", text: "If you're reading this we made the flare. If you're reading this and the tent's empty — we didn't." },
  pad4: { title: "Military memo · REDACTED", text: "Subject 'Panzer' responds to fuel smell. Subject 'Margwa' is three bodies, one will. Do not engage alone." },
  pad5: { title: "Child's drawing", text: "A house, a dog, a big purple door in the sky. Someone wrote underneath: 'the door sings at night'." },
  pad6: { title: "Torn page · St. Anselm's", text: "We buried them facing away from the rift. It did not matter which way they faced." },
  pad7: { title: "Scrap merchant's ledger", text: "Paid in shards again. Says they hum when the Rift is close. Says they remember things. I believe him now." },
  pad8: { title: "Last entry · unknown", text: "The Rift loops. I've walked this road before — same trees, stronger dead. I think we're the ones it's learning from." },
};
