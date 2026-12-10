// «Rascacielos» en 3D (three.js, vista isométrica): dibujo y controles. Las reglas están en logic.js.
// Encima del WebGL va un canvas 2D transparente con los textos y las chispas.
import * as THREE from '../../vendor/three/three.module.js';
import { createTower, stepTower, drop, START } from './logic.js';
import { createCanvas } from '../../core/canvas.js';
import { createInput } from '../../core/input.js';
import { startLoop } from '../../core/loop.js';
import { createHud, showOverlay } from '../../core/ui.js';
import { saveBest, getBest } from '../../core/storage.js';
import { createParticles, createShake, createToasts } from '../../core/fx.js';
import { sfx, vibrate } from '../../core/audio.js';
import { makeRng } from '../../core/math.js';

const FH = 16; // alto de un piso (losas finas: la torre sube rápido)
const CELL = 20; // ancho de cada ventana (con su trozo de fachada)
/** Color de cada piso: el tono avanza poco a poco, así la torre hace un degradado. */
const floorColor = (i) => new THREE.Color().setHSL(((200 + i * 5) % 360) / 360, 0.62, 0.6);
// Cielo según la altura (en pisos): arriba y abajo del degradado. Día, atardecer, noche y espacio.
const SKY = [[0, '#5bb8ff', '#cdeeff'], [30, '#ff8f5a', '#ffd59e'], [60, '#2b2a6b', '#7a5aa8'], [95, '#07071f', '#1f1c52']];
const DIR = new THREE.Vector3(1, 0.86, 1).normalize(); // desde dónde mira la cámara

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const A = hex(a), B = hex(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
};
function skyAt(h) {
  let k = 0;
  while (k < SKY.length - 1 && h > SKY[k + 1][0]) k++;
  if (k === SKY.length - 1) return [SKY[k][1], SKY[k][2]];
  const [h0, t0, b0] = SKY[k], [h1, t1, b1] = SKY[k + 1];
  const t = Math.min(1, Math.max(0, (h - h0) / (h1 - h0)));
  return [mix(t0, t1, t), mix(b0, b1, t)];
}

/** Textura de fachada en blanco y gris (el material le da el color del piso): una franja de ventana. */
function facadeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#e6e6ee';
  g.fillRect(0, 54, 64, 10);
  g.fillStyle = '#7d86a8';
  g.fillRect(12, 16, 40, 30);
  g.fillStyle = '#b9c1dc';
  g.fillRect(12, 16, 40, 7);
  g.fillStyle = '#5f6788';
  g.fillRect(31, 16, 2, 30);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  return t;
}

export function startTower(root, { exit }) {
  const canvas3d = document.createElement('canvas');
  canvas3d.className = 'tower-3d';
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: true, alpha: true });
  } catch {
    const close = showOverlay(root, { title: 'Sin 3D', text: 'Este dispositivo no puede mostrar el juego en 3D.', buttons: [{ label: 'Volver al menú', onClick: exit }] });
    return () => close();
  }
  root.appendChild(canvas3d);
  const view = createCanvas(root); // capa 2D encima (va después del WebGL)
  const input = createInput(root);
  const hud = createHud(root);
  const particles = createParticles(Math.random, 300);
  const shake = createShake();
  const toasts = createToasts();
  const debug = location.search.includes('debug');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7aa0, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(0.35, 1, 0.75);
  scene.add(sun);
  scene.add(sun.target);

  // Recursos que se liberan al salir
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const facade = keep(facadeTexture());
  // Un material por piso y uso (lateral, tejado), creados según hacen falta
  const mats = new Map();
  const matsFor = (i) => {
    if (!mats.has(i)) {
      const c = floorColor(i);
      mats.set(i, [keep(new THREE.MeshLambertMaterial({ map: facade, color: c })), keep(new THREE.MeshLambertMaterial({ color: c.clone().lerp(new THREE.Color(0xffffff), 0.18) }))]);
    }
    return mats.get(i);
  };

  // Suelo: una isla flotante de césped con tierra por los lados, la acera de la base y árboles
  const ground = new THREE.Group();
  scene.add(ground);
  const dirt = keep(new THREE.MeshLambertMaterial({ color: 0x9a6b45 }));
  const lawn = keep(new THREE.MeshLambertMaterial({ color: 0x5cbf5c }));
  const island = new THREE.Mesh(keep(new THREE.BoxGeometry(250, 40, 250)), [dirt, dirt, lawn, dirt, dirt, dirt]);
  island.position.y = -28;
  const under = new THREE.Mesh(keep(new THREE.BoxGeometry(190, 30, 190)), dirt);
  under.position.y = -60;
  const walk = new THREE.Mesh(keep(new THREE.BoxGeometry(START + 40, 8, START + 40)), keep(new THREE.MeshLambertMaterial({ color: 0xcfc8d8 })));
  walk.position.y = -4;
  ground.add(island, under, walk);
  const trunkGeo = keep(new THREE.CylinderGeometry(2.5, 3, 14, 6));
  const leafGeo = keep(new THREE.SphereGeometry(11, 10, 8));
  const trunkMat = keep(new THREE.MeshLambertMaterial({ color: 0x7a5230 }));
  const leafMat = keep(new THREE.MeshLambertMaterial({ color: 0x3fa34d }));
  const rng = makeRng(11);
  for (const [x, z] of [[-95, -30], [-95, 45], [-40, -95], [40, -95], [100, -55], [100, 95], [-100, 100], [95, 30]]) {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 7;
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.y = 20;
    leaf.scale.setScalar(0.8 + rng() * 0.5);
    t.add(trunk, leaf);
    t.position.set(x, -8, z);
    ground.add(t);
  }
  // Nubes a distintas alturas, alrededor (se van quedando abajo al subir)
  const cloudGeo = keep(new THREE.SphereGeometry(1, 10, 8));
  const cloudMat = keep(new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
  const clouds = [];
  for (let i = 0; i < 16; i++) {
    const c = new THREE.Group();
    const r = 14 + rng() * 14;
    for (const [dx, dy, s] of [[0, 0, 1.4], [r * 1.1, -2, 1], [-r * 1.1, -3, 0.9], [r * 0.3, r * 0.5, 0.9]]) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.position.set(dx, dy, 0);
      m.scale.set(r * s, r * s * 0.6, r * s * 0.8);
      c.add(m);
    }
    const ang = rng() * Math.PI * 2, dist = 230 + rng() * 200;
    c.position.set(Math.cos(ang) * dist, 120 + i * 80 + rng() * 50, Math.sin(ang) * dist);
    c.userData.v = 4 + rng() * 6;
    scene.add(c);
    clouds.push(c);
  }

  // Pisos
  const tower = new THREE.Group();
  scene.add(tower);
  /** Caja de un piso, con las ventanas repartidas según su tamaño. Caras: +x, -x, +y, -y, +z, -z. */
  function floorMesh(b, i) {
    const geo = new THREE.BoxGeometry(b.w, FH, b.d);
    const uv = geo.attributes.uv;
    for (let f = 0; f < 6; f++) {
      const span = f < 2 ? b.d : b.w;
      if (f === 2 || f === 3) continue;
      for (let v = 0; v < 4; v++) uv.setX(f * 4 + v, uv.getX(f * 4 + v) * Math.max(1, Math.round(span / CELL)));
    }
    const [side, roof] = matsFor(i);
    const m = new THREE.Mesh(geo, [side, side, roof, roof, side, side]);
    m.position.set(b.x, i * FH + FH / 2, b.z);
    m.userData.i = i;
    return m;
  }
  // Destello al acertar justo: un marco blanco sobre el piso que se agranda y se apaga
  const ringMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
  let rings = [];
  function addRing(b, y) {
    const shape = new THREE.Shape();
    const W = b.w / 2 + 3, D = b.d / 2 + 3, k = 2.2;
    shape.moveTo(-W, -D); shape.lineTo(W, -D); shape.lineTo(W, D); shape.lineTo(-W, D); shape.lineTo(-W, -D);
    const hole = new THREE.Path();
    hole.moveTo(-W + k, -D + k); hole.lineTo(-W + k, D - k); hole.lineTo(W - k, D - k); hole.lineTo(W - k, -D + k); hole.lineTo(-W + k, -D + k);
    shape.holes.push(hole);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), ringMat.clone());
    m.position.set(b.x, y + 0.3, b.z);
    scene.add(m);
    rings.push({ m, t: 0 });
  }
  // Puerta en la base
  const door = new THREE.Mesh(keep(new THREE.BoxGeometry(20, 13, 2)), keep(new THREE.MeshLambertMaterial({ color: 0x3b2f5c })));

  let s, curMesh = null, falling = [], perfects = 0, started = false, endT = -1, closeOverlay = null, newRecord = false;
  let camY = 0, alt = 0, t = 0, sky = '';

  const clearMeshes = () => {
    for (const m of tower.children) m.geometry.dispose();
    tower.clear();
    for (const f of falling) { scene.remove(f.mesh); f.mesh.geometry.dispose(); }
    falling = [];
    if (curMesh) { scene.remove(curMesh); curMesh.geometry.dispose(); curMesh = null; }
    for (const r of rings) { scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); }
    rings = [];
  };
  const syncCur = () => {
    if (curMesh) { scene.remove(curMesh); curMesh.geometry.dispose(); curMesh = null; }
    if (s.over) return;
    curMesh = floorMesh(s.cur, s.blocks.length);
    scene.add(curMesh);
  };
  const updateHud = () => hud.set(`🏙️ ${s.floors} pisos · Récord: ${getBest('tower')}`);

  const reset = () => {
    clearMeshes();
    s = createTower();
    const base = floorMesh(s.blocks[0], 0);
    tower.add(base);
    door.position.set(0, 6.5, START / 2 + 1);
    tower.add(door);
    door.userData.i = 0;
    perfects = 0;
    started = false;
    endT = -1;
    newRecord = false;
    camY = 0;
    alt = 0;
    particles.clear();
    syncCur();
    updateHud();
  };
  if (debug) {
    window.__tower = () => s; // solo para pruebas
    window.__tower3d = () => ({ scene, camera, curMesh });
  }

  /** Punto del mundo -> píxeles de la capa 2D. */
  const v3 = new THREE.Vector3();
  const toScreen = (x, y, z) => {
    v3.set(x, y, z).project(camera);
    return [(v3.x + 1) / 2 * view.width, (1 - v3.y) / 2 * view.height];
  };

  const addFalling = (p, i, kick) => {
    const mesh = floorMesh(p, i);
    scene.add(mesh);
    falling.push({ mesh, vy: 0, vx: kick.x, vz: kick.z, rx: kick.z * 0.02, rz: -kick.x * 0.02 });
  };

  const onDrop = () => {
    if (s.over || closeOverlay) return;
    started = true;
    const c = s.cur, ax = c.axis, dirSign = Math.sign(c[ax] - s.blocks[s.blocks.length - 1][ax]) || 1;
    const r = drop(s);
    const y = s.blocks.length - 1;
    if (r.kind === 'miss') {
      addFalling(r.piece, r.piece.y, { x: ax === 'x' ? dirSign * 40 : 0, z: ax === 'z' ? dirSign * 40 : 0 });
      if (curMesh) { scene.remove(curMesh); curMesh.geometry.dispose(); curMesh = null; }
      sfx('lose');
      vibrate([40, 40, 80]);
      shake.add(10);
      endT = 0;
      newRecord = saveBest('tower', s.score);
      updateHud();
      return;
    }
    const top = s.blocks[y];
    tower.add(floorMesh(top, y));
    if (r.kind === 'perfect') {
      perfects++;
      sfx('match');
      vibrate(15);
      const yy = (y + 1) * FH;
      for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [px, py] = toScreen(top.x + cx * top.w / 2, yy, top.z + cz * top.d / 2);
        particles.burst(px, py, { count: 8, color: '#fff6c4', speed: 130, life: 0.5, size: 3 });
      }
      addRing(top, yy);
      toasts.show(s.combo >= 2 ? `¡Perfecto! ×${s.combo}` : '¡Perfecto!', s.combo >= 3 ? '#ffd54f' : '#f4f1ff', 1.1);
    } else {
      sfx('brick');
      vibrate(8);
      addFalling(r.piece, y, { x: ax === 'x' ? dirSign * 30 : 0, z: ax === 'z' ? dirSign * 30 : 0 });
    }
    syncCur();
    updateHud();
  };
  input.onPress(() => onDrop());

  let hw = 200, hh = 300;
  const layout = () => {
    const w = view.width, h = view.height;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    hh = Math.max(175, 190 / aspect);
    hw = hh * aspect;
    camera.left = -hw;
    camera.right = hw;
    camera.top = hh;
    camera.bottom = -hh;
    camera.updateProjectionMatrix();
  };
  view.onResize(layout);
  layout();

  const update = (dt) => {
    t += dt;
    if (!s.over) stepTower(s, started || s.floors ? dt : dt * 0.6); // antes del primer toque, más despacio
    if (curMesh) curMesh.position.set(s.cur.x, s.blocks.length * FH + FH / 2, s.cur.z);
    camY += (s.blocks.length * FH - camY) * Math.min(1, dt * 4);
    alt += (s.floors - alt) * Math.min(1, dt * 2);
    for (const f of falling) {
      f.vy -= 700 * dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.rotation.x += f.rx * dt * 60 * 0.05;
      f.mesh.rotation.z += f.rz * dt * 60 * 0.05;
    }
    falling = falling.filter((f) => {
      if (f.mesh.position.y > camY - 1500) return true;
      scene.remove(f.mesh);
      f.mesh.geometry.dispose();
      return false;
    });
    for (const c of clouds) {
      c.position.x += c.userData.v * dt;
      if (c.position.x > 520) c.position.x = -520;
    }
    rings = rings.filter((r) => {
      r.t += dt;
      const k = r.t / 0.55;
      r.m.scale.set(1 + k * 0.35, 1, 1 + k * 0.35);
      r.m.material.opacity = Math.max(0, 1 - k);
      if (k < 1) return true;
      scene.remove(r.m);
      r.m.geometry.dispose();
      r.m.material.dispose();
      return false;
    });
    particles.update(dt);
    shake.update(dt);
    toasts.update(dt);
    if (endT >= 0) {
      endT += dt;
      if (endT > 1.1 && !closeOverlay) {
        const best = getBest('tower');
        closeOverlay = showOverlay(root, {
          title: newRecord ? '¡Nuevo récord!' : '¡Se cayó!',
          text: `🏙️ ${s.floors} pisos · ✨ ${perfects} perfectos\n${s.score} puntos` + (newRecord ? '' : `\nRécord: ${best}`),
          buttons: [
            { label: 'Otra vez', onClick: () => { closeOverlay = null; reset(); } },
            { label: 'Volver al menú', onClick: exit },
          ],
        });
      }
    }
  };

  const render = () => {
    const [top, bottom] = skyAt(alt);
    const bg = `linear-gradient(${top}, ${bottom})`;
    if (bg !== sky) { canvas3d.style.background = bg; sky = bg; }
    // La cámara mira al piso que se mueve, que queda algo por encima del centro de la pantalla.
    const off = shake.offset();
    const look = new THREE.Vector3(off.x * 0.6, camY - hh * 0.22 + off.y * 0.6, -off.x * 0.6);
    camera.position.copy(look).addScaledVector(DIR, 1500);
    camera.lookAt(look);
    sun.target.position.copy(look);
    sun.position.copy(look).add(new THREE.Vector3(160, 400, 300));
    renderer.render(scene, camera);

    const { ctx, width: w, height: h } = view;
    ctx.clearRect(0, 0, w, h);
    particles.draw(ctx);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `900 ${Math.round(Math.min(72, Math.max(44, h / 11)))}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.shadowColor = 'rgba(20,10,50,0.35)';
    ctx.shadowBlur = 8;
    ctx.fillText(String(s.score), w / 2, Math.max(120, h * 0.17));
    ctx.shadowBlur = 0;
    toasts.draw(ctx, w / 2, Math.max(160, h * 0.24), Math.round(Math.min(26, Math.max(18, w / 22))));
    if (!started && !s.floors) {
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(Math.min(22, Math.max(15, w / 28)))}px system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10,8,28,0.75)';
      const msg = 'Toca para soltar el piso (o pulsa espacio)';
      ctx.strokeText(msg, w / 2, h * 0.82);
      ctx.fillStyle = '#fff';
      ctx.fillText(msg, w / 2, h * 0.82);
    }
  };

  reset();
  const stop = startLoop(update, render);

  return () => {
    stop();
    closeOverlay?.();
    clearMeshes();
    for (const d of disposables) d.dispose?.();
    renderer.dispose();
    canvas3d.remove();
    input.destroy();
    hud.destroy();
    view.destroy();
    if (debug) {
      delete window.__tower;
      delete window.__tower3d;
    }
  };
}

