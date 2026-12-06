// Karts de «Derrape Total 3D», con el mismo aire de dibujo animado que los karts del 2D:
// casco grande y brillante, ruedas gordas, formas redondeadas y contorno negro grueso.
// Largo ~22 (+X hacia delante), ancho ~16 (eje Z), alto ~13 (+Y arriba), apoyado en y = 0.
// createKartModels(THREE, colors) → { make(colorIndex), update(group, s), dispose() }.
// s = { steer (positivo: gira a la izquierda, hacia +Y), drift (-1|0|1), spin (0..1), boost, roll, t }.
//
// Las piezas fijas se fusionan por material al crear el módulo (una sola vez para todos los karts), y el
// contorno es una copia hinchada de cada pieza que solo se ve por dentro («casco invertido»): un kart son
// unas 25 llamadas de dibujo.

export const OUTLINE_COLOR = 0x0d0f16;

/** Une varias geometrías indexadas en una sola (solo posición y normales). */
export function mergeGeometries(THREE, geos) {
  let vc = 0, ic = 0;
  for (const g of geos) { vc += g.attributes.position.count; ic += g.index.count; }
  const P = new Float32Array(vc * 3), N = new Float32Array(vc * 3), I = new Uint32Array(ic);
  let v = 0, i = 0;
  for (const g of geos) {
    P.set(g.attributes.position.array, v * 3);
    N.set(g.attributes.normal.array, v * 3);
    for (let k = 0; k < g.index.count; k++) I[i + k] = g.index.array[k] + v;
    v += g.attributes.position.count;
    i += g.index.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setIndex(new THREE.BufferAttribute(I, 1));
  return out;
}

/** Copia de la geometría con cada vértice empujado t hacia fuera (con normales suavizadas: sin grietas en las aristas). */
export function outlineGeometry(THREE, geo, t) {
  const g = geo.clone();
  const pos = g.attributes.position, nor = g.attributes.normal;
  const key = (i) => `${Math.round(pos.getX(i) * 400)},${Math.round(pos.getY(i) * 400)},${Math.round(pos.getZ(i) * 400)}`;
  const sum = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const a = sum.get(k) ?? [0, 0, 0];
    a[0] += nor.getX(i); a[1] += nor.getY(i); a[2] += nor.getZ(i);
    sum.set(k, a);
  }
  for (let i = 0; i < pos.count; i++) {
    const a = sum.get(key(i));
    const len = Math.hypot(a[0], a[1], a[2]) || 1;
    pos.setXYZ(i, pos.getX(i) + (a[0] / len) * t, pos.getY(i) + (a[1] / len) * t, pos.getZ(i) + (a[2] / len) * t);
  }
  pos.needsUpdate = true;
  return g;
}

export function createKartModels(THREE, colors) {
  const geometries = [];
  const materials = [];
  const regGeo = (g) => { geometries.push(g); return g; };
  const regMat = (m) => { materials.push(m); return m; };

  // Materiales compartidos: uno por color de carrocería y los comunes
  const lambert = (color, extra = {}) => regMat(new THREE.MeshLambertMaterial({ color, ...extra }));
  const bodyMaterials = colors.slice(0, 6).map((hex) => lambert(hex));
  const matDark = lambert(0x2a2e38);
  const matTire = lambert(0x30343e);
  const matRim = lambert(0xe6ebf2);
  const matWhite = lambert(0xf7f9fc);
  const matMetal = lambert(0xa3acba);
  const matVisor = lambert(0x0b101b, { emissive: 0x16284a });
  const matShine = regMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const matFlameOuter = lambert(0xff5900, { emissive: 0xd93800 });
  const matFlameInner = lambert(0xffea3b, { emissive: 0xffaa00 });
  const matOutline = regMat(new THREE.MeshBasicMaterial({ color: OUTLINE_COLOR, side: THREE.BackSide }));

  // ---------- Piezas fijas del cuerpo (en el sistema del cuerpo), fusionadas por material ----------
  const tmp = [];
  const mk = (geo) => { tmp.push(geo); return geo; };
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const matrix = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

  const bucket = { kart: [], dark: [], metal: [] };
  const outlines = [];
  /** Añade una pieza al cuerpo; si lleva grosor de contorno, también su contorno. */
  const part = (name, geo, m, t = 0) => {
    const g = mk(geo.clone()).applyMatrix4(m);
    bucket[name].push(g);
    if (t) outlines.push(mk(outlineGeometry(THREE, g, t)));
  };

  const ball = mk(new THREE.SphereGeometry(1, 16, 12));
  const box = (w, h, d) => mk(new THREE.BoxGeometry(w, h, d));
  const along = (geo, axis) => { // cilindros y cápsulas: de su eje Y al eje pedido
    if (axis === 'x') geo.rotateZ(Math.PI / 2);
    else if (axis === 'z') geo.rotateX(Math.PI / 2);
    return geo;
  };

  // Carrocería redondeada
  part('kart', ball, matrix(-0.8, 0.5, 0, 0, 0, 0, 7.6, 1.45, 4.3), 0.5); // bañera
  part('kart', ball, matrix(6.4, 0.2, 0, 0, 0, 0, 4.6, 1.2, 3.0), 0.5); // morro
  const pod = along(mk(new THREE.CapsuleGeometry(1.3, 5.5, 4, 10)), 'x');
  part('kart', pod, matrix(-0.6, 0.4, -5.0), 0.45); // pontones
  part('kart', pod, matrix(-0.6, 0.4, 5.0), 0.45);
  const bumper = along(mk(new THREE.CapsuleGeometry(0.8, 8.4, 4, 8)), 'z');
  part('kart', bumper, matrix(-9.3, -0.2, 0), 0.45); // parachoques trasero
  // Alerón
  part('kart', box(2.8, 0.7, 11.4), matrix(-8.7, 4.5, 0, 0, 0, 0.14), 0.45);
  part('kart', box(3.3, 2.2, 0.55), matrix(-8.7, 4.5, -5.8), 0.4);
  part('kart', box(3.3, 2.2, 0.55), matrix(-8.7, 4.5, 5.8), 0.4);
  part('dark', box(1.2, 2.6, 0.55), matrix(-8.2, 3.0, -2.4));
  part('dark', box(1.2, 2.6, 0.55), matrix(-8.2, 3.0, 2.4));
  // Motor y escapes: dos «ojos» redondos con aro claro, como en el dibujo
  part('dark', box(4.6, 3.2, 6.6), matrix(-7.0, 1.6, 0), 0.4);
  const exhaust = along(mk(new THREE.CylinderGeometry(1.2, 1.2, 2.0, 12)), 'x');
  const exhaustHole = along(mk(new THREE.CylinderGeometry(0.78, 0.78, 0.4, 10)), 'x');
  for (const z of [-1.95, 1.95]) {
    part('metal', exhaust, matrix(-9.6, 1.9, z), 0.3);
    part('dark', exhaustHole, matrix(-10.62, 1.9, z));
  }
  // Asiento, respaldo y volante
  part('dark', box(3.8, 0.8, 4.4), matrix(-1.5, 1.5, 0));
  part('dark', box(0.9, 3.6, 4.4), matrix(-3.3, 3.1, 0, 0, 0, 0.22));
  part('dark', mk(new THREE.CylinderGeometry(0.4, 0.5, 2.8, 6)), matrix(2.8, 2.6, 0, 0, 0, 0.65 + 0));
  part('dark', mk(new THREE.TorusGeometry(1.25, 0.3, 6, 12)), matrix(2.0, 3.8, 0, 0, Math.PI / 2 - 0.45, 0));

  const bodyGeo = {};
  for (const k of Object.keys(bucket)) bodyGeo[k] = regGeo(mergeGeometries(THREE, bucket[k]));
  const bodyOutlineGeo = regGeo(mergeGeometries(THREE, outlines));

  // ---------- Piloto: mono, brazos y un casco enorme con visera, franja y brillo ----------
  const driverParts = [], driverOutlines = [];
  const addDriver = (geo, m, t = 0) => {
    const g = mk(geo.clone()).applyMatrix4(m);
    driverParts.push(g);
    if (t) driverOutlines.push(mk(outlineGeometry(THREE, g, t)));
  };
  addDriver(mk(new THREE.CylinderGeometry(1.9, 2.3, 3.4, 10)), matrix(0, 0, 0, 0, 0, -0.1), 0.4);
  addDriver(box(2.4, 1.0, 1.0), matrix(1.6, 0.6, -1.7, 0.15, -0.25, -0.2), 0.3);
  addDriver(box(2.4, 1.0, 1.0), matrix(1.6, 0.6, 1.7, -0.15, 0.25, -0.2), 0.3);
  const driverGeo = regGeo(mergeGeometries(THREE, driverParts));
  const driverOutlineGeo = regGeo(mergeGeometries(THREE, driverOutlines));

  const R = 3.3;
  const geoHelmet = regGeo(new THREE.SphereGeometry(R, 18, 14));
  const geoHelmetOutline = regGeo(outlineGeometry(THREE, geoHelmet, 0.55));
  const geoStripe = regGeo(new THREE.TorusGeometry(R * 1.005, 0.42, 5, 16, Math.PI * 0.92));
  geoStripe.rotateZ(Math.PI * 0.04);
  const geoVisor = regGeo(new THREE.SphereGeometry(R * 1.035, 14, 8, -Math.PI * 0.4, Math.PI * 0.8, Math.PI * 0.3, Math.PI * 0.34));
  geoVisor.rotateY(Math.PI / 2);
  // Brillo del casco: una mancha blanca alargada sobre la parte de atrás (la que ve la cámara)
  const geoShine = regGeo(new THREE.SphereGeometry(1, 8, 6));
  const shineDir = new THREE.Vector3(-0.42, 0.78, -0.46).normalize();
  const shineM = new THREE.Matrix4().compose(
    shineDir.clone().multiplyScalar(R * 0.985), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), shineDir),
    new THREE.Vector3(0.62, 0.22, 1.25));
  geoShine.applyMatrix4(shineM);

  // ---------- Ruedas (eje de giro en Z): delanteras más finas, traseras más gordas ----------
  const wheelGeo = (r, w, rim) => {
    const tire = regGeo(new THREE.CylinderGeometry(r, r, w, 18).rotateX(Math.PI / 2));
    return {
      tire,
      line: regGeo(outlineGeometry(THREE, tire, 0.5)),
      rim: regGeo(new THREE.CylinderGeometry(rim, rim, w + 0.14, 10).rotateX(Math.PI / 2)),
      hub: regGeo(new THREE.CylinderGeometry(rim * 0.45, rim * 0.45, w + 0.3, 8).rotateX(Math.PI / 2)),
    };
  };
  const wheelF = wheelGeo(2.8, 2.7, 1.5);
  const wheelR = wheelGeo(3.4, 3.7, 1.9);

  // Llama del turbo (hacia -X), una por escape
  const geoFlameOut = regGeo(new THREE.ConeGeometry(1.5, 5.6, 8));
  geoFlameOut.rotateZ(Math.PI / 2);
  geoFlameOut.translate(-2.8, 0, 0);
  const geoFlameIn = regGeo(new THREE.ConeGeometry(0.85, 3.4, 6));
  geoFlameIn.rotateZ(Math.PI / 2);
  geoFlameIn.translate(-1.7, 0, 0);

  for (const g of tmp) g.dispose();

  const mesh = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  function make(colorIndex = 0) {
    const n = bodyMaterials.length;
    const matKart = bodyMaterials[((colorIndex % n) + n) % n];
    const root = new THREE.Group();
    root.name = 'kart';

    const body = new THREE.Group();
    body.name = 'body';
    body.position.set(0, 2.2, 0);
    root.add(body);
    mesh(body, bodyGeo.kart, matKart);
    mesh(body, bodyGeo.dark, matDark);
    mesh(body, bodyGeo.metal, matMetal);
    mesh(body, bodyOutlineGeo, matOutline);

    const driver = new THREE.Group();
    driver.name = 'driver';
    driver.position.set(-1.3, 3.1, 0);
    body.add(driver);
    mesh(driver, driverGeo, matWhite);
    mesh(driver, driverOutlineGeo, matOutline);

    const head = new THREE.Group();
    head.name = 'head';
    head.position.set(-0.1, 4.3, 0);
    driver.add(head);
    mesh(head, geoHelmet, matKart);
    mesh(head, geoStripe, matWhite);
    mesh(head, geoVisor, matVisor);
    mesh(head, geoShine, matShine);
    mesh(head, geoHelmetOutline, matOutline);

    const flame = new THREE.Group();
    flame.name = 'flame';
    flame.position.set(-10.9, 1.9, 0);
    flame.visible = false;
    body.add(flame);
    for (const z of [-1.95, 1.95]) {
      mesh(flame, geoFlameOut, matFlameOuter, 0, 0, z);
      mesh(flame, geoFlameIn, matFlameInner, 0, 0, z);
    }

    const wheel = (name, g, x, y, z) => {
      const pivot = new THREE.Group();
      pivot.name = name;
      pivot.position.set(x, y, z);
      const spinMesh = new THREE.Mesh(g.tire, matTire);
      spinMesh.add(new THREE.Mesh(g.rim, matRim));
      spinMesh.add(new THREE.Mesh(g.hub, matDark));
      spinMesh.add(new THREE.Mesh(g.line, matOutline));
      pivot.add(spinMesh);
      root.add(pivot);
      return { pivot, spinMesh };
    };
    const wFL = wheel('wheelFL', wheelF, 5.6, 2.8, -5.9);
    const wFR = wheel('wheelFR', wheelF, 5.6, 2.8, 5.9);
    const wRL = wheel('wheelRL', wheelR, -5.4, 3.4, -5.9);
    const wRR = wheel('wheelRR', wheelR, -5.4, 3.4, 5.9);

    // Referencias para update() sin crear objetos
    root.userData = {
      body, driver, head, flame,
      wheelFL: wFL.pivot, wheelFR: wFR.pivot,
      spinFL: wFL.spinMesh, spinFR: wFR.spinMesh, spinRL: wRL.spinMesh, spinRR: wRR.spinMesh,
      baseBodyY: 2.2,
    };
    return root;
  }

  function update(group, s) {
    const ud = group.userData;
    const steer = s.steer || 0, drift = s.drift || 0, spin = s.spin || 0, roll = s.roll || 0, t = s.t || 0;
    const boost = !!s.boost;

    ud.wheelFL.rotation.y = steer * 0.45;
    ud.wheelFR.rotation.y = steer * 0.45;
    ud.spinFL.rotation.z = -roll;
    ud.spinFR.rotation.z = -roll;
    ud.spinRL.rotation.z = -roll;
    ud.spinRR.rotation.z = -roll;

    // Inclinación hacia fuera de la curva y vibración del motor
    const targetRollX = steer * 0.085 + drift * 0.065;
    ud.body.rotation.x += (targetRollX - ud.body.rotation.x) * 0.22;
    ud.body.position.y = ud.baseBodyY + Math.sin(t * 16.0) * 0.09 + (boost ? Math.sin(t * 38.0) * 0.05 : 0);
    ud.body.rotation.z = boost ? 0.035 : 0;

    // La cabeza mira hacia la curva; en un trompo se tambalea
    if (spin > 0) {
      const wobble = Math.sin(spin * Math.PI * 6.0);
      ud.head.rotation.y = wobble * 0.55;
      ud.head.rotation.z = Math.cos(spin * Math.PI * 6.0) * 0.28;
      ud.head.rotation.x = wobble * 0.25;
      ud.driver.rotation.x = -wobble * 0.14;
    } else {
      // Mira hacia donde va a doblar (look: curva que viene) y, al girar o derrapar, hacia donde dobla.
      const yaw = Math.max(-1.15, Math.min(1.15, (s.look || 0) * 0.8 + steer * 0.6 + drift * 0.35));
      ud.head.rotation.y += (yaw - ud.head.rotation.y) * 0.2;
      ud.head.rotation.z = -yaw * 0.12;
      ud.head.rotation.x = yaw * 0.1;
      ud.driver.rotation.x = steer * 0.08;
    }

    ud.flame.visible = boost;
    if (boost) {
      const flicker = 0.82 + 0.33 * Math.sin(t * 52.0) * Math.cos(t * 31.0);
      const pulse = 0.9 + 0.18 * Math.sin(t * 44.0);
      ud.flame.scale.set(flicker, pulse, pulse);
    }
  }

  function dispose() {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    geometries.length = 0;
    materials.length = 0;
  }

  return { make, update, dispose };
}
