# Login con Google y ranking por juego — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entrar con Google, elegir nombre visible y ver un ranking de los 10 mejores por juego, con subida automática del récord.

**Architecture:** Lógica pura (nombres, cuándo subir, qué récords locales subir) en un módulo con tests. Una capa fina `online.js` carga Firebase desde el CDN solo cuando hace falta y es la única que habla con Auth/Firestore. `storage.saveBest` avisa a un oyente; la UI (`account.js`) pone el botón de cuenta, el diálogo de nombre y la ventana de ranking.

**Tech Stack:** JS vanilla (módulos ES, sin compilación), Firebase JS SDK 13.4.0 desde `https://www.gstatic.com/firebasejs/13.4.0/firebase-{app,auth,firestore}.js`, tests con `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-04-login-ranking-design.md`

## Global Constraints

- Jugar no requiere cuenta ni conexión; sin configuración de Firebase o sin red, menú y juegos funcionan igual.
- No se guarda correo ni foto de Google: solo `name` elegido por el jugador.
- Nombre visible: 1–20 caracteres tras recortar espacios.
- Login con `signInWithPopup` y `GoogleAuthProvider` (no redirección).
- Firestore: `players/{uid}` = `{ name, updatedAt }`; `scores/{gameId}/entries/{uid}` = `{ name, score, updatedAt }`.
- Juegos válidos: `snake`, `bricks`, `runner`, `memory`.
- Firebase solo se importa dinámicamente (nunca en el arranque de la app si no hay sesión previa ni acción del usuario).
- Textos de la interfaz en español.
- Cada fichero nuevo va en `ASSETS` de `sw.js`; `CACHE` pasa a `'mj-v3'`.

## Review Focus

1. Sin `firebase-config.js` rellenado o sin red: el botón de cuenta y el ranking muestran un aviso, nada se rompe y los juegos arrancan.
2. El jugador cierra la ventana de Google o el navegador la bloquea: aviso amable, sin error en consola sin capturar.
3. Nombre con solo espacios, de más de 20 caracteres o con emojis: se rechaza o se acepta según cuenta de caracteres reales (emoji = 1).
4. Partida con menos puntos que tu mejor marca en el servidor: no se envía (las reglas la rechazarían).
5. Cerrar sesión con una subida pendiente: no se intenta subir sin usuario.

---

### Task 1: Lógica pura del ranking

**Files:**
- Create: `src/core/ranking-logic.js`
- Test: `tests/ranking.test.js`

**Interfaces:**
- Produces:
  - `GAME_IDS: string[]` = `['snake','bricks','runner','memory']`
  - `MAX_SCORE: Record<string, number>` = `{ snake: 100000, bricks: 1000000, runner: 1000000, memory: 1000000 }` (mismos valores en `firestore.rules`)
  - `validateName(raw: string) -> { ok: true, name: string } | { ok: false, error: string }`
  - `defaultName(displayName: string|null|undefined) -> string` (nombre de pila, recortado a 20; `'Jugador'` si no hay)
  - `shouldSubmit(gameId: string, score: number, remoteBest: number) -> boolean`
  - `scoresToUpload(localBests: Record<string,number>, remoteBests: Record<string,number>) -> Array<{gameId, score}>`

- [ ] **Step 1: Write the failing tests** in `tests/ranking.test.js`:
  - `validateName('  Ana  ')` → `{ ok: true, name: 'Ana' }`; `validateName('   ').ok === false`; `validateName('a'.repeat(21)).ok === false`; `validateName('😀'.repeat(20)).ok === true`; `validateName('😀'.repeat(21)).ok === false`.
  - `defaultName('Carmen López Ruiz') === 'Carmen'`; `defaultName(null) === 'Jugador'`; `defaultName('A'.repeat(30)).length === 20`.
  - `shouldSubmit('snake', 50, 40) === true`; `shouldSubmit('snake', 40, 40) === false`; `shouldSubmit('snake', 0, 0) === false`; `shouldSubmit('nope', 50, 0) === false`; `shouldSubmit('snake', 100001, 0) === false`; `shouldSubmit('snake', 12.7, 0) === true` (se sube `Math.floor`).
  - `scoresToUpload({ snake: 80, bricks: 10, runner: 0 }, { snake: 100, bricks: 5 })` deep-equals `[{ gameId: 'bricks', score: 10 }]`.
- [ ] **Step 2: Run** `node --test tests/ranking.test.js` — Expected: FAIL (módulo no existe).
- [ ] **Step 3: Implement** the exports above in `src/core/ranking-logic.js`. Contar caracteres con `[...str].length`. `shouldSubmit` exige juego válido, `Math.floor(score) > remoteBest`, `score > 0` y `≤ MAX_SCORE[gameId]`.
- [ ] **Step 4: Run** `node --test tests/ranking.test.js` — Expected: PASS.
- [ ] **Step 5: Commit** `git add src/core/ranking-logic.js tests/ranking.test.js && git commit -m "Lógica del ranking: nombres y qué puntuaciones subir"`

### Task 2: Aviso de récord desde `saveBest`

**Files:**
- Modify: `src/core/storage.js`
- Test: `tests/storage.test.js` (existe; añadir casos)

**Interfaces:**
- Produces: `onScore(listener: (gameId: string, score: number) => void) -> () => void` (devuelve la baja); `allBests(store?) -> Record<string, number>` para los 4 juegos.
- `saveBest` llama a los oyentes con `(gameId, Math.floor(score))` en **cada** llamada (sea récord local o no), después de guardar; un oyente que lanza no rompe `saveBest`.

- [ ] **Step 1: Write the failing tests:** un oyente recibe `('snake', 12)` tras `saveBest('snake', 12.9, memStore)`; también recibe la llamada cuando no es récord; tras la baja ya no recibe; un oyente que lanza no impide que `saveBest` devuelva `true`; `allBests(memStore)` devuelve `{ snake: 12, bricks: 0, runner: 0, memory: 0 }`.
- [ ] **Step 2: Run** `node --test tests/storage.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** in `src/core/storage.js` (importa `GAME_IDS` de `ranking-logic.js`).
- [ ] **Step 4: Run** `npm test` — Expected: todo PASS.
- [ ] **Step 5: Commit** `"Avisar de cada puntuación guardada"`

### Task 3: Capa de Firebase y reglas

**Files:**
- Create: `src/firebase-config.js`, `src/core/online.js`, `firestore.rules`

**Interfaces:**
- `src/firebase-config.js`: `export const firebaseConfig = null;` hasta que el dueño pase su configuración (entonces el objeto). 
- `src/core/online.js` produce:
  - `isConfigured() -> boolean`
  - `hadSession() -> boolean` (marca `mj:had-session` en localStorage, para cargar Firebase al arrancar solo si hubo sesión)
  - `watchUser(cb: (user: {uid, name}|null) => void) -> Promise<() => void>` — carga Firebase; `name` sale de `players/{uid}` o `null` si aún no lo eligió
  - `signIn() -> Promise<{uid, googleName}>` — `signInWithPopup`; lanza `Error` con `code` `'popup-closed'` | `'popup-blocked'` | `'offline'` | `'unknown'`
  - `signOut() -> Promise<void>`
  - `saveName(name: string) -> Promise<void>` — escribe `players/{uid}` y actualiza `name` en las entradas que ya existan de los 4 juegos
  - `submitScore(gameId, score) -> Promise<boolean>` — usa `shouldSubmit` contra el mejor remoto (cacheado tras la primera lectura); sin usuario devuelve `false` sin hacer nada
  - `syncLocalBests(localBests) -> Promise<void>` — usa `scoresToUpload`; solo la primera vez por `uid` en este dispositivo (`mj:synced:<uid>`)
  - `topScores(gameId, n = 10) -> Promise<Array<{uid, name, score}>>`
  - `myRank(gameId) -> Promise<{rank, score}|null>` — `getCountFromServer(where('score','>',miScore)) + 1`
- `firestore.rules`: lectura pública de `scores/{gameId}/entries/{uid}`; escritura solo si `request.auth.uid == uid`, `gameId in ['snake','bricks','runner','memory']`, `score is int`, `0 <= score <= ` tope por juego (los de `MAX_SCORE`), `score >=` el existente en update, `name is string` de 1–20 (`size()`), y solo las claves `name, score, updatedAt`. `players/{uid}`: lectura pública, escritura del dueño con `name` válido y solo claves `name, updatedAt`.

- [ ] **Step 1:** Escribir `firebase-config.js` (con `null` y comentario de dónde pegar la configuración) y `firestore.rules`.
- [ ] **Step 2:** Implementar `online.js`. Todas las funciones devuelven sin error si `!isConfigured()` (`watchUser` llama `cb(null)`; `topScores` lanza `Error` con `code: 'not-configured'` para que la UI lo muestre). Importa Firebase con `import()` dinámico de las URLs de 13.4.0, una sola vez.
- [ ] **Step 3: Verify** `node -e "import('./src/core/online.js').then(m=>console.log(m.isConfigured()))"` — Expected: `false` (el módulo no importa Firebase en la carga).
- [ ] **Step 4: Commit** `"Capa de Firebase (carga diferida) y reglas de Firestore"`

### Task 4: Interfaz: cuenta, nombre y ranking

**Files:**
- Create: `src/account.js`
- Modify: `src/main.js` (cabecera del menú y botón 🏆 por tarjeta), `styles.css`

**Interfaces:**
- Consumes: todo `online.js`, `onScore` y `allBests` de `storage.js`, `showOverlay` de `ui.js`, `validateName`/`defaultName` de `ranking-logic.js`.
- Produces: `accountButton() -> HTMLElement` (para la cabecera) y `openRanking(game: {id, title, emoji}) -> void`.

Comportamiento:
- Botón de cuenta: «Entrar» (sin sesión) / nombre del jugador (con sesión), con un menú: *Cambiar nombre*, *Salir*. Sin configuración: al pulsar, aviso «El ranking aún no está configurado».
- Tras entrar sin nombre guardado: diálogo de nombre con `defaultName(googleName)` precargado; valida con `validateName` y muestra el error en el diálogo.
- Con sesión: `syncLocalBests(allBests())` una vez, y `onScore` → `submitScore` (errores silenciados).
- Ranking: ventana con «Cargando…», luego filas `puesto · nombre · puntos`, la fila propia resaltada y, si no está en el top 10, «Tu puesto: N (X puntos)». Sin red: «Sin conexión. Inténtalo más tarde.». Vacío: «Nadie ha jugado todavía. ¡Sé el primero!».
- Si `hadSession()` al arrancar, `watchUser` se llama al cargar el menú; si no, solo al pulsar Entrar o abrir un ranking.

- [ ] **Step 1:** Implementar `src/account.js` y engancharlo en `main.js`; estilos para el chip de cuenta, el menú, el diálogo y la tabla del ranking (móvil 375 px incluido).
- [ ] **Step 2: Verify** en el navegador (`npm run dev`) con `firebaseConfig = null`: menú, botón Entrar → aviso; 🏆 → aviso; los 4 juegos arrancan; consola sin errores. Móvil 375×812 y escritorio.
- [ ] **Step 3: Verify** con la configuración real del dueño: abrir ranking sin sesión (lista vacía o datos), y pedir al dueño que entre con Google (Claude no introduce contraseñas), elija nombre, juegue y vea su puntuación en el ranking.
- [ ] **Step 4: Commit** `"Login con Google, nombre visible y ranking por juego"`

### Task 5: Publicar

**Files:**
- Modify: `sw.js` (ASSETS + `CACHE = 'mj-v3'`), `README.md` (sección Ranking y pasos de Firebase)

- [ ] **Step 1:** Añadir `src/account.js`, `src/firebase-config.js`, `src/core/online.js`, `src/core/ranking-logic.js` a `ASSETS`; subir `CACHE`.
- [ ] **Step 2: Run** `npm test` — Expected: todo PASS (incluido `tests/sw.test.js`).
- [ ] **Step 3:** Commit y `git push origin main`; esperar a que GitHub Pages compile ese commit; comprobar en la web: `sw.js` con `mj-v3`, ficheros nuevos 200, ranking abre sin errores.
