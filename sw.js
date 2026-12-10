// Service worker: guarda la app para que funcione sin conexión.
// Estrategia: red primero (para recibir actualizaciones) con respaldo en caché si no hay red o tarda > 3 s.
// Al cambiar ficheros, sube CACHE para forzar la recarga de la caché.
const CACHE = 'mj-v46';
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/icon.svg',
  'src/account.js',
  'src/firebase-config.js',
  'src/main.js',
  'src/core/audio.js',
  'src/core/music.js',
  'src/core/canvas.js',
  'src/core/fx.js',
  'src/core/input.js',
  'src/core/loop.js',
  'src/core/math.js',
  'src/core/online.js',
  'src/core/progress.js',
  'src/core/ranking-logic.js',
  'src/core/records-logic.js',
  'src/core/storage.js',
  'src/core/ui.js',
  'src/games/registry.js',
  'src/games/bricks/game.js',
  'src/games/bricks/levels.js',
  'src/games/bricks/logic.js',
  'src/games/memory/game.js',
  'src/games/memory/logic.js',
  'src/games/memory/level-logic.js',
  'src/games/memory/levels.js',
  'src/games/memory/levels-ui.js',
  'src/games/memory/shared.js',
  'src/games/memory/rival-draw.js',
  'src/games/catch/game.js',
  'src/games/catch/logic.js',
  'src/games/catch/level-logic.js',
  'src/games/catch/levels.js',
  'src/games/catch/boss-draw.js',
  'src/games/catch/world-draw.js',
  'src/games/slide/game.js',
  'src/games/slide/logic.js',
  'src/games/tower/game.js',
  'src/games/tower/logic.js',
  'src/games/tower/play.js',
  'src/games/kart/game.js',
  'src/games/kart/logic.js',
  'src/games/kart/bots.js',
  'src/games/kart/tracks.js',
  'src/games/kart/render.js',
  'src/games/kart/track-geo.js',
  'src/games/kart/render3d.js',
  'src/games/kart3d/game.js',
  'src/games/kart/net.js',
  'src/games/kart/ghost.js',
  'src/games/kart/shop.js',
  'src/games/kart/room.js',
  'src/games/kart/lobby.js',
  'src/games/kart/karts.png',
  'src/games/kart/decor.webp',
  'src/games/kart/items.webp',
  'src/vendor/three/three.module.js',
  'src/vendor/three/three.core.js',
  'src/vendor/three/LICENSE',
  'src/games/runner/game.js',
  'src/games/runner/logic.js',
  'src/games/runner/stage-logic.js',
  'src/games/runner/stages.js',
  'src/games/runner/progress.js',
  'src/games/runner/scene.js',
  'src/games/runner/stage-draw.js',
  'src/games/snake/bots.js',
  'src/games/snake/game.js',
  'src/games/snake/logic.js',
];
const NETWORK_TIMEOUT = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const fromNetwork = fetch(req).then((res) => {
        if (res.ok) cache.put(req, res.clone());
        return res;
      });
      const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT));
      try {
        const res = await Promise.race([fromNetwork, timeout]);
        if (res) return res;
      } catch {
        /* sin red: usamos la caché */
      }
      const cached = (await cache.match(req, { ignoreSearch: true })) ||
        (req.mode === 'navigate' ? await cache.match('index.html') : undefined);
      if (cached) return cached;
      return fromNetwork; // ni caché ni red rápida: esperar a la red
    })(),
  );
});
