# Corredor con etapas: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** añadir al Corredor un modo Etapas: 6 etapas con meta, plataformas, cajas, cápsulas de premio, enemigos que se aplastan, misiones y estrellas. El modo infinito se queda como está.

**Arquitectura:**
- **Lógica pura y testeada:** `stage-logic.js` con la física y las colisiones por lado, `stages.js` con las etapas hechas a partir de tramos, y `progress.js` con el guardado local.
- **Dibujo común:** el cielo, la ciudad, el robot y el suelo pasan a `scene.js`, que usan los dos modos.
- **Elementos nuevos:** se dibujan en `stage-draw.js`, que primero lleva dibujos provisionales y después los de Gemini.
- **`game.js`:** solo el menú y los dos bucles.

**Tecnología:** JavaScript con módulos ES, Canvas 2D, `node --test` y ninguna dependencia.

**Diseño:** [docs/superpowers/specs/2026-12-05-corredor-etapas-design.md](../specs/2026-12-05-corredor-etapas-design.md)

## Restricciones globales

- Ninguna dependencia ni paso de compilación. Todos los textos en castellano.
- `logic.js` (modo infinito) no cambia de comportamiento. Solo exporta `GRAVITY` y `JUMP_V`.
- Las puntuaciones de las etapas **nunca** pasan por `saveBest`. Su progreso va en `localStorage` con la clave `mj:runner:stages`.
- Nada de `shadowBlur` ni de degradados creados en cada fotograma. Los emojis se dibujan con un `fillStyle` opaco.
- Originalidad: nada de bloques «?», setas, tuberías, mástil con bandera ni enemigos con aspecto de champiñón o tortuga.
- Cada fichero nuevo de `src/` se añade a `ASSETS` en `sw.js`, y se sube `CACHE`.

## Puntos de revisión

1. **Tocar dos cosas en el mismo fotograma**, por ejemplo aplastar un dron que está encima de una caja. Se procesa primero el suelo y los sólidos, después los enemigos. Nunca se pierden dos corazones en el mismo fotograma, gracias a la invulnerabilidad.
2. **Caer por un foso con escudo o siendo invulnerable.** Siempre quita 1 ❤️ y reaparece. Si te quedabas en 0, la etapa se pierde y no se reaparece.
3. **Una pestaña en segundo plano manda un `dt` enorme.** `stepStage` lo limita a 1/30 s, para no atravesar plataformas.
4. **Un `localStorage` roto o lleno.** `loadProgress` devuelve un progreso vacío y `recordStage` no lanza ningún error.
5. **Terminar la última etapa.** La tarjeta no ofrece «Siguiente etapa» y sí «Etapas».

---

### Tarea 1: Lógica de etapas

**Ficheros:**
- Crear: `src/games/runner/stage-logic.js` y `tests/runner-stages.test.js`.
- Modificar: `src/games/runner/logic.js`, para exportar `GRAVITY` y `JUMP_V`.

**Interfaz que ofrece:**
- Constantes: `HEARTS = 3`, `INVULN = 1.5`, `MAGNET_TIME = 8`, `PLAYER_X = 80` y `SIZES = { crate: 32, capsule: 32, plat: 14, spikes: 14, drone: [34, 22], roller: [30, 26] }`.
- `createStage(layout)`:
  - Recibe `layout = { name, speed, palette, mission: { type: 'stomp'|'crates'|'capsules'|'nohit', n }, length, items }`.
  - Cada objeto de `items` es uno de estos:
    - `{ t: 'pit', x, w }`
    - `{ t: 'plat', x, y, w }`
    - `{ t: 'crate', x, y }`
    - `{ t: 'capsule', x, y, reward: 'energy'|'shield'|'magnet'|'coins' }`
    - `{ t: 'drone', x, y }`
    - `{ t: 'roller', x }`
    - `{ t: 'spikes', x, w }`
    - `{ t: 'coin', x, y }`
  - Devuelve el estado `s`:
    - `player { x, y, vy, w: 28, h: 36, jumps }`, donde `x` es la posición en el mundo;
    - `camX`, `ground` (segmentos `[x0, x1]`), `solids`, `enemies`, `coins`;
    - `hearts`, `shield`, `magnet`, `invuln`;
    - `stats { coins, coinsTotal, stomps, crates, capsules, capsulesTotal, hits, bonus }`;
    - `time`, `status: 'run'|'won'|'lost'` y `events`.
- `stepStage(s, dt, jumpPressed)`. Eventos que emite: `jump`, `doubleJump`, `land`, `coin`, `stomp`, `break`, `reward` (con `reward`), `hurt`, `shieldBreak`, `fall`, `goal` y `lost`.
- `missionProgress(s)` devuelve `{ value, target, done }`.
- `stageStars(s)` devuelve un número de 0 a 3.
- `stagePoints(s)` devuelve monedas × 10 + aplastados × 25 + cajas × 10 + ❤️ × 50 + `bonus`.

**Reglas que hay que respetar:**
- El jugador avanza `speed * dt` y la cámara cumple `camX = player.x - PLAYER_X`.
- `dt` se limita con `dt = Math.min(dt, 1 / 30)`.
- Antes de mover se guarda la posición anterior, y las colisiones se deciden por el lado, como dice el diseño.
- El rebote al aplastar pone `vy = JUMP_V * 0.6` y `jumps = 1`.
- El cabezazo pone `vy = 120` y deja al robot justo debajo del bloque.
- Si los pies bajan más de 4 px del suelo encima de un foso, o si `y > H + 40`, hay caída:
  - se quita 1 ❤️ (`hits++`);
  - si quedan corazones, se reaparece en `x0 + 10` del siguiente segmento de suelo, sobre el suelo y con `invuln = INVULN`;
  - si no quedan, `status = 'lost'`.
- Los rodillos solo ruedan (`vx = -90`) cuando están a menos de `W` por delante.
- Los drones se mecen con `y = baseY + sin(time * 2 + fase) * 8`.
- Con el imán activo, las monedas a menos de 170 px van hacia el robot a 600 px/s.
- La etapa se gana cuando `player.x >= length`.
- Las estrellas son:
  - 1 por ganar;
  - +1 si `coins >= ceil(0.8 * coinsTotal)`;
  - +1 si la misión está hecha;
  - 0 si no se gana.
- La misión `nohit` está hecha cuando `hits === 0`, y `capsules` cuando se abren todas las cápsulas.

- [ ] **Paso 1: escribir los tests que fallan**

Van en `tests/runner-stages.test.js`. Cada uno monta un `layout` mínimo a mano.
- `aterriza sobre una plataforma y la atraviesa desde abajo`: cae sobre `plat` y queda con `y + h === plat.y` y `jumps === 0`. Si salta desde debajo, la atraviesa sin quedarse pegado.
- `el cabezazo rompe una caja y suma`: hay una caja en `y = 172` sobre el robot. Al saltar, `stats.crates === 1`, la caja deja de estar viva, `vy > 0` y aparece el evento `break`.
- `la cápsula da su premio una sola vez`:
  - con `energy` y 2 ❤️, pasa a 3 ❤️;
  - con 3 ❤️, `bonus === 50`;
  - `shield` pone `shield === true`;
  - `magnet` pone `magnet === 8`;
  - `coins` suma 5 monedas;
  - un segundo cabezazo no da nada.
- `chocar de lado hace daño y da invulnerabilidad`: con una caja en el suelo delante, el robot pierde 1 ❤️ y queda con `invuln > 0`. En el fotograma siguiente, aunque siga solapado, no pierde otro.
- `el escudo para un golpe`: aparece `shieldBreak`, los corazones no cambian y el escudo queda en `false`.
- `aplastar drones y rodillos rebota y devuelve el doble salto`: cayendo sobre ellos, `stomps === 1`, `vy < 0` y `jumps === 1`.
- `los pinchos siempre hacen daño, también desde arriba`.
- `caer a un foso quita un corazón y reaparece al otro lado`: queda `x >= pit.x + pit.w` y `y + h === GROUND`. Con 1 ❤️, termina con `status === 'lost'`.
- `cruzar la meta gana la etapa`, con 3 estrellas si se recogen todas las monedas y se cumple la misión.
- `las estrellas y los puntos siguen la fórmula`: con `stats` puestos a mano, `stagePoints` y `stageStars` dan los valores del diseño.
- `un dt enorme no atraviesa una plataforma`.
- [ ] **Paso 2:** `npm test` falla porque no existe `stage-logic.js`.
- [ ] **Paso 3:** implementar `stage-logic.js` y exportar `GRAVITY` y `JUMP_V` en `logic.js`.
- [ ] **Paso 4:** `npm test` pasa entero, incluidos los tests de siempre de `runner.test.js`.
- [ ] **Paso 5:** commit «Corredor: lógica de etapas (plataformas, cajas, cápsulas, enemigos)».

### Tarea 2: Las 6 etapas y que se puedan pasar

**Ficheros:**
- Crear: `src/games/runner/stages.js`.
- Modificar: `tests/runner-stages.test.js`.

**Interfaz que ofrece:** `STAGES`, una lista de 6 `layout` con este formato: `{ name, speed, palette, mission, length, items }`, más `coinsTarget` calculado.

- Las etapas se montan encadenando tramos que devuelven `{ w, items }`:
  - `llano`;
  - `foso`;
  - `cajasAereas` (cajas en `y = 172`);
  - `capsula`;
  - `muro` (cajas en el suelo, 1 o 2 de alto);
  - `escalera` (plataformas a 240, 200 y 160);
  - `drones` (en `GROUND - 74`);
  - `rodillos`;
  - `pinchos`.
- Entre tramos queda un llano de `speed * 0.9`. Hay monedas en arco sobre los saltos.
- Datos de cada etapa:

| Etapa | Nombre | Velocidad (px/s) | Paleta | Misión |
|---|---|---|---|---|
| 1 | Amanecer en la azotea | 260 | 3 | `crates` 4 |
| 2 | Muelle de carga | 285 | 0 | `stomp` 4 |
| 3 | Avenida de drones | 305 | 0 | `stomp` 6 |
| 4 | Tejados al atardecer | 330 | 1 | `capsules` |
| 5 | Fábrica de noche | 355 | 2 | `nohit` |
| 6 | Torre de neón | 380 | 2 | `crates` 8 |

- La longitud de cada etapa es la que da su lista de tramos: entre 45 y 70 s a su velocidad.

- [ ] **Paso 1: tests que fallan**
- `hay 6 etapas entre 45 y 70 s`: `length / speed` está entre 45 y 70.
- `ningún foso es más ancho que un doble salto con margen`: `pit.w <= speed * 0.9`.
- `las plataformas se alcanzan`: cumplen `plat.y >= GROUND - 190`, o hay otra plataforma que termina como mucho 300 px antes con `y` no más de 100 px más baja.
- `ningún sólido se solapa con otro ni con un foso`.
- `la misión se puede cumplir`: hay al menos `n` cajas aéreas o enemigos aplastables, según la misión.
- `hay al menos 20 monedas por etapa`.
- [ ] **Paso 2:** `npm test` falla.
- [ ] **Paso 3:** implementar `stages.js`.
- [ ] **Paso 4:** `npm test` pasa.
- [ ] **Paso 5:** commit «Corredor: 6 etapas comprobadas».

### Tarea 3: Progreso guardado

**Ficheros:**
- Crear: `src/games/runner/progress.js`.
- Modificar: `tests/runner-stages.test.js`.

**Interfaz que ofrece:**
- `loadProgress(store)` devuelve `{ [i]: { stars, best } }`.
- `recordStage(i, stars, points, store)` devuelve `{ newBest, progress }`. Solo sube las estrellas y la puntuación si mejoran.
- `isUnlocked(i, progress)`: es cierto si `i === 0` o si `progress[i - 1]?.stars > 0`.
- La clave es `mj:runner:stages`.

- [ ] **Paso 1: tests**
- `guarda y solo mejora`.
- `la etapa 2 se abre al terminar la 1`.
- `un store que lanza errores no rompe nada` (con `getItem` y `setItem` que lanzan).
- `no llama a saveBest`: tras `recordStage` no hay nada en `mj:best:runner`.
- [ ] **Paso 2:** falla.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** pasa.
- [ ] **Paso 5:** commit.

### Tarea 4: Escena compartida

**Ficheros:**
- Crear: `src/games/runner/scene.js`.
- Modificar: `src/games/runner/game.js`.

**Interfaz que ofrece:**
- `scene.js` exporta lo que ya existe en `game.js`: `PHASES`, `palette`, `drawRobot`, `drawBlock`, `drawDrone` y `drawCoin`.
- Añade `drawScene(ctx, view, { colors, night, scroll, t, shake, holes })`:
  - dibuja el cielo, las estrellas, el sol y la luna, las nubes, la ciudad, las colinas y el suelo;
  - deja huecos en el suelo para cada `[x0, x1]` de `holes`, en coordenadas de pantalla del mundo;
  - deja el `ctx` transformado al mundo y devuelve `{ f, left, right, top, bottom }`.
  - Quien la llama hace el `ctx.restore()`.
- `game.js` usa `drawScene` en el modo infinito con `holes = []`.

- [ ] **Paso 1:** mover el código sin cambiar el dibujo. `npm test` pasa, incluido el test de sintaxis.
- [ ] **Paso 2:** comprobar en el navegador que el modo infinito se ve igual que antes y que no hay errores en la consola.
- [ ] **Paso 3:** commit.

### Tarea 5: Modo Etapas jugable

**Ficheros:**
- Crear: `src/games/runner/stage-draw.js`, con dibujos provisionales sencillos.
- Modificar:
  - `src/games/runner/game.js`;
  - `styles.css`, para el menú y la cuadrícula;
  - `src/games/registry.js`, si el título vive ahí;
  - `README.md` y `sw.js`.

**Interfaz que usa:** todo lo de las tareas 1 a 4.

**Interfaz que ofrece:** en `stage-draw.js`, `drawStageItems(ctx, s, t, left, right)`, que dibuja los sólidos, los enemigos, las monedas y la meta visibles, con la traslación `-s.camX` ya aplicada. También `drawHearts`, si hace falta.

Qué hay que construir:
- **Menú al entrar** (DOM, como los menús de Derrape Total): «🗺️ Etapas», «♾️ Infinito» y «Volver al menú».
- **Cuadrícula de etapas:** 6 tarjetas con número, nombre, ☆/★ y 🔒.
- **Antes del primer toque:** el nombre de la etapa y su misión.
- **HUD:** `Etapa N · ❤️❤️🤍 · 🪙 x/y · 🎯 texto de la misión`, más la barra de progreso.
- **Tarjetas de fin de etapa:** las dos del diseño, con «Siguiente etapa», «Repetir» y «Etapas». En la última etapa no sale «Siguiente».
- **Sonidos y partículas** para cada evento, con los `sfx` que ya existen.
- **Parpadeo** del robot mientras es invulnerable, y un aro cuando lleva escudo.
- **Depuración:** con `?debug&stage=N` se entra directamente y `window.__stageRun = () => run`.
- **Título y descripción** nuevos: «Corredor» con la descripción de las etapas. El `id` sigue siendo `runner`, para no perder el ranking.

- [ ] **Paso 1:** implementar.
- [ ] **Paso 2:** `npm test` pasa (y `tests/sw.test.js` con los ficheros nuevos).
- [ ] **Paso 3:** en el navegador, jugar la etapa 1. Romper una caja, abrir una cápsula, aplastar un enemigo, caer en un foso y llegar a la meta. La tarjeta da las estrellas y la etapa 2 queda abierta. La consola no muestra errores. Comprobarlo también en el móvil.
- [ ] **Paso 4:** commit.

### Tarea 6: Gráficos con Gemini

**Ficheros:**
- Modificar: `src/games/runner/stage-draw.js` y `styles.css` (la cuadrícula).

- [ ] **Paso 1:** pedirle a Gemini en Chrome el dibujo de cada elemento. Se le pasan las firmas, el estilo del robot y de la paleta, y la lista de originalidad.
- [ ] **Paso 2:** revisar y transcribir su código. Nada de `shadowBlur`, los degradados cacheados por `ctx` y emojis opacos.
- [ ] **Paso 3:** `npm test`, y comprobar en el navegador en ordenador y móvil que no hay errores en la consola.
- [ ] **Paso 4:** subir `CACHE`, hacer commit, push y comprobar que la web en vivo sirve el `sw.js` nuevo.
