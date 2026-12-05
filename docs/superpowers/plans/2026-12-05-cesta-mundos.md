# Cesta Loca: mundos con jefes. Plan de implementación

> **Para agentes:** SUB-SKILL OBLIGATORIA: superpowers:executing-plans (elegido: ejecución en esta sesión, como en el plan del Corredor). Los pasos usan casillas (`- [ ]`).

**Objetivo:** añadir a Cesta Loca un modo 🗺️ Mundos: 3 mundos de 5 niveles cada uno, con un jefe al final de cada mundo, frutas especiales, poderes, misiones y estrellas. El modo infinito no cambia.

**Arquitectura:** la lógica nueva va en `catch/level-logic.js`. Es pura y determinista: tiene semilla por nivel y no dibuja nada. Reutiliza las constantes de `logic.js`, que no se toca. Los niveles son datos en `catch/levels.js`. El progreso de niveles pasa a un módulo común, `core/progress.js`, con la clave como parámetro. El dibujo nuevo va en `catch/world-draw.js` y `catch/boss-draw.js`. `game.js` añade el menú, la cuadrícula, el HUD y las tarjetas.

**Tecnología:** JavaScript con módulos ES, Canvas 2D y `node --test`, sin compilar.

**Diseño:** `docs/superpowers/specs/2026-12-05-cesta-mundos-design.md`

## Restricciones globales

- El modo infinito (`logic.js` y la parte de `saveBest('catch')`) no cambia, y sus tests siguen pasando sin tocarlos.
- El modo Mundos no llama nunca a `saveBest`. Guarda en `localStorage['mj:catch:levels']`.
- La clave del Corredor sigue siendo `mj:runner:stages`, con el mismo formato.
- Rendimiento:
  - nada de `shadowBlur`;
  - nada de degradados creados en cada fotograma;
  - los emojis se dibujan con un `fillStyle` opaco.
- Los ficheros nuevos de `src` van en `ASSETS` de `sw.js`, y se sube `CACHE`.
- Textos en castellano. Personajes y estilo propios, sin parecido con juegos comerciales.

## Foco de la revisión

1. Un objeto que cae fuera de la anchura de la cesta en cualquier posición posible: los poderes, el imán y las frutas que rebotan tienen que quedar siempre dentro de `[r, W − r]`.
2. Pausa o pestaña en segundo plano: `dt` se recorta a 1/30 para que nada atraviese la cesta.
3. Coger el último objeto de la misión y perder la última vida en el mismo paso: gana la vida perdida, porque `lost` tiene prioridad. Esto se prueba.
4. Un jefe derrotado mientras aún hay bombas cayendo: el nivel termina en ese momento y las bombas ya no hacen daño.
5. Un progreso guardado con basura o un `localStorage` que falla: se puede jugar igual. Ya lo cubre el test de progreso.

---

### Tarea 1: progreso común en `core/progress.js`

**Ficheros:**
- Crear `src/core/progress.js`.
- Modificar `src/games/runner/progress.js`, que pasa a ser un envoltorio con los mismos exports.
- Tests: `tests/progress.test.js` (nuevo). `tests/runner-stages.test.js` no cambia.

**Interfaz que produce:** `createProgress(key)` devuelve `{ load(store?), record(i, stars, points, store?) → { newBest, progress }, isUnlocked(i, progress, need = 0), totalStars(progress) }`.

- [ ] Test: dos progresos con claves distintas no se pisan, y `record` solo mejora.
- [ ] Implementar, moviendo el código del Corredor. Sus tests siguen en verde sin tocarlos.
- [ ] Commit: «Progreso de niveles común para Corredor y Cesta Loca».

### Tarea 2: reglas de un nivel (`catch/level-logic.js`)

**Interfaz que produce:**
- `createLevel(def)` crea el estado, que incluye `basket`, `items`, `lives`, `stats`, `powers` y `status` (`'run' | 'won' | 'lost'`).
- `stepLevel(g, dt, ctl)`, donde `ctl` es `{ targetX }` o `{ dir }`, igual que en `logic.js`.
- `levelStars(g)`, `levelPoints(g)`, `missionProgress(g)` y `missionText(g)`.
- La definición de un nivel es `{ name, world, seed, target, every, speed, bomb, kinds: {tipo: peso}, powers: [..], waves: {tipo: peso, cada: s}, mission, boss? }`.

**Valores del diseño:**

| Elemento | Valor |
|---|---|
| Uvas | Zigzag de ±60 px |
| Coco | `vx` de ±120 px/s, rebota en las paredes |
| Sandía | Velocidad ×1,5, vale 30 |
| Limón | Se parte a `y = H·0,45` en dos mitades con `vx` ±90. Perder una mitad no quita vida |
| Cesta ancha | ×1,6 durante 8 s |
| Imán | Radio de 140 px durante 8 s, solo para frutas |
| Cámara lenta | ×0,55 durante 6 s |
| Escudo | Anula la siguiente bomba |
| Puntos | Los del infinito, más 100 por cada vida que quede |
| Estrellas | Superado, misión y 3 vidas |

- [ ] Tests:
  - cada fruta especial y cada poder;
  - una fruta que se pierde quita una vida y corta la racha;
  - la bomba con escudo no hace daño;
  - llegar a `target` da `won`;
  - perder la última vida en el mismo paso da `lost`;
  - la estrella de las 3 vidas;
  - cada tipo de misión;
  - la misma semilla da la misma secuencia.
- [ ] Implementar. Las oleadas (lluvia, cortina con hueco y ráfaga) se programan como una cola de objetos con su retardo.
- [ ] Commit.

### Tarea 3: jefes

**Interfaz que produce:**
- `def.boss = { kind: 'cuervo' | 'gaviota' | 'buho', hp, patterns: [...] }`.
- El estado tiene `g.boss = { x, hp, max, angry, kind }`.
- Los objetos que lanza el jefe llevan `fromBoss: true`, y coger uno de esos baja `hp`.
- `angry` se activa cuando `hp ≤ 35 %`: lanza 1,4 veces más deprisa.
- Victoria cuando `hp = 0`. Las bombas que quedan en el aire dejan de hacer daño.

- [ ] Tests:
  - coger fruta del jefe le baja la vida;
  - con poca vida pasa a `angry`;
  - con `hp = 0` el nivel queda `won` aunque caigan bombas;
  - cada patrón genera objetos dentro de la pantalla.
- [ ] Implementar los patrones `abanico`, `rafaga`, `cortina` y `espiral` (una fila que barre de lado a lado).
- [ ] Commit.

### Tarea 4: los 15 niveles y los bots

**Ficheros:** `catch/levels.js` (`WORLDS` y `LEVELS`, cada mundo con `need`: 0, 6 y 18) y `tests/catch-bot.js`.

- [ ] Bots:
  - **experto**: en cada paso elige un objetivo con una búsqueda que simula por delante, como el del Corredor, y evita perder vidas;
  - **torpe**: va hacia la fruta más baja y no esquiva.
- [ ] Tests:
  - el experto gana los 15 niveles;
  - el torpe pierde desde el nivel 3 del mundo 1, y en todos los jefes;
  - todos los niveles se crean bien;
  - los niveles de cada mundo son cada vez más rápidos;
  - hay un jefe en cada nivel 5;
  - en ningún momento dos frutas que llegan a la cesta casi a la vez están más separadas de lo que la cesta puede recorrer.
- [ ] Ajustar los números con los bots.
- [ ] Commit.

### Tarea 5: juego (`catch/game.js`) y dibujo provisional

- [ ] Menú: 🗺️ Mundos, ♾️ Infinito y Volver al menú.
- [ ] Cuadrícula de 15 niveles agrupados por mundo: 👑 en los jefes, 🔒 y «Faltan N ★».
- [ ] HUD: `Mundo·Nivel · ❤️ · barra de objetivo o de vida del jefe · misión · poderes activos`.
- [ ] Tarjetas de fin de nivel: «¡Nivel superado!» (Siguiente, Repetir y Niveles) y «¡Sin vidas!» (Reintentar y Niveles).
- [ ] Depuración: `?debug&level=N` y `window.__catchLevel`.
- [ ] Dibujo provisional de las frutas especiales, los poderes y el jefe, para poder probar antes de Gemini.
- [ ] Probar en el navegador sin errores en la consola.
- [ ] Commit.

### Tarea 6: gráficos con Gemini en Chrome

- [ ] Pedir a Gemini:
  - `boss-draw.js`: los 3 jefes con cara normal y enfadada;
  - `world-draw.js`: los fondos de Playa y Jardín de noche;
  - las burbujas de los poderes;
  - el CSS de la cuadrícula.
- [ ] Revisar las reglas de rendimiento e integrar.
- [ ] Probar en el navegador.
- [ ] Commit.

### Tarea 7: publicar

- [ ] Actualizar `README.md`.
- [ ] Añadir los ficheros a `ASSETS` de `sw.js` y subir `CACHE`.
- [ ] `npm test` en verde.
- [ ] Commit y push.
- [ ] Comprobar con curl el `sw.js` publicado.
- [ ] Cerrar las pestañas de Chrome que haya abierto.
