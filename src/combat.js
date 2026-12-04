// Combate: daño, rangos, muertes, disparos y asedio.
import { sfx } from './audio.js';
import { spotPos } from './buildings.js';
import { CAN_GATE, GAME, NEU, RANGED, RANKS, TEAM } from './config.js';
import { burst, floatText, ping, plume, seenAt, takeBox } from './effects.js';
import { elapsed, fields, toast } from './game.js';
import { updateCtx } from './hud.js';
import * as THREE from 'three';
import { HM, gateList, spots } from './map.js';
import { bfs, nearestNode } from './nav.js';
import { VCMAT, mat } from './render.js';
import { UGRID, _nearEn, alive, arrows, charging, followField, sel, setMax, sideState, spd, stepToward, unitGeo, units } from './units.js';
import { geoDmg } from './rules.js';
import { civOf } from './civs.js';
import { addMoment, statKill } from './stats.js';

// ---------- Combate ----------
export const alarm = { t: 0, pos: null, cool: 0 }; export let lastCombat = -99;
export const corpses = [];
export function raiseAlarm(loc, msg) {
  if (alarm.cool > 0) return;
  Object.assign(alarm, { t: 3, pos: loc.clone(), cool: 10, at: performance.now() });
  sfx('alarm');   // sin avisos en pantalla: ESPACIO lleva al último ataque
}
// tiñe la tropa del metal de su rango (variante de color de su plantilla) y le pone la cresta
export function applyRank(u) {
  if (!u.rank) return;
  u.mesh.geometry = unitGeo(u.tpl, u.rank);
  u.crest.children[0].material = mat(RANKS[u.rank].hex); u.crest.visible = true;
}
export function promote(u) {   // veteranía: bronce, plata y oro
  while (u.rank < 3 && u.kills >= RANKS[u.rank + 1].kills) {
    u.rank++; const R1 = RANKS[u.rank];
    setMax(u); u.hp = Math.min(u.maxHp, u.hp + u.maxHp * .25);
    applyRank(u);
    burst(u.pos, [R1.hex, 0xffffff], 14, 2.5, 4, .8, .2);
    if (u.vis) { floatText(u.pos.clone().setY(u.pos.y + (u.type === 'hero' ? 4.8 : 3)), '¡' + R1.name + '!', R1.css, 10); if (u.side === 0) sfx('rank'); }
  }
}
export function damage(att, tgt, dmg) {
  dmg = Math.round(dmg);
  tgt.hp -= dmg; tgt.flash = .09; tgt.lastHit = elapsed; tgt.hitT = .14;
  if (tgt.side === 0 || att.side === 0) lastCombat = elapsed;
  if (tgt.vis) floatText(tgt.pos.clone().setY(tgt.pos.y + (tgt.type === 'hero' ? 3.6 : 2.3)), '-' + dmg, tgt.side === 0 ? '#d83a4a' : '#ffffff', 8);
  if (tgt.side === 0 && !tgt.vis) raiseAlarm(tgt.pos, tgt.type === 'hero' ? '¡ATACAN A TU HÉROE!' : '¡ATACAN A TUS TROPAS!');
  if (att.vis || tgt.vis) sfx('hit', 0, hitKind(att));
  if (tgt.hp <= 0 && !tgt.dead) kill(tgt, att);
  else if (tgt.side === 0 && !sideState[0]?.ai && att.pos && !att.dead && att.side !== 0) provoke(tgt, att);   // solo las tropas del jugador (si el bando 0 lo lleva la IA, como en la simulación, le daba ventaja)
}
// respuesta a un ataque: la tropa quieta que recibe el golpe va a por el atacante y algunas compañeras quietas de cerca acuden a ayudar
// (no interrumpe órdenes del jugador; si la persecución las aleja mucho de donde estaban, lo dejan)
const _prov = [];
function provoke(tgt, att) {
  const free = u => !u.dead && !u.order && !u.leader && !u.def.siege && u.type !== 'cart';
  let n = 0;
  for (const u of [tgt, ...UGRID.near(tgt.pos.x, tgt.pos.z, 7, _prov).filter(o => o !== tgt && o.side === 0).sort((a, b) => a.pos.distanceTo(tgt.pos) - b.pos.distanceTo(tgt.pos))]) {
    if (n >= 5) break; if (!free(u)) continue;
    u.order = { type: 'attack', target: att, ret: { x: u.pos.x, z: u.pos.z } }; u.enemy = att; n++;
  }
}
export function unassign(u) {
  const h = u.leader; if (!h) return;
  h.escort.splice(h.escort.indexOf(u), 1); h.formKey = null; u.leader = null; setMax(u);
}
export function assign(u, h) {
  if (u === h || u.type === 'hero' || u.leader === h || u.def.siege) return false;   // el asedio no va en la escolta
  if (h.escort.length >= GAME.escortMax) return false;
  unassign(u); u.leader = h; h.escort.push(u); h.formKey = null; u.order = null; setMax(u);
  return true;
}
export function kill(u, by) {
  u.dead = true; units.splice(units.indexOf(u), 1); sel.delete(u); statKill(u, by);
  if (u.type === 'hero' && u.side < NEU) addMoment(u.side === 0 ? 'CAE TU HÉROE' : 'CAE UN HÉROE RIVAL'); if (u.type === 'god') addMoment(u.side === 0 ? 'CAE TU DIOS' : 'CAE UN DIOS RIVAL');
  // el caído se queda en el suelo un rato y luego se hunde
  u.mesh.material = VCMAT; u.team.visible = false; u.selR.visible = false; u.crest.visible = false;
  corpses.push({ g: u.g, body: u.body, t: 0, side: Math.random() < .5 ? 1 : -1 });
  unassign(u);
  if (u.home) u.home.guards--;
  if (u.type === 'hero') {
    for (const e of [...u.escort]) unassign(e);
    sideState[u.side].heroQ.push({ state: 'dead', t: GAME.heroRespawn });
    toast(u.side === 0 ? 'TU HÉROE HA CAÍDO' : '¡EL HÉROE RIVAL HA CAÍDO!', u.side === 0 ? 'bad' : 'good', u.pos);
    burst(u.pos, [0xffd23f, 0xffffff, TEAM[u.side].c], 26, 5, 5, 1, .3);
  }
  burst(u.pos, [TEAM[u.side].c, 0xffffff, TEAM[u.side].d], 12, 3, 3);
  ping(u.pos, TEAM[u.side].css);
  if (by?.side != null) {
    const b = u.bounty ?? (u.type === 'hero' ? 60 : GAME.bounty); if (sideState[by.side]) sideState[by.side].gold += b;
    if (u.caravan && by.side < NEU) toast(by.side === 0 ? `¡CARRO DE LA CARAVANA SAQUEADO! +${b} ORO` : 'EL RIVAL HA SAQUEADO UN CARRO DE LA CARAVANA', by.side === 0 ? 'good' : 'bad', u.pos);
    if (by.side === 0) { floatText(u.pos.clone().setY(u.pos.y + 2.8), '+' + b + ' ORO', '#e8c870', 9); if (u.caravan) sfx('loot'); }
    if (by.kills != null && !by.dead) { by.kills += u.type === 'hero' ? 3 : 1; promote(by); }
  }
  if (u.vis) sfx('die', u.type === 'hero' ? u.side : 0, u.type);
  updateCtx();
}
function hitBase(att, s) {
  const dmg = att.def.dmg * (att.def.bld || (RANGED(att.type) ? .6 : 1)) * (att.leader ? GAME.escortBonus : 1) * RANKS[att.rank].mul;
  s.hp -= dmg; s.shake = .18; s.lastBy = att.side; s.hitAt = performance.now();
  if (s.vis) sfx('baseHit', 0, att.type);
  if (s.vis) floatText(spotPos(s, 7), '-' + Math.round(dmg), s.side === 0 ? '#d83a4a' : '#ffffff', 9);
  if (s.side === 0) raiseAlarm(spotPos(s), '¡TU CASTILLO ESTÁ BAJO ATAQUE!');
}
export function shoot(from, toPos, lift = 1.1, stone = false, gun = false) {   // stone: piedra de catapulta (más grande, más alta y más lenta); gun: bala trazadora (casi recta y muy rápida)
  const m = takeBox(stone ? 0x6a6266 : gun ? 0xffd040 : 0xfff1c4); if (stone) m.scale.setScalar(.42); else if (gun) m.scale.set(.05, .05, .4); else m.scale.set(.07, .07, .6); m.visible = seenAt(from) || seenAt(toPos);
  arrows.push({ m, a: from.clone().setY(from.y + (gun ? .7 : lift)), b: toPos.clone().setY(toPos.y + .7), t: 0, arc: stone ? 5 : gun ? .1 : 1.2, sp: stone ? 1.6 : gun ? 10 : 4, stone });
}
const GUN = u => u.type === 'bow' && u.side < NEU && civOf(u.civ ?? u.side).id === 'desubicados';   // los ametralladores de los desubicados disparan balas
// sonido del disparo y del golpe según quién: flecha, ráfaga o catapulta; las torres y murallas (sin tipo) tiran flechas y la roca del volcán (neutral, sin tipo) suena al caer
const shotKind = u => GUN(u) ? 'gun' : u.type === 'catapult' ? 'launch' : 'arrow';
const hitKind = a => !a.type ? (a.side === NEU ? 'rock' : 'arrow') : GUN(a) ? 'gun' : a.type === 'bow' || a.type === 'harcher' ? 'arrow' : a.type;
export function fire(u, toPos) {
  if (GUN(u)) for (let i = 0; i < 3; i++) { const p = toPos.clone(); p.x += (Math.random() - .5) * .5; p.z += (Math.random() - .5) * .5; shoot(u.pos, p, 1.1, false, true); arrows[arrows.length - 1].t = -i * .25; }
  else shoot(u.pos, toPos, 1.1, u.type === 'catapult');
}
// puertas: los enemigos que llegan a una puerta cerrada la golpean hasta derribarla (el ariete, mucho más fuerte)
export function bashGate(u, g, dt) {
  if (!CAN_GATE(u.type)) return;   // la infantería y la caballería no pueden con las puertas
  u.fwd.set(g.x - u.pos.x, 0, g.z - u.pos.z).normalize(); u.combatT = 2;
  if (u.cd > 0) return; u.cd = u.def.cd;
  if (RANGED(u.type)) { fire(u, new THREE.Vector3(g.x, HM[u.node] + 1, g.z)); if (seenAt(u.pos)) sfx(shotKind(u)); const big = u.type === 'catapult'; arrows[arrows.length - 1].onHit = () => gateImpact(g, big); }
  else { u.lunge = 1; gateImpact(g, u.type === 'ram'); }
  const dmg = u.def.dmg * (u.def.gate || (RANGED(u.type) ? .25 : .7)) * RANKS[u.rank].mul;
  g.hp -= dmg; g.shake = .2; if (spots[g.f.side].side === 0) raiseAlarm(new THREE.Vector3(g.x, 0, g.z), '¡ESTÁN DERRIBANDO UNA PUERTA!');
  if (seenAt({ x: g.x, z: g.z })) { floatText(new THREE.Vector3(g.x, HM[u.node] + 3, g.z), '-' + Math.round(dmg), spots[g.f.side].side === 0 ? '#d83a4a' : '#ffffff', 8); }
  if (g.hp <= 0) breakGate(g);
}
// impacto en una puerta: astillas (y piedras y polvo si es una catapulta o un ariete), la puerta tiembla y se va quebrando según su vida
function gateImpact(g, big) {
  if (g.hp <= 0) return;
  const p = new THREE.Vector3(g.x, HM[nearestNode(g.x, g.z)] + 1.2, g.z);
  burst(p, [0x6a4224, 0x8a5a34, 0x3a2414], big ? 14 : 5, big ? 3.5 : 2, big ? 4 : 2.5, big ? .9 : .5, big ? .26 : .18);
  if (big) { burst(p, [0x8a7a68, 0x6a6266, 0xb4ab98], 10, 3, 3.5, .8, .3); for (let k = 0; k < 3; k++) plume(p.clone().add(new THREE.Vector3((Math.random() - .5) * 2.5, 0, (Math.random() - .5) * 2.5)), 0xc8bca4, .9 + Math.random() * .5, 1.4, .9, -.1); }
  if (seenAt(p)) sfx('gateHit', 0, big ? 'big' : '');
  g.shake = big ? .35 : .18; gateLook(g);
}
// la puerta se va rompiendo: se inclina hacia dentro, se hunde y se oscurece a medida que pierde vida
export function gateLook(g) {
  const k = Math.max(0, g.hp / g.max), b = 1 - k;
  for (const d of g.doors) { d.userData.y0 ??= d.position.y; d.rotation.order = 'YXZ'; d.rotation.x = b * b * .45; d.rotation.z = (g.gi % 2 ? 1 : -1) * b * .12; d.position.y = d.userData.y0 - b * .5; d.scale.set(1, 1 - b * .25, 1); }
}
export function breakGate(g) {
  g.hp = 0; for (const d of g.doors) d.visible = false;
  const p = new THREE.Vector3(g.x, HM[nearestNode(g.x, g.z)] + 1, g.z); burst(p, [0x6a4224, 0x8a5a34, 0x3a2a1a], 22, 4, 5, 1.1, .3, true);
  for (let k = 0; k < 5; k++) plume(p.clone().add(new THREE.Vector3((Math.random() - .5) * 4, 0, (Math.random() - .5) * 4)), 0xc8bca4, 1.3 + Math.random() * .6, 1.8, 1, -.1, true);
  sfx('gateBreak', spots[g.f.side].side === 0 ? 0 : 1);
  toast(g.f.side === 0 ? '¡HAN DERRIBADO UNA PUERTA DE TU FORTALEZA!' : 'PUERTA ENEMIGA DERRIBADA', g.f.side === 0 ? 'bad' : 'good', p); addMoment(g.f.side === 0 ? 'DERRIBAN UNA PUERTA TUYA' : 'DERRIBAS UNA PUERTA');
}
export function repairGates(side) {
  const st = sideState[side], broken = gateList.filter(g => spots[g.f.side].side === side && g.hp < g.max);
  if (!broken.length || st.gold < GAME.gateRepair) { if (side === 0) sfx('deny'); return false; }
  st.gold -= GAME.gateRepair; for (const g of broken) { g.hp = g.max; for (const d of g.doors) d.visible = true; gateLook(g); }
  if (side === 0) { sfx('build'); toast('PUERTAS REPARADAS', 'good'); }
  return true;
}
// catapulta: la piedra cae en un área y hiere a todos los enemigos cercanos
function splashHit(u, tgt, dmg) {
  for (const o of UGRID.near(tgt.pos.x, tgt.pos.z, u.def.splash, _nearEn)) if (o !== tgt && o.side !== u.side && !o.dead && o.pos.distanceTo(tgt.pos) < u.def.splash) damage(u, o, dmg * .6);
  burst(tgt.pos, [0x8a7a68, 0x6a6266, 0xc8b898], 10, 3, 3, .6, .22);
}
export function strike(u, tgt, dt) {
  if (!alive(tgt)) return false;
  const high = RANGED(u.type) && HM[u.node] - HM[tgt.node] >= 2;   // ventaja de altura: los tiradores desde dos niveles por encima llegan más lejos y hacen más daño
  const d = u.pos.distanceTo(tgt.pos), reach = u.def.range + (high ? 2.5 : 0) + (tgt.type === 'hero' ? .8 : 0);
  if (d > reach) {
    if (!stepToward(u, tgt.pos.x, tgt.pos.z, spd(u), dt)) {
      if (!u.chase || (u.chaseT -= dt) <= 0) { u.chase = bfs([tgt.node], u.node); u.chaseT = 1.2; }   // para al llegar a la tropa: explora solo lo necesario
      followField(u, u.chase, dt);
    }
  } else {
    u.fwd.set(tgt.pos.x - u.pos.x, 0, tgt.pos.z - u.pos.z).normalize(); u.combatT = 2;
    if (u.cd <= 0) {
      u.cd = u.def.cd; if (RANGED(u.type)) { fire(u, tgt.pos); if (u.vis) sfx(shotKind(u)); } else u.lunge = 1;
      const k = (u.def.vs[tgt.type] || 1) * (u.leader ? GAME.escortBonus : 1) * (charging(u) ? 1.5 : 1) * RANKS[u.rank].mul * (high ? 1.25 : 1) * geoDmg(u, tgt) * (tgt.def.siege && !u.def.siege ? 1.3 : 1);   // el asedio es frágil de cerca
      const dmg = u.def.dmg * k * (.85 + Math.random() * .3);
      if (u.def.splash) splashHit(u, tgt, dmg);
      damage(u, tgt, dmg);
    }
  }
  return true;
}
export function siege(u, s, dt) {
  const c = spotPos(s), d = Math.hypot(u.pos.x - c.x, u.pos.z - c.z);
  if (d < 4.9 + u.def.range) {
    u.fwd.set(c.x - u.pos.x, 0, c.z - u.pos.z).normalize(); u.combatT = 2;
    if (u.cd <= 0) { u.cd = u.def.cd; if (RANGED(u.type)) { shoot(u.pos, spotPos(s, 2), 1.1, u.type === 'catapult'); if (u.vis) sfx(shotKind(u)); } else u.lunge = 1; hitBase(u, s); }
  } else followField(u, fields[s.civ ?? s.side], dt);
}
export function nearestEnemy(u, range) {
  let best = null, bd = range;
  for (const o of UGRID.near(u.pos.x, u.pos.z, range, _nearEn)) if (o.side !== u.side) { const d = u.pos.distanceTo(o.pos); if (d < bd) { bd = d; best = o; } }
  return best;
}
