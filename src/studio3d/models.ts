import * as THREE from 'three';
import type { FinishMode, VesselId } from './types';

export interface VesselAssembly {
  group: THREE.Group;
  wrapMaterial: THREE.MeshPhysicalMaterial;
  baseMaterial: THREE.MeshPhysicalMaterial;
  accentMaterial: THREE.MeshPhysicalMaterial;
  metalMaterial: THREE.MeshPhysicalMaterial;
  lidMaterial?: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

export interface BuildVesselParams {
  vesselId: VesselId;
  wrapTexture: THREE.CanvasTexture;
  ceramicGrain: THREE.CanvasTexture;
  ceramicBump: THREE.CanvasTexture;
  brushedGrain: THREE.CanvasTexture;
  baseColor: string;
  accentColor: string;
  finish: FinishMode;
  isSoftwareGl: boolean;
}

export function applyFinishToMaterial(
  mat: THREE.MeshPhysicalMaterial,
  finish: FinishMode
): void {
  if (finish === 'mate') {
    mat.metalness = 0.0;
    mat.roughness = 0.62;
    mat.clearcoat = 0.05;
    mat.clearcoatRoughness = 0.52;
    mat.envMapIntensity = 0.72;
    mat.anisotropy = 0.0;
  } else if (finish === 'metalico') {
    mat.metalness = 0.88;
    mat.roughness = 0.2;
    mat.clearcoat = 0.38;
    mat.clearcoatRoughness = 0.12;
    mat.envMapIntensity = 1.4;
    mat.anisotropy = 0.7;
  } else {
    // High-gloss kiln-fired porcelain glaze for crisp studio softbox reflections
    mat.metalness = 0.02;
    mat.roughness = 0.1;
    mat.clearcoat = 1.0;
    mat.clearcoatRoughness = 0.04;
    mat.envMapIntensity = 1.32;
    mat.anisotropy = 0.0;
  }
  mat.needsUpdate = true;
}

function makeSublimationWrapGeometry(
  profile: Array<[number, number]>,
  phiStart: number,
  phiLength: number,
  radialSegments = 128
): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, radialSegments, phiStart, phiLength);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an ergonomic cast-porcelain mug handle with flattened oval cross-section
 * AND smoothly flared root shoulders where the handle joins the mug body.
 */
function buildSculptedHandleGeometry(
  points: THREE.Vector3[],
  tubularSegments = 72,
  radialSegments = 28,
  baseRadiusX = 0.122,
  baseRadiusZ = 0.088,
  flareAmount = 0.42
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const V = new THREE.Vector3();
  const worldZ = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);

    // Build stable orthonormal cross-section frame aligned to mug plane (XY)
    const tangent = frames.tangents[i];
    B.copy(worldZ); // width axis perpendicular to mug profile plane
    N.crossVectors(B, tangent).normalize(); // in-plane thickness axis

    // Smooth root flare near t=0 and t=1 mimicking cast ceramic attachment fillets
    const rootDist = Math.min(t, 1 - t);
    const flare = 1 + flareAmount * Math.pow(Math.max(0, 1 - rootDist / 0.18), 2.1);

    // Slight gentle slimming at the outer center grip apex
    const gripTaper = 1 - 0.08 * Math.sin(t * Math.PI);

    const rInPlane = baseRadiusX * gripTaper * (1 + (flare - 1) * 0.65);
    const rSide = baseRadiusZ * gripTaper * (1 + (flare - 1) * 1.15);

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      // Subtle squircle flattening gives a luxury tactile porcelain feel
      const sqCos = Math.sign(cos) * Math.pow(Math.abs(cos), 0.9);
      const sqSin = Math.sign(sin) * Math.pow(Math.abs(sin), 0.9);

      V.copy(P)
        .addScaledVector(N, sqCos * rInPlane)
        .addScaledVector(B, sqSin * rSide);

      positions.push(V.x, V.y, V.z);
      uvs.push(t, v);
    }
  }

  const row = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds one of four realistic multi-part sublimation vessel assemblies grounded flush at y = 0.
 * All printable wrap sleeves are oriented so texture center (u = 0.5) faces +Z front camera.
 */
export function buildVesselAssembly(params: BuildVesselParams): VesselAssembly {
  const {
    vesselId,
    wrapTexture,
    ceramicGrain,
    ceramicBump,
    brushedGrain,
    baseColor,
    accentColor,
    finish,
    isSoftwareGl,
  } = params;

  const group = new THREE.Group();
  group.name = `vessel-${vesselId}`;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Core shared PBR materials with kiln micro-bump for lifelike reflections
  const baseMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(baseColor),
      roughnessMap: ceramicGrain,
      bumpMap: ceramicBump,
      bumpScale: 0.0018,
    })
  );
  applyFinishToMaterial(baseMaterial, finish);

  const wrapMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: wrapTexture,
      transparent: true,
      depthWrite: false,
      roughnessMap: finish === 'metalico' ? brushedGrain : ceramicGrain,
      bumpMap: finish === 'metalico' ? undefined : ceramicBump,
      bumpScale: 0.0016,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  applyFinishToMaterial(wrapMaterial, finish);

  const accentMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(accentColor),
      roughness: finish === 'mate' ? 0.54 : 0.11,
      metalness: 0.03,
      clearcoat: finish === 'mate' ? 0.08 : 1.0,
      clearcoatRoughness: 0.045,
      bumpMap: ceramicBump,
      bumpScale: 0.0018,
      envMapIntensity: 1.3,
    })
  );

  const metalMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#DAE1E8'),
      metalness: 0.96,
      roughness: 0.16,
      roughnessMap: brushedGrain,
      anisotropy: 0.85,
      anisotropyRotation: Math.PI * 0.5,
      envMapIntensity: 1.45,
    })
  );

  const stonewareMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#DCD5C8'),
      roughness: 0.94,
      metalness: 0.0,
    })
  );

  const siliconeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#232832'),
      roughness: 0.78,
      metalness: 0.0,
    })
  );

  let lidMaterial: THREE.MeshPhysicalMaterial | undefined;

  if (vesselId === 'taza') {
    // --- 1. TAZA CERÁMICA 11 OZ — Seamless thick-walled kiln porcelain ---
    // Scale: ~1 unit ≈ 5 cm -> height ~1.94 units (9.7 cm), diameter ~1.64 (8.2 cm)
    const outerPts = [
      new THREE.Vector2(0.0, 0.055),
      new THREE.Vector2(0.635, 0.055),
      new THREE.Vector2(0.68, 0.025),
      new THREE.Vector2(0.755, 0.025),
      new THREE.Vector2(0.785, 0.055),
      new THREE.Vector2(0.812, 0.115),
      new THREE.Vector2(0.822, 0.19),
      new THREE.Vector2(0.822, 1.80),
      new THREE.Vector2(0.818, 1.87),
      new THREE.Vector2(0.805, 1.915),
      new THREE.Vector2(0.778, 1.938), // top outer rim apex
      new THREE.Vector2(0.748, 1.936), // thick rounded porcelain drinking lip
    ];
    const outerBody = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(outerPts, 128)),
      baseMaterial
    );
    outerBody.castShadow = true;
    outerBody.receiveShadow = true;
    group.add(outerBody);

    // Unglazed matte bisque stoneware bottom foot ring (flush at y = 0)
    const footGeo = trackGeo(new THREE.TorusGeometry(0.718, 0.024, 20, 108));
    footGeo.rotateX(Math.PI / 2);
    const footRing = new THREE.Mesh(footGeo, stonewareMat);
    footRing.position.y = 0.024;
    footRing.receiveShadow = true;
    group.add(footRing);

    // Inner glazed cavity curving smoothly out of the outer drinking lip (zero torus seam!)
    const innerPts = [
      new THREE.Vector2(0.772, 1.936),
      new THREE.Vector2(0.748, 1.936),
      new THREE.Vector2(0.722, 1.916),
      new THREE.Vector2(0.708, 1.868),
      new THREE.Vector2(0.704, 1.78),
      new THREE.Vector2(0.7, 0.27),
      new THREE.Vector2(0.675, 0.21),
      new THREE.Vector2(0.625, 0.178),
      new THREE.Vector2(0.0, 0.168),
    ];
    const innerMat = trackMat(accentMaterial.clone());
    innerMat.side = THREE.DoubleSide;
    const innerMesh = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(innerPts, 128)),
      innerMat
    );
    innerMesh.receiveShadow = true;
    group.add(innerMesh);

    // Sculpted ergonomic C-handle with smooth flared cast-porcelain root fillets
    const handleGeo = trackGeo(
      buildSculptedHandleGeometry(
        [
          new THREE.Vector3(0.75, 1.54, 0),
          new THREE.Vector3(1.14, 1.57, 0),
          new THREE.Vector3(1.33, 1.38, 0),
          new THREE.Vector3(1.38, 0.99, 0),
          new THREE.Vector3(1.31, 0.60, 0),
          new THREE.Vector3(1.12, 0.39, 0),
          new THREE.Vector3(0.75, 0.42, 0),
        ],
        76,
        30,
        0.118,
        0.09,
        0.48
      )
    );
    const handle = new THREE.Mesh(handleGeo, accentMaterial);
    handle.castShadow = true;
    handle.receiveShadow = true;
    group.add(handle);

    // High-resolution sublimation wrap sleeve running continuously around back & front,
    // starting and ending cleanly right at both sides of the +X handle (phi = +PI/2).
    const tazaHandleGapHalf = 0.2;
    const wrapGeo = trackGeo(
      makeSublimationWrapGeometry(
        [
          [0.825, 0.2],
          [0.825, 1.77],
        ],
        Math.PI * 0.5 + tazaHandleGapHalf,
        Math.PI * 2 - tazaHandleGapHalf * 2,
        128
      )
    );
    const wrapMesh = new THREE.Mesh(wrapGeo, wrapMaterial);
    wrapMesh.castShadow = false;
    wrapMesh.receiveShadow = true;
    group.add(wrapMesh);

    // Balance mug + handle optically around pedestal center
    group.position.x = -0.18;
  } else if (vesselId === 'termo_skinny') {
    // --- 2. TERMO SKINNY 20 OZ ---
    const bodyPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.56, 0.0),
      new THREE.Vector2(0.61, 0.03),
      new THREE.Vector2(0.635, 0.11),
      new THREE.Vector2(0.65, 0.24),
      new THREE.Vector2(0.655, 2.74),
      new THREE.Vector2(0.642, 2.86),
      new THREE.Vector2(0.60, 2.88),
    ];
    const body = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(bodyPts, 128)), baseMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const baseRimPts = [
      new THREE.Vector2(0.56, 0.0),
      new THREE.Vector2(0.615, 0.03),
      new THREE.Vector2(0.64, 0.10),
      new THREE.Vector2(0.642, 0.13),
      new THREE.Vector2(0.58, 0.13),
    ];
    const baseRim = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(baseRimPts, 128)),
      metalMaterial
    );
    baseRim.receiveShadow = true;
    group.add(baseRim);

    const topRimGeo = trackGeo(new THREE.TorusGeometry(0.616, 0.026, 24, 128));
    topRimGeo.rotateX(Math.PI / 2);
    const topRim = new THREE.Mesh(topRimGeo, metalMaterial);
    topRim.position.y = 2.875;
    topRim.castShadow = true;
    group.add(topRim);

    const gasketGeo = trackGeo(new THREE.CylinderGeometry(0.59, 0.59, 0.055, 96));
    const gasket = new THREE.Mesh(gasketGeo, siliconeMat);
    gasket.position.y = 2.875;
    group.add(gasket);

    lidMaterial = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#EEF4FA'),
        roughness: 0.06,
        metalness: 0.0,
        transmission: isSoftwareGl ? 0 : 0.88,
        transparent: true,
        opacity: isSoftwareGl ? 0.44 : 0.96,
        ior: 1.49,
        thickness: 0.34,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        depthWrite: false,
      })
    );
    const lidPts = [
      new THREE.Vector2(0.0, 2.97),
      new THREE.Vector2(0.58, 2.97),
      new THREE.Vector2(0.645, 2.955),
      new THREE.Vector2(0.66, 2.92),
      new THREE.Vector2(0.655, 2.88),
      new THREE.Vector2(0.58, 2.88),
    ];
    const lidMesh = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(lidPts, 128)), lidMaterial);
    lidMesh.position.y = 0.03;
    lidMesh.renderOrder = 2;
    group.add(lidMesh);

    const sliderGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.048, 0.42));
    const slider = new THREE.Mesh(sliderGeo, accentMaterial);
    slider.position.set(0, 3.015, 0.24);
    slider.castShadow = true;
    group.add(slider);

    const strawGeo = trackGeo(new THREE.CylinderGeometry(0.046, 0.046, 1.48, 32));
    const straw = new THREE.Mesh(strawGeo, metalMaterial);
    straw.position.set(-0.08, 3.22, -0.06);
    straw.rotation.z = 0.06;
    straw.castShadow = true;
    group.add(straw);

    const wrapGeo = trackGeo(
      makeSublimationWrapGeometry(
        [
          [0.655, 0.22],
          [0.659, 2.74],
        ],
        -Math.PI,
        Math.PI * 2,
        128
      )
    );
    const wrapMesh = new THREE.Mesh(wrapGeo, wrapMaterial);
    wrapMesh.receiveShadow = true;
    group.add(wrapMesh);
  } else if (vesselId === 'termo_botella') {
    // --- 3. BOTELLA TÉRMICA SPORT 24 OZ ---
    const bottlePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.64, 0.0),
      new THREE.Vector2(0.71, 0.05),
      new THREE.Vector2(0.74, 0.16),
      new THREE.Vector2(0.74, 2.08),
      new THREE.Vector2(0.70, 2.30),
      new THREE.Vector2(0.57, 2.48),
      new THREE.Vector2(0.46, 2.57),
      new THREE.Vector2(0.46, 2.78),
    ];
    const bottle = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(bottlePts, 128)),
      baseMaterial
    );
    bottle.castShadow = true;
    bottle.receiveShadow = true;
    group.add(bottle);

    const bootPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.65, 0.0),
      new THREE.Vector2(0.745, 0.06),
      new THREE.Vector2(0.758, 0.17),
      new THREE.Vector2(0.758, 0.30),
      new THREE.Vector2(0.735, 0.305),
    ];
    const bootMat = trackMat(accentMaterial.clone());
    bootMat.roughness = 0.74;
    bootMat.clearcoat = 0.05;
    const boot = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(bootPts, 128)), bootMat);
    boot.castShadow = true;
    boot.receiveShadow = true;
    group.add(boot);

    const collarGeo = trackGeo(new THREE.CylinderGeometry(0.485, 0.49, 0.14, 96));
    const collar = new THREE.Mesh(collarGeo, metalMaterial);
    collar.position.y = 2.66;
    collar.castShadow = true;
    group.add(collar);

    const capGeo = trackGeo(new THREE.CylinderGeometry(0.505, 0.515, 0.42, 96));
    const capMat = trackMat(accentMaterial.clone());
    capMat.roughness = 0.56;
    capMat.clearcoat = 0.08;
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 2.93;
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    const ribGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.28, 0.035));
    const ribCount = 32;
    const ribs = new THREE.InstancedMesh(ribGeo, siliconeMat, ribCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < ribCount; i++) {
      const angle = (i / ribCount) * Math.PI * 2;
      dummy.position.set(Math.sin(angle) * 0.515, 2.93, Math.cos(angle) * 0.515);
      dummy.rotation.set(0, angle, 0);
      dummy.updateMatrix();
      ribs.setMatrixAt(i, dummy.matrix);
    }
    ribs.instanceMatrix.needsUpdate = true;
    ribs.computeBoundingSphere();
    group.add(ribs);

    const capTopGeo = trackGeo(new THREE.CylinderGeometry(0.44, 0.505, 0.06, 96));
    const capTop = new THREE.Mesh(capTopGeo, capMat);
    capTop.position.y = 3.17;
    group.add(capTop);

    const loopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.36, 3.04, 0),
      new THREE.Vector3(-0.38, 3.44, 0),
      new THREE.Vector3(0, 3.60, 0),
      new THREE.Vector3(0.38, 3.44, 0),
      new THREE.Vector3(0.36, 3.04, 0),
    ]);
    const loop = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(loopCurve, 56, 0.068, 22, false)),
      siliconeMat
    );
    loop.castShadow = true;
    group.add(loop);

    const wrapGeo = trackGeo(
      makeSublimationWrapGeometry(
        [
          [0.744, 0.34],
          [0.744, 2.04],
        ],
        -Math.PI,
        Math.PI * 2,
        128
      )
    );
    const wrapMesh = new THREE.Mesh(wrapGeo, wrapMaterial);
    wrapMesh.receiveShadow = true;
    group.add(wrapMesh);
  } else {
    // --- 4. TAZA CÓNICA LATTE 12 OZ — Seamless thick-walled porcelain ---
    const outerPts = [
      new THREE.Vector2(0.0, 0.045),
      new THREE.Vector2(0.54, 0.045),
      new THREE.Vector2(0.59, 0.022),
      new THREE.Vector2(0.628, 0.105),
      new THREE.Vector2(0.922, 2.02),
      new THREE.Vector2(0.916, 2.09),
      new THREE.Vector2(0.892, 2.132),
      new THREE.Vector2(0.855, 2.142),
    ];
    const outerBody = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(outerPts, 128)),
      baseMaterial
    );
    outerBody.castShadow = true;
    outerBody.receiveShadow = true;
    group.add(outerBody);

    const footGeo = trackGeo(new THREE.TorusGeometry(0.585, 0.023, 20, 108));
    footGeo.rotateX(Math.PI / 2);
    const footRing = new THREE.Mesh(footGeo, stonewareMat);
    footRing.position.y = 0.023;
    group.add(footRing);

    const innerPts = [
      new THREE.Vector2(0.882, 2.14),
      new THREE.Vector2(0.855, 2.142),
      new THREE.Vector2(0.822, 2.105),
      new THREE.Vector2(0.542, 0.25),
      new THREE.Vector2(0.49, 0.185),
      new THREE.Vector2(0.0, 0.175),
    ];
    const innerMat = trackMat(accentMaterial.clone());
    innerMat.side = THREE.DoubleSide;
    const innerMesh = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(innerPts, 128)),
      innerMat
    );
    innerMesh.receiveShadow = true;
    group.add(innerMesh);

    const handleGeo = trackGeo(
      buildSculptedHandleGeometry(
        [
          new THREE.Vector3(0.82, 1.72, 0),
          new THREE.Vector3(1.24, 1.78, 0),
          new THREE.Vector3(1.38, 1.44, 0),
          new THREE.Vector3(1.29, 0.94, 0),
          new THREE.Vector3(1.08, 0.50, 0),
          new THREE.Vector3(0.68, 0.48, 0),
        ],
        72,
        28,
        0.106,
        0.082,
        0.45
      )
    );
    const handle = new THREE.Mesh(handleGeo, accentMaterial);
    handle.castShadow = true;
    handle.receiveShadow = true;
    group.add(handle);

    // Conical wrap sleeve terminating flush at both sides of the +X handle (phi = +PI/2)
    const conicaHandleGapHalf = 0.21;
    const wrapGeo = trackGeo(
      makeSublimationWrapGeometry(
        [
          [0.658, 0.22],
          [0.905, 1.94],
        ],
        Math.PI * 0.5 + conicaHandleGapHalf,
        Math.PI * 2 - conicaHandleGapHalf * 2,
        128
      )
    );
    const wrapMesh = new THREE.Mesh(wrapGeo, wrapMaterial);
    wrapMesh.receiveShadow = true;
    group.add(wrapMesh);

    group.position.x = -0.18;
  }

  return {
    group,
    wrapMaterial,
    baseMaterial,
    accentMaterial,
    metalMaterial,
    lidMaterial,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
