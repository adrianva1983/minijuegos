# Cesta Loca: mundos con jefes (diseño)

Fecha: 2026-12-05 · Juego: `src/games/catch/` (🧺 Cesta Loca)

## Por qué

Ahora mismo Cesta Loca solo consiste en aguantar hasta perder las 3 vidas: no hay objetivos, ni la sensación de avanzar, ni nada por descubrir. El usuario quiere juegos que **enganchen**. El Corredor ya ha pasado de «sin fin» a etapas con misiones, y le ha parecido bien una vez que se volvió difícil de verdad. Ahora le toca a Cesta Loca. El usuario ha elegido el enfoque **mundos con jefes**.

## Objetivos

- Un modo **🗺️ Mundos**: 3 mundos de 5 niveles cada uno. El nivel 5 de cada mundo es un **jefe**.
- Cada nivel tiene un objetivo, una misión y de 1 a 3 ★.
- **Frutas con comportamiento propio**: unas van en zigzag, otras rebotan en las paredes, otras pesan o se parten.
- **Poderes que caen**: cesta ancha, imán, cámara lenta y escudo.
- Una dificultad que **reta** desde el primer mundo, sin trampas imposibles.
- Gráficos nuevos de Gemini: jefes, fondos de mundo, poderes y cuadrícula de niveles.

## No objetivos

- Cambiar el modo infinito. Se queda **exactamente como está**: misma lógica, misma puntuación, mismo ranking (`saveBest('catch')`).
- Ranking por nivel, progreso en la nube o un editor de niveles.
- Controles nuevos. La cesta se mueve como ahora: con el dedo o el ratón (sigue al puntero) o con las flechas.

## Anti-objetivos

- Que sea tan fácil que se pase sin pensar, como le pasó al Corredor en su primera versión.
- Que haya momentos imposibles, por ejemplo dos frutas que caen a la vez demasiado separadas para cogerlas las dos.
- Jefes o personajes que recuerden a un juego comercial. Todo tiene que ser propio.
- Que los puntos del modo Mundos lleguen al ranking o toquen el récord del infinito.

## Restricciones

- JavaScript sin dependencias ni paso de compilación, Canvas 2D y `node --test`.
- Rendimiento en el móvil:
  - nada de `shadowBlur`;
  - los degradados se cachean y no se crean en cada fotograma;
  - los emojis se dibujan con un `fillStyle` opaco.
- Los ficheros nuevos se añaden a `ASSETS` de `sw.js` y se sube `CACHE`.
- Todos los textos en castellano. El mundo es vertical, 400 × 640, como ahora.

## Enfoques considerados

1. **Infinito con poderes.** Es lo más barato, pero cambia el ranking y no da sensación de avanzar.
2. **Niveles sin jefes.** Tiene progreso, pero le falta un clímax.
3. **Mundos con jefes (elegido).** Niveles con objetivo y estrellas, con un jefe al final de cada mundo que da un momento distinto.

## Diseño

### Menú

Al entrar en el juego sale un menú con tres opciones:

- **🗺️ Mundos**. Abre una cuadrícula con los 15 niveles, agrupados por mundo. Cada nivel muestra su número, su nombre, sus ★ y un 🔒 si está cerrado. Los jefes se marcan con 👑.
- **♾️ Infinito**: el juego de hoy, sin cambios.
- **Volver al menú**.

### Mundos *(decisión mía: nombres y reparto)*

| Mundo | Ambiente | Novedades que introduce | Jefe |
|---|---|---|---|
| 1. **Huerto** | Día (paisaje actual) | 🍇 zigzag · poderes ↔ cesta ancha y 🧲 imán | **Cuervo Glotón**: un cuervo con mochila que vuela de lado a lado y suelta fruta y bombas |
| 2. **Playa** | Atardecer | 🥥 rebota en las paredes · 🍉 pesada · poder 🐢 cámara lenta | **Gaviota Ladrona**: lanza en abanico y en ráfagas |
| 3. **Jardín de noche** | Noche con luciérnagas | 🍋 se parte en dos · bombas en zigzag · poder 🛡️ escudo | **Búho Brujo**: hace cortinas de bombas con un hueco y lanza en espiral |

### Reglas de un nivel normal

- **Objetivo**: coger N frutas. Una barra arriba marca el avance, y al llegar a N el nivel está superado.
- **Vidas**: 3. Igual que en el infinito, se pierde una al coger una bomba o al dejar caer una fruta.
- **El ritmo lo marca el nivel, no el tiempo**. Cada nivel define:
  - cada cuánto cae algo;
  - la velocidad;
  - la proporción de bombas;
  - qué frutas especiales y qué poderes pueden salir, y con qué peso.

  Cae de forma aleatoria pero **con semilla fija por nivel**, así que el nivel es siempre igual y se puede comprobar en los tests.
- **Oleadas** intercaladas para que haya picos de tensión:
  - **lluvia**: varias frutas seguidas;
  - **cortina**: una fila de bombas con un hueco donde cae una fruta;
  - **ráfaga**: tres objetos seguidos por la misma columna.
- **Misión**, una por nivel. Tipos:
  - «Racha de N»;
  - «Ninguna bomba»;
  - «Coge N ⭐»;
  - «Coge N 🍓» (una fruta concreta);
  - «No dejes caer ninguna»;
  - «Usa N poderes».
- **Estrellas**:
  - ★ por superar el nivel;
  - ★ por cumplir la misión;
  - ★ por acabar con las 3 vidas.
- **Puntos**: como en el infinito, más 100 por cada vida que te quede. Se guarda la mejor marca de cada nivel, solo en el dispositivo.

### Frutas especiales

| Fruta | Comportamiento | Puntos |
|---|---|---|
| 🍇 Uvas | Caen en zigzag: oscilan a los lados unos 60 px | 10 + racha |
| 🥥 Coco | Cae en diagonal y rebota en las paredes | 10 + racha |
| 🍉 Sandía | Cae un 50 % más deprisa | 30 + racha |
| 🍋 Limón | A media altura se parte en dos mitades que se separan. Cada mitad suma, pero perder una mitad **no** quita vida *(decisión mía, para que no sea injusto)* | 10 cada mitad |

Las bombas en zigzag del mundo 3 se mueven como las uvas.

### Poderes

Caen como un objeto más, dentro de una burbuja, y se cogen con la cesta. Si se te escapa uno, no pasa nada.

| Poder | Efecto | Duración |
|---|---|---|
| ↔ **Cesta ancha** | La cesta pasa a ser 1,6 veces más ancha | 8 s |
| 🧲 **Imán** | Las frutas que pasan a menos de 140 px se desvían hacia la cesta (las bombas no) | 8 s |
| 🐢 **Cámara lenta** | Todo cae al 55 % de su velocidad | 6 s |
| 🛡️ **Escudo** | Anula la siguiente bomba | Hasta que se gasta |

### Jefes

- El jefe vuela de lado a lado por la parte de arriba y lanza objetos en patrones. Tiene una barra de vida que **baja cada vez que coges una fruta que ha lanzado él**: «le vacías el saco». Cuando la barra llega a cero, el jefe ha sido derrotado.
- Cuando le queda poca vida se enfada: lanza más deprisa y mezcla patrones. Se nota porque cambia de cara o de color.
- Sigues teniendo 3 vidas, con las mismas reglas que en un nivel normal.
- Las estrellas son las de siempre. La misión de un jefe es «Ninguna bomba» o «Racha de N».

### Desbloqueo y progreso

- Los niveles se abren en orden.
- El **mundo 2 pide 6 ★** en total y el **mundo 3 pide 18 ★** *(decisión mía)*.
- Un nivel que ya has jugado no se vuelve a cerrar.
- Lo que hace falta para desbloquear lo hace ya `src/games/runner/progress.js`. Se generaliza a `src/core/progress.js` con la clave como parámetro, para que lo usen los dos juegos *(decisión mía)*:
  - Cesta Loca guarda en `mj:catch:levels`;
  - el Corredor sigue en `mj:runner:stages`.
- No se llama a `saveBest`, así que nada de esto va al ranking.

### Dificultad comprobada con bots (como en el Corredor)

- **Bot experto**: decide hacia dónde ir mirando todo lo que cae (la fruta más urgente que puede alcanzar, evitando bombas). Tiene que superar los 15 niveles.
- **Bot torpe**: sigue siempre a la fruta más baja y no esquiva las bombas. No debe pasar de los primeros niveles. La meta es que pierda desde el nivel 3 del mundo 1.
- **Test de imposibles**: dos frutas que tienen que entrar en la cesta casi a la vez nunca están más separadas de lo que la cesta puede recorrer en ese tiempo.

### Gráficos con Gemini

Se le piden a Gemini en Chrome:

- los 3 jefes, dibujados con Canvas en `catch/boss-draw.js`, con una cara normal y otra enfadada;
- los fondos de Playa y Jardín de noche;
- las burbujas de los poderes;
- el estilo de la cuadrícula de niveles.

Se revisa todo antes de integrarlo y se aplican las reglas de rendimiento de arriba.

### Ficheros *(propuesta; la organización final la decide quien construya)*

- `catch/levels.js`: los datos de los 15 niveles.
- `catch/level-logic.js`: las reglas de los modos Mundos y Jefe. Reutiliza las constantes de `logic.js`, que no cambia.
- `catch/boss-draw.js` y `catch/world-draw.js`.
- Cambios en `catch/game.js`: el menú, la cuadrícula, el HUD de nivel y las tarjetas de fin de nivel.
- `core/progress.js`.
- Tests: `tests/catch-levels.test.js` y `tests/catch-bot.js`.

## Lo que queda a quien construya

Los números exactos de cada nivel: N, ritmo, pesos y vida de los jefes. Se ajustan con los bots hasta que el experto gana y el torpe pierde.
