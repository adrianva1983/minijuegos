# MiniJuegos — Diseño

Fecha: 2026-12-03

## Intención

Una app de minijuegos que funcione en ordenador y en móvil, con juegos **propios**
inspirados en los géneros de webs como minijuegos.com. No se copia código, gráficos,
nombres ni personajes de juegos existentes: solo se comparten mecánicas de género.

El usuario no ha dicho todavía si es para uso personal o para publicar. Esta primera
versión se diseña para que sirva para ambas cosas sin rehacerla.

## Objetivos

- Un menú principal con 4 minijuegos para un jugador.
- Funciona en navegador de ordenador (ratón/teclado) y de móvil (táctil).
- Instalable como app (PWA: icono en inicio, pantalla completa) y jugable sin internet.
- Cada juego guarda la mejor puntuación en el dispositivo.
- Interfaz en español.

## No-objetivos (por ahora)

- Multijugador online, cuentas de usuario, rankings globales.
- Publicidad, compras, publicación en tiendas (se podrá empaquetar después con Capacitor).
- Sonido elaborado (como mucho efectos simples generados por código).

## Anti-objetivos

- Cualquier parecido con nombre, logotipo, arte o niveles de un juego concreto existente.
- Que en móvil haya que hacer zoom, la página se desplace al jugar o los controles no respondan.

## Enfoque (elegido)

Aplicación web estática instalable (PWA), JavaScript sin frameworks, Canvas 2D.

Alternativas consideradas:
- **Motor de juegos (Phaser, Godot):** más potente, pero añade peso y curva de aprendizaje
  para juegos tan simples.
- **Apps nativas por plataforma:** multiplica el trabajo; descartado.

## Juegos

1. **Serpiente en la arena** — mundo grande con cámara que sigue al jugador. La serpiente
   apunta hacia el ratón/dedo; mantener pulsado = turbo (gasta longitud). Come orbes para
   crecer. Serpientes controladas por el ordenador; si tu cabeza toca el cuerpo de otra,
   mueres y dejas orbes. Puntuación = longitud.
2. **Rompebloques** — pala controlada con ratón/dedo/flechas, bola, niveles de ladrillos,
   mejoras que caen (pala ancha, multibola, vida extra). 3 vidas.
3. **Corredor sin fin** — personaje que corre solo; toque/espacio para saltar
   (doble salto). Obstáculos aleatorios y velocidad creciente. Puntuación = distancia.
4. **Parejas** — cartas boca abajo con símbolos; encontrar parejas. Niveles con más
   cartas; puntuación según intentos y tiempo.

## Estructura técnica

- `index.html`, `manifest.webmanifest`, `sw.js` (service worker con caché de todos los ficheros), iconos.
- `src/main.js` — menú y cambio entre juegos.
- `src/core/` — bucle de juego, ajuste del canvas a la pantalla (con alta densidad de píxeles),
  entrada unificada (ratón/táctil/teclado), almacenamiento de récords.
- `src/games/<juego>/` — cada juego separa **lógica pura** (testeable en Node) de **dibujo**.
- Tests con `node:test` sobre la lógica pura (colisiones, puntuación, reglas).
- Servidor local para desarrollo: script de Node sin dependencias.

## Decisiones dejadas al constructor

Paleta de colores, nombres finales de los juegos en el menú, ajuste de dificultad,
cantidad de niveles del rompebloques.
