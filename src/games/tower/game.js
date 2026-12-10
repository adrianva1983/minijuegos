// «Rascacielos»: torre de pisos en 3D. three.js pesa, así que el juego (play.js) se carga solo al abrirlo.
export default {
  id: 'tower',
  title: 'Rascacielos',
  description: 'Torre en 3D: suelta cada piso justo encima del anterior; lo que sobresale se cae. ¿Hasta dónde llegas?',
  emoji: '🏙️',
  start(root, ctx) {
    let destroy = null, closed = false;
    const msg = document.createElement('div');
    msg.className = 'kart3d-loading';
    msg.textContent = 'Cargando el 3D…';
    root.appendChild(msg);
    import('./play.js').then((m) => {
      msg.remove();
      if (!closed) destroy = m.startTower(root, ctx);
    }, () => { msg.textContent = 'No se pudo cargar el juego. Revisa la conexión.'; });
    return () => {
      closed = true;
      msg.remove();
      destroy?.();
    };
  },
};
