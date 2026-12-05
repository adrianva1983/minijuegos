# Parejas: mundos con rivales. Plan de implementación

> **Para agentes:** SUB-SKILL OBLIGATORIA: superpowers:executing-plans. Se ejecuta en esta sesión, como los planes del Corredor y de Cesta Loca. Los pasos usan casillas (`- [ ]`).

**Objetivo:** añadir a Parejas un modo 🗺️ Mundos con 15 niveles en 3 mundos:

- límite de jugadas o de tiempo;
- cartas especiales;
- misiones y estrellas;
- un duelo contra un rival al final de cada mundo.

El modo actual pasa a llamarse 🃏 Clásico y no cambia.

**Arquitectura:**

- **Reglas:** van en `memory/level-logic.js`. Son lógica pura y reproducible, con el generador aleatorio guardado en el estado (`g.rs`), y no tocan el DOM.
- **Niveles:** son datos en `memory/levels.js`.
- **Progreso:** con `core/progress.js`, en la clave `mj:memory:levels`.
- **Interfaz:**
  - el menú, la cuadrícula, el HUD y las tarjetas van en `memory/levels-ui.js`;
  - `game.js` solo elige entre Clásico y Mundos.
- **Gráficos:** los retratos van en `memory/rival-draw.js` y los temas en `styles.css`.

**Tecnología:** JavaScript con módulos ES, DOM y `node --test`, sin compilar.

**Diseño:** `docs/superpowers/specs/2026-12-05-parejas-mundos-design.md`

## Restricciones globales

- `memory/logic.js` y el modo Clásico no cambian. `tests/memory.test.js` sigue pasando sin tocarlo, y el Clásico sigue usando `saveBest('memory')`.
- El modo Mundos no llama nunca a `saveBest`. Guarda en `mj:memory:levels`.
- Los mundos se abren con `need`: 0, 6 y 18 ★.
- El tablero sale al azar en cada intento. En el juego, la semilla viene de la hora; en los tests, se pasa una semilla fija.
- Rendimiento:
  - nada de `shadowBlur`;
  - los degradados de Canvas se cachean;
  - los emojis se dibujan con un `fillStyle` opaco.
- Los ficheros nuevos de `src` van en `ASSETS` de `sw.js`, y se sube `CACHE` a `mj-v31`.
- Textos en castellano. Los rivales son originales.

## Foco de la revisión

1. **Doble toque o toque durante una animación** (fallo pendiente, lupa o intercambio): se ignora. `flip` devuelve `'ignored'` mientras `g.busy` sea verdadero.
2. **Comodín o carta especial como última carta en la mesa**: el nivel se gana cuando todas las cartas normales están resueltas. Las especiales que sobran no cuentan.
3. **Tocar en el turno del rival**: se ignora. `flip` con `who='you'` y `g.turn==='rival'` devuelve `'ignored'`.
4. **El tiempo se acaba en el mismo paso en que se resuelve la última pareja**: gana la pareja, porque se comprueba `won` antes de restar tiempo. Esto se prueba.
5. **La pestaña pasa a segundo plano en un nivel de tiempo**: el `dt` de `tick` se recorta a 0,25 s, para que no se pierda de golpe al volver.

---

### Tarea 1: reglas de un nivel (`memory/level-logic.js`)

**Ficheros:**
- Crear `src/games/memory/level-logic.js`.
- Test: `tests/memory-levels.test.js`.

**Interfaces que produce:**

- **Constantes:**
  - `SPECIAL_EMOJI = { joker: '🃏', lupa: '🔍', bomb: '💣' }`;
  - `PEEK_TIME = 1.2`;
  - `SEC_PER_MOVE = 2.2`.
- **`createLevel(def, seed) → g`**, con `def = { world, name, symbols[], pairs, group (2|3), specials: { joker, lupa, bomb }, limit: { moves } | { time }, par, mission: { type, n }, swapOnMiss, rival? }`. El estado:
  - `g.cards[]`: cada carta es `{ symbol, special, faceUp, matched, owner }`;
  - el turno en curso y los contadores: `open[]`, `moves`, `timeLeft`, `streak`, `bestStreak` y `slips`;
  - `seen`: un `Map` de cada símbolo a los índices de las cartas de ese símbolo ya vistas;
  - el resto del estado: `busy`, `status` (`'run' | 'won' | 'lost'`), `turn` (`'you' | 'rival'`), `score { you, rival }`, `events[]`, `rs` y `rival`.
- **`flip(g, i, who = 'you')`** devuelve `'ignored' | 'open' | 'match' | 'miss' | 'used'`. Emite eventos `flip`, `match { idx, who }`, `miss { idx }`, `peek { idx }`, `swap { pairs }` y `won` / `lost`. Si la jugada falla, o si se usa la lupa o la bomba, deja `g.busy = true`.
- **`settle(g)`** termina lo que está pendiente:
  - pone boca abajo las cartas falladas;
  - hace el intercambio de `swapOnMiss`;
  - en los duelos, pasa el turno;
  - deja `busy = false`.
- **`tick(g, dt)`** gasta tiempo en los niveles de tiempo, salvo si `busy`. Recorta `dt` a 0,25 s.
- **Resultado del nivel:**
  - `missionProgress(g) → { done, text }`;
  - `missionText(def)`;
  - `levelStars(g)`;
  - `levelPoints(g)`.

- [ ] **Paso 1: tests que fallan** en `tests/memory-levels.test.js`, todos con una semilla fija:
  - `createLevel` reparte `pairs × group` cartas normales más las especiales definidas, y semillas distintas dan tableros distintos;
  - acierto: las dos cartas pasan a `matched`, `streak` sube y no se gasta límite extra (una jugada = 1 `moves`);
  - fallo: `'miss'`, `busy`, y `settle` las pone boca abajo; `flip` en `busy` es `'ignored'`;
  - despiste: fallar con una carta cuya compañera ya se ha visto suma `slips`;
  - comodín como primera y como segunda carta resuelve el grupo de la otra carta; en un nivel de tríos resuelve el trío;
  - la lupa emite `peek` con todas las cartas boca abajo y gasta una jugada; usada como segunda carta, la primera vuelve boca abajo;
  - la bomba emite `swap` con 2 pares de índices boca abajo y los símbolos se intercambian de verdad;
  - `swapOnMiss` intercambia 2 cartas boca abajo en `settle` después de un fallo;
  - tríos: con 3 iguales es acierto; con 2 iguales y la tercera distinta es fallo; con la segunda distinta se falla sin pedir tercera;
  - límite de jugadas: la jugada N+1 no llega a hacerse, y al terminar la jugada N sin acabar `status` pasa a `'lost'`;
  - tiempo: `tick` pierde al llegar a 0, no corre con `busy` y recorta `dt` a 0,25; resolver la última pareja con 0,01 s gana (foco 4);
  - estrellas: 1 + misión + (`moves ≤ par`); y `levelPoints` es mayor si sobran jugadas.
- [ ] **Paso 2:** ejecutar `node --test tests/memory-levels.test.js`. Esperado: FALLA (el módulo no existe).
- [ ] **Paso 3:** implementar. La regla de la lupa o la bomba como segunda carta y la del comodín están en el diseño, en «Casos concretos».
- [ ] **Paso 4:** ejecutar `node --test tests/memory-levels.test.js`. Esperado: PASA.
- [ ] **Paso 5:** commit «Parejas: reglas de los niveles».

### Tarea 2: duelos y memoria del rival

**Ficheros:**
- Modificar `src/games/memory/level-logic.js`.
- Test: `tests/memory-levels.test.js`.

**Interfaces que produce:**

- **`def.rival = { id, name, p, f, margin }`.**
- **`rivalPick(g) → índice`**: la siguiente carta que levanta el rival. Busca en este orden:
  1. un grupo completo que recuerde;
  2. si hay una carta abierta, la compañera que recuerde;
  3. el comodín, si lo recuerda y no conoce la compañera;
  4. una carta desconocida al azar.

  Si no le quedan cartas desconocidas, levanta una que recuerde al azar. Evita la lupa y la bomba si las recuerda.
- **La memoria del rival** (`g.rival.memory: Map índice→símbolo`) se actualiza en cada carta vista y en cada `peek`, con una probabilidad p. Sigue a las cartas cuando cambian de sitio con `swap` y olvida con una probabilidad f al empezar cada turno.
- **Turnos**:
  - quien acierta repite turno;
  - fallar, o usar la lupa o la bomba, pasa el turno en `settle`;
  - el duelo acaba cuando están resueltas todas las cartas normales, y se gana con `score.you > score.rival`;
  - las estrellas son: ganar + misión + ventaja ≥ `margin`.

- [ ] **Paso 1: tests que fallan:**
  - un acierto repite turno y un fallo lo pasa al rival en `settle`;
  - `flip(g, i, 'you')` en el turno del rival es `'ignored'`;
  - con p = 1 y f = 0, el rival que ha visto las dos cartas de una pareja va a por ellas;
  - con p = 0, el rival solo levanta cartas desconocidas;
  - la memoria sigue a las cartas cuando se intercambian;
  - un duelo jugado entero por el rival contra sí mismo, con 9 parejas, termina con `score.you + score.rival === 9` y sin empates;
  - estrellas del duelo.
- [ ] **Paso 2:** ejecutar los tests. Esperado: FALLAN.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** ejecutar los tests. Esperado: PASAN.
- [ ] **Paso 5:** commit «Parejas: duelos y memoria del rival».

### Tarea 3: los 15 niveles y los bots

**Ficheros:**
- Crear `src/games/memory/levels.js`.
- Crear `tests/memory-bot.js`.
- Ampliar `tests/memory-levels.test.js`.

**Interfaces que produce:**

- **Los datos:**
  - `WORLDS = [{ name, emoji, need, theme }]`, con Granja 🐮 (need 0), Fondo del mar 🐙 (need 6) y Espacio 🚀 (need 18);
  - `RIVALS`, con los rivales `raton`, `pulpo` y `robot`;
  - `LEVELS[15]`;
  - `worldStart(w)`.
- **Las especiales por mundo:** el mundo 1 trae comodín y lupa con límite de jugadas; el mundo 2, bomba y tiempo; el mundo 3, tríos y `swapOnMiss`. Los duelos son los niveles 5, 10 y 15, con parejas impares.
- **`playLevel(def, seed, brain) → { status, moves, stars, g }`**, en `memory-bot.js`, con `brain` = `'perfect' | 'good' | 'forgetful'`:
  - la memoria es LRU de capacidad ∞, 8 y 2 respectivamente;
  - sigue los intercambios;
  - juega con la estrategia de `rivalPick`, pero con su propia memoria;
  - en los niveles de tiempo llama a `tick(g, SEC_PER_MOVE)` en cada jugada, y a `PEEK_TIME` en cada lupa;
  - en los duelos, el rival usa `rivalPick`.

- [ ] **Paso 1: tests que fallan.** Cada uno recorre 200 semillas por nivel:
  - en los niveles normales, `perfect` gana el 100 % (el test de «nada es imposible»), y `good` gana al menos el 70 %;
  - en los duelos, `perfect` gana al menos el 85 %;
  - `forgetful` pierde al menos el 80 % desde el nivel 1-2 (índice 1), duelos incluidos;
  - estructura: 15 niveles; la clave `need` de cada mundo; los duelos con parejas impares; cada nivel tiene símbolos suficientes; cada misión es posible.
- [ ] **Paso 2:** ejecutar los tests. Esperado: FALLAN.
- [ ] **Paso 3:** escribir los niveles y los bots. Ajustar los límites, el par, p y f hasta que se cumplan todos los porcentajes. Ruling: si un porcentaje no se puede cumplir con la definición del diseño, se apunta el valor alcanzado y por qué.
- [ ] **Paso 4:** ejecutar `npm test`. Esperado: todo PASA.
- [ ] **Paso 5:** commit «Parejas: 15 niveles en 3 mundos, comprobados con bots».

### Tarea 4: interfaz del modo Mundos

**Ficheros:**
- Crear `src/games/memory/levels-ui.js` y `src/games/memory/rival-draw.js` (provisional).
- Modificar `src/games/memory/game.js` y `styles.css`.

**Interfaces:**

- **`game.js` empieza con un menú** con tres opciones:
  - **🗺️ Mundos**;
  - **🃏 Clásico**, que es el código actual movido a una función sin cambios;
  - **Volver al menú**.
- **`startWorlds(root, { exit, hud, back })`**, en `levels-ui.js`, devuelve la función de limpieza. Muestra:
  - la cuadrícula, con las clases de Cesta Loca: `runner-stages-card`, `runner-stage`, `boss` para el duelo, y `⚔️`;
  - la intro del nivel con la misión;
  - el tablero de botones, como el Clásico, con la clase de tema `memory-theme-<theme>` en el contenedor;
  - el HUD: límite o barra de tiempo, misión y, en los duelos, el marcador «Tú N – N Rival» con el retrato.

  También ejecuta los turnos del rival con `setTimeout` (0,7 s por carta) y muestra las tarjetas de victoria y derrota con ★, «Repetir», «Siguiente» y «Niveles».
- **`drawRival(ctx, id, mood, t)`**, en `rival-draw.js`, con `mood` = `'idle' | 'think' | 'happy' | 'sad'`. Pinta un retrato sencillo provisional en un `<canvas>` de 96 px.
- **Las animaciones:**
  - `peek`: añade `.up` a las cartas durante `PEEK_TIME` y después llama a `settle`;
  - `swap`: mueve las cartas con la clase `.swapping` (un `transform` hacia la posición de la otra) en 0,5 s y después vuelve a dibujar;
  - `miss`: igual que en el Clásico, 750 ms y después `settle`.
- **Depuración:** con `?debug&level=N`, `window.__memoryLevel` da el estado.

- [ ] **Paso 1:** separar el Clásico en una función, sin cambiar su comportamiento. Ejecutar `node --test tests/memory.test.js`. Esperado: PASA.
- [ ] **Paso 2:** el menú, la cuadrícula, el HUD, el tablero, las animaciones y las tarjetas; y añadir los ficheros nuevos a `ASSETS`.
- [ ] **Paso 3:** comprobar en el navegador del panel:
  - el menú;
  - la cuadrícula;
  - un nivel de jugadas con comodín y lupa;
  - un nivel de tiempo con bomba;
  - un nivel de tríos con intercambio;
  - un duelo en el que el rival juega solo;
  - que se gana y se pierde;
  - que no hay errores en la consola.
- [ ] **Paso 4:** ejecutar `npm test`. Esperado: PASA.
- [ ] **Paso 5:** commit «Parejas: modo Mundos jugable».

### Tarea 5: gráficos con Gemini en Chrome

**Ficheros:**
- Sustituir `src/games/memory/rival-draw.js`.
- Modificar `styles.css`.

- [ ] **Paso 1:** pedir a Gemini `rival-draw.js`, con la misma firma: Ratón Despistado, Pulpo Listillo y Robot Memorión, con 4 expresiones y diseños originales, siguiendo las reglas de rendimiento.
- [ ] **Paso 2:** pedirle el CSS:
  - los temas `memory-theme-granja`, `memory-theme-mar` y `memory-theme-espacio` (el fondo y el dorso de las cartas);
  - el aspecto de las cartas especiales (`.memory-card.special`);
  - el HUD del duelo;
  - la barra de tiempo;
  - la animación `.swapping`, que respete `prefers-reduced-motion`.
- [ ] **Paso 3:** revisar las reglas e integrar. Comprobar en el navegador los tres mundos y un duelo.
- [ ] **Paso 4:** commit «Parejas: rivales y temas de mundo con Gemini».

### Tarea 6: publicar

- [ ] **Paso 1:** en `README.md`, la fila de Parejas: los modos Mundos y Clásico, los mundos, las especiales, los duelos y el ranking del Clásico.
- [ ] **Paso 2:** en `sw.js`, `CACHE = 'mj-v31'`. Ejecutar `npm test`. Esperado: todo PASA.
- [ ] **Paso 3:** hacer commit y push a `main`, y consultar con `curl` el `sw.js` publicado hasta que muestre `mj-v31`.
- [ ] **Paso 4:** cerrar las pestañas de Chrome que haya abierto.
