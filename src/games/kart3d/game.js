// «Derrape Total 3D»: el mismo juego de karts que Derrape Total, dibujado en 3D real (WebGL con three.js),
// con cuestas y curvas peraltadas. Tiene sus propios récords, ranking y salas online.
// three.js pesa: el dibujo 3D se carga solo al abrir este juego. Sin WebGL (o si falla la carga),
// se juega con el dibujo plano.
import { createKartGame } from '../kart/game.js';
import { TRACKS_3D, CUPS_3D } from '../kart/tracks.js';

const META = {
  id: 'kart3d',
  title: 'Derrape Total 3D',
  description: 'Derrape Total en 3D de verdad: cuestas, curvas peraltadas y la Copa Cometa, con puente, saltos y una espiral. Con sus propios récords y carreras online.',
  emoji: '🏁',
};

export default {
  ...META,
  start(root, ctx) {
    let destroy = null, closed = false;
    const msg = document.createElement('div');
    msg.className = 'kart3d-loading';
    msg.textContent = 'Cargando el 3D…';
    root.appendChild(msg);
    import('../kart/render3d.js')
      .then((m) => m.createRenderer3d, () => null)
      .then((render3d) => {
        msg.remove();
        if (closed) return;
        destroy = createKartGame({ ...META, prefix: 'mj:kart3d', room: 'kart3d', render3d, tracks3d: TRACKS_3D, cups3d: CUPS_3D }).start(root, ctx);
      });
    return () => {
      closed = true;
      msg.remove();
      destroy?.();
    };
  },
};
