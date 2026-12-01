// Estado de sesión compartido (selección, cámara, pausa, preferencias) y utilidades de página.

// ---------- Estado de sesión ----------
// Lo que cambian a la vez varias partes del juego (interfaz, cámara, partida, menú) vive aquí y no en variables sueltas
export const S = {
  selBld: null, selSpot: null, rally: {}, rallyFlag: {}, follow: null, city: null, groups: {},   // selección de edificio o pueblo, punto de reunión y unidad seguida por la cámara
  amode: false,   // ataque-mover pendiente (tecla A o botón ATACAR) · city: ciudad elegida para producir
  camDist: 64, camGoal: 64, focusGoal: null, zoomAnchor: null,   // zoomAnchor: punto del suelo que debe quedarse bajo el ratón mientras se hace zoom
  VW: innerWidth, VH: innerHeight,
  paused: false, speed: 1, diff: 'easy', wantScen: 'random', soundOn: false, musVol: 1, sfxVol: 1,
  bfsBudget: 0,   // campos de búsqueda individuales que se pueden calcular por paso de simulación (evita picos)
  menuDirty: false, pendingStart: false, codeSeed: null,   // codeSeed: semilla de un código de mapa escrito en el menú
  menuOpen: false, pausedBefore: false,
  aiPlayer: null, aiRival: null,   // solo pruebas: { diff, brain } para que la IA juegue tu bando; cerebro forzado para el rival   // menú de pausa abierto y si la partida ya estaba en pausa al abrirlo
};
// preferencias guardadas en el navegador
try { S.wantScen = localStorage.getItem('imperium-geo') || 'random'; } catch (e) {}
S.mapSize = 'n'; try { S.mapSize = localStorage.getItem('imperium-size') || 'n'; } catch (e) {}
S.players = 2; try { S.players = +localStorage.getItem('imperium-players') || 2; } catch (e) {}
try { S.diff = localStorage.getItem('imperium-diff') || 'easy'; } catch (e) {}
S.soundOn = true; try { S.soundOn = localStorage.getItem('imperium-sound') !== '0'; } catch (e) {}   // por defecto, con sonido (la música del menú suena desde el principio); se apaga con ♪
try { const v = JSON.parse(localStorage.getItem('imperium-vol') || 'null'); if (v) { S.musVol = +v[0]; S.sfxVol = +v[1]; } } catch (e) {}   // volumen de la música y de los efectos (0..1), de la pausa
export const $ = id => document.getElementById(id);
export function track(ev, props) { try { window.posthog?.capture?.(ev, props); } catch (e) {} }
