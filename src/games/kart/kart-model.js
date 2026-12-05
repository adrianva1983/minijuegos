// Karts low-poly de «Derrape Total» en 3D (diseño de Gemini, revisado).
// Largo ~22 (+X hacia delante), ancho ~14 (eje Z), alto ~13 (+Y arriba), apoyado en y = 0.
// createKartModels(THREE, colors) → { make(colorIndex), update(group, s), dispose() }.
// s = { steer (positivo: gira a la izquierda, hacia +Y), drift (-1|0|1), spin (0..1), boost, roll, t }.

export function createKartModels(THREE, colors) {
  const geometries = [];
  const materials = [];
  const regGeo = (g) => { geometries.push(g); return g; };
  const regMat = (m) => { materials.push(m); return m; };

  // Materiales compartidos: uno por color de carrocería y los comunes
  const bodyMaterials = colors.slice(0, 6).map((hex) => regMat(new THREE.MeshLambertMaterial({ color: hex, flatShading: true })));
  const matDark = regMat(new THREE.MeshLambertMaterial({ color: 0x22262e, flatShading: true }));
  const matTire = regMat(new THREE.MeshLambertMaterial({ color: 0x191b20, flatShading: true }));
  const matRim = regMat(new THREE.MeshLambertMaterial({ color: 0xe6ebf2, flatShading: true }));
  const matWhite = regMat(new THREE.MeshLambertMaterial({ color: 0xf7f9fc, flatShading: true }));
  const matMetal = regMat(new THREE.MeshLambertMaterial({ color: 0x8d96a5, flatShading: true }));
  const matVisor = regMat(new THREE.MeshLambertMaterial({ color: 0x0b101b, emissive: 0x142238 }));
  const matFlameOuter = regMat(new THREE.MeshLambertMaterial({ color: 0xff5900, emissive: 0xd93800, flatShading: true }));
  const matFlameInner = regMat(new THREE.MeshLambertMaterial({ color: 0xffea3b, emissive: 0xffaa00, flatShading: true }));

  // Geometrías compartidas
  const geoTub = regGeo(new THREE.BoxGeometry(14.5, 2.2, 8.2));
  const geoNose = regGeo(new THREE.CylinderGeometry(3.8, 4.1, 2.1, 10));
  geoNose.scale(1.25, 1.0, 1.0);
  const geoBumper = regGeo(new THREE.TorusGeometry(3.9, 0.55, 5, 10, Math.PI));
  geoBumper.rotateX(Math.PI / 2);
  geoBumper.rotateY(-Math.PI / 2);
  const geoSidePod = regGeo(new THREE.BoxGeometry(7.2, 1.8, 2.1));
  const geoEngine = regGeo(new THREE.BoxGeometry(4.2, 2.8, 5.4));
  const geoWingBlade = regGeo(new THREE.BoxGeometry(2.6, 0.45, 9.8));
  const geoWingEndplate = regGeo(new THREE.BoxGeometry(3.0, 1.7, 0.35));
  const geoWingStrut = regGeo(new THREE.BoxGeometry(1.1, 2.2, 0.4));
  const geoExhaust = regGeo(new THREE.CylinderGeometry(0.55, 0.65, 3.2, 7));
  geoExhaust.rotateZ(-Math.PI / 2 + 0.32);
  const geoSeatBase = regGeo(new THREE.BoxGeometry(3.8, 0.8, 4.4));
  const geoSeatBack = regGeo(new THREE.BoxGeometry(0.9, 3.6, 4.4));
  const geoSteerCol = regGeo(new THREE.CylinderGeometry(0.32, 0.4, 2.8, 6));
  geoSteerCol.rotateZ(0.65);
  const geoSteerWheel = regGeo(new THREE.TorusGeometry(1.15, 0.25, 5, 10));
  geoSteerWheel.rotateY(Math.PI / 2 - 0.45);

  // Ruedas (eje de giro en Z): delanteras más finas, traseras más gordas
  const geoTireF = regGeo(new THREE.CylinderGeometry(2.5, 2.5, 2.3, 12));
  geoTireF.rotateX(Math.PI / 2);
  const geoRimF = regGeo(new THREE.CylinderGeometry(1.35, 1.35, 2.42, 8));
  geoRimF.rotateX(Math.PI / 2);
  const geoHubF = regGeo(new THREE.BoxGeometry(1.8, 0.45, 2.52));
  const geoTireR = regGeo(new THREE.CylinderGeometry(3.0, 3.0, 3.1, 12));
  geoTireR.rotateX(Math.PI / 2);
  const geoRimR = regGeo(new THREE.CylinderGeometry(1.65, 1.65, 3.22, 8));
  geoRimR.rotateX(Math.PI / 2);
  const geoHubR = regGeo(new THREE.BoxGeometry(2.2, 0.55, 3.32));

  // Piloto: mono, brazos y casco con visera y franja blanca
  const geoTorso = regGeo(new THREE.CylinderGeometry(1.65, 2.0, 3.3, 8));
  const geoArm = regGeo(new THREE.BoxGeometry(2.3, 0.85, 0.85));
  const geoHelmet = regGeo(new THREE.SphereGeometry(2.35, 12, 9));
  const geoStripe = regGeo(new THREE.TorusGeometry(2.32, 0.26, 4, 12, Math.PI * 0.92));
  geoStripe.rotateZ(Math.PI * 0.04);
  const geoVisor = regGeo(new THREE.SphereGeometry(2.41, 10, 6, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.34, Math.PI * 0.3));
  geoVisor.rotateY(Math.PI / 2);

  // Llama del turbo (hacia -X)
  const geoFlameOut = regGeo(new THREE.ConeGeometry(1.35, 5.2, 7));
  geoFlameOut.rotateZ(Math.PI / 2);
  geoFlameOut.translate(-2.6, 0, 0);
  const geoFlameIn = regGeo(new THREE.ConeGeometry(0.75, 3.1, 6));
  geoFlameIn.rotateZ(Math.PI / 2);
  geoFlameIn.translate(-1.55, 0, 0);

  const mesh = (parent, geo, mat, x, y, z) => {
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

    mesh(body, geoTub, matKart, -0.5, 0.4, 0);
    mesh(body, geoNose, matKart, 6.2, 0.45, 0);
    mesh(body, geoBumper, matDark, 6.5, 0.2, 0);
    mesh(body, geoSidePod, matKart, -0.3, 0.35, -4.6);
    mesh(body, geoSidePod, matKart, -0.3, 0.35, 4.6);
    mesh(body, geoEngine, matDark, -6.4, 1.3, 0);
    mesh(body, geoWingStrut, matDark, -8.2, 3.2, -2.2);
    mesh(body, geoWingStrut, matDark, -8.2, 3.2, 2.2);
    mesh(body, geoWingBlade, matKart, -8.5, 4.3, 0).rotation.z = 0.14;
    mesh(body, geoWingEndplate, matWhite, -8.5, 4.3, -4.9);
    mesh(body, geoWingEndplate, matWhite, -8.5, 4.3, 4.9);
    mesh(body, geoExhaust, matMetal, -8.8, 2.2, -1.35);
    mesh(body, geoExhaust, matMetal, -8.8, 2.2, 1.35);
    mesh(body, geoSeatBase, matDark, -1.5, 1.5, 0);
    mesh(body, geoSeatBack, matDark, -3.3, 3.1, 0).rotation.z = 0.22;
    mesh(body, geoSteerCol, matDark, 2.8, 2.6, 0);
    mesh(body, geoSteerWheel, matDark, 2.0, 3.7, 0);

    const driver = new THREE.Group();
    driver.name = 'driver';
    driver.position.set(-1.3, 3.1, 0);
    body.add(driver);
    mesh(driver, geoTorso, matWhite, 0, 0, 0).rotation.z = -0.1;
    mesh(driver, geoArm, matWhite, 1.5, 0.55, -1.55).rotation.set(0.15, -0.25, -0.2);
    mesh(driver, geoArm, matWhite, 1.5, 0.55, 1.55).rotation.set(-0.15, 0.25, -0.2);

    const head = new THREE.Group();
    head.name = 'head';
    head.position.set(-0.1, 3.55, 0);
    driver.add(head);
    mesh(head, geoHelmet, matKart, 0, 0, 0);
    mesh(head, geoStripe, matWhite, 0, 0, 0);
    mesh(head, geoVisor, matVisor, 0, 0, 0);

    const flame = new THREE.Group();
    flame.name = 'flame';
    flame.position.set(-10.1, 2.6, 0);
    flame.visible = false;
    body.add(flame);
    mesh(flame, geoFlameOut, matFlameOuter, 0, 0, 0);
    mesh(flame, geoFlameIn, matFlameInner, 0, 0, 0);

    const wheel = (name, geoT, geoR, geoH, x, y, z) => {
      const pivot = new THREE.Group();
      pivot.name = name;
      pivot.position.set(x, y, z);
      const spinMesh = new THREE.Mesh(geoT, matTire);
      spinMesh.add(new THREE.Mesh(geoR, matRim));
      spinMesh.add(new THREE.Mesh(geoH, matDark));
      pivot.add(spinMesh);
      root.add(pivot);
      return { pivot, spinMesh };
    };
    const wFL = wheel('wheelFL', geoTireF, geoRimF, geoHubF, 5.4, 2.5, -5.6);
    const wFR = wheel('wheelFR', geoTireF, geoRimF, geoHubF, 5.4, 2.5, 5.6);
    const wRL = wheel('wheelRL', geoTireR, geoRimR, geoHubR, -5.6, 3.0, -5.4);
    const wRR = wheel('wheelRR', geoTireR, geoRimR, geoHubR, -5.6, 3.0, 5.4);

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
      ud.head.rotation.y += (steer * 0.38 + drift * 0.22 - ud.head.rotation.y) * 0.25;
      ud.head.rotation.z = -steer * 0.1;
      ud.head.rotation.x = steer * 0.12;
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
