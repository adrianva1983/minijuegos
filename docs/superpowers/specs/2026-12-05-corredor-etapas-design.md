# Corredor sin fin → Corredor con etapas (diseño)

Fecha: 2026-12-05 · Juego: `src/games/runner/` (🤖 Corredor sin fin)

## Por qué

El usuario quiere seguir mejorando los juegos. Su primer ejemplo es convertir el Corredor sin fin en una aventura de plataformas: misiones, enemigos, bloques que se rompen y recompensas que se recogen. El juego tiene que seguir siendo cómodo en el móvil con un solo dedo. Los gráficos nuevos se le piden a Gemini en Chrome, como en el resto de juegos.

## Objetivos

- Un modo **Etapas**: niveles hechos a mano con una meta, plataformas a varias alturas, enemigos, cajas que se rompen, cápsulas de premio y una misión por etapa. Cada etapa da de 1 a 3 estrellas.
- El control no cambia: el robot corre solo, y se toca o se pulsa espacio para saltar, con doble salto.
- Gráficos nuevos de Gemini para todo lo nuevo, en el mismo estilo de robot y ciudad neón.

## No objetivos (por ahora)

- Cambiar el modo infinito: se queda **exactamente como está** (misma lógica, misma puntuación, mismo ranking).
- Mover al robot a izquierda y derecha, o pantallas que se recorren hacia atrás.
- Un editor de niveles, guardar las etapas en la nube o un ranking por etapa.

## Anti-objetivos (sería un fracaso aunque funcione)

- **Que se parezca a Mario.** No puede haber bloques «?», setas, flores, tuberías, mástil con bandera, enemigos que caminan con aspecto de champiñón o tortuga, ni fontaneros. Lo equivalente aquí es propio: cajas de carga, cápsulas de energía, drones y robots, y un arco de meta neón.
- Que una etapa sea imposible de pasar: un foso más ancho de lo que se puede saltar, o una plataforma inalcanzable.
- Que las puntuaciones de las etapas se mezclen con el ranking del modo infinito.
- Que se rompa el récord que ya tienen los jugadores en el modo infinito.

## Restricciones

- JavaScript sin dependencias ni paso de compilación, Canvas 2D y `node --test`, como el resto del proyecto.
- Rendimiento en el móvil:
  - nada de `shadowBlur`;
  - nada de degradados creados en cada fotograma (se cachean por `ctx`);
  - los emojis se dibujan con un `fillStyle` opaco.
- `saveBest()` avisa al ranking (`notify` → subida a Firestore), así que **solo el modo infinito** lo llama.
- Los ficheros nuevos se añaden a `ASSETS` de `sw.js` y se sube `CACHE` (`tests/sw.test.js` lo comprueba).
- Todos los textos en castellano.

## Enfoques considerados

1. **Corredor con poderes.** Sigue siendo infinito y de un botón; añade aplastar enemigos, romper bloques, premios y 3 misiones por partida. Es lo más barato, pero no da sensación de aventura.
2. **Plataformas libres.** Movimiento a izquierda y derecha más salto, con niveles hechos a mano. Es lo más parecido a un juego de plataformas clásico, pero necesita botones en pantalla en el móvil, mucho más trabajo y un ranking distinto.
3. **Etapas con meta (elegido por el usuario).** Corre solo y se juega con un botón, pero por etapas con meta, plataformas, enemigos, bloques, premios y misiones con estrellas. Mantiene el control cómodo en el móvil y da sensación de aventura.

## Diseño

### Modos y menú

Al entrar en el juego sale un menú con dos opciones:

- **🗺️ Etapas**, la principal. Abre una cuadrícula de etapas: número, nombre, estrellas conseguidas (☆☆☆ a ★★★) y un candado si aún no está desbloqueada. La etapa 1 está abierta desde el principio y cada una se abre al terminar la anterior.
- **♾️ Infinito**, el juego de hoy, sin cambios y **abierto desde el principio** *(decisión mía: los jugadores tienen ahí su récord y su ranking; bloquearlo les quitaría el juego)*.

### Etapas (primera tanda: 6) *(decisión mía: cantidad y duración)*

- Cada etapa dura unos 45–70 s y tiene una **velocidad fija**, sin aceleración, para poder diseñar los saltos. La velocidad va subiendo de etapa en etapa: de 260 px/s en la 1 a unos 380 px/s en la 6.
- Cada etapa usa una de las paletas de día y noche que ya existen (`PHASES`), así que avanzar se nota también en el cielo.
- Nombres orientativos:
  1. Amanecer en la azotea
  2. Muelle de carga
  3. Avenida de drones
  4. Tejados al atardecer
  5. Fábrica de noche
  6. Torre de neón
- Las etapas son datos en `src/games/runner/stages.js`, siguiendo el patrón de `bricks/levels.js`. Cada etapa se monta encadenando **tramos** reutilizables con parámetros: fosos seguidos, escalera de plataformas, muro de cajas, patrulla de drones… Así no hay que colocar a mano cada objeto de 20.000 px. El formato concreto lo decide quien lo construya.

### Elementos del mundo

Todas las posiciones están en coordenadas del mundo. La cámara avanza con la etapa y el robot va fijo en x = 80 de la pantalla, como ahora.

| Elemento | Qué hace |
|---|---|
| **Suelo con fosos** | El suelo son tramos con huecos. Si caes por un foso, pierdes 1 ❤️ y reapareces al otro lado, con 1,5 s de invulnerabilidad. |
| **Plataformas** | De un solo sentido: se atraviesan desde abajo y se aterriza encima. |
| **Cajas de carga** | Rompibles. Un cabezazo desde abajo (subiendo) las rompe: +10 pts y cascotes. Encima se puede aterrizar. Chocar de lado hace daño. |
| **Cápsulas de premio** | Un cabezazo suelta su premio y la cápsula queda apagada. Por arriba y de lado se comportan como una caja. |
| **Drones** | Vuelan meciéndose un poco. Si les caes encima, los aplastas: +25 pts y rebote (vuelves a tener el doble salto). Tocarlos de otra forma hace daño. |
| **Rodillos** | Robots que ruedan por el suelo hacia ti. Se aplastan igual que los drones. |
| **Pinchos eléctricos** | No se pueden aplastar; siempre hacen daño. |
| **Monedas** | En filas y arcos que marcan los saltos buenos. Cada una vale 10 pts. |
| **Arco de meta** | Al cruzarlo se acaba la etapa con éxito. |

**Premios** de las cápsulas:

- 🔋 **Celda de energía:** +1 ❤️, hasta 3. Con la vida llena da 50 pts.
- 🛡️ **Escudo:** para un golpe. No caduca.
- 🧲 **Imán:** atrae las monedas cercanas durante 8 s.
- 🪙 **Lluvia de monedas:** 5 monedas.

### Vida y daño *(decisión mía)*

- Empiezas cada etapa con **3 ❤️**.
- Un golpe quita 1 ❤️ (o el escudo, si lo llevas) y da 1,5 s de invulnerabilidad: el robot parpadea y atraviesa lo que tocó.
- Con 0 ❤️ la etapa termina con «¡Sin energía!», y se ofrece reintentarla o volver a las etapas.

Elegí esto en lugar de morir al primer toque porque, con enemigos y fosos, morir de un golpe sería frustrante.

### Colisiones: según el lado por el que llegas

Cada fotograma se guarda la posición anterior del robot. Para cada objeto sólido o enemigo con el que se solapa:

- **Pisotón o aterrizaje:** el robot baja (`vy > 0`) y sus pies estaban por encima del borde superior en el fotograma anterior.
  - Contra un enemigo aplastable: lo aplasta y rebota.
  - Contra una plataforma, caja o cápsula: aterriza encima.
- **Cabezazo:** el robot sube (`vy < 0`) y su cabeza estaba por debajo del borde inferior en el fotograma anterior.
  - Contra una caja: la rompe.
  - Contra una cápsula: suelta el premio.
  - En los dos casos, el robot sale rebotado hacia abajo.
- **Cualquier otro solape:** daño, salvo contra las plataformas, que solo cuentan por arriba.

Hay un test de cada caso antes de escribir el dibujo.

### Misiones y estrellas

Se sigue el patrón de `starsFor` de Desliza:

- ★ por llegar a la meta;
- ★ por recoger al menos el **80 %** de las monedas de la etapa *(decisión mía)*;
- ★ por cumplir la **misión** de la etapa.

La misión sale en el HUD con su progreso. Tipos:

- «Aplasta N enemigos»;
- «Rompe N cajas»;
- «Abre todas las cápsulas»;
- «Llega sin recibir golpes».

### Puntuación y guardado

- **Puntos de etapa** = monedas × 10 + enemigos × 25 + cajas × 10 + ❤️ que te quedan × 50.
- Se guardan solo en el dispositivo, en `localStorage` con la clave `mj:runner:stages`: por etapa, las mejores estrellas y la mejor puntuación. **No pasan por `saveBest`** ni van al ranking.
- El modo infinito sigue llamando a `saveBest('runner', distancia + monedas × 10)` como ahora.

### Pantallas

- **HUD en una etapa:** `Etapa 3 · ❤️❤️🤍 · 🪙 12/30 · 🎯 Aplasta 2/5`, más una barra fina de progreso hasta la meta.
- **Al terminar:** una tarjeta (`showOverlay`) con ★★☆, los puntos y el desglose. Botones: «Siguiente etapa», «Repetir» y «Etapas».
- **Al perder:** «¡Sin energía!», con los botones «Reintentar» y «Etapas».
- **Al empezar una etapa:** su nombre y su misión antes del primer toque, como el «toca para empezar» de ahora.

### Código

| Fichero | Contenido |
|---|---|
| `src/games/runner/stage-logic.js` (nuevo) | Lógica pura, sin dibujo: `createStage(def)` y `stepStage(s, dt, jumpPressed)`. Colisiones por lado, daño, premios, misiones, estrellas y puntos. Emite eventos (`stomp`, `break`, `reward`, `hurt`, `fall`, `goal`, `coin`…) para el sonido y las partículas. |
| `src/games/runner/stages.js` (nuevo) | Las 6 etapas y los tramos que las forman. |
| `src/games/runner/logic.js` | Sin cambios: es el modo infinito. |
| `src/games/runner/game.js` | Menú de modos, cuadrícula de etapas, bucle de la etapa, HUD, tarjetas y dibujo de los elementos nuevos. Reutiliza el robot, el cielo, la ciudad y las partículas de hoy. |
| `tests/runner-stages.test.js` (nuevo) | Tests de la lógica de etapas y de que se puedan pasar. |
| `registry.js`, `README.md` y `sw.js` | Título y descripción, la fila de la tabla, `ASSETS` y `CACHE`. |

Para depurar: `?debug&stage=N` abre directamente la etapa N y `window.__stageRun` da acceso al estado. Un piloto automático es opcional.

### Que todas las etapas se puedan pasar (test)

Con `GRAVITY = 1800` y `JUMP_V = -620`:

| Salto | Altura máxima | Tiempo en el aire |
|---|---|---|
| Simple | ≈ 107 px | ≈ 0,69 s |
| Doble (el segundo en lo más alto) | ≈ 214 px | hasta ≈ 1,18 s |

El test recorre cada etapa y comprueba:

- cada foso es más estrecho que lo que se recorre con doble salto a la velocidad de esa etapa, con un margen del 25 %;
- cada plataforma, caja o cápsula a la que hay que subir está a una altura alcanzable desde donde se salta;
- la meta está al final y no hay objetos sólidos superpuestos.

### Gráficos (Gemini en Chrome)

Se piden **cuando la lógica y los tests ya funcionen** con dibujos provisionales. A Gemini se le pasan las funciones de dibujo con su firma, el estilo actual (robot, ciudad neón y la paleta del juego) y la lista de anti-objetivos de originalidad. Hay que pedirle:

- cajas de carga y cápsulas, encendidas y apagadas;
- plataformas;
- drones y rodillos, con su animación de aplastado;
- pinchos eléctricos;
- el arco de meta;
- los iconos de los premios;
- los corazones del HUD;
- la cuadrícula de etapas.

Gemini solo hace el dibujo, nunca la lógica. Su código se revisa con las reglas de rendimiento de arriba.

## Lo que queda a criterio de quien lo construya

- El formato exacto de los tramos y de los datos de las etapas, y el diseño concreto de cada una dentro de lo anterior.
- Los valores finos: el mecido de los drones, la velocidad de los rodillos, el rebote del cabezazo y el radio del imán.
- Los sonidos, que salen de los efectos que ya existen en `sfx`.
