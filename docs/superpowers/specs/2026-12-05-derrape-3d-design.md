# Derrape Total en 3D real: diseño

## Intención

El usuario quiere seguir mejorando Derrape Total, que es su juego favorito de la colección. Pide circuitos más complejos y un 3D de verdad. Concretamente quiere **puentes, saltos y espirales**. El falso 3D de ahora (suelo proyectado fila a fila desde un mapa cenital) no puede enseñar cuestas, puentes ni pistas que se cruzan, así que el 3D real es lo que permite esos circuitos.

## Objetivos

- Dibujar todo el juego en 3D real con WebGL: pista, terreno, decorado, karts, objetos y cielo.
- Dar a los 9 circuitos actuales cuestas suaves y curvas peraltadas según su tema.
- Añadir una copa nueva, **Copa Cometa**, con 3 circuitos hechos para el 3D: uno con puente, otro con saltos y otro con espiral.
- Hacer los karts como modelos 3D sencillos generados por código, con los 6 colores actuales y el piloto con casco. Se diseñan con Gemini y se revisan.
- Que vaya fluido en el móvil, con la calidad ajustándose sola.

## No objetivos

- Cambiar la física, los rivales, los objetos, el modo online, la contrarreloj o el garaje, más allá de lo necesario para la altura.
- Cuestas que cambien la velocidad en los 9 circuitos actuales. Allí la altura es solo visual, para que los récords, los fantasmas y la calibración de los bots sigan valiendo.
- Caídas al vacío y reaparición. Los puentes y las espirales llevan muros, y los saltos siempre aterrizan en la pista.

## Anti-objetivos (sería un fracaso aunque funcione)

- Que en el móvil vaya a tirones.
- Que una carrera online o un récord guardado se rompa al actualizar.
- Karts o circuitos que recuerden a un juego comercial concreto.

## Enfoques considerados

1. **3D real con WebGL y three.js** (elegido por el usuario). Es el único que permite puentes, espirales y saltos de verdad. three.js va copiado en el repositorio, sin herramientas de compilación ni dependencias de npm.
2. **Mejorar el falso 3D.** Es más barato, pero sin altura: los circuitos solo serían más retorcidos.
3. **WebGL escrito a mano sin librería.** Pesa menos, pero cuesta mucho más trabajo y es más fácil equivocarse. Lo descarté porque three.js resuelve cámara, mallas, niebla y texturas.

## Decisiones

### Dos entregas

- **Entrega A:** el 3D con los 9 circuitos actuales, más cuestas y peraltes solo visuales. Se publica.
- **Entrega B:** pistas a varios niveles (puentes, espirales y saltos) y la Copa Cometa. Se vuelve a publicar.

Si B se retrasa, el usuario ya tiene el 3D.

### Dibujo (entrega A)

- **Fichero nuevo `src/games/kart/render3d.js`** con la misma interfaz que `render.js` (`cam`, `resize`, `follow`, `project`, `draw`), para que `game.js` apenas cambie.
- **Ciclo de vida:**
  - Un solo `WebGLRenderer` para toda la sesión de juego; por circuito solo se rehace la escena.
  - Al volver al menú se liberan geometrías, materiales, texturas y el propio renderer.
  - Nunca se crea un contexto WebGL nuevo por carrera.
- **Capas:**
  - El canvas WebGL va debajo del canvas 2D actual.
  - El canvas 2D pasa a ser transparente y sigue dibujando partículas, líneas de velocidad, aura, bocadillos y HUD.
  - `project(x, y, z)` sirve para colocar esos efectos encima.
  - El temblor de pantalla también mueve la cámara 3D.
- **Pista:**
  - Malla de carretera generada desde la línea central, con altura y peralte, bordillos y línea de meta.
  - Terreno alrededor que sigue la altura de la pista.
  - Placas de turbo, obstáculos y barro con mallas sencillas.
- **Decorado:** los sprites actuales (`decor.webp`, `items.webp`) se usan como billboards (planos que miran a la cámara). Cajas de objeto, monedas, aceite y cohetes van como mallas pequeñas o billboards.
- **Cielo y niebla** por tema, con los colores que ya tiene cada `theme`.
- **Karts:**
  - Modelos low-poly generados por código: una geometría compartida y material por color.
  - Al girar, el piloto inclina la cabeza; al derrapar, el kart se tuerce.
  - Se diseñan con Gemini y se revisan con las reglas de rendimiento: nada creado en cada fotograma y materiales compartidos.
- **Rendimiento:**
  - Sin antialias y `pixelRatio` como máximo 1,5.
  - Sombras de mancha bajo los karts, en lugar de mapas de sombras.
  - Si los fotogramas pasan de cierto tiempo, se baja el `pixelRatio` automáticamente.
- **Alternativa:** si WebGL no está disponible, se usa `render.js` como hasta ahora y la Copa Cometa no aparece.

### three.js

- Se obtiene con `npm pack three` y se copian a `src/vendor/three/` los ficheros de la compilación ES que hagan falta: `three.module.min.js` y los que importe por ruta relativa, como `three.core.min.js`.
- No entra en `package.json` ni en `node_modules`.
- Esos ficheros van en `ASSETS` del service worker.
- Solo `render3d.js` importa three. Los tests de Node nunca lo cargan.
- La matemática pura (altura en un punto, vértices de la carretera, cruces) va en un módulo sin three, que sí se prueba.

### Altura en la lógica

- Los puntos de control aceptan una tercera coordenada de altura: `[x, y, h]`.
- `buildTrack` guarda `h` por punto muestreado.
- En la entrega B, la longitud se mide en 3D.
- **Test de oro.** Antes de tocar `logic.js`, una carrera con bots y semilla fija en 3 circuitos actuales guarda el orden de llegada, los tiempos finales y los tiempos por vuelta. Esos valores no pueden cambiar en ninguna entrega.

### Pistas a varios niveles (entrega B)

- **`nearest()`:**
  - Con pista o sin ella, desempata por altura: si la búsqueda completa encuentra varios candidatos, gana el más cercano en altura a la del kart.
  - Las salidas y los karts remotos pasan por el mismo camino.
- **Proximidad con altura.** Todas las comprobaciones de cercanía en `logic.js` y `bots.js` exigen además altura parecida:
  - choques entre karts;
  - obstáculos y barro;
  - placas de turbo;
  - cajas, monedas y aceite;
  - cohetes;
  - rebufo (`draftTarget`);
  - imán;
  - mirada de los bots.

  La tormenta afecta a todos y no cambia.
- **Muros:** los tramos marcados como `wall` (puentes y espirales) limitan `lateral` a la anchura de la pista.
- **Saltos:**
  - Las rampas `jumps: [fracción]` lanzan el kart con velocidad vertical.
  - En el aire no se gira ni se derrapa, y no se tocan obstáculos ni cajas.
  - Aterriza al llegar a la altura de la pista.
  - El kart tiene `z` y `vz`.
- **Pendiente:** en la Copa Cometa las cuestas pueden frenar o acelerar un poco. En los 9 circuitos actuales, no.
- **Online:**
  - El mensaje de estado del kart incluye `z`, o el `idx`, para que un kart remoto en un cruce no salte de nivel.
  - La sala lleva un número de versión del protocolo; un cliente antiguo no puede entrar en una sala nueva.
- **Fantasma:** guarda también `z`, para que los saltos se vean.

### Copa Cometa

Tres circuitos con nombres y temas originales:

| Circuito | Qué tiene | Tema |
|---|---|---|
| **Cañón del Eco** | Trazado en ocho que pasa por un puente sobre sí mismo | Roca rojiza y río |
| **Puerto Rampa** | Dos o tres rampas con salto entre muelles | Puerto con agua |
| **Torre Espiral** | Sube en espiral alrededor de una torre, cruza arriba y baja | Cielo de atardecer |

### Tests de las pistas nuevas

- **Altura en los cruces.** Para cada par de puntos cercanos en x,y pero lejanos en índice, la diferencia de altura supera la altura de la cámara más el grosor del tablero. Así la cámara no atraviesa el puente.
- **Pendiente máxima:** ningún tramo pasa de un límite.
- **Bots:**
  - Los bots terminan todos los circuitos nuevos.
  - Sus vueltas solo suben: no hay vueltas falsas ni restadas al pasar los cruces.
  - Ningún kart cambia de nivel en un cruce.
- **Saltos:** los karts aterrizan siempre en la pista.

## Lo que se deja al constructor

- Las alturas exactas de cada circuito actual. Deben ser suaves: la cámara siempre tiene que ver la pista por delante.
- Los colores y materiales concretos, y cuánto decorado se pone por circuito.
- La forma exacta de los karts, siempre que sean originales.
- Cómo se ve la copa nueva en el menú.

## Cambio del usuario: juego nuevo (5-12-2026)

El usuario pidió **mantener Derrape Total como está y crear un juego nuevo con el 3D**. Esto prevalece sobre lo anterior.

- **Juego nuevo «Derrape Total 3D»:**
  - id `kart3d`, en el menú junto a Derrape Total;
  - dibujo en 3D, los 9 circuitos con cuestas y peraltes, y la Copa Cometa (solo en este juego);
  - su propio ranking (`kart3d`) y sus propios datos en el dispositivo (prefijo `mj:kart3d-`): récords de vuelta, fantasmas, monedas y preferencias;
  - salas online separadas de las de Derrape Total.
- **Derrape Total no cambia:** se juega y se ve igual. Su física la protege el test de oro.
- **Código compartido:**
  - `kart/game.js` pasa a ser una fábrica `createKartGame(opciones)`, usada por los dos juegos: claves de guardado, id, título, circuitos y copas, y tipo de dibujo;
  - `kart/tracks.js` mantiene `TRACKS` y `CUPS` (los 9 y las 3 copas) y añade `TRACKS_3D` y `CUPS_3D` con la Copa Cometa al final; los índices de los 9 no cambian;
  - la lógica busca los circuitos en `TRACKS_3D`.
- **Ranking:** añadir `kart3d` a `GAME_IDS` y a `firestore.rules` (publicar las reglas con la CLI de Firebase).
- **Sin WebGL:** el juego 3D usa el dibujo plano y oculta la Copa Cometa.
