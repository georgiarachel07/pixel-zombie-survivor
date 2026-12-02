import { SpatialHash } from "./SpatialHash.js?v=3.3.0";
import { BOSS_SCHEDULE, BOSS_TYPES, ENEMY_TYPES, rollTier, rollPotion } from "./data.js?v=3.3.0";
import { drawEnemySprite, drawCorpseSprite } from "./Sprites.js?v=3.3.0";
import { RISE_TIME, CORPSE_TIME } from "./ZombieModels.js?v=3.3.0";
import { updateBossMove, drawTelegraphs } from "./BossMoves.js?v=3.3.0";
const B={panzer:[4200,42,19,34,14],margwa:[6800,46,20,38,5],george:[15000,31,22,46,9],thief:[3000,118,13,0,6],megaton:[7600,36,20,38,8],bomber:[1450,76,12,25,4],blaster:[1450,68,12,25,4]};
const C={panzer:"#9b9d89",margwa:"#a77a88",george:"#8aacc5",thief:"#b291cf",megaton:"#bedb62",bomber:"#acc15c",blaster:"#8dd38c"}; const W=["normal","normal","normal","thrower","crawler","runner","tank","exploder"];
export class EnemyManager {
 constructor(g,n=1800){this.game=g;this.pool=Array.from({length:n},(_,id)=>({id,active:false}));this.hash=new SpatialHash(n);this.count=0;this.spawnClock=0;this.projectiles=Array.from({length:260},()=>({active:false}));this.corpses=Array.from({length:90},()=>({t:9}));this.pools=Array.from({length:24},()=>({life:0}));}
 spawn(type="normal",x,y){const rnd=x===undefined,g=this.game,TP=g.targetPlayers?g.targetPlayers():[g.player],p=TP[(Math.random()*TP.length)|0]||g.player,t=g.time*g.mode.pace;if(type==="normal"&&x===undefined)type=this.pickType(t);const boss=BOSS_TYPES.includes(type),half=["bomber","blaster"].includes(type);let e=this.pool.find(q=>!q.active);if(!e&&(boss||half)){e=this.pool.find(q=>q.active&&!q.boss&&!q.half);if(e)this.remove(e)}if(!e)return null;if(x===undefined){let a=Math.random()*6.28,d=400;x=p.x+Math.cos(a)*d;y=p.y+Math.sin(a)*d;for(let i=0;i<20&&g.world.blocked(x,y,boss?16:8);i++){a+=.6;x=p.x+Math.cos(a)*d;y=p.y+Math.sin(a)*d}}const s=ENEMY_TYPES[type]||{hp:B[type]?.[0]||500,speed:B[type]?.[1]||35,radius:B[type]?.[2]||15,damage:B[type]?.[3]||18,armor:B[type]?.[4]||0,color:C[type]},f=(boss||half)?(1+t/1000)*(g.world.stage==="dungeon"?1.2:1):1+t*.003;const dif=g.difficulty||{hp:1},co=(boss||half)?(g.coopScale||1):1;Object.assign(e,{active:true,x,y,type,boss,half,radius:s.radius,maxHp:s.hp*f*dif.hp*co,hp:s.hp*f*dif.hp*co,speed:s.speed+(!boss&&!half?Math.min(18,t*.015):0),damage:s.damage,armor:s.armor||0,color:s.color||C[type],baseColor:s.color||C[type],hit:0,age:0,cool:1+Math.random(),phase:0,phase2:false,heads:3,headHp:0,enrage:0,stolen:false,escape:0,generation:(e.generation||0)+1,kx:0,ky:0,bleedTime:0,bleedDps:0,bleedTick:0,bounty:0,timed:false,encounter:0,orbUntil:0,aim:0,stun:0,move:null,moveCool:2.5,pose:"walk",poseT:0,rise:rnd&&!boss&&!half?RISE_TIME:0,walk:Math.random()*6,rage:0,lungeT:0,lungeCool:1+Math.random()*2,screamCool:2+Math.random()*4,screaming:0,transformT:0,poolCool:1});this.applyScaling(e,boss||half);e.headHp=e.maxHp/3;this.count++;if(g.save?.discover?.(type))g.toast?.(`NEW FIELD JOURNAL ENTRY · ${type.toUpperCase()}`,2.5);if(boss){g.toast(BOSS_SCHEDULE.find(q=>q.type===type)?.name.toUpperCase()||type.toUpperCase(),4);g.audio.effect("boss")}return e;}
 update(dt){const g=this.game,P0=g.player,t=g.time*g.mode.pace;g.world.updateFlow?.(P0,dt);const T=g.targetPlayers?g.targetPlayers():[P0];if(!g.director?.suppressing&&g.time<g.mode.duration&&(!g.expedition||g.expedition.spawning)){this.spawnClock-=dt;const gap=Math.max(.035,.7-(g.expedition?60+g.expedition.depth*40:t)*.0008)/g.mode.pace/(g.difficulty?.spawn||1)/(g.coopScale||1)/(g.expedition?.spawnRate||1);let bursts=0;while(this.spawnClock<=0&&bursts++<8){this.spawnClock+=gap;for(let i=0;i<Math.min(8,g.expedition?2+(g.expedition.depth|0):1+(t/100|0));i++)this.spawn()}}else this.spawnClock=.3;for(const e of this.pool){if(!e.active)continue;e.age+=dt;if(e.rise>0){e.rise-=dt;continue}e.transformT=Math.max(0,e.transformT-dt);e.hit=Math.max(0,e.hit-dt);if(e.stun>0){e.stun-=dt;if(!e.boss&&!e.half)continue}e.enrage=Math.max(0,e.enrage-dt);if(e.bleedTime>0&&(e.bleedTime-=dt,(e.bleedTick-=dt)<=0)){e.bleedTick=.25;this.hit(e,e.bleedDps*.25,{ignoreArmor:true});if(!e.active)continue}if(Math.hypot(e.kx,e.ky)>1){g.world.move(e,e.kx*dt,e.ky*dt);e.kx*=Math.exp(-9*dt);e.ky*=Math.exp(-9*dt)}let p=T[0];if(T.length>1){let bd=Infinity;for(const q of T){const qd=(q.x-e.x)**2+(q.y-e.y)**2;if(qd<bd){bd=qd;p=q}}}this.cur=p;const dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy)||1;let dir=1,spd=e.speed*(e.phase2?1.42:1)*this.mutantAI(e,d,dt);if(e.type==="thief"&&e.stolen){dir=-1;if((e.escape-=dt)<=0){(e.stolenFrom||g.weapons).restore(true);this.remove(e);g.toast("THE THIEF ESCAPED · WEAPON RECOVERED AT LEVEL 1");continue}}if(e.type==="george"&&e.enrage>0)spd*=2.8;const want=e.type==="thrower"?155:e.type==="exploder"?22:e.radius+p.radius;if((d>want+8||dir<0)&&!(e.type==="thrower"&&d<125)&&!e.move){const r=dir>0&&p===P0?g.world.steer?.(e,p):null,rx=r?.x??dx,ry=r?.y??dy,l=Math.hypot(rx,ry)||1;g.world.move(e,rx/l*spd*dt*dir,ry/l*spd*dt*dir)}e.walk+=spd*dt*.16;if(e.boss||e.half)this.bossAI(e,d,dx,dy,dt);else this.variantAI(e,d,dx,dy);if(e.active&&d<e.radius+p.radius){if(e.type==="thief"&&!e.stolen){e.stolenFrom=p.member?.weapons||g.weapons;e.stolen=e.stolenFrom.steal();e.escape=12;g.toast("PRIMARY STOLEN · STOP THE THIEF!")}else if(e.type==="exploder")this.explode(e);else if(e.type!=="thrower"){p.hurt(e.damage*(e.phase2?1.3:1),g);this.onContact(e,p)}}if(!e.boss&&!e.half&&d>780)this.remove(e)}for(const pjt of this.projectiles)this.updateProjectile(pjt,dt);this.updatePools(dt);this.hash.rebuild(this.pool)}
 variantAI(e,d,dx,dy){if(e.type==="thrower"&&(e.cool-=1/60)<=0&&d<245){e.cool=2.1;this.fire(e,Math.atan2(dy,dx),110,8,"#bda77e","rock")}if(e.type==="exploder"&&d<31)this.explode(e)}
 bossAI(e,d,dx,dy,dt){const g=this.game;if(updateBossMove(this,e,d,dx,dy,dt))return;e.cool-=dt*(e.phase2?1.65:1);if(e.type==="margwa")e.phase=e.age%5;else if(e.type==="panzer"){const q=e.phase;e.phase=e.age%(e.phase2?4.3:6);if(e.phase>=2&&q<2)e.aim=Math.atan2(dy,dx);const cone=Math.abs(Math.atan2(Math.sin(Math.atan2(dy,dx)-e.aim),Math.cos(Math.atan2(dy,dx)-e.aim)))<.5;if(e.phase>1&&e.phase<1.6&&d<120&&d>30)g.world.move((this.cur||g.player),-dx/d*110*dt,-dy/d*110*dt);if(e.phase>2.4&&d<145&&cone&&e.cool<=0){e.cool=.22;(this.cur||g.player).hurt(e.phase2?31:21,g);g.fx.burst(e.x+dx*.5,e.y+dy*.5,"#ffad56",14);g.fx.shake=4}}else if(["megaton","bomber","blaster"].includes(e.type)&&e.cool<=0){e.cool=e.half?1.35:2.05;const a=Math.atan2(dy,dx),shots=e.phase2?2:1;for(let i=-shots;i<=shots;i++)this.fire(e,a+i*.18,110,22,"#b6ec78","radio");g.fx.burst(e.x,e.y,"#b4df61",8)}else if(e.type==="george"&&e.cool<=0&&d<310){e.cool=e.phase2?1.85:3.2;const a=Math.atan2(dy,dx),shots=e.phase2?4:2;for(let i=-shots;i<=shots;i++)this.fire(e,a+i*.11,165,22,"#9ed3ed","film")}else if(e.type==="thief"&&e.phase2&&e.cool<=0){e.cool=2.4;g.fx.burst(e.x,e.y,"#df9fff",16);(this.cur||g.player).hurt(19,g)}}
 fire(e,a,s,dmg,color,kind){const p=this.projectiles.find(q=>!q.active);if(p)Object.assign(p,{active:true,x:e.x,y:e.y-8,vx:Math.cos(a)*s,vy:Math.sin(a)*s,r:kind==="rock"?5:4,life:5,damage:dmg,color,kind})}
 updateProjectile(q,dt){if(!q.active)return;const g=this.game,p=g.player;q.life-=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;if(q.life<=0||g.world.blocked(q.x,q.y,2)){q.active=false;return}const M=g.members||[{weapons:g.weapons,player:p}];for(const m of M)if(m.weapons?.blockProjectile?.(q)){q.active=false;return}if(g.bots?.hitByProjectile?.(q)){q.active=false;g.fx.burst(q.x,q.y,q.color,6);return}for(const m of M){const pl=m.player;if(pl&&!pl.dead&&Math.hypot(q.x-pl.x,q.y-pl.y)<pl.radius+q.r){pl.hurt(q.damage,g);q.active=false;g.fx.burst(q.x,q.y,q.color,8);return}}}
 enterPhase2(e){e.phase2=true;e.transformT=1.2;e.armor+=8;e.color={panzer:"#d37a54",margwa:"#d887be",george:"#ffbf6f",thief:"#f0a4ff",megaton:"#e6ef73",bomber:"#e6ef73",blaster:"#86f3bc"}[e.type]||"#ff9d70";this.game.fx.emit("explosion",e.x,e.y);this.game.fx.ring(e.x,e.y,92,e.color,.8);this.game.fx.shake=7;this.game.audio.setBossPhase?.(2);this.game.toast(`${(BOSS_SCHEDULE.find(q=>q.type===e.type)?.name||e.type).toUpperCase()} · PHASE TWO`,3)}
 explode(e){if(!e.active)return;const g=this.game;g.weapons.area(e.x,e.y,58,e.damage,{knock:120});g.fx.emit("explosion",e.x,e.y);g.fx.shake=4;this.remove(e);g.kills++}
 hit(e,dmg,o={}){if(!e?.active)return false;const g=this.game;if(e.type==="margwa"&&(e.phase<2||e.phase>4)){if(e.hit<=0)g.fx.text(e.x,e.y-20,"IMMUNE","#a7a8bb");e.hit=.1;return false}const amount=Math.max(1,dmg*(e.boss ? .72 : 1)-(o.ignoreArmor?0:e.armor));if(o.bleed){e.bleedTime=3;e.bleedDps=Math.max(e.bleedDps||0,o.bleed);e.bleedTick=.25;e.hp-=o.bleed*.25}if(o.knock){const f=e.boss ? .18 : 1;e.kx+=Math.cos(o.angle||0)*o.knock*f;e.ky+=Math.sin(o.angle||0)*o.knock*f}e.hp-=amount;e.hit=.09;if(e.boss&&!e.phase2&&e.hp<=e.maxHp*.5)this.enterPhase2(e);if(e.type==="margwa"){e.headHp-=amount;if(e.headHp<=0){e.heads--;e.headHp=e.maxHp/3;e.hp=e.heads*e.maxHp/3;g.fx.emit("explosion",e.x,e.y);g.toast(`${e.heads} MARGWA HEADS REMAIN`);if(e.heads<=0)e.hp=0}}if(e.type==="george")e.enrage=e.phase2?2.2:1.4;if(e.hp<=0)this.kill(e);return true}
 remove(e){if(e.active){e.active=false;this.count--}}
 kill(e){const g=this.game;this.addCorpse(e);if(ENEMY_TYPES[e.type]?.acid)this.addPool(e.x,e.y,ENEMY_TYPES[e.type].acid===2?30:20,ENEMY_TYPES[e.type].acid===2?7:5);for(const m of g.members||[{weapons:g.weapons}])m.weapons?.onKill?.(e);this.remove(e);g.kills++;g.fx.burst(e.x,e.y,"#ad6557",e.boss?30:5);if(e.boss){g.fx.emit("explosion",e.x,e.y);g.fx.shake=9;g.audio.effect("explosion");if(e.type==="megaton"){for(const [type,dx]of [["bomber",-22],["blaster",22]]){const h=this.spawn(type,e.x+dx,e.y);if(h){h.timed=e.timed;h.encounter=e.encounter;h.maxHp=h.hp=e.maxHp*.33;h.phase2=true}}g.toast("MEGATON SPLIT · DEFEAT BOTH HALVES")}else{g.pickups.drop(e.x,e.y,"chest",e.type==="thief"?180:75);g.pickups.drop(e.x+15,e.y,"gold",45);g.director?.reward?.(e);if(e.type==="thief"&&e.stolen)(e.stolenFrom||g.weapons).restore(false);if(e.type==="george"){(this.cur?.member?.weapons||g.weapons).add("wunder");g.toast("ULTRA RARE · WUNDERWAFFE ACQUIRED")}}}else if(e.half){g.pickups.drop(e.x,e.y,"gold",30);if(!this.pool.some(n=>n.active&&n.half&&n.encounter===e.encounter)){g.pickups.drop(e.x,e.y,"chest",100);g.director?.reward?.(e)}}else{const xp=Math.random()<.06?5:1;g.pickups.drop(e.x,e.y,"xp",xp*(e.bounty?3:1));if(e.bounty)g.pickups.drop(e.x+5,e.y,"gold",3);else if(Math.random()<.025)g.pickups.drop(e.x+5,e.y,"gold",1);if(Math.random()<.012)g.pickups.drop(e.x-4,e.y,"key",1);this.loot(e)}g.expedition?.onKill?.(e);if(g.modeId==="speedrun"&&g.kills>=1000)g.end(true)}
 /** v2.3 regular-kill loot: potions and tiered gear. Tanks are tougher and drop more. */
 loot(e,rand=Math.random){const g=this.game,t=g.time*g.mode.pace,elite=e.type==="tank",pc=elite?.05:.012,gc=elite?.025:.0035;if(rand()<pc)g.pickups.drop(e.x,e.y+4,"potion",0,{item:rollPotion(rand)});if(rand()<gc)g.pickups.drop(e.x-6,e.y,"gear",0,{slot:rand()<.5?"armor":"helmet",tier:rollTier(t+(g.forgeBonus||0)*150,rand)})}
 draw(ctx,cx,cy,time,w,h){this.drawPools(ctx,cx,cy,time);this.drawCorpses(ctx,cx,cy,time,w,h);drawTelegraphs(ctx,cx,cy,this.pool,time);for(const e of this.pool){if(!e.active)continue;const x=e.x-cx,y=e.y-cy;if(x<-60||y<-70||x>w+60||y>h+70)continue;if(e.phase2){ctx.strokeStyle=e.color+"99";ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,30+Math.sin(time*10+e.id)*4,0,6.28);ctx.stroke()}drawEnemySprite(ctx,e,x,y,time,e.x<this.game.player.x?1:-1);if(e.boss){ctx.fillStyle="#18261f";ctx.fillRect(x-24,y-92,48,4);ctx.fillStyle=e.phase2?"#ffb05e":"#dc9470";ctx.fillRect(x-24,y-92,48*Math.max(0,e.hp/e.maxHp),4)}}for(const q of this.projectiles)if(q.active){ctx.fillStyle=q.color;ctx.fillRect(q.x-cx-q.r,q.y-cy-q.r,q.r*2,q.r*2);ctx.fillStyle="#fff0bd";ctx.fillRect(q.x-cx-1,q.y-cy-1,3,3)}}
  // ───────── v3.3: infected variety, mutant behaviour, scaling, acid pools, corpses ─────────
  /** Which infected shamble in, by run time, biome and depth (mutants appear deeper / later). */
  pickType(t) {
    const g = this.game,
      st = g.world?.biome || g.world?.stage,
      depth = (g.scaling?.depth || 0) + (t > 240 ? 1 : 0) + (t > 480 ? 1 : 0),
      list = ["normal", "normal", "normal", "office"];
    if (t > 35 || depth) list.push("thrower", "crawler", "runner", "soldierz", "office", "normal");
    if (t > 70 || depth) list.push("tank", "exploder", "screamer", "bloater");
    for (const id in ENEMY_TYPES) if (ENEMY_TYPES[id].biomes?.includes(st)) list.push(id, id, id);
    if (depth >= 1) list.push("armored", "sprinter", "toxic");
    if (depth >= 3) list.push("armored", "sprinter", "toxic");
    return list[(Math.random() * list.length) | 0];
  }
  /** Depth / loop scaling from the Expedition (HP, armour, speed, damage). */
  applyScaling(e, big) {
    const sc = this.game.scaling;
    if (!sc) return;
    e.maxHp *= big ? sc.bossHp || sc.hp : sc.hp;
    e.hp = e.maxHp;
    e.headHp = e.maxHp / 3;
    e.armor += sc.armor || 0;
    e.damage *= sc.damage || 1;
    if (!big) e.speed *= sc.speed || 1;
  }
  /** Speed multiplier from mutant behaviour (sprinter lunges, screamer rally). Also runs their timers. */
  mutantAI(e, d, dt) {
    const s = ENEMY_TYPES[e.type];
    let k = e.rage > 0 ? 1.5 : 1;
    if (e.rage > 0) e.rage -= dt;
    if (!s) return k;
    if (s.lunge) {
      e.lungeCool -= dt;
      if (e.lungeT > 0) {
        e.lungeT -= dt;
        k *= 2.4;
      } else if (e.lungeCool <= 0 && d < 120) {
        e.lungeT = 0.38;
        e.lungeCool = 2.6;
      }
    }
    if (s.scream) {
      e.screamCool -= dt;
      e.screaming = Math.max(0, e.screaming - dt);
      if (e.screamCool <= 0 && d < 240) {
        e.screamCool = 7 + Math.random() * 3;
        e.screaming = 0.8;
        this.hash.query(e.x, e.y, 130, (o) => {
          if (o.active && !o.boss && !o.half) o.rage = 3;
        });
        this.game.fx.ring?.(e.x, e.y - 14, 60, "#c9a6ff", 0.5);
        this.game.audio?.effect?.("hurt");
      }
    }
    return k;
  }
  /** On-touch effects for special infected. */
  onContact(e, p) {
    const s = ENEMY_TYPES[e.type];
    if (s?.chill) p.chill = Math.max(p.chill || 0, 1.6);
    if (s?.burn) this.game.fx.burst?.(p.x, p.y - 8, "#ff8a3c", 4);
  }
  addPool(x, y, r, life) {
    const q = this.pools.find((o) => o.life <= 0) || this.pools[0];
    Object.assign(q, { x, y, r, life, max: life, tick: 0 });
  }
  updatePools(dt) {
    for (const c of this.corpses) if (c.t < CORPSE_TIME) c.t += dt;
    const g = this.game,
      players = g.targetPlayers ? g.targetPlayers() : [g.player];
    for (const q of this.pools) {
      if (q.life <= 0) continue;
      q.life -= dt;
      if ((q.tick -= dt) > 0) continue;
      q.tick = 0.5;
      for (const p of players) if (!p.downed && Math.hypot(p.x - q.x, (p.y - q.y) * 1.6) < q.r) p.hurt(5, g);
    }
  }
  addCorpse(e) {
    const c = this.corpses.find((o) => o.t >= CORPSE_TIME) || this.corpses[(this.corpseIx = ((this.corpseIx || 0) + 1) % this.corpses.length)];
    const p = this.game.player;
    Object.assign(c, { x: e.x, y: e.y, type: e.type, color: e.color, id: e.id, t: 0, flip: p && e.x < p.x ? 1 : -1, boss: !!(e.boss || e.half), snap: e.boss || e.half ? { ...e, move: null } : null });
  }
  drawCorpses(ctx, cx, cy, time, w = 640, h = 360) {
    for (const c of this.corpses) {
      if (c.t >= CORPSE_TIME) continue;
      const x = c.x - cx,
        y = c.y - cy;
      if (x < -60 || y < -80 || x > w + 60 || y > h + 80) continue;
      drawCorpseSprite(ctx, c, x, y, time);
    }
  }
  drawPools(ctx, cx, cy, time) {
    for (const q of this.pools) {
      if (q.life <= 0) continue;
      const a = Math.min(1, q.life / 1.2, (q.max - q.life) / 0.3);
      ctx.globalAlpha = 0.55 * a;
      ctx.fillStyle = "#6fbf4a";
      ctx.beginPath();
      ctx.ellipse(q.x - cx, q.y - cy, q.r, q.r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c8ff7a";
      for (let i = 0; i < 4; i++) {
        const b = ((time * 1.5 + i * 0.37) % 1) * q.r * 0.8;
        ctx.fillRect(Math.round(q.x - cx - q.r * 0.6 + i * q.r * 0.4), Math.round(q.y - cy - b * 0.3), 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }
}

export const enemyColor=(t)=>ENEMY_TYPES[t]?.color||C[t]||"#718e65";
