# Login con Google y ranking por juego — diseño

## Para qué

Que los amigos y la familia del dueño de la app compitan entre ellos: cada uno entra con su cuenta y ve una tabla de los mejores por juego. Es un grupo de confianza, así que se busca **lo más sencillo**, no un sistema a prueba de tramposos.

- **Objetivos:** entrar con Google; elegir un nombre visible; ranking de los 10 mejores por juego con tu puesto; subir el récord solo al terminar una partida.
- **No objetivos:** amigos/grupos privados, rankings semanales, chat, perfiles con foto, juego en tiempo real.
- **Anti-objetivos (sería un fracaso aunque funcione):** que haga falta conexión o cuenta para jugar; que se publique el correo o la foto de alguien; que la app deje de funcionar sin conexión.

## Enfoques considerados

- **A. Firebase + «Entrar con Google»** — *elegido por el dueño.* Un toque, sin contraseñas, y la cuenta sigue al jugador si cambia de móvil. Contra: quien no tenga cuenta de Google no puede entrar. El dueño ya tiene cuenta de Firebase.
- B. Solo apodo sin cuenta (descartado: se pierde al cambiar de móvil y cualquiera puede usar el apodo de otro).
- C. Correo y contraseña (descartado: registro y recuperación de contraseña, lo menos sencillo para la familia).

## Cómo funciona (decidido)

- **Jugar no cambia.** Sin entrar y sin conexión todo sigue igual; los récords locales siguen guardándose en el dispositivo.
- **Entrar:** botón «Entrar con Google» en la cabecera del menú. Al entrar por primera vez se pide el **nombre visible** (propuesto: el nombre de pila de Google, editable, 1–20 caracteres). Una vez dentro, la cabecera muestra el nombre con opciones *Cambiar nombre* y *Salir*.
- **Ranking:** cada tarjeta del menú tiene un botón **🏆 Ranking** que abre la tabla de ese juego: los 10 mejores (puesto, nombre, puntuación), tu fila resaltada y, si no estás en el top 10, tu puesto debajo. Se puede ver sin haber entrado. Sin conexión muestra «Sin conexión».
- **Subir puntuaciones:** las cuatro partidas ya guardan su récord a través de `saveBest` (`src/core/storage.js`); ahí se engancha el envío: si hay sesión y la puntuación supera tu mejor marca en el servidor, se sube en segundo plano. Si falla (sin red), no molesta al jugador; se reintenta la próxima vez que se abra el menú con sesión.

## Datos y reglas (Firestore)

- `players/{uid}`: `{ name, updatedAt }`.
- `scores/{gameId}/entries/{uid}`: `{ name, score, updatedAt }`. Ranking = `orderBy('score','desc').limit(10)`; tu puesto = número de entradas con más puntos que tú + 1 (consulta de recuento).
- **No se guarda** ni el correo ni la foto de Google; solo el nombre elegido.
- Reglas (`firestore.rules` en el repositorio):
  - Leer el ranking: cualquiera.
  - Escribir: solo tu propio documento (`request.auth.uid == uid`), `gameId` de la lista de 4 juegos, `score` entero ≥ 0, menor que un tope generoso por juego, y **nunca menor** que el que ya tenías. `name` texto de 1–20 caracteres.
  - Esto frena errores y travesuras sencillas, no a alguien decidido a hacer trampas desde la consola del navegador. Aceptado: es para la familia.

## Restricciones

- Sin paso de compilación: el SDK de Firebase se carga como módulo desde el CDN oficial (`gstatic.com`), **sin bloquear el arranque**: con sesión previa se carga al abrir; sin sesión, se precarga en segundo plano 1,5 s después de abrir el menú (cambio durante la implementación: en iPhone, Safari solo deja abrir la ventana de Google si se abre en el mismo toque, sin esperar descargas). Sin red, la precarga falla en silencio y la app funciona igual. El service worker ya ignora las peticiones a otros dominios.
- Login con **ventana emergente** (`signInWithPopup`): la documentación de Firebase recomienda esta opción cuando la app no está alojada en Firebase Hosting (como aquí, en GitHub Pages), porque el inicio por redirección falla en navegadores con almacenamiento particionado.
- La configuración web de Firebase (apiKey, projectId…) va en `src/firebase-config.js`. Son identificadores públicos, no secretos; la seguridad la dan las reglas.

## Lo que tiene que hacer el dueño en la consola de Firebase

1. Crear (o elegir) un proyecto y añadir una **app web**; pasar su configuración (`firebaseConfig`).
2. *Authentication → Sign-in method*: activar **Google**.
3. *Authentication → Settings → Authorized domains*: añadir `adrianva1983.github.io` (`localhost` ya viene).
4. Crear la base de datos **Firestore** y pegar las reglas de `firestore.rules` en *Firestore → Reglas*.

## Decisiones mías (revisables)

- Récords que ya había en el dispositivo: al entrar por primera vez en ese dispositivo se suben al ranking. Si el móvil es compartido, podría subir un récord de otra persona; se acepta por sencillez.
- El ranking se abre desde el menú, no desde la pantalla de fin de partida (se puede añadir luego).
- La lógica pura (validar nombre, decidir si subir, calcular el puesto, mezclar récords locales) va en un módulo con tests; las llamadas a Firebase, en una capa fina sin tests automáticos y probada a mano.

## Riesgos conocidos

- En iPhone, con la app **instalada** en la pantalla de inicio, las ventanas emergentes de login pueden dar problemas. Si pasa, el plan B es entrar desde Safari normal (la sesión no se comparte con la app instalada) o probar el inicio por redirección. Se comprobará en un iPhone real si está disponible.
- El plan gratuito de Firestore sobra para un grupo familiar.
