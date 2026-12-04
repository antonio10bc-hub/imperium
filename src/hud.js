// Interfaz: barra superior, héroes, panel de selección y herramientas.
import { ac, audio, master, setVolumes, sfx, startMenuMusic, startMusic } from './audio.js';
import { SHAPES } from './behavior.js';
import { civOf, uname } from './civs.js';
import { assign, repairGates } from './combat.js';
import { ALLT, ALT0, ART, BARR0, BASE1, GAME, NP, RANKS, SIEGE, TEAM, TEMP0, TYPES, UNITS, WALL_LV, players } from './config.js';
import { ping } from './effects.js';
import { TOWN_LV, cancelQueue, capOf, endGame, enqueue, startRitual, summonGod, heroCount, heroOf, heroesOf, incomeOf, newGame, townIncNow, popOf, state, summonHero, towerDmg, towerRange, upgradeTown, upgradeWall } from './game.js';
import { focusOn, heroButton, syncTouch } from './input.js';
import { MERC, ev, hireMercs, mercRoom } from './events.js';
import { citiesOf, homeOf, gateList, mapCode, regions, scen, spots } from './map.js';
import { seed } from './noise.js';
import { $, S, track } from './state.js';
import { THUMB, alive, sel, sideState, units } from './units.js';
import { BRIDGE_COST, buildBridge } from './rules.js';
import { ruleTimer } from './rules.js';
import { GEO } from './geo.js';

// ---------- HUD ----------
// Grupos con F1–F5 (sin barra visible: la barra inferior queda libre para la selección)
const GROUPS = [['hero', 'HÉROE'], ['sword', 'ESPADAS'], ['bow', 'ARCOS'], ['horse', 'JINETES'], ['all', 'TODOS']];
function groupUnits(k) {
  const mine = units.filter(u => u.side === 0);
  if (k === 'all') return mine;
  if (k === 'hero') return heroesOf(0).flatMap(h => [h, ...h.escort]);
  return mine.filter(u => u.type === k && !u.leader);
}
export function pickGroup(i) {
  const list = groupUnits(GROUPS[i][0]); if (!list.length) { sfx('deny'); return; }
  setSelection(list, false); S.follow = list[0]; S.focusGoal = null; track('group_select', { group: GROUPS[i][0] });
}
let terrKey = '';
// fortalezas tuyas atacadas en los últimos 8 s: barra de vida arriba, aunque no las estés mirando
let siegeKey = '';
function renderSiege() {
  const now = performance.now(), hit = citiesOf(0).map(c => spots[c]).filter(s => now - (s.hitAt || -1e9) < 8000);
  const key = hit.map(s => spots.indexOf(s) + ':' + Math.ceil(s.hp / GAME.baseHp * 50)).join(',');
  if (key === siegeKey) return; siegeKey = key; const el = $('siege'); el.hidden = !hit.length;
  el.innerHTML = hit.map(s => { const k = Math.max(0, Math.round(s.hp / GAME.baseHp * 100)); return `<button type="button" data-sg="${spots.indexOf(s)}" title="Ir a tu fortaleza">¡ASEDIAN ${civOf(s.civ ?? s.side).name}! <i><b style="width:${k}%"></b></i>${k} %</button>`; }).join('');
}
let goldShown = 0, goldLast = 0;
// reinicia la animación de una clase (bump, spend…) aunque ya estuviera puesta
const uiPulse = (el, c) => { el.classList.remove('bump', 'spend'); void el.offsetWidth; el.classList.add(c); };
export function updateHud() {
  renderSiege();
  const st = sideState[0], owned = sd => spots.filter(s => s.owner === sd).length;
  // revamp (UI feel): el oro cuenta hasta su valor en vez de saltar, y bota (o parpadea en rojo al gastar) cuando cambia de golpe
  const gReal = Math.floor(st.gold), gEl = $('gold');
  if (!ART.ui) goldShown = gReal; else { const j = gReal - goldLast, d = gReal - goldShown; if (Math.abs(j) >= 15) uiPulse(gEl, j > 0 ? 'bump' : 'spend'); goldShown = Math.abs(d) <= 1 ? gReal : goldShown + Math.round(d * .4) || gReal; }
  goldLast = gReal; gEl.textContent = goldShown;
  $('rate').textContent = '+' + String(Math.round(incomeOf(0) * 10) / 10).replace('.', ',') + '/S';
  $('pop').textContent = popOf(0); $('cap').textContent = capOf(0);
  const m = ev.merc, showM = !!m && !m.hired[0]; $('merc').hidden = !showM;   // oferta de mercenarios
  if (showM) { $('mercT').textContent = `MERCENARIOS VETERANOS · ${Math.ceil(m.t)} S`; const b = $('mercBtn'), room = mercRoom(0); b.textContent = room ? `CONTRATAR · ${MERC.cost}` : 'SIN SITIO'; b.disabled = !room || sideState[0].gold < MERC.cost; }
  // barra de territorio: tus regiones, las neutrales y las de cada rival (lo que sabes de ellas) con su color; destella al ganar o perder una
  const rv = players().filter(sd => sd > 0).map(sd => citiesOf(sd).length + spots.filter(s => s.kind === 'town' && s.known === sd).length);
  const n0 = citiesOf(0).length + owned(0), n1 = rv.reduce((a, b) => a + b, 0), NR = regions.length, key = n0 + ',' + rv.join('.') + ',' + NR;
  if (key !== terrKey) {
    const prev0 = +terrKey.split(',')[0] || n0; terrKey = key;
    $('terr').innerHTML = '<i class="b"></i>'.repeat(n0) + '<i></i>'.repeat(Math.max(0, NR - n0 - n1)) + rv.map((n, k) => `<i style="background:${TEAM[k + 1].css}"></i>`.repeat(n)).join('');
    if (n0 !== prev0) { const t = $('tug'); t.classList.remove('up', 'down'); void t.offsetWidth; t.classList.add(n0 > prev0 ? 'up' : 'down'); }
  }
  $('hp0').textContent = Math.max(0, Math.round(spots[homeOf(0)].hp / GAME.baseHp * 100)) + ' %';
  $('hp1').textContent = NP === 2 ? Math.max(0, Math.round(spots[BASE1].hp / GAME.baseHp * 100)) + ' %' : `${players().filter(sd => sd > 0 && !sideState[sd]?.dead).length}/${NP - 1} EN PIE`;   // con varios rivales: cuántos quedan
  $('t1').textContent = NP === 2 ? civOf(1).name : 'RIVALES'; $('t0').textContent = 'TÚ · ' + civOf(0).name;
  renderHeroes(); renderPanel();
}
const hpCol = k => k > .5 ? '#7ed957' : k > .25 ? '#e8c870' : '#d83a4a';
const pct = k => Math.round(Math.max(0, Math.min(1, k)) * 100) + '%';
const VS = { ram: 'DERRIBA PUERTAS Y CASTILLOS; NO PELEA', catapult: 'MUY LEJOS, DAÑO EN ÁREA; FRÁGIL DE CERCA', titan: 'LENTO Y MUY DURO', sword: 'VENCE A JINETE', bow: 'VENCE A ESPADA', horse: 'VENCE A ARCO', harcher: 'RÁPIDO Y A DISTANCIA', hero: 'CARGA CON SU ESCOLTA', god: 'CURA A LA ESCOLTA DE SU HÉROE' };
// Retrato del héroe a la izquierda (como en Imperium), con las tropas asignadas
let heroesHtml = '';
function renderHeroes() {
  let html = '';
  heroesOf(0).forEach((u, i) => { const on = sel.has(u);
    html += `<button type="button" class="hc${on ? ' on' : ''}" data-hero="${u.id}" title="${u.title || 'Héroe ' + (i + 1)} · clic: seleccionar con su escolta"><kbd>${i ? i + 1 : 'G'}</kbd><img alt="Héroe" src="${THUMB.hero || ''}"><span class="n">${u.escort.length}</span><i><b style="width:${pct(u.hp / u.maxHp)};background:${hpCol(u.hp / u.maxHp)}"></b></i></button>`; });
  for (const h of sideState[0].heroQ) html += `<button type="button" class="hc off" data-hero="0" title="${h.state === 'dead' ? 'Un héroe ha caído' : 'Un héroe está en camino'}"><img alt="Héroe" src="${THUMB.hero || ''}"><span class="st">${Math.ceil(h.t)} S</span><i><b style="width:${pct(h.state === 'training' ? 1 - h.t / UNITS.hero.time : 0)};background:var(--yellow)"></b></i></button>`;
  for (let n = 1; n <= 9; n++) { const g = groupOf(n); if (!g.length) continue;   // grupos guardados (CTRL + número): debajo de los héroes
    const cnt = {}; for (const u of g) cnt[u.type] = (cnt[u.type] || 0) + 1; const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0], on = g.every(u => sel.has(u));
    html += `<button type="button" class="hc grp${on ? ' on' : ''}" data-grp="${n}" title="Grupo ${n} · clic o tecla ${n}: seleccionarlo · CTRL+${n}: guardar ahí la selección"><kbd>${n}</kbd><img alt="Grupo ${n}" src="${THUMB[top] || ''}"><span class="n">${g.length}</span></button>`; }
  if (html !== heroesHtml) { heroesHtml = html; $('heroes').innerHTML = html; }
}
// grupos de tropas guardados por el jugador (1–9)
export const groupOf = n => { const g = S.groups[n]; if (!g) return []; const live = g.filter(u => !u.dead && u.side === 0); if (live.length !== g.length) S.groups[n] = live; return live; };
export function saveGroup(n) {   // sin n: el primer hueco libre
  const list = [...sel].filter(u => !u.dead && u.side === 0);
  if (n == null) { if (!list.length) return; n = 1; while (n < 9 && groupOf(n).length) n++; }
  for (const k in S.groups) S.groups[k] = groupOf(k).filter(u => !list.includes(u));   // una tropa está en un solo grupo
  S.groups[n] = list; sfx(list.length ? 'cmd' : 'deny'); refreshPanel();
}
export function selectGroup(n) {   // selecciona el grupo y la cámara va a él (a su héroe, si lleva uno), como con G
  const g = groupOf(n); if (!g.length) return false;
  setSelection(g, false); S.follow = g.find(u => u.type === 'hero') || g[0]; S.focusGoal = null; return true;
}
// Panel de la barra inferior: vacío por defecto; muestra el edificio, el pueblo o las unidades seleccionadas
let panelHtml = '';
function renderPanel() {
  const html = state === 'play' ? panelContent() : '';
  if (html !== panelHtml) { panelHtml = html; $('panel').innerHTML = html; }
}
function panelContent() {
  const st = sideState[0], cc = curCity(), cn = citiesOf(0).length > 1 ? ' · ' + civOf(cc).name : '';
  if (S.selBld === 'barracks') {
    const full = popOf(0) >= capOf(0) || st.queue.length >= GAME.queueMax;
    const cards = [...TYPES, ...SIEGE].map((t, i) => { const d = UNITS[t];
      return `<button type="button" class="rc" data-act="rec" data-t="${t}" ${full || st.gold < d.cost ? 'disabled' : ''} title="${uname(cc, t)} · ${d.time} s · ${VS[t]}"><kbd>${i + 1}</kbd><img alt="" src="${THUMB[t] || ''}"><b>${uname(cc, t)}</b><s>${d.cost}</s></button>`; }).join('');
    const q = st.queue.map((it, i) => `<button type="button" class="q" data-act="cancel" data-i="${i}" title="Cancelar (devuelve el oro)"><img alt="${uname(0, it.type)}" src="${THUMB[it.type] || ''}">${i === 0 ? `<i><b style="width:${pct(1 - it.t / UNITS[it.type].time)}"></b></i>` : ''}</button>`).join('');
    return `<div class="ph" title="Clic derecho en el mapa: punto de reunión"><h3>CUARTEL${cn}</h3><em>COLA ${st.queue.length}/${GAME.queueMax}</em><em>TROPAS ${popOf(0)}/${capOf(0)}</em></div>${cards}<div class="qu">${q || '<span class="none">COLA VACÍA</span>'}</div>`;
  }
  if (S.selBld === 'temple') {   // templo: primero el ritual; después, invocar al dios (uno por bando)
    const r = st.ritual, god = uname(r.c ?? cc, 'god'), d = UNITS.god;
    let info, act = '';
    if (r.state === 'none') {
      info = `<div class="note g">COMIENZA EL RITUAL PARA PODER INVOCAR A ${god}.</div><div class="note">DURA ${GAME.ritualTime} S. LUEGO, ${god} SE INVOCA AQUÍ.</div>`;
      act = `<button type="button" class="y" data-act="ritual" ${st.gold < GAME.ritualCost ? 'disabled' : ''}>COMENZAR RITUAL · ${GAME.ritualCost} ORO <kbd>1</kbd></button>`;
    } else if (r.state === 'ritual') {
      info = `<div class="hpb"><b style="width:${pct(1 - r.t / GAME.ritualTime)};background:var(--yellow)"></b><span>RITUAL ${Math.ceil(r.t)} S</span></div><div class="note">CUANDO TERMINE PODRÁS INVOCAR A ${god}.</div>`;
    } else {
      const g = units.find(u => u.side === 0 && u.type === 'god');
      info = st.godQ ? `<div class="hpb"><b style="width:${pct(1 - st.godQ.t / d.time)};background:var(--yellow)"></b><span>DESCIENDE EN ${Math.ceil(st.godQ.t)} S</span></div>`
        : g ? `<div class="note g">${god} YA LUCHA A TU LADO.</div>` : `<div class="note g">FLOTA, GOLPEA CUERPO A CUERPO Y CURA A LA ESCOLTA DE SU HÉROE.</div>`;
      info += `<div class="note">UN DIOS POR BANDO. ASÍGNALO A UN HÉROE: IRÁ DETRÁS DE ÉL.</div><div class="note">CLIC DERECHO EN EL MAPA: DÓNDE APARECE.</div>`;
      act = g ? `<button type="button" data-act="god">SELECCIONAR</button>` : st.godQ ? '' : `<button type="button" class="y" data-act="summonGod" ${st.gold < d.cost || popOf(0) >= capOf(0) ? 'disabled' : ''}>INVOCAR · ${d.cost} ORO <kbd>1</kbd></button>`;
    }
    return `<div class="ph"><h3>TEMPLO${cn}</h3><em>${r.state === 'done' ? 'CONSAGRADO' : r.state === 'ritual' ? 'RITUAL EN CURSO' : 'SIN CONSAGRAR'}</em></div><img class="big" alt="" src="${THUMB.god || ''}"><div class="info">${info}</div>${act ? `<div class="act">${act}</div>` : ''}`;
  }
  if (S.selBld === 'altar') {
    const n = heroCount(0), alive = heroesOf(0).length, tr = st.heroQ.filter(h => h.state === 'training'), dead = st.heroQ.filter(h => h.state === 'dead');
    let btn = n < GAME.maxHeroes ? `<button type="button" class="y" data-act="summon" ${st.gold < UNITS.hero.cost ? 'disabled' : ''}>INVOCAR · ${UNITS.hero.cost} ORO <kbd>1</kbd></button>` : `<button type="button" disabled>MÁXIMO ${GAME.maxHeroes} HÉROES</button>`;
    if (alive) btn = `<button type="button" data-act="hero">SELECCIONAR</button>` + btn;
    const note = `HÉROES ${n}/${GAME.maxHeroes}` + (tr.length ? ` · LLEGA EN ${Math.ceil(tr[0].t)} S` : '') + (dead.length ? ` · VUELVE EN ${Math.ceil(dead[0].t)} S` : '');
    return `<div class="ph"><h3>SALÓN DE HÉROES${cn}</h3><em>${note}</em></div><img class="big" alt="" src="${THUMB.hero || ''}"><div class="info"><div class="note">MÁS FUERTE, CARGA CONTRA EL ENEMIGO.</div><div class="note">HASTA ${GAME.escortMax} TROPAS EN FORMACIÓN.</div><div class="note">CLIC DERECHO EN EL MAPA: A DÓNDE VA AL LLEGAR.</div></div><div class="act">${btn}</div>`;
  }
  if (S.selSpot) {
    const s = S.selSpot;
    if (s.kind === 'bridge') {   // sitio de puente (río): se construye con oro
      const own = s.style === 'fort' ? (s.owner < 0 ? ' · NEUTRAL' : s.owner === 0 ? ' · TUYO' : ' · DEL RIVAL') : '';
      const hp = s.built ? `<div class="hpb"><b style="width:${pct(s.hp / s.maxHp)};background:var(--yellow)"></b><span>${Math.max(0, Math.ceil(s.hp))}/${s.maxHp}</span></div>` : '';
      const note = s.built ? `CLIC DERECHO CON TROPAS: DERRIBARLO.${s.style === 'fort' ? ' QUÉDATE ENCIMA SIN ENEMIGOS PARA CONQUISTARLO: SUS TORRES DISPARAN.' : s.style === 'rope' ? ' ES FRÁGIL: CAE ANTES.' : s.style === 'stone' ? ' AGUANTA MUCHO.' : ''}` : 'DERRIBADO. SE PUEDE RECONSTRUIR CON ORO.';
      return `<div class="ph"><h3>${s.name}</h3><em>${s.built ? 'EN PIE' : 'DERRIBADO'}${own}</em></div><div class="info">${hp}<div class="note g">${note}</div></div><div class="act">${s.built ? '' : `<button type="button" class="y" data-act="bridge" ${sideState[0].gold < BRIDGE_COST ? 'disabled' : ''}>${s.breakable ? 'REPARAR' : 'CONSTRUIR'} · ${BRIDGE_COST} ORO</button>`}</div>`;
    }
    if (s.kind === 'base') { const k = s.hp / GAME.baseHp, lv = s.wallLvl || 0, gs = gateList.filter(g => g.f.side === (s.civ ?? s.side)), up = gs.filter(g => g.hp > 0).length, hurt = gs.some(g => g.hp < g.max);
      const wall = `<div class="stats"><span>MURALLA <b style="color:${lv ? RANKS[lv].css : 'inherit'}">${lv ? RANKS[lv].name : 'SIN MEJORAR'}</b></span><span>PUERTAS <b>${up}/${gs.length}</b></span><span>ARQUEROS <b>${GAME.wallShooters}</b></span></div>`;
      const acts = s.side === 0 ? `<div class="act">${lv < 3 ? `<button type="button" class="y" data-act="wall" ${sideState[0].gold < WALL_LV.cost[lv + 1] ? 'disabled' : ''} title="Los arqueros de las almenas pasan a ${RANKS[lv + 1].name}: más daño, alcance y cadencia; puertas más duras">MURALLA DE ${RANKS[lv + 1].name} · ${WALL_LV.cost[lv + 1]} ORO <kbd>1</kbd></button>` : ''}${hurt ? `<button type="button" data-act="gates" ${sideState[0].gold < GAME.gateRepair ? 'disabled' : ''} title="Repara todas las puertas dañadas o derribadas">REPARAR PUERTAS · ${GAME.gateRepair}</button>` : ''}</div>` : '';
      return `<div class="ph"><h3>${s.side === 0 ? 'TU FORTALEZA' : 'FORTALEZA RIVAL'} · ${civOf(s.civ ?? s.side).name}</h3></div><div class="info"><div class="hpb"><b style="width:${pct(k)};background:${TEAM[s.side].css}"></b><span>${Math.max(0, Math.ceil(s.hp))}/${GAME.baseHp}</span></div>${wall}<div class="note">${s.side !== 0 ? (NP > 2 ? 'SI CAE, SERÁ TUYA. ' : '') + 'SUS PUERTAS SOLO SE ABREN A SU DUEÑO: DERRÍBALAS (EL ARIETE LO HACE RÁPIDO) O USA CATAPULTAS DESDE FUERA.' : (citiesOf(0).length > 1 || NP > 2 ? 'SI CAE, PASA A QUIEN LA CONQUISTE.' : 'SI CAE, PIERDES LA PARTIDA.') + ' LAS PUERTAS SOLO SE ABREN A TUS TROPAS.'}</div></div>${acts}`; }
    const own = s.owner, who = own < 0 ? 'NEUTRAL' : own === 0 ? 'TUYO' : 'DEL RIVAL';
    let prog = '';
    if (own < 0 && (s.prog[0] > 0 || s.prog[1] > 0)) { const sd = s.prog[0] >= s.prog[1] ? 0 : 1; prog = `<div class="hpb"><b style="width:${pct(s.prog[sd])};background:${TEAM[sd].css}"></b><span>CONQUISTA ${pct(s.prog[sd])}</span></div>`; }
    if (own >= 0 && s.lose > 0) prog = `<div class="hpb"><b style="width:${pct(1 - s.lose)};background:${TEAM[own].css}"></b><span>RESISTE ${pct(1 - s.lose)}</span></div>`;
    if (s.keep) {
      const g = units.filter(u => u.home === s).length, n = own >= 0 ? units.filter(u => u.keepOf === s && u.side === own).length : 0;
      return `<div class="ph"><h3>${s.name}</h3><em style="color:${own < 0 ? 'var(--txt)' : TEAM[own].css}">${who}</em></div><img class="big" alt="" src="${THUMB.titan || ''}"><div class="info">${own < 0 ? `<div class="note">${g ? `QUEDAN ${g} COLOSOS DE GUARDIA. DERRÓTALOS PARA PODER CONQUISTARLA.` : 'SIN GUARDIANES: DEJA TROPAS EN EL CÍRCULO.'}</div>` : `<div class="stats"><span>COLOSOS <b>${n}/${GAME.keepMax}</b></span><span>UNO CADA <b>${GAME.keepGen} S</b></span></div>`}<div class="note g">DA COLOSOS: LENTOS, MUY DUROS Y CUERPO A CUERPO.</div></div>`;
    }
    if (s.watch) {
      return `<div class="ph"><h3>${s.name}</h3><em style="color:${own < 0 ? 'var(--txt)' : TEAM[own].css}">${who}</em></div><div class="info">${prog}<div class="stats"><span>VISIÓN <b>${GAME.watchVision}</b></span><span>TORRE <b>${GAME.watchDmg}</b></span><span>ALCANCE <b>${GAME.watchRange}</b></span></div><div class="note g">ATALAYA: VE MUY LEJOS Y DISPARA A QUIEN SE ACERQUE. NO DA ORO.</div><div class="note">${own === 0 ? 'TUS TROPAS SE CURAN AQUÍ.' : 'DEJA TROPAS EN EL CÍRCULO PARA CONQUISTARLA.'}</div></div>`;
    }
    if (s.camp) {
      const g = units.filter(u => u.home === s).length, n = own >= 0 ? units.filter(u => u.campOf === s && u.side === own).length : 0;
      return `<div class="ph"><h3>${s.name}</h3><em style="color:${own < 0 ? 'var(--txt)' : TEAM[own].css}">${who}</em></div><img class="big" alt="" src="${THUMB.harcher || ''}"><div class="info">${own < 0 ? `<div class="note">${g ? `QUEDAN ${g} GUARDIANES. DERRÓTALOS PARA PODER CONQUISTARLO.` : 'SIN GUARDIANES: DEJA TROPAS EN EL CÍRCULO.'}</div>` : `<div class="stats"><span>JINETES ARQUEROS <b>${n}/${GAME.campMax}</b></span><span>UNO CADA <b>${GAME.campGen} S</b></span></div>`}<div class="note">DA JINETES ARQUEROS: RÁPIDOS Y A DISTANCIA.</div></div>`;
    }
    return `<div class="ph"><h3>${s.name}</h3><em style="color:${own < 0 ? 'var(--txt)' : TEAM[own].css}">${who}</em></div><div class="info">${prog}<div class="stats"><span>NIVEL <b>${s.lvl}</b></span><span>ORO <b>+${String(Math.round(townIncNow(s) * 10) / 10).replace('.', ',')}/S</b></span><span>TORRE <b>${Math.round(towerDmg(s))}</b></span><span>ALCANCE <b>${towerRange(s)}</b></span></div><div class="note${s.special || s.fortified ? ' g' : ''}">${s.fortified ? (own < 0 && s.guards > 0 ? `PUEBLO FORTIFICADO: QUEDAN ${s.guards} DEFENSORES. MÁS ORO. ` : 'PUEBLO FORTIFICADO: MÁS ORO. ') : ''}${s.special ? 'TERRENO RICO: MÁS ORO. ' : ''}${s.oasis ? 'OASIS: MÁS ORO. ' : ''}${own === 0 ? 'CUANTOS MÁS PUEBLOS, MENOS RINDE CADA UNO. ' : ''}${own === 0 ? 'TUS TROPAS SE CURAN AQUÍ.' : own < 0 && s.guards > 0 ? '' : 'DEJA TROPAS EN EL CÍRCULO PARA CONQUISTARLO.'}</div></div>${own === 0 && s.lvl < 3 ? `<div class="act"><button type="button" class="y" data-act="upgrade" ${sideState[0].gold < TOWN_LV.cost[s.lvl] ? 'disabled' : ''} title="Más oro y torre más fuerte">MEJORAR A NIVEL ${s.lvl + 1} · ${TOWN_LV.cost[s.lvl]} ORO</button></div>` : ''}`;
  }
  const list = [...sel].filter(alive);
  if (!list.length) return '';
  if (list.length === 1) return unitDetail(list[0]);
  const h = heroOf(0), free = h ? list.filter(u => u !== h && u.leader !== h) : [];
  const cnt = ALLT.filter(t => t !== 'hero').map(t => [t, list.filter(u => u.type === t).length]).filter(([, n]) => n).map(([t, n]) => `${n} ${uname(0, t)}${n > 1 ? (/[AEIOUÁÉÓ]$/.test(uname(0, t)) ? 'S' : 'ES') : ''}`);
  const order = { hero: 0, sword: 1, bow: 2, horse: 3 };
  const cards = groupCards(list, 'type');
  const asg = h && free.length ? `<button type="button" class="y" data-act="assign">ASIGNAR (${h.escort.length}/${GAME.escortMax})</button>` : '';
  const shp = h && sel.has(h) ? shapeButtons(h) : '';
  return `<div class="ph"><h3>${list.length} UNIDADES</h3><em>${cnt.slice(0, 2).join(' · ')}</em>${cnt[2] ? `<em>${cnt[2]}</em>` : ''}</div>${cards}<div class="act">${shp}${asg}<button type="button" data-act="amove" title="Avanzar atacando lo que encuentren">ATACAR <kbd>A</kbd></button><button type="button" data-act="grp" title="Guarda estas tropas como grupo (también CTRL + número)">+ GRUPO</button></div>`;
}
// una tarjeta por tipo de tropa: retrato, cuántas hay y vida media
function groupCards(list, act) {
  return ALLT.map(t => { const l = list.filter(u => u.type === t); if (!l.length) return '';
    const k = l.reduce((a, u) => a + u.hp / u.maxHp, 0) / l.length, rk = Math.max(...l.map(u => u.rank));
    return `<button type="button" class="gc" data-act="${act}" data-t="${t}" title="${uname(0, t)} · clic: solo estas · mayús+clic: quitar"><img alt="" src="${THUMB[t] || ''}"><span class="n">${l.length}</span>${rk ? `<u style="background:${RANKS[rk].css}"></u>` : ''}<i><b style="width:${pct(k)};background:${hpCol(k)}"></b></i></button>`; }).join('');
}
function shapeButtons(h) {
  return `<span class="shp">${Object.entries(SHAPES).map(([k, n]) => `<button type="button" data-act="shape" data-s="${k}" class="${(h.formShape || 'block') === k ? 'y' : ''}">${n}</button>`).join('')}</span>`;
}
function cellHtml(u) {
  const k = u.hp / u.maxHp;
  return `<button type="button" class="cell${u.leader ? ' esc' : ''}" data-act="one" data-id="${u.id}" title="${uname(u.civ ?? u.side, u.type)}${u.rank ? ' · ' + RANKS[u.rank].name : ''}"><img alt="" src="${THUMB[u.type] || ''}">${u.rank ? `<u style="background:${RANKS[u.rank].css}"></u>` : ''}<i><b style="width:${pct(k)};background:${hpCol(k)}"></b></i></button>`;
}
function unitDetail(u) {
  const k = u.hp / u.maxHp, R1 = RANKS[u.rank], hero = u.type === 'hero', mul = (u.leader ? GAME.escortBonus : 1) * R1.mul;
  const rk = u.rank ? `<span class="rkn" style="background:${R1.css}">${R1.name}</span>` : '';
  const next = u.rank < 3 ? `BAJAS ${u.kills}/${RANKS[u.rank + 1].kills}` : `BAJAS ${u.kills}`;
  let note = VS[u.type];
  if (u.leader) note = 'ESCOLTA DEL HÉROE · +20 %';
  if (hero) note = u.chargeT > 0 ? '¡CARGANDO!' : u.chargeCd > 0 ? `CARGA EN ${Math.ceil(u.chargeCd)} S` : 'CARGA LISTA';
  const esc = hero && u.escort.length ? groupCards(u.escort, 'esc') + `<div class="act">${shapeButtons(u)}</div>` : '';
  const h = heroOf(0), asg = !hero && h && u.leader !== h ? `<div class="act"><button type="button" class="y" data-act="assign">ASIGNAR (${h.escort.length}/${GAME.escortMax})</button></div>` : '';
  return `<div class="ph"><h3>${u.title || uname(u.civ ?? u.side, u.type)}${rk}</h3><em>${hero ? `ESCOLTA ${u.escort.length}/${GAME.escortMax}` : next}</em></div><img class="big" alt="" src="${THUMB[u.type] || ''}">
    <div class="info"><div class="hpb"><b style="width:${pct(k)};background:${hpCol(k)}"></b><span>${Math.ceil(u.hp)}/${u.maxHp}</span></div>
      <div class="stats"><span>ATQ <b>${Math.round(u.def.dmg * mul)}</b></span><span>ALC <b>${u.def.range}</b></span><span>VEL <b>${u.def.speed}</b></span>${hero ? `<span>BAJAS <b>${u.kills}</b></span>` : ''}</div>
      <div class="note${u.leader || hero ? ' g' : ''}">${note}</div></div>${esc}${asg}`;
}
export function refreshPanel() { panelHtml = null; renderPanel(); renderHeroes(); }   // null y no '': si no, un panel que pasa a vacío no se borraba
function assignSelected() {
  const h = heroOf(0); if (!h) return;
  let n = 0; for (const u of sel) if (assign(u, h)) n++;
  ping(h.pos, '#e8c870'); sfx(n ? 'cmd' : 'deny');
  track('escort_assign', { n }); updateCtx();
}
export function updateCtx() {
  refreshPanel();
  const cc = curCity(); for (let c = 0; c < NP; c++) for (const k of [BARR0 + c, ALT0 + c, TEMP0 + c]) if (spots[k]?.sel) spots[k].sel.visible = c === cc && spots[k].side === 0 && S.selBld === spots[k].kind;
}
// Iconos pixelados 7×7 para la interfaz
const UI_IC = {
  coin: ['0011100','0111110','1110111','1101011','1110111','0111110','0011100'], army: ['0011100','0111110','1111111','1101011','1100011','1100011','0000000'],
  castle: ['1010101','1111111','0111110','0111110','0110110','0110110','1111111'], house: ['0001000','0011100','0111110','1111111','0100010','0101010','0111110'],
  crown: ['1010101','1111111','1111111','0000000','0111110','0111110','0000000'], target: ['0011100','0100010','1001001','1011101','1001001','0100010','0011100'],
  pause: ['0000000','0110110','0110110','0110110','0110110','0110110','0000000'], menu: ['0000000','1111111','0000000','1111111','0000000','1111111','0000000'],
};
// ciudad elegida para producir (con varias ciudades, Q/W/E pasan de una a otra)
export const curCity = () => S.city != null && spots[S.city]?.side === 0 ? S.city : homeOf(0);
export function selectBuilding(kind, city) { sel.clear(); S.follow = null; S.selBld = kind; S.selSpot = null; if (city != null) S.city = city; S.city = curCity(); updateCtx(); syncTouch(); }
const BLD0 = () => ({ barracks: BARR0, altar: ALT0, temple: TEMP0 });   // se calcula al usarlo: con 3 a 5 jugadores los índices cambian (antes se quedaban los de 2 y Q/W/E llevaban a edificios de otro)
export function cycleBuilding(kind) {   // Q cuartel · W salón de héroes · E templo; pulsar otra vez pasa a la siguiente ciudad
  const cs = citiesOf(0); if (!cs.length) return;
  let c = curCity(); if (S.selBld === kind && cs.length > 1) c = cs[(cs.indexOf(c) + 1) % cs.length];
  selectBuilding(kind, c); sfx('select'); const s = spots[BLD0()[kind] + c]; focusOn(s.x, s.z);
}
export function selectSpot(s) { sel.clear(); S.follow = null; S.selBld = null; S.selSpot = s; updateCtx(); syncTouch(); }
export function setSelection(list, add) { S.amode = false; if (!add) sel.clear(); for (const u of list) sel.add(u); S.selBld = null; S.selSpot = null; if (list.length) sfx('select'); updateCtx(); syncTouch(); }
export function syncTools() { $('spd').firstChild.textContent = '×' + S.speed; $('spd').classList.toggle('on', S.speed > 1); $('pz').classList.toggle('on', S.paused); $('pause').hidden = !S.paused || S.menuOpen; }
// menú de pausa: congela la partida mientras está abierto y al cerrarlo la deja como estaba
export function openMenu() {
  if (state !== 'play' || S.menuOpen) return;
  S.menuOpen = true; S.pausedBefore = S.paused; S.paused = true; S.amode = false; $('mCode').textContent = mapCode(); { const rt = ruleTimer(); $('mRule').textContent = (GEO.DESC[scen] || '') + (rt ? ' · ' + rt : ''); }   // la regla del mapa (y su próximo cambio) en la pausa
  $('menu').hidden = false; syncTools(); sfx('ui'); $('mResume').focus();
}
export function closeMenu() {
  if (!S.menuOpen) return;
  S.menuOpen = false; S.paused = S.pausedBefore; $('menu').hidden = true; syncTools(); sfx('ui');
}
export function syncDiff() { document.querySelectorAll('.diff button[data-d]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.d === S.diff))); }

// ---------- Tooltips ----------
// Los títulos de los botones se muestran en una caja propia (rápida y con el estilo del juego); sobre el mapa, la caja describe el edificio bajo el ratón
let tipEl = null, tipFrom = null;
export function showTip(text, x, y) {
  if (!tipEl) return; if (!text) { tipEl.hidden = true; return; }
  if (tipEl.textContent !== text) tipEl.textContent = text; tipEl.hidden = false;
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight; tipEl.style.left = Math.max(6, Math.min(innerWidth - w - 6, x + 14)) + 'px'; tipEl.style.top = Math.max(6, y - h - 12 < 6 ? y + 22 : y - h - 12) + 'px';
}
export const uiTipOn = () => !!tipFrom;
function initTips() {
  tipEl = document.createElement('div'); tipEl.id = 'tipbox'; tipEl.hidden = true; document.body.appendChild(tipEl);
  document.addEventListener('pointerover', e => { const el = e.target.closest?.('[title],[data-tip]'); if (!el) { if (tipFrom) { tipFrom = null; showTip(''); } return; }
    if (el.title) { el.dataset.tip = el.title; el.removeAttribute('title'); } tipFrom = el; showTip(el.dataset.tip, e.clientX, e.clientY); });
  document.addEventListener('pointermove', e => { if (tipFrom) { if (!tipFrom.isConnected) { tipFrom = null; showTip(''); } else showTip(tipFrom.dataset.tip, e.clientX, e.clientY); } });
  document.addEventListener('pointerdown', () => { if (tipFrom) { tipFrom = null; showTip(''); } });
}
// preparación de la página (listeners y elementos del DOM); la llama main.js al arrancar
export function init() {
  initTips();
  $('heroes').addEventListener('pointerdown', e => { const gb = e.button === 0 && e.target.closest('[data-grp]'); if (gb) { selectGroup(+gb.dataset.grp); return; } const b = e.button === 0 && e.target.closest('[data-hero]'); if (!b) return; const u = units.find(o => o.id === +b.dataset.hero); if (u) { setSelection([u, ...u.escort], false); S.follow = u; S.focusGoal = null; } else heroButton(); });
  $('panel').addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const a = b.dataset.act;
    if (a === 'rec') enqueue(0, b.dataset.t, curCity());
    else if (a === 'cancel') cancelQueue(+b.dataset.i);
    else if (a === 'summon') summonHero(0, curCity());
    else if (a === 'ritual') startRitual(0, curCity());
    else if (a === 'summonGod') summonGod(0);
    else if (a === 'god') { const g = units.find(u => u.side === 0 && u.type === 'god'); if (g) { setSelection([g], false); S.follow = g; S.focusGoal = null; } }
    else if (a === 'hero') heroButton();
    else if (a === 'assign') assignSelected();
    else if (a === 'upgrade' && S.selSpot) upgradeTown(0, S.selSpot);
    else if (a === 'wall') upgradeWall(0, S.selSpot?.kind === 'base' ? spots.indexOf(S.selSpot) : homeOf(0));
    else if (a === 'gates') repairGates(0);
    else if (a === 'bridge' && S.selSpot?.kind === 'bridge') { buildBridge(0, S.selSpot); refreshPanel(); }
    else if (a === 'type') { const l = [...sel].filter(u => u.type === b.dataset.t); if (e.shiftKey) { l.forEach(u => sel.delete(u)); updateCtx(); } else setSelection(l, false); }
    else if (a === 'esc') { const h = heroOf(0); if (h) setSelection(h.escort.filter(u => u.type === b.dataset.t), false); }
    else if (a === 'shape') { const h = heroOf(0); if (h) { h.formShape = b.dataset.s; sfx('cmd'); } }
    else if (a === 'amove') { S.amode = true; sfx('select'); }
    else if (a === 'grp') saveGroup();
    else if (a === 'one') { const u = units.find(o => o.id === +b.dataset.id); if (u) { if (e.shiftKey) { sel.delete(u); updateCtx(); } else { setSelection([u], false); S.follow = u; S.focusGoal = null; } } }
    refreshPanel();
  });
  document.querySelectorAll('img.ic').forEach(el => {
    const c = document.createElement('canvas'); c.width = c.height = 7; const x = c.getContext('2d'); x.fillStyle = el.dataset.c;
    UI_IC[el.dataset.ic].forEach((row, j) => [...row].forEach((v, i) => { if (v === '1') x.fillRect(i, j, 1, 1); })); el.src = c.toDataURL();
  });
  $('fBase').addEventListener('click', () => { const h = spots[homeOf(0)]; focusOn(h.x, h.z); selectSpot(h); });
  $('fBarr').addEventListener('click', () => cycleBuilding('barracks'));
  $('fHero').addEventListener('click', () => cycleBuilding('altar'));
  $('spd').addEventListener('click', () => { S.speed = S.speed === 1 ? 2 : 1; syncTools(); });
  $('pz').addEventListener('click', () => { S.paused = !S.paused; syncTools(); });
  $('menuBtn').addEventListener('click', openMenu);
  $('mercBtn').addEventListener('click', () => { if (hireMercs(0)) { sfx('gold'); updateHud(); } else sfx('deny'); });
  $('mResume').addEventListener('click', closeMenu);
  $('siege').addEventListener('pointerdown', e => { const b = e.target.closest('[data-sg]'); if (b) { const s = spots[+b.dataset.sg]; focusOn(s.x, s.z); } });
  for (const [b, t] of [['mCopy', 'mCode'], ['eCopy', 'eCode']]) $(b).addEventListener('click', () => {   // copia el código del mapa
    const c = $(t).textContent; navigator.clipboard?.writeText(c).then(() => { $(b).textContent = 'COPIADO'; setTimeout(() => { $(b).textContent = 'COPIAR'; }, 1500); }, () => {}); sfx('ui'); });
  $('mRestart').addEventListener('click', () => { track('menu_restart'); S.pendingStart = true; newGame(seed, true); });   // misma semilla y mismas civilizaciones
  $('mSurrender').addEventListener('click', () => { track('menu_surrender'); endGame(false, true); });
  $('mQuit').addEventListener('click', () => { track('menu_quit'); newGame(1 + Math.floor(Math.random() * 99999)); });
  const sndLabel = () => { $('snd').textContent = '♪ ' + (S.soundOn ? 'SÍ' : 'NO'); const m = $('sndMenu'); if (m) m.textContent = '♪ SONIDO: ' + (S.soundOn ? 'SÍ' : 'NO'); };
  // volumen de la música y de los efectos (pausa): de 0 a 10, se oye al moverlo y se recuerda
  for (const [id, key, probe] of [['volMus', 'musVol', null], ['volSfx', 'sfxVol', 'select']]) {
    const el = $(id); if (!el) continue; el.value = Math.round(S[key] * 10); $(id + 'N').textContent = el.value;
    el.addEventListener('input', () => { S[key] = el.value / 10; $(id + 'N').textContent = el.value; setVolumes(); if (probe) sfx(probe); try { localStorage.setItem('imperium-vol', JSON.stringify([S.musVol, S.sfxVol])); } catch (e) {} });
  }
  sndLabel(); $('sndMenu')?.addEventListener('click', () => $('snd').click());   // el mismo interruptor en el menú principal
  $('snd').addEventListener('click', () => { S.soundOn = !S.soundOn; sndLabel(); try { localStorage.setItem('imperium-sound', S.soundOn ? '1' : '0'); } catch (e) {} if (S.soundOn && state === 'play') startMusic(); else if (S.soundOn && state === 'menu') startMenuMusic(); if (audio()) master.gain.setTargetAtTime(S.soundOn ? .9 : 0, ac.currentTime, .05); });
}
