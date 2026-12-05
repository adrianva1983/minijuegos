# Parejas: mundos con rivales (diseño)

Fecha: 2026-12-05 · Juego: `src/games/memory/` (🃏 Parejas)

## Por qué

Ahora mismo Parejas es una sucesión de tableros al azar en la que no se puede perder: el reto consiste solo en ir sumando puntos. El usuario quiere juegos que **enganchen**. Corredor y Cesta Loca ya tienen mundos, estrellas y desbloqueo, y el usuario ha elegido para Parejas el enfoque **mundos con rivales**.

## Objetivos

- Un modo **🗺️ Mundos**: 3 mundos de 5 niveles. El nivel 5 de cada mundo es un **duelo contra un rival** que juega por turnos.
- Cada nivel tiene un límite de jugadas o de tiempo, así que **se puede perder**. Tiene además una misión y de 1 a 3 ★.
- **Cartas especiales** que cambian la forma de jugar y que se presentan mundo a mundo.
- Una dificultad que reta desde el mundo 1 sin ser imposible, comprobada con bots.
- Gráficos nuevos de Gemini: los retratos de los rivales, el dorso de las cartas y el fondo de cada mundo, y la cuadrícula de niveles.

## No objetivos

- Cambiar el modo actual. Pasa a llamarse **🃏 Clásico** y se queda **exactamente como está**: misma lógica (`memory/logic.js` no cambia), misma puntuación y mismo ranking (`saveBest('memory')`).
- Duelos en línea contra amigos, ranking por nivel o progreso en la nube.

## Anti-objetivos

- Que se pase sin pensar.
- Tableros imposibles: un límite que ni con memoria perfecta se puede cumplir.
- Que un tablero se pueda aprender de memoria entre intentos. Si el tablero fuera siempre el mismo, el segundo intento sería trivial.
- Rivales que recuerden a personajes de un juego, una serie o una marca.
- Que los puntos de Mundos lleguen al ranking.

## Restricciones

- JavaScript sin dependencias ni paso de compilación, y `node --test`.
- El tablero sigue siendo de botones HTML, como ahora: accesible y con las animaciones CSS actuales.
- Rendimiento en el móvil: si se dibuja con Canvas, nada de `shadowBlur` y los degradados se cachean; los emojis se dibujan con un `fillStyle` opaco.
- Los ficheros nuevos se añaden a `ASSETS` de `sw.js` y se sube `CACHE`.
- Todos los textos en castellano.

## Enfoques considerados

1. **Contrarreloj arcade.** Un solo modo infinito con barra de tiempo. Es sencillo, pero no da sensación de avanzar.
2. **Duelos sueltos contra la máquina.** Es el juego de mesa de siempre, pero sin novedades en las cartas.
3. **Mundos con rivales (elegido).** Niveles con límite, misión y estrellas, cartas especiales por mundo y un duelo al final de cada mundo. Es lo más variado y lo más coherente con Corredor y Cesta Loca.

## Diseño

### Menú

Al entrar en el juego sale un menú con tres opciones:

- **🗺️ Mundos**: una cuadrícula de 15 niveles agrupados por mundo, con número, nombre, ★ y 🔒. Los duelos se marcan con ⚔️. Reutiliza el estilo de la cuadrícula de Cesta Loca.
- **🃏 Clásico**: el juego de hoy, sin cambios.
- **Volver al menú**.

### Mundos *(decisión mía: nombres, temas y reparto)*

| Mundo | Cartas (tema) | Novedades que introduce | Rival |
|---|---|---|---|
| 1. **Granja** | animales de granja y fruta | límite de jugadas · 🃏 **comodín** · 🔍 **lupa** | **Ratón Despistado**: memoria floja |
| 2. **Fondo del mar** | animales marinos | límite de **tiempo** · 💣 **bomba** que cambia cartas de sitio | **Pulpo Listillo**: memoria media |
| 3. **Espacio** | planetas, cohetes y estrellas | **tríos** (tres cartas iguales) · cartas que se intercambian tras cada fallo | **Robot Memorión**: buena memoria |

### Tablero

- **Al azar en cada intento.** Las cartas y las especiales salen en otro sitio cada vez: así no se aprende el tablero, y repetir un nivel es jugarlo de nuevo.
- Lo que **sí es fijo** en cada nivel es la definición: cuántas parejas (o tríos) hay, qué especiales salen, el límite y la misión.
- La aleatoriedad usa un generador con semilla guardado en el estado, para que los tests puedan reproducir cualquier tablero.

### Reglas de un nivel normal

- Una **jugada** consiste en dar la vuelta a dos cartas, o a tres en los niveles de tríos.
- **Límite**:
  - En los mundos 1 y 3, N jugadas. Si se acaban, se pierde.
  - En el mundo 2, T segundos con una barra de tiempo. Si se acaban, se pierde.
- **Estrellas**:
  - ★ por superar el nivel;
  - ★ por cumplir la misión;
  - ★ por acabar dentro del «par», un número de jugadas más exigente que el límite.
- **Misiones**, una por nivel:
  - «Combo de N» (N parejas seguidas);
  - «Sin despistes»: no fallar nunca una pareja cuya compañera ya habías visto;
  - «Te sobran N jugadas»;
  - «Termina en T s».
- **Puntos**: los de `scoreFor` de hoy, más un extra por las jugadas o los segundos que sobren. Se guarda la mejor marca de cada nivel, solo en el dispositivo.

### Cartas especiales

Las cartas especiales son cartas sueltas, sin pareja, y desaparecen cuando se usan.

| Carta | Qué hace |
|---|---|
| 🃏 **Comodín** | Hace pareja con la otra carta de esa jugada: esa carta y su compañera se resuelven las dos. Si es la primera carta de la jugada, se espera a la segunda. |
| 🔍 **Lupa** | Al darle la vuelta se ven todas las cartas boca abajo durante 1,2 s. Gasta la jugada. |
| 💣 **Bomba** | Al darle la vuelta, 4 cartas boca abajo se intercambian de sitio con una animación que se ve, para que quien esté atento las pueda seguir. Gasta la jugada. |
| 🔀 **Intercambio** (mundo 3) | No es una carta, sino una regla del nivel: después de cada fallo, dos cartas boca abajo se cambian de sitio, también con animación visible. |

En los **tríos** se da la vuelta a hasta tres cartas por jugada. En cuanto dos de ellas no coinciden, es un fallo y la jugada acaba.

### Duelos (nivel 5 de cada mundo)

- Por turnos contra el rival. **Si aciertas, repites turno**, como en el juego de mesa. Gana quien junte más parejas.
- El número de parejas es impar, para que no haya empates. Las parejas que resuelve un comodín cuentan para quien lo usa.
- **Memoria del rival**:
  - recuerda cada carta que ve, la levante quien la levante, con una probabilidad p;
  - cada turno olvida algunas con una probabilidad f;
  - si recuerda dos cartas iguales, va a por ellas;
  - si no, levanta una carta desconocida y, si recuerda su compañera, la busca.

  Con eso juega de forma creíble y se equivoca a veces. p y f suben de un mundo a otro: Ratón < Pulpo < Robot.
- El turno del rival se juega con pausas visibles de unos 0,7 s por carta.
- Su **retrato** reacciona: pensando, contento cuando acierta y fastidiado cuando falla o cuando aciertas tú.
- **Estrellas del duelo**: ★ por ganar, ★ por la misión y ★ por ganar con ventaja de al menos N parejas.

### Desbloqueo y progreso

- Se usa `src/core/progress.js`, igual que en Cesta Loca, con la clave `mj:memory:levels`.
- El mundo 2 pide **6 ★** y el mundo 3 pide **18 ★**.
- No se llama a `saveBest`, así que nada de esto va al ranking.

### Dificultad comprobada con bots

Con Parejas, la suerte también cuenta, así que cada nivel se prueba con **200 tableros distintos**:

- **Bot de memoria perfecta**: tiene que superar el 100 % de los tableros de los niveles normales. Ese es el test de «nada es imposible»: el límite nunca puede estar por debajo de lo que exige el peor tablero con memoria perfecta. En los duelos tiene que ganar al menos el 85 %.
- **Bot «buen jugador»**: recuerda las últimas 8 cartas vistas. Tiene que superar al menos el 70 % de los niveles normales; es la referencia de una persona atenta.
- **Bot «despistado»**: recuerda solo las 2 últimas cartas. Tiene que perder la mayoría de los niveles, como mínimo un 80 % de los tableros, a partir del nivel 1-2.
- Los niveles de tiempo se comprueban convirtiendo las jugadas en segundos con un ritmo humano fijo, por ejemplo 2,2 s por jugada, más lo que duran las animaciones.

### Gráficos con Gemini

Se le piden a Gemini en Chrome:

- los **retratos de los 3 rivales**, con 3 o 4 expresiones (dibujo Canvas o SVG en `memory/rival-draw.js`);
- el **dorso de las cartas** y el **fondo** de cada mundo, en CSS;
- las cartas especiales;
- el HUD del duelo, con el marcador «Tú 3 – 2 Ratón».

Se revisa todo antes de integrarlo y se aplican las reglas de rendimiento.

### Ficheros *(propuesta; la organización final la decide quien construya)*

- `memory/levels.js`: los datos de los 15 niveles.
- `memory/level-logic.js`: el tablero con especiales, los límites, las misiones, los turnos del duelo y la memoria del rival. Es lógica pura, sin DOM.
- `memory/rival-draw.js`: los retratos.
- Cambios en `memory/game.js`: el menú, la cuadrícula, el HUD y las tarjetas de fin. Si crece demasiado, se separa en `memory/levels-ui.js`.
- Tests: `tests/memory-levels.test.js` y `tests/memory-bot.js`.

### Casos concretos *(decisiones mías)*

- Una carta especial usada como segunda carta de la jugada: la primera vuelve boca abajo y la jugada cuenta. Con el comodín no pasa, porque el comodín resuelve la pareja de la primera.
- Las especiales de un mundo pueden volver a salir en los mundos siguientes si el nivel las define. Un comodín en un nivel de tríos resuelve el trío entero.
- «Despiste»: fallar cuando la compañera de la primera carta ya se había visto boca arriba y sigue sin resolver.
- Mientras la lupa enseña las cartas o duran las animaciones de la bomba o del intercambio, el reloj de los niveles de tiempo se para y no se puede tocar.
- En los duelos, la lupa y la bomba también afectan al rival: cuando la lupa enseña las cartas, el rival las ve como cualquier otra carta, con su probabilidad p. Los duelos no tienen límite de jugadas.

## Lo que queda a quien construya

- Los números exactos de cada nivel: parejas, límite, par, misión, p y f del rival y la ventaja para la tercera ★. Se ajustan con los bots hasta que cumplan los porcentajes de arriba.
- Los símbolos concretos de cada tema y los nombres de los niveles.
