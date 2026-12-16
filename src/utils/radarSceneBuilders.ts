import * as THREE from 'three';

/**
 * Detects software WebGL rasterizers (SwiftShader, llvmpipe, WARP) using the GPU renderer string.
 * Frees the temporary probe context immediately.
 */
export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Generates a high-contrast procedural radar floor dial texture with azimuth ticks & concentric markings.
 */
export function createRadarFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#070B10';
  ctx.fillRect(0, 0, size, size);

  // Subtle radial glow
  const grad = ctx.createRadialGradient(c, c, 20, c, c, c);
  grad.addColorStop(0, 'rgba(20, 184, 166, 0.16)');
  grad.addColorStop(0.55, 'rgba(14, 24, 34, 0.35)');
  grad.addColorStop(1, 'rgba(7, 11, 16, 0.98)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Concentric rings
  for (let i = 1; i <= 4; i++) {
    const r = (c - 34) * (i / 4);
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.strokeStyle = i === 4 ? 'rgba(230, 92, 46, 0.55)' : 'rgba(20, 184, 166, 0.32)';
    ctx.lineWidth = i === 4 ? 2.5 : 1.5;
    ctx.stroke();
  }

  // Radial spokes every 30 deg
  for (let deg = 0; deg < 360; deg += 30) {
    const rad = (deg * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c + Math.sin(rad) * (c - 34), c - Math.cos(rad) * (c - 34));
    ctx.strokeStyle = deg % 90 === 0 ? 'rgba(20, 184, 166, 0.36)' : 'rgba(56, 78, 102, 0.28)';
    ctx.lineWidth = deg % 90 === 0 ? 1.8 : 1;
    ctx.stroke();
  }

  // Outer degree ticks
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const outer = c - 34;
    const inner = deg % 15 === 0 ? outer - 14 : outer - 7;
    ctx.beginPath();
    ctx.moveTo(c + Math.sin(rad) * inner, c - Math.cos(rad) * inner);
    ctx.lineTo(c + Math.sin(rad) * outer, c - Math.cos(rad) * outer);
    ctx.strokeStyle = deg % 30 === 0 ? 'rgba(230, 92, 46, 0.7)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = deg % 30 === 0 ? 2 : 1;
    ctx.stroke();
  }

  // Cardinal bearings
  ctx.fillStyle = '#E65C2E';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', c, 20);
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('S', c, size - 18);
  ctx.fillText('E', size - 18, c);
  ctx.fillText('W', 18, c);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an equirectangular procedural cyber-tactical Earth map (highlighting Australia & all continents).
 */
export function createEarthCanvasTexture(maxAnisotropy: number): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d')!;

  // Deep cyber ocean base
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0, '#071522');
  oceanGrad.addColorStop(0.5, '#091826');
  oceanGrad.addColorStop(1, '#06111B');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#141414';
  bctx.fillRect(0, 0, w, h);

  // Subtle lat/lon graticule
  ctx.strokeStyle = 'rgba(20, 184, 166, 0.14)';
  ctx.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 15) {
    const x = ((lon + 180) / 360) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = ((90 - lat) / 180) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Simplified accurate lon/lat continent polygons
  const continents: Array<{ name: string; highlight?: boolean; coords: Array<[number, number]> }> = [
    {
      name: 'Australia',
      highlight: true,
      coords: [
        [114, -22], [122, -17], [130, -12], [136, -12], [142, -11], [146, -18],
        [153, -27], [150, -37], [141, -38], [135, -34], [129, -31], [121, -34], [115, -34], [113, -26],
      ],
    },
    {
      name: 'Tasmania',
      highlight: true,
      coords: [[145, -41], [148, -41], [147, -43.5], [145, -43]],
    },
    {
      name: 'New Zealand',
      highlight: true,
      coords: [[172, -35], [178, -38], [174, -42], [167, -46], [168, -43], [173, -39]],
    },
    {
      name: 'Asia',
      coords: [
        [35, 36], [42, 42], [60, 55], [75, 72], [110, 74], [145, 70], [170, 65],
        [160, 55], [142, 46], [135, 35], [122, 31], [114, 22], [105, 10], [100, 14],
        [92, 22], [80, 10], [72, 20], [60, 25], [48, 30], [38, 28],
      ],
    },
    {
      name: 'Indonesia',
      coords: [[96, 5], [106, -6], [118, -8], [130, -5], [141, -6], [132, -1], [115, 2], [103, 1]],
    },
    {
      name: 'Japan',
      coords: [[130, 31], [136, 34], [141, 38], [145, 44], [141, 43], [135, 36]],
    },
    {
      name: 'Europe',
      coords: [
        [-9, 37], [-9, 43], [-2, 48], [4, 52], [10, 58], [18, 69], [30, 70],
        [40, 65], [42, 46], [30, 44], [24, 38], [15, 38], [8, 44], [2, 42], [-5, 36],
      ],
    },
    {
      name: 'Africa',
      coords: [
        [-17, 15], [-6, 35], [10, 37], [25, 32], [35, 31], [43, 12], [51, 11],
        [41, -3], [38, -16], [32, -26], [20, -35], [15, -26], [12, -8], [8, 4], [-8, 5], [-16, 11],
      ],
    },
    {
      name: 'North America',
      coords: [
        [-165, 62], [-140, 69], [-100, 70], [-78, 62], [-55, 52], [-66, 44],
        [-76, 35], [-81, 25], [-90, 21], [-84, 10], [-95, 16], [-106, 22],
        [-117, 32], [-124, 42], [-132, 54], [-152, 60],
      ],
    },
    {
      name: 'Greenland',
      coords: [[-52, 60], [-42, 62], [-22, 72], [-24, 81], [-55, 80], [-58, 68]],
    },
    {
      name: 'South America',
      coords: [
        [-78, 9], [-68, 11], [-50, 1], [-35, -6], [-39, -18], [-48, -26],
        [-58, -38], [-68, -54], [-74, -46], [-71, -24], [-81, -5],
      ],
    },
    {
      name: 'Antarctica',
      coords: [[-180, -72], [-120, -74], [-60, -68], [0, -71], [60, -69], [120, -68], [180, -72], [180, -88], [-180, -88]],
    },
  ];

  const lonToX = (lon: number) => ((lon + 180) / 360) * w;
  const latToY = (lat: number) => ((90 - lat) / 180) * h;

  for (const poly of continents) {
    ctx.beginPath();
    bctx.beginPath();
    poly.coords.forEach(([lon, lat], idx) => {
      const x = lonToX(lon);
      const y = latToY(lat);
      if (idx === 0) {
        ctx.moveTo(x, y);
        bctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bctx.lineTo(x, y);
      }
    });
    ctx.closePath();
    bctx.closePath();

    ctx.fillStyle = poly.highlight ? '#3A2319' : '#182534';
    ctx.fill();
    ctx.strokeStyle = poly.highlight ? '#E65C2E' : '#14B8A6';
    ctx.lineWidth = poly.highlight ? 2.4 : 1.4;
    ctx.stroke();

    bctx.fillStyle = poly.highlight ? '#C8C8C8' : '#8A8A8A';
    bctx.fill();
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = Math.min(8, maxAnisotropy);
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = Math.min(4, maxAnisotropy);
  bumpMap.needsUpdate = true;

  return { colorMap, bumpMap };
}

/**
 * Composite 6-part procedural Wi-Fi Access Point beacon tower (bottom-centered pivot).
 */
export function buildWifiApModel(isSafe: boolean, isSelected: boolean): THREE.Group {
  const group = new THREE.Group();
  const accentHex = isSelected ? 0xf59e0b : isSafe ? 0x14b8a6 : 0xe65c2e;

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.34,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.85,
    roughness: 0.2,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: isSelected ? 1.4 : 0.85,
    metalness: 0.25,
    roughness: 0.25,
  });

  // 1. Hexagonal plinth base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.16, 6), hullMat);
  plinth.position.y = 0.08;
  group.add(plinth);

  // 2. Router main chassis
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.42), hullMat);
  body.position.y = 0.26;
  group.add(body);

  // 3. Emissive signal dome
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), glowMat);
  dome.position.y = 0.36;
  group.add(dome);

  // 4 & 5. Twin angled dipole antennas
  const antGeo = new THREE.CylinderGeometry(0.025, 0.032, 0.55, 8);
  const leftAnt = new THREE.Mesh(antGeo, trimMat);
  leftAnt.position.set(-0.22, 0.52, -0.08);
  leftAnt.rotation.z = 0.22;
  group.add(leftAnt);

  const rightAnt = new THREE.Mesh(antGeo, trimMat);
  rightAnt.position.set(0.22, 0.52, -0.08);
  rightAnt.rotation.z = -0.22;
  group.add(rightAnt);

  // 6. Signal halo ring
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.025, 8, 24), glowMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.36;
  group.add(halo);

  return group;
}

/**
 * Composite 6-part procedural BLE Peripheral Node (faceted octagonal pod + metallic collar + emitter core).
 */
export function buildBleNodeModel(isSafe: boolean, isSelected: boolean): THREE.Group {
  const group = new THREE.Group();
  const accentHex = isSelected ? 0xf59e0b : isSafe ? 0x38bdf8 : 0xf43f5e;

  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x162130,
    metalness: 0.6,
    roughness: 0.48,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.18,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: isSelected ? 1.5 : 0.9,
    metalness: 0.2,
    roughness: 0.18,
  });

  // 1. Octagonal lower pod
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.22, 8), shellMat);
  pod.position.y = 0.11;
  group.add(pod);

  // 2. Machined metallic collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 8, 16), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.23;
  group.add(collar);

  // 3. Faceted glowing BLE crystal
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), crystalMat);
  crystal.position.y = 0.44;
  group.add(crystal);

  // 4 & 5. Side telemetry fins
  const finGeo = new THREE.BoxGeometry(0.05, 0.24, 0.16);
  const finL = new THREE.Mesh(finGeo, collarMat);
  finL.position.set(-0.32, 0.28, 0);
  group.add(finL);
  const finR = new THREE.Mesh(finGeo, collarMat);
  finR.position.set(0.32, 0.28, 0);
  group.add(finR);

  // 6. Top emitter tip
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), crystalMat);
  tip.position.y = 0.72;
  group.add(tip);

  return group;
}

/**
 * Composite 11-part procedural Quadcopter Drone with spinning rotor discs (`userData.rotors`).
 */
export function buildDroneModel(isSelected: boolean): THREE.Group {
  const group = new THREE.Group();
  const rotors: THREE.Object3D[] = [];

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x1b2430,
    metalness: 0.55,
    roughness: 0.45,
  });
  const shellMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0xf59e0b : 0xe65c2e,
    metalness: 0.35,
    roughness: 0.3,
  });
  const opticMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.9,
    roughness: 0.12,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.55,
    roughness: 0.2,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });

  // 1. Core avionics frame
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.62), carbonMat);
  group.add(core);

  // 2. Sculpted dorsal canopy cap
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.14, 6), shellMat);
  cap.position.y = 0.14;
  group.add(cap);

  // 3. Underslung optical gimbal pod
  const gimbal = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), opticMat);
  gimbal.position.set(0, -0.14, 0.24);
  group.add(gimbal);

  // 4-11. Four booms, motor pods, and spinning rotor assemblies
  const armOffsets: Array<[number, number]> = [
    [-0.52, 0.52],
    [0.52, 0.52],
    [-0.52, -0.52],
    [0.52, -0.52],
  ];

  const boomGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.78, 8);
  const motorGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.14, 10);
  const bladeGeo = new THREE.BoxGeometry(0.54, 0.015, 0.06);
  const discGeo = new THREE.RingGeometry(0.12, 0.28, 18);

  for (const [ax, az] of armOffsets) {
    const boom = new THREE.Mesh(boomGeo, carbonMat);
    boom.position.set(ax * 0.5, 0.02, az * 0.5);
    boom.rotation.z = Math.PI / 2;
    boom.rotation.y = Math.atan2(az, ax);
    group.add(boom);

    const motor = new THREE.Mesh(motorGeo, carbonMat);
    motor.position.set(ax, 0.06, az);
    group.add(motor);

    const rotorPivot = new THREE.Group();
    rotorPivot.position.set(ax, 0.15, az);
    const blade = new THREE.Mesh(bladeGeo, shellMat);
    const disc = new THREE.Mesh(discGeo, rotorMat);
    disc.rotation.x = -Math.PI / 2;
    rotorPivot.add(blade, disc);
    group.add(rotorPivot);
    rotors.push(rotorPivot);
  }

  group.userData.rotors = rotors;
  return group;
}

/**
 * Composite 10-part procedural Rescue/Patrol Helicopter with spinning main & tail rotors.
 */
export function buildHelicopterModel(isSelected: boolean): THREE.Group {
  const group = new THREE.Group();
  const rotors: THREE.Object3D[] = [];

  const fuselageMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0xf59e0b : 0x14b8a6,
    metalness: 0.45,
    roughness: 0.32,
  });
  const darkHullMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.65,
    roughness: 0.42,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.25,
    metalness: 0.9,
    roughness: 0.1,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.75,
    roughness: 0.25,
  });

  // 1. Main cabin hull
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 1.35), fuselageMat);
  group.add(cabin);

  // 2. Tapered cockpit nose + glossy canopy
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), glassMat);
  nose.scale.set(0.9, 0.78, 1.15);
  nose.position.set(0, -0.02, 0.68);
  group.add(nose);

  // 3. Dorsal twin-turbine housing
  const turbine = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.82), darkHullMat);
  turbine.position.set(0, 0.36, -0.06);
  group.add(turbine);

  // 4. Tapered tail boom
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.45, 10), darkHullMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 0.14, -1.25);
  group.add(boom);

  // 5. Vertical tail fin
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.34), fuselageMat);
  tailFin.position.set(0, 0.34, -1.9);
  tailFin.rotation.x = -0.25;
  group.add(tailFin);

  // 6 & 7. Twin landing skids
  const skidGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.4, 8);
  const skidL = new THREE.Mesh(skidGeo, darkHullMat);
  skidL.rotation.x = Math.PI / 2;
  skidL.position.set(-0.36, -0.44, 0.05);
  group.add(skidL);

  const skidR = new THREE.Mesh(skidGeo, darkHullMat);
  skidR.rotation.x = Math.PI / 2;
  skidR.position.set(0.36, -0.44, 0.05);
  group.add(skidR);

  // 8. Rotor mast + 4-blade spinning main rotor
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.28, 8), bladeMat);
  mast.position.set(0, 0.56, 0);
  group.add(mast);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 0.7, 0);
  const mainBlade1 = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.025, 0.1), bladeMat);
  const mainBlade2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 2.35), bladeMat);
  mainRotor.add(mainBlade1, mainBlade2);
  group.add(mainRotor);
  rotors.push(mainRotor);

  // 9. Spinning tail rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.08, 0.38, -1.94);
  const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.44, 0.05), bladeMat);
  tailRotor.add(tBlade);
  tailRotor.userData.axis = 'x';
  group.add(tailRotor);
  rotors.push(tailRotor);

  group.userData.rotors = rotors;
  return group;
}

/**
 * Composite 7-part swept-wing jetliner for the 3D Global Skymap (oriented along +Z forward, +Y up).
 */
export function buildGlobalAircraftModel(isSelected: boolean): THREE.Group {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0xf59e0b : 0xf8fafc,
    emissive: isSelected ? 0xe65c2e : 0x14b8a6,
    emissiveIntensity: isSelected ? 0.8 : 0.25,
    metalness: 0.65,
    roughness: 0.24,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0xfbbf24 : 0x94a3b8,
    metalness: 0.78,
    roughness: 0.22,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xe65c2e,
    emissive: 0xe65c2e,
    emissiveIntensity: 0.6,
    metalness: 0.4,
    roughness: 0.3,
  });

  // 1. Cylindrical fuselage
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.48, 10), bodyMat);
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);

  // 2. Tapered nose cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 10), bodyMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 0.31;
  group.add(nose);

  // 3 & 4. Swept wings
  const wingGeo = new THREE.BoxGeometry(0.36, 0.016, 0.12);
  const wingL = new THREE.Mesh(wingGeo, wingMat);
  wingL.position.set(-0.16, 0, 0.02);
  wingL.rotation.y = 0.38;
  group.add(wingL);

  const wingR = new THREE.Mesh(wingGeo, wingMat);
  wingR.position.set(0.16, 0, 0.02);
  wingR.rotation.y = -0.38;
  group.add(wingR);

  // 5 & 6. Twin underwing engine pods
  const engGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.1, 8);
  const engL = new THREE.Mesh(engGeo, accentMat);
  engL.rotation.x = Math.PI / 2;
  engL.position.set(-0.14, -0.032, 0.06);
  group.add(engL);

  const engR = new THREE.Mesh(engGeo, accentMat);
  engR.rotation.x = Math.PI / 2;
  engR.position.set(0.14, -0.032, 0.06);
  group.add(engR);

  // 7. Vertical tail stabilizer + tailplanes
  const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.14, 0.11), accentMat);
  vTail.position.set(0, 0.075, -0.2);
  group.add(vTail);

  const hTail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.014, 0.07), wingMat);
  hTail.position.set(0, 0.01, -0.21);
  group.add(hTail);

  return group;
}

/**
 * Composite 6-part RF Communications / Deep-Space Antenna Tower mounted along +Y radial normal.
 */
export function buildAntennaTowerModel(
  category: string,
  isSelected: boolean
): THREE.Group {
  const group = new THREE.Group();
  const isDish = category === 'Deep Space' || category === 'Satcom Ground';
  const accentHex = isSelected ? 0xf59e0b : isDish ? 0x38bdf8 : 0xe65c2e;

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.82,
    roughness: 0.25,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.5,
    roughness: 0.55,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: isSelected ? 1.5 : 0.9,
    metalness: 0.3,
    roughness: 0.2,
  });

  // 1. Concrete/steel anchor plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.08, 6), baseMat);
  plinth.position.y = 0.04;
  group.add(plinth);

  // 2. Tapered main mast
  const mastHeight = isDish ? 0.32 : 0.62;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.06, mastHeight, 6), steelMat);
  mast.position.y = 0.08 + mastHeight / 2;
  group.add(mast);

  // 3. Cross-arm structural collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.015, 6, 12), steelMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.08 + mastHeight * 0.65;
  group.add(collar);

  // 4. Crown: parabolic dish OR phased RF beacon spire
  if (isDish) {
    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.04, 0.09, 14, 1, true),
      steelMat
    );
    dish.position.y = 0.08 + mastHeight + 0.05;
    dish.rotation.z = 0.35;
    group.add(dish);
  } else {
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.02), steelMat);
    crossBar.position.y = 0.08 + mastHeight - 0.06;
    group.add(crossBar);
  }

  // 5. Beacon tip
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), beaconMat);
  beacon.position.y = 0.08 + mastHeight + (isDish ? 0.12 : 0.05);
  group.add(beacon);

  // 6. Ground RF coverage halo ring flush above surface
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 24), beaconMat);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.02;
  group.add(halo);

  return group;
}

/**
 * Composite procedural orbital spacecraft (gold MLI core + twin photovoltaic solar wings + nadir antenna dish + beacon).
 */
export function buildSatelliteModel(category: string, isSelected: boolean): THREE.Group {
  const group = new THREE.Group();

  const accentHex = isSelected
    ? 0xf59e0b
    : category === 'Station'
      ? 0xf97316
      : category === 'GNSS'
        ? 0x38bdf8
        : category === 'Weather'
          ? 0x34d399
          : 0xa78bfa;

  const foilMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0xfbbf24 : 0xd97706,
    metalness: 0.78,
    roughness: 0.28,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x0f3b6c,
    emissive: 0x0284c7,
    emissiveIntensity: isSelected ? 0.45 : 0.22,
    metalness: 0.65,
    roughness: 0.22,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.18,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: isSelected ? 1.5 : 1.0,
    roughness: 0.2,
  });

  // 1. Octagonal thermal spacecraft bus
  const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.2, 8), foilMat);
  group.add(bus);

  // 2 & 3. Twin photovoltaic solar array wings along X
  const wingGeo = new THREE.BoxGeometry(0.38, 0.015, 0.14);
  const wingL = new THREE.Mesh(wingGeo, solarMat);
  wingL.position.set(-0.31, 0, 0);
  group.add(wingL);

  const wingR = new THREE.Mesh(wingGeo, solarMat);
  wingR.position.set(0.31, 0, 0);
  group.add(wingR);

  // Wing crossbar
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6), steelMat);
  bar.rotation.z = Math.PI / 2;
  group.add(bar);

  // 4. Downlink parabolic dish (underside along -Y)
  const dish = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.07, 12, 1, true), steelMat);
  dish.position.y = -0.13;
  group.add(dish);

  // 5. Telemetry beacon orb (top +Y)
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), beaconMat);
  beacon.position.y = 0.14;
  group.add(beacon);

  return group;
}

/**
 * Builds an InstancedMesh deep-space starfield backdrop (zero per-star draw calls).
 */
export function createStarfieldInstancedMesh(count: number, radius: number): THREE.InstancedMesh {
  const geo = new THREE.OctahedronGeometry(0.09, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const u = ((i * 7919) % 1000) / 1000;
    const v = ((i * 104729) % 1000) / 1000;
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = radius + ((i * 37) % 14);

    dummy.position.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta)
    );
    const s = 0.65 + ((i * 19) % 100) / 110;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    if (i % 7 === 0) {
      color.setHex(0x99f6e4);
    } else if (i % 11 === 0) {
      color.setHex(0xfdba74);
    } else {
      color.setHex(0xcbd5e1);
    }
    mesh.setColorAt(i, color);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
