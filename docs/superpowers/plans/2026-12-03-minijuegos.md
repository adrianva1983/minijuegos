# MiniJuegos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PWA instalable con menú y 4 minijuegos originales (Serpiente en la arena, Rompebloques, Corredor sin fin, Parejas) que funciona en ordenador y móvil.

**Architecture:** Sitio estático sin build. `src/core/` da canvas, bucle, entrada, récords y overlays; cada juego en `src/games/<id>/` separa `logic.js` (pura, testeada en Node) de `game.js` (dibujo + entrada). `src/main.js` monta el menú y arranca/destruye juegos.

**Tech Stack:** JavaScript ES modules, Canvas 2D, Service Worker, `node:test`. Cero dependencias.

**Spec:** `docs/superpowers/specs/2026-12-03-minijuegos-design.md`

## Global Constraints

- Sin dependencias npm; Node ≥ 20 solo para tests, servidor local y generación de iconos.
- Toda la interfaz en español.
- Nada de nombres, logos, arte o niveles de juegos existentes (no "Slither", "Arkanoid", "Dino", etc.).
- Controles: ratón + teclado en ordenador, táctil en móvil; la página no debe hacer scroll ni zoom mientras se juega (`touch-action: none`, viewport `user-scalable=no`).
- Canvas nítido en pantallas de alta densidad (escala por `devicePixelRatio`, máximo 2).
- Récords en `localStorage` con clave `mj:best:<gameId>`.
- No hacer commits salvo que el usuario lo pida (el repo no tiene git aún).

## Review Focus

1. Girar el móvil o redimensionar la ventana en mitad de partida → el canvas se reajusta y el juego sigue jugable (test: Task 2 verificación manual; lógica usa tamaños del estado, no del DOM).
2. Cambiar de pestaña y volver → el juego no da un salto enorme (dt limitado a 0.05 s y bucle pausado con `visibilitychange`; test en Task 1 `clampDt`).
3. `localStorage` no disponible (modo privado de Safari) → récords devuelven 0 y no rompe (test en Task 1).
4. Bola rápida en Rompebloques atravesando ladrillos o la pala → sub-pasos de física (test en Task 4 `no tunnelling`).
5. Tocar cartas muy deprisa en Parejas mientras se ocultan dos falladas → se ignoran (test en Task 3 `flip ignored while resolving`).

---

### Task 1: Esqueleto, servidor local y utilidades del núcleo

**Files:**
- Create: `package.json`, `tools/serve.mjs`, `src/core/math.js`, `src/core/storage.js`, `src/core/loop.js`
- Test: `tests/core.test.js`

**Interfaces:**
- Produces:
  - `math.js`: `clamp(v,min,max)`, `dist2(ax,ay,bx,by)`, `circlesOverlap(ax,ay,ar,bx,by,br): boolean`, `circleRect(cx,cy,r,{x,y,w,h}): boolean`, `makeRng(seed:number): () => number` (mulberry32, [0,1)), `angleDiff(a,b)` en (-π, π].
  - `storage.js`: `getBest(gameId): number`, `saveBest(gameId, score): boolean` (true si es récord nuevo). Acepta un `store` inyectable como 3er/2º parámetro opcional para tests; atrapa excepciones → 0 / false.
  - `loop.js`: `clampDt(dtSeconds): number` (máx 0.05), `startLoop(update(dt), render()): stop()` con `requestAnimationFrame`, que se pausa en `document.hidden`.
  - `package.json`: `"type":"module"`, scripts `"dev": "node tools/serve.mjs"`, `"test": "node --test tests/"`.
  - `tools/serve.mjs`: servidor estático en `http://localhost:5173` sobre la raíz del proyecto, con MIME para `.js .mjs .html .css .json .webmanifest .png .svg`.

- [ ] **Step 1: Tests que fallan** en `tests/core.test.js`:
  - `clamp(5,0,3)===3`; `circlesOverlap(0,0,1, 1.5,0,1)===true`, `(0,0,1, 3,0,1)===false`; `circleRect(5,5,1,{x:5.5,y:0,w:2,h:10})===true`.
  - `makeRng(42)` produce la misma secuencia dos veces; valores en [0,1).
  - `angleDiff(0.1, 2*Math.PI-0.1)` ≈ `0.2`.
  - `clampDt(1)===0.05`, `clampDt(0.016)===0.016`.
  - storage con store falso `{getItem, setItem}`: `saveBest('x',10)===true`, `saveBest('x',5)===false`, `getBest('x')===10`; store que lanza en todo → `getBest('x')===0`, `saveBest('x',1)===false`.
- [ ] **Step 2:** `npm test` → FAIL (módulos no existen).
- [ ] **Step 3:** Implementar los ficheros con las firmas de arriba.
- [ ] **Step 4:** `npm test` → PASS.

### Task 2: Shell de la app — HTML, canvas, entrada, overlays y menú

**Files:**
- Create: `index.html`, `styles.css`, `src/main.js`, `src/core/canvas.js`, `src/core/input.js`, `src/core/ui.js`, `src/games/registry.js`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `canvas.js`: `createCanvas(root:HTMLElement) -> { canvas, ctx, get width(), get height(), onResize(cb), destroy() }` — tamaño en píxeles CSS de `root`, backing store × min(dpr,2), `ctx` ya escalado.
  - `input.js`: `createInput(target:HTMLElement) -> { pointer:{x,y,down}, isKey(code):boolean, onPress(cb), destroy() }` — pointer events unificados (ratón y táctil), `onPress` dispara en pointerdown y en `Space`/`ArrowUp`; previene scroll/zoom.
  - `ui.js`: `showOverlay(root, {title, text?, buttons:[{label, onClick}]}) -> close()`; `createHud(root) -> { set(text), destroy() }`.
  - Contrato de juego (lo cumplen Tasks 3–6): módulo con `export default { id, title, description, emoji, start(root, {exit}) -> destroy() }`.
  - `registry.js`: `export const games = [...]` (vacío o con stubs hasta que existan los juegos).
  - `main.js`: menú en cuadrícula con tarjeta por juego (emoji, título, descripción, "Récord: N"); al tocar, limpia la pantalla y llama a `start`; botón "← Menú" fijo arriba a la izquierda que llama a `destroy` y vuelve al menú. Volver con el botón atrás del navegador también vuelve al menú (`history.pushState` + `popstate`).
- Viewport: `<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">`; fondo oscuro; tarjetas con objetivos táctiles ≥ 48 px.

- [ ] **Step 1:** Implementar los ficheros; registrar un juego de prueba temporal que pinta un círculo donde está el puntero.
- [ ] **Step 2:** `npm run dev`, abrir `http://localhost:5173` en el navegador → menú visible, entrar al juego de prueba, el círculo sigue al ratón, "← Menú" vuelve, sin errores en consola.
- [ ] **Step 3:** Viewport móvil 375×812 → menú en una columna, el círculo sigue al toque, la página no hace scroll; redimensionar → canvas se reajusta.
- [ ] **Step 4:** Quitar el juego de prueba; `npm test` sigue en PASS.

### Task 3: Parejas

**Files:**
- Create: `src/games/memory/logic.js`, `src/games/memory/game.js`
- Modify: `src/games/registry.js`
- Test: `tests/memory.test.js`

**Interfaces:**
- Produces (`logic.js`):
  - `createBoard(pairs:number, seed:number) -> { cards:[{symbol, faceUp, matched}], first:null|number, resolving:boolean, moves:number }` — `2*pairs` cartas barajadas con `makeRng`.
  - `flip(board, i) -> 'first'|'match'|'miss'|'ignored'` — muta el board; tras `'miss'` deja `resolving=true` con las dos boca arriba.
  - `hideMisses(board)` — tapa las dos falladas y pone `resolving=false`.
  - `isComplete(board): boolean`.
  - `levelPairs(level) -> [3,6,8,10,12][min(level-1,4)]`.
  - `scoreFor(pairs, moves, seconds) -> max(10, pairs*100 - (moves-pairs)*10 - floor(seconds))`.
- `game.js`: símbolos = emojis variados (frutas, animales); cuadrícula que se adapta a la pantalla; tras `'miss'` espera 700 ms y llama `hideMisses`; al completar, overlay "¡Nivel superado!" con puntos y botón "Siguiente nivel"; la puntuación acumulada guarda récord con `id:'memory'`.

- [ ] **Step 1: Tests que fallan:** `createBoard(3,1)` tiene 6 cartas, cada símbolo exactamente 2 veces, mismo seed → mismo orden; flip de la misma carta dos veces → segunda `'ignored'`; flip de pareja → `'match'` y ambas `matched`; distinto → `'miss'`, `resolving===true`; **flip ignored while resolving** → `'ignored'`; `hideMisses` las tapa; flip de carta `matched` → `'ignored'`; completar todas → `isComplete===true`; `scoreFor(3,3,0)===300`, `scoreFor(3,100,999)===10`; `moves` cuenta pares de volteos.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar `logic.js` y `game.js`; registrar.
- [ ] **Step 4:** `npm test` → PASS; jugar un nivel en el navegador (ordenador y viewport móvil).

### Task 4: Rompebloques

**Files:**
- Create: `src/games/bricks/logic.js`, `src/games/bricks/game.js`, `src/games/bricks/levels.js`
- Modify: `src/games/registry.js`
- Test: `tests/bricks.test.js`

**Interfaces:**
- Produces (`logic.js`), mundo lógico fijo 360×640 (el dibujo escala para encajar):
  - `createGame(levelIndex=0, seed=1) -> state` con `{ w:360, h:640, paddle:{x,w:72,h:12,y:600}, balls:[{x,y,vx,vy,r:7,stuck:boolean}], bricks:[{x,y,w,h,hp,color}], drops:[], lives:3, score:0, level, status:'ready'|'playing'|'lost'|'cleared' }`.
  - `step(state, dt, paddleTargetX:number, launch:boolean)` — pala se mueve hacia el objetivo; bola pegada a la pala hasta `launch`; física en sub-pasos de ≤ 4 px de desplazamiento; rebote en paredes/techo; ángulo de salida de la pala según punto de impacto (máx ±60°); ladrillo `hp--`, al llegar a 0 se elimina y suma `10*hpOriginal`; 12 % de probabilidad de soltar mejora `'wide'|'multi'|'life'`; bola que cae bajo `h` se elimina, si no quedan → `lives--` y nueva bola pegada, `lives===0` → `'lost'`; sin ladrillos → `'cleared'`. Velocidad bola 360 px/s, +5 % por nivel.
  - `nextLevel(state) -> state` conserva `score` y `lives`.
- `levels.js`: 5 niveles originales como arrays de strings (`'.'` vacío, `'1'..'3'` = hp); después del 5 se repiten con más velocidad.
- `game.js`: pala sigue a ratón/dedo (x) o flechas; toque/espacio lanza; HUD "Vidas · Puntos · Nivel"; overlays de fin con "Reintentar"; récord `id:'bricks'`.

- [ ] **Step 1: Tests que fallan:** bola pegada no se mueve sin `launch`; tras `launch` sube (`vy<0`); rebota en pared izquierda (`vx` cambia de signo); impacto con ladrillo hp 1 → ladrillo eliminado y `score===10`; **no tunnelling**: bola a 3000 px/s contra una fila de ladrillos en un solo `step(state, 0.05, …)` golpea un ladrillo; bola que cae → `lives===2`; con `lives===1` → `status==='lost'`; sin ladrillos → `'cleared'`; recoger `'wide'` aumenta `paddle.w`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar y registrar.
- [ ] **Step 4:** `npm test` → PASS; jugar en ordenador y viewport móvil.

### Task 5: Corredor sin fin

**Files:**
- Create: `src/games/runner/logic.js`, `src/games/runner/game.js`
- Modify: `src/games/registry.js`
- Test: `tests/runner.test.js`

**Interfaces:**
- Produces (`logic.js`), mundo lógico de 640×360 con suelo en `y=300`:
  - `createRun(seed) -> { player:{x:80,y,vy,w:28,h:36,jumps:0}, obstacles:[{x,y,w,h,kind}], speed:260, distance:0, alive:true, rng }`.
  - `step(state, dt, jumpPressed:boolean)` — gravedad 1800 px/s², salto `vy=-620`, máximo 2 saltos hasta tocar suelo; obstáculos (`'block'` en suelo, `'bird'` en el aire a altura que obliga a no saltar o a saltar alto) generados con huecos ≥ `speed*0.6` px; velocidad `+8 px/s` por segundo hasta 700; colisión AABB con margen de 4 px → `alive=false`; `distance += speed*dt/10`.
  - `score(state) -> floor(distance)`.
- `game.js`: toque/espacio/flecha arriba = salto; fondo con capas parallax simples; personaje original (un pequeño robot geométrico); overlay de fin con distancia y récord `id:'runner'`.

- [ ] **Step 1: Tests que fallan:** en suelo, `jumpPressed` → `vy<0`; segundo salto en el aire permitido, tercero no; al tocar suelo `jumps` vuelve a 0; colisión con un bloque colocado delante → `alive===false`; tras 10 s simulados sin obstáculos `speed` ≈ 340; nunca dos obstáculos separados menos de `speed*0.6`; misma seed → mismos obstáculos.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar y registrar.
- [ ] **Step 4:** `npm test` → PASS; jugar en ordenador y viewport móvil.

### Task 6: Serpiente en la arena

**Files:**
- Create: `src/games/snake/logic.js`, `src/games/snake/bots.js`, `src/games/snake/game.js`
- Modify: `src/games/registry.js`
- Test: `tests/snake.test.js`

**Interfaces:**
- Produces (`logic.js`), arena circular de radio 2000 centrada en (0,0):
  - `createWorld({ bots=10, orbs=500, seed=1 }) -> { radius:2000, snakes:[snake], orbs:[{x,y,r,value,color}], playerId:0, rng }`; `snake = { id, segments:[{x,y}], angle, length, alive, boosting, color, name }`. Separación entre segmentos 8 px; nº segmentos ≈ `length`; longitud inicial 20; radio del cuerpo `6 + min(length,400)/40`.
  - `steerSnake(snake, targetAngle, boost, dt)` — giro limitado a 4 rad/s; velocidad 180 px/s, 330 con turbo; turbo solo si `length>20`, gasta 8 unidades/s y suelta un orbe de valor 1 cada 0.25 s.
  - `stepWorld(world, dt, playerInput:{angle, boost})` — mueve todas (bots vía `bots.js`); come orbes cuyo círculo toca la cabeza (`length += value`); cabeza toca cuerpo (no cabeza) de otra serpiente o sale del radio → muere y deja orbes por su cuerpo (valor total ≈ `length*0.5`); repone orbes hasta el mínimo y reaparecen bots muertos tras 3 s.
  - `playerScore(world) -> floor(player.length)`.
- `bots.js`: `botInput(world, snake) -> {angle, boost}` — busca el orbe cercano, evita cuerpos a < 120 px y el borde, turbo ocasional. Nombres de bots inventados en español.
- `game.js`: cámara centrada en el jugador con zoom que se aleja al crecer; ángulo = dirección del puntero respecto al centro de pantalla; turbo = botón izquierdo mantenido / segundo dedo / tecla espacio; minimapa en esquina; ranking de las 5 más largas; overlay de muerte con longitud y récord `id:'snake'`.

- [ ] **Step 1: Tests que fallan:** comer un orbe de valor 3 colocado delante → `length` +3 y orbe eliminado; giro de 0 a π en 0.1 s solo avanza 0.4 rad; cabeza del jugador sobre el cuerpo de otra → jugador `alive===false` y aparecen orbes; salir del radio → muerto; turbo con `length===20` no acelera; turbo 1 s con `length===100` → `length≈92`; mundo con misma seed → mismas posiciones; `botInput` nunca devuelve `NaN`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar y registrar.
- [ ] **Step 4:** `npm test` → PASS; jugar en ordenador y viewport móvil; con 10 bots se mantiene fluido (sin tirones visibles).

### Task 7: Instalable y sin conexión (PWA)

**Files:**
- Create: `manifest.webmanifest`, `sw.js`, `tools/make-icons.mjs`, `icons/icon-192.png`, `icons/icon-512.png`, `icons/icon-maskable-512.png`, `icons/icon.svg`
- Modify: `index.html` (link manifest, theme-color, apple-touch-icon), `src/main.js` (registrar SW)

**Interfaces:**
- `make-icons.mjs`: genera los PNG sin dependencias (dibujo por píxeles + codificador PNG con `node:zlib` y CRC32). Diseño propio: mando de juego estilizado sobre fondo degradado.
- `manifest.webmanifest`: `name:"MiniJuegos"`, `short_name:"MiniJuegos"`, `start_url:"./"`, `display:"standalone"`, `background_color` y `theme_color` = fondo de la app, iconos de arriba (maskable con `purpose:"maskable"`).
- `sw.js`: `CACHE='mj-v1'`; precachea todos los ficheros de la app (lista explícita); estrategia cache-first con actualización en segundo plano; borra cachés antiguas en `activate`.

- [ ] **Step 1:** `node tools/make-icons.mjs` → crea los 3 PNG; abrirlos y comprobar que se ven.
- [ ] **Step 2:** En el navegador: DevTools/Application o `navigator.serviceWorker.controller` no nulo tras recargar; el manifest se carga sin errores.
- [ ] **Step 3:** Parar el servidor y recargar → la app y los 4 juegos siguen funcionando.

### Task 8: Verificación final

- [ ] **Step 1:** `npm test` → todos en PASS.
- [ ] **Step 2:** Navegador de escritorio: jugar una partida de cada juego, comprobar que el récord se muestra en el menú y que no hay errores en consola.
- [ ] **Step 3:** Viewport móvil (375×812): repetir; girar a horizontal y comprobar que los juegos se reajustan.
- [ ] **Step 4:** Escribir `README.md` corto: cómo arrancar (`npm run dev`), cómo instalar en móvil (necesita HTTPS o la misma red local; sugerir publicar en un hosting estático gratuito), cómo correr tests.
