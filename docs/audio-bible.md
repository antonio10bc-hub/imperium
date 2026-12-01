# Biblia de audio de Imperium

Todo el sonido se sintetiza al vuelo con WebAudio (`src/audio.js`): cero archivos. Este documento es el audit: qué suena, por qué y cómo comprobarlo.

## Reglas

1. **Nada de chiptune.** Cada sonido imita algo real: bronce (cuernos, campanas, filos), madera (tablones, ruedas, marimba), cuerda (lira, arco, laúd), piel (tambores), piedra, agua, caballos, pájaros. Ningún pitido de onda desnuda: todo pasa por envolvente, filtro y la sala común.
2. **Imperial y propio de cada civilización.** Cada una tiene escala, progresión, dos instrumentos melódicos, percusión y un cuerno con su llamada de 4 notas (cornu romano, salpinx griego, carnyx galo, lur vikingo, horagai japonés…). Los momentos grandes (conquistas, héroes, victoria) suenan con *tu* cuerno.
3. **Cada elemento suena a lo que es.** Quién golpea, quién cae y qué se mueve cambia el sonido: no hay un «golpe» para todos.
4. **Lo tuyo delante, lo del rival detrás.** El bus lejano (rival y neutrales) va más bajo, más apagado y con más sala.
5. **La densidad manda.** Cuantos más golpes por segundo, más bajo suena cada uno y a partir de cierto punto se descartan; cada efecto tiene su hueco mínimo (`GAP`). Los momentos grandes bajan la música (`BIG`, ducking).
6. **Casa con la música.** Selección, órdenes y avisos tocan una nota del acorde que suena.

## Mezcla

`sfx` → compresor → maestro · `rival/neutral` → paso bajo → `sfx` · `música` → paso bajo 2,8 kHz → ducking → compresor · sala (convolución oscura de 1,9 s) compartida. Volumen de **música** y **sonido** de 0 a 10 en la pausa (se recuerda en `imperium-vol`); ♪ lo apaga todo.

Niveles de referencia (`npm run audio`): interfaz −28/−33 dB de pico, combate −16/−32 (los frecuentes más bajos), eventos grandes −10/−17, ambiente −24/−44, música −20/−27 de pico y ~−38 de media.

## Inventario (antes → ahora)

| Elemento | Antes | Ahora |
|---|---|---|
| Golpe cuerpo a cuerpo | un solo «hit» para todos | espada (filo/escudo), jinete (peso + filo), héroe (espadón grave), coloso (puño de piedra), dios (golpe con brillo de bronce), ariete (tronco con cabeza de hierro) |
| Golpe a distancia | el mismo «hit» | flecha que se clava en un escudo; bala que rebota (Desubicados); la piedra suena al caer |
| Disparo | un silbido para todo | arco (cuerda + flecha), ráfaga de 3 balas (Desubicados), catapulta (cruje, golpe del brazo, piedra que vuela) |
| Torres, atalayas, murallas, puente fortificado | silencio | andanada de arqueros (lejana) |
| Piedra de catapulta | silencio | piedra que se estrella y polvo |
| Muerte | una caída para todos | infantería (caída y equipo), caballería (relincho y caída), héroe (caída y su cuerno grave), coloso (se desmorona), dios (coro que cae), carro (madera y monedas), asedio (madera que revienta) |
| Tropa lista | un cuerno para todas | espada (acero que sale de la vaina y pasos), arco (cuerda tensada), jinete (relincho y cascos), ariete/catapulta (madera que cruje), héroe (cuerno) |
| Orden de mover/atacar | un toque | toque + pasos (infantería), cascos (caballería), ruedas (asedio), golpe pesado (héroe, dios) |
| Asalto a la fortaleza | un toque | dos notas de cuerno y tambor |
| Punto de reunión | un toque | estandarte que se clava y ondea |
| Puerta golpeada | «hit» (solo cuerpo a cuerpo) | tablones que aguantan; más grave con ariete o catapulta |
| Puerta derribada | silencio | madera y piedra que caen, y tu cuerno si es tuya |
| Castillo golpeado | silencio | sillares que crujen (más con catapulta) |
| Puente golpeado | silencio | tablones que aguantan |
| Mejora de muralla | la de los pueblos | sillares y campana |
| Talar el bosque | silencio mientras, «capture» al final | hachazos mientras se tala; el árbol cruje y cae |
| Tesoro | «capture» | cofre que se abre, monedas y nota |
| Bandidos | silencio | cuerno ronco y tambores de guerra (no son de ninguna civilización) |
| Mercenarios | silencio / monedas | monedas y cuerno al ofrecerse; pasos y tambores al llegar |
| Caravana | silencio | cascabeles, ruedas y cascos |
| Carro saqueado | silencio | madera y lluvia de monedas |
| Ritual del rival | silencio | su coro, lejano |
| Empieza la partida | silencio | la llamada de 4 notas de tu civilización |
| Hielo que se rompe | «lost» (cuerno de derrota) | hielo que estalla y chapoteo |
| Roca del volcán | el mismo retumbar del aviso | impacto, retumbar y chisporroteo |
| Tsunami | retumbar | ola que crece y rompe |
| Mareas y crecidas | solo el aviso | el agua sube o baja |
| Sed | silencio | aire seco y una nota que baja |
| Peligro del escenario | sirena de onda cuadrada (sonaba a 8 bits) | campana de alarma de bronce y cuerno |
| Interfaz (tocar, no se puede, cancelar) | pitido senoidal y triángulos | marimba de madera y madera sorda |
| Ascenso | una campanilla | dos campanillas que suben |
| Ambiente | viento, olas, lluvia y arena en 7 geografías | + hojas (bosque), río (afluentes, delta), viento suave (meseta, barrancos, cañón, ruinas): las 14 tienen fondo |
| Vida del paisaje | silencio | pájaros, mirlos, gaviotas, águilas, cuervos y ranas según la geografía; truenos con lluvia fuerte |
| Música en batalla | ostinato de bajo y cuerno | + cuerdas graves que empujan a negras |

Lo que ya estaba bien y se queda: la música de cada civilización (A A' B A + respiro, acordes, bajo, percusión y melodía con dos instrumentos), la música del menú, conquista/pérdida de pueblos y ciudades, héroe, ritual, consagración, dios, victoria y derrota, alarma, avisos, oro, construir, derribar y mejorar pueblos.

## Comprobarlo

- `npm run audio` renderiza en `audio-out/` (sin jugar, con un contexto sin conexión) todos los efectos (`sfx.wav` y su índice `sfx.txt`), los animales (`paisaje.wav`), cada fondo de ambiente, la música del menú y la de cada civilización en calma y en batalla; imprime pico y volumen medio de cada uno. `-- --civ=roma,japon --sec=30` para acotar.
- `npm run audio -- --check` (sin WAV) falla si algún caso del `switch` de `sfx()` no está en `SFX_LIST`, si algo no suena (< −60 dB) o si algo satura (≥ 0 dB).
- En la consola: `__game.audioLab` (`civ('japon')`, `sfx('die', 0, 'horse')`, `critter('eagle')`).

## Añadir un sonido

1. Un `case` en `sfx()` (o una variante en `hitBy`, `dieAs`, `readyAs`, `cmdAs`) hecho con las piezas de foley (`thud`, `woodCrash`, `stoneCrash`, `neigh`, `hooves`, `steps`, `creak`, `draw`, `twang`, `bell`, `coins`, `splash`, `horn`, `choir`…).
2. Añadirlo a `SFX_LIST` y, si se repite mucho, a `GAP`; si es un momento grande, a `BIG`.
3. Llamarlo donde ocurre, solo si se ve (`u.vis`, `seenAt`, `exploredAt`) y con el bando (`side > 0` va al bus lejano).
4. `npm run build && npm run audio -- --check`, y escucharlo en `audio-out/sfx.wav`.
