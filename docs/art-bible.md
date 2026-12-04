# Art bible de Imperium

Reglas visuales del juego. El revamp sube la fidelidad **dentro** del estilo; no lo cambia.

## Pilares que se protegen

1. **Diorama voxel de baja resolución**: escena 3D renderizada a ~360 líneas (`CFG.lines`) y escalada con píxel entero y filtro nearest. Sin antialiasing.
2. **Cel shading de 3 bandas** (`grad` en `render.js`: 120 / 195 / 255) y contorno de casco invertido en tinta `#0f0f1b`.
3. **Geometría 100 % procedural con cajas** fundidas por color de vértice (`bake`, `mergeBoxes`). Nada de texturas ni modelos.
4. **UI neo-brutalist**: fuentes pixel (Silkscreen), tinta, papel y amarillo, sombras duras `0 4px 0 var(--ink)`.

## Paleta y roles

| Rol | Colores |
| --- | --- |
| Tinta (contorno, sombras de UI) | `#0f0f1b` |
| Terreno (apagado, para que destaquen las tropas) | `TP` en `config.js` |
| Bandos (saturados) | `TEAM` en `config.js`: azul, rojo, verde, ámbar, morado, neutral |
| Recompensa / oro | `#e8c870` (amarillo) |
| Peligro | `#d83a4a` |
| Sombra de la gradación | azul frío `#2a3870` por defecto; propia en barrancos, desierto, cañón, caldera, bosque, delta y valle helado (`SHADE` en `render.js`) |

## Value structure

- Terreno en valores medios y desaturados; tropas y estandartes más saturados y con contorno.
- Las sombras se enfrían (hue shift hacia el color de sombra de la geografía) en vez de solo oscurecerse; las luces se calientan un poco.
- La curva en S es suave (20 %) para no aplastar el contorno ni la niebla de guerra.

## Motion design system (UI)

| Token | Valor | Uso |
| --- | --- | --- |
| `--t-micro` | 90 ms | hover y pulsación de botón |
| `--t-pop` | 150 ms | apariciones pequeñas |
| `--t-panel` | 260 ms | tarjetas y paneles |
| `--t-reward` | 600 ms | recompensas (bote del oro) |
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` | salidas rápidas |
| `--ease-pop` | `cubic-bezier(.3,1.35,.5,1)` | rebote de como mucho un 10 % |

`steps()` se mantiene donde refuerza el pixel-art (alarmas, parpadeos).

## Vida y VFX

- **Tropas**: aparecen con un bote (squash & stretch), se aplastan al pisar, respiran quietas con desfase propio y se encogen al recibir un golpe.
- **Impactos** en capas: destello blanco de 0,1 s y después trozos que giran al caer; el humo gira despacio al subir.
- **Oro**: cuenta hasta su valor (number tweening), bota al ganar de golpe y parpadea en rojo al gastar.

## Toggles para comparar (A/B)

En la consola del navegador: `__game.art` → `{ grade, life, vfx, ui }`. Poner uno a `false` apaga esa capa al momento.

## Reglas

- Ningún efecto global para un problema local.
- No subir la resolución interna ni quitar el escalado entero.
- Si un cambio empeora la lectura de las tropas en combate, se descarta aunque sea bonito.
