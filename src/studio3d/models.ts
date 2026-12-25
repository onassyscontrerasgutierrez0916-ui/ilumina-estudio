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
  } else if (vesselId === 'taza_conica') {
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
  } else {
    // --- 5. COVER IPHONE 18 PRO MAX SUBLIMABLE ---
    // Matches the full-width horizontal camera-bar cutout case (bottom-right of reference photo)
    const caseW = 1.28;
    const caseH = 2.66;
    const caseHalfW = caseW / 2;
    const caseHalfD = 0.084;
    const outerR = 0.215;

    const makeRoundedRectShape = (
      x0: number,
      y0: number,
      w: number,
      h: number,
      r: number
    ): THREE.Shape => {
      const s = new THREE.Shape();
      s.moveTo(x0 + r, y0);
      s.lineTo(x0 + w - r, y0);
      s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
      s.lineTo(x0 + w, y0 + h - r);
      s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
      s.lineTo(x0 + r, y0 + h);
      s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
      s.lineTo(x0, y0 + r);
      s.quadraticCurveTo(x0, y0, x0 + r, y0);
      return s;
    };

    const makeRoundedRectPath = (
      x0: number,
      y0: number,
      w: number,
      h: number,
      r: number
    ): THREE.Path => {
      const p = new THREE.Path();
      p.moveTo(x0 + r, y0);
      p.lineTo(x0 + w - r, y0);
      p.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
      p.lineTo(x0 + w, y0 + h - r);
      p.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
      p.lineTo(x0 + r, y0 + h);
      p.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
      p.lineTo(x0, y0 + r);
      p.quadraticCurveTo(x0, y0, x0 + r, y0);
      return p;
    };

    // Full-width Pro Max horizontal camera bar cutout geometry (reference: FOR IP17 PRO MAX)
    const camX0 = -0.545;
    const camW = 1.09;
    const camY0 = 1.955;
    const camH = 0.57;
    const camR = 0.16;

    // 1. Slim rubberized TPU outer bumper (tinted by accentColor, default #14171D)
    const tpuMat = trackMat(accentMaterial.clone());
    tpuMat.roughness = 0.62;
    tpuMat.metalness = 0.05;
    tpuMat.clearcoat = 0.18;
    tpuMat.clearcoatRoughness = 0.36;

    const outerShape = makeRoundedRectShape(-caseHalfW, 0.016, caseW, caseH - 0.032, outerR);
    const bumperGeo = trackGeo(
      new THREE.ExtrudeGeometry(outerShape, {
        depth: caseHalfD * 2 - 0.032,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.016,
        bevelSegments: 6,
        curveSegments: 28,
      })
    );
    bumperGeo.translate(0, 0, -(caseHalfD - 0.016));
    const bumperMesh = new THREE.Mesh(bumperGeo, tpuMat);
    bumperMesh.castShadow = true;
    bumperMesh.receiveShadow = true;
    group.add(bumperMesh);

    // Keep live accent color changes updating the bumper material
    group.userData.caseBumperMat = tpuMat;

    // Solid protective bezel framing the full-width camera bar cutout
    const rimPad = 0.028;
    const camFrameShape = makeRoundedRectShape(
      camX0 - rimPad,
      camY0 - rimPad,
      camW + rimPad * 2,
      camH + rimPad * 2,
      camR + rimPad
    );
    camFrameShape.holes.push(
      makeRoundedRectPath(
        camX0 + 0.008,
        camY0 + 0.008,
        camW - 0.016,
        camH - 0.016,
        camR - 0.008
      )
    );
    const camFrameGeo = trackGeo(
      new THREE.ExtrudeGeometry(camFrameShape, {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.008,
        bevelSegments: 5,
        curveSegments: 24,
      })
    );
    const camRimMat = trackMat(tpuMat.clone());
    camRimMat.roughness = 0.34;
    camRimMat.clearcoat = 0.55;
    camRimMat.clearcoatRoughness = 0.16;
    const camFrame = new THREE.Mesh(camFrameGeo, camRimMat);
    camFrame.position.z = caseHalfD - 0.004;
    camFrame.castShadow = true;
    camFrame.receiveShadow = true;
    group.userData.caseRimMat = camRimMat;
    group.add(camFrame);

    // 2. Anodized Satin Titanium Full-Width Camera Plateau inside bezel
    const plateauMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#3E4450'),
        metalness: 0.78,
        roughness: 0.3,
        roughnessMap: brushedGrain,
        clearcoat: 0.42,
        clearcoatRoughness: 0.18,
        envMapIntensity: 1.4,
      })
    );
    const plateauShape = makeRoundedRectShape(
      camX0 + 0.004,
      camY0 + 0.004,
      camW - 0.008,
      camH - 0.008,
      camR - 0.006
    );
    const plateauGeo = trackGeo(
      new THREE.ExtrudeGeometry(plateauShape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.004,
        bevelSegments: 4,
        curveSegments: 24,
      })
    );
    const plateauMesh = new THREE.Mesh(plateauGeo, plateauMat);
    plateauMesh.position.z = caseHalfD - 0.006;
    plateauMesh.receiveShadow = true;
    group.add(plateauMesh);

    // 3. Flagship Triple-Lens Pro Camera Cluster (left side of full-width bar)
    const lensBezelMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#191D26'),
        metalness: 0.92,
        roughness: 0.18,
        envMapIntensity: 1.65,
      })
    );
    const lensBarrelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#07090C'),
        roughness: 0.88,
        metalness: 0.12,
      })
    );
    const lensGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#14233F'),
        metalness: 0.22,
        roughness: 0.025,
        clearcoat: 1.0,
        clearcoatRoughness: 0.015,
        iridescence: 0.65,
        iridescenceIOR: 1.5,
        envMapIntensity: 2.1,
      })
    );
    const catchlightMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#CFE2FF'),
      })
    );
    const catchlightSecMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#77B9A8'),
      })
    );

    const lensPositions: Array<[number, number, number]> = [
      [-0.365, 2.362, 0.112], // Top-left: Main 48MP Wide
      [-0.365, 2.112, 0.112], // Bottom-left: Ultra-Wide
      [-0.128, 2.237, 0.115], // Center-right of cluster: Periscope Telephoto
    ];

    for (const [lx, ly, rOuter] of lensPositions) {
      const collarGeo = trackGeo(
        new THREE.CylinderGeometry(rOuter, rOuter + 0.008, 0.048, 52)
      );
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, lensBezelMat);
      collar.position.set(lx, ly, caseHalfD + 0.022);
      collar.castShadow = true;
      group.add(collar);

      const chamferGeo = trackGeo(new THREE.TorusGeometry(rOuter - 0.012, 0.011, 16, 52));
      const chamfer = new THREE.Mesh(chamferGeo, metalMaterial);
      chamfer.position.set(lx, ly, caseHalfD + 0.046);
      group.add(chamfer);

      const barrelGeo = trackGeo(
        new THREE.CylinderGeometry(rOuter - 0.024, rOuter - 0.024, 0.022, 44)
      );
      barrelGeo.rotateX(Math.PI / 2);
      const barrel = new THREE.Mesh(barrelGeo, lensBarrelMat);
      barrel.position.set(lx, ly, caseHalfD + 0.039);
      group.add(barrel);

      // Multi-coated sapphire optical lens element
      const glassGeo = trackGeo(
        new THREE.CylinderGeometry(rOuter - 0.042, rOuter - 0.042, 0.008, 44)
      );
      glassGeo.rotateX(Math.PI / 2);
      const glass = new THREE.Mesh(glassGeo, lensGlassMat);
      glass.position.set(lx, ly, caseHalfD + 0.047);
      group.add(glass);

      // Dark inner optical aperture iris
      const irisGeo = trackGeo(new THREE.CircleGeometry(rOuter * 0.3, 28));
      const iris = new THREE.Mesh(irisGeo, lensBarrelMat);
      iris.position.set(lx, ly, caseHalfD + 0.052);
      group.add(iris);

      // Crisp primary blue-white & tiny secondary emerald optical reflections
      const specGeo = trackGeo(new THREE.CircleGeometry(0.012, 16));
      const spec = new THREE.Mesh(specGeo, catchlightMat);
      spec.position.set(lx - 0.02, ly + 0.022, caseHalfD + 0.053);
      group.add(spec);

      const spec2Geo = trackGeo(new THREE.CircleGeometry(0.006, 12));
      const spec2 = new THREE.Mesh(spec2Geo, catchlightSecMat);
      spec2.position.set(lx + 0.018, ly - 0.016, caseHalfD + 0.053);
      group.add(spec2);
    }

    // 4. Right Side of Full-Width Camera Bar: Adaptive Flash, LiDAR Scanner & Studio Mic
    const flashX = 0.355;
    const flashY = 2.37;
    const flashRingGeo = trackGeo(new THREE.TorusGeometry(0.052, 0.008, 14, 36));
    const flashRing = new THREE.Mesh(flashRingGeo, metalMaterial);
    flashRing.position.set(flashX, flashY, caseHalfD + 0.027);
    group.add(flashRing);

    const flashMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#F5ECD9'),
        emissive: new THREE.Color('#FAEED5'),
        emissiveIntensity: 0.2,
        roughness: 0.16,
        clearcoat: 1.0,
      })
    );
    const flashGeo = trackGeo(new THREE.CircleGeometry(0.049, 32));
    const flashMesh = new THREE.Mesh(flashGeo, flashMat);
    flashMesh.position.set(flashX, flashY, caseHalfD + 0.027);
    group.add(flashMesh);

    // LiDAR Scanner (bottom-right of camera bar)
    const lidarX = 0.355;
    const lidarY = 2.1;
    const lidarRingGeo = trackGeo(new THREE.TorusGeometry(0.055, 0.007, 14, 36));
    const lidarRing = new THREE.Mesh(lidarRingGeo, lensBezelMat);
    lidarRing.position.set(lidarX, lidarY, caseHalfD + 0.027);
    group.add(lidarRing);

    const lidarMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#13161C'),
        roughness: 0.12,
        metalness: 0.25,
        clearcoat: 0.9,
      })
    );
    const lidarGeo = trackGeo(new THREE.CircleGeometry(0.052, 32));
    const lidarMesh = new THREE.Mesh(lidarGeo, lidarMat);
    lidarMesh.position.set(lidarX, lidarY, caseHalfD + 0.027);
    group.add(lidarMesh);

    // Studio rear microphone pinhole centered between flash and LiDAR
    const micGeo = trackGeo(new THREE.CircleGeometry(0.018, 20));
    const micMesh = new THREE.Mesh(micGeo, lensBarrelMat);
    micMesh.position.set(0.355, 2.235, caseHalfD + 0.027);
    group.add(micMesh);

    // 5. Sublimatable Back Insert Plate strictly BELOW the camera bar with curved cradle shoulders
    // Matches the exact FOR IP17 PRO MAX printable area in the attached reference photo
    const xLeft = -0.596;
    const xRight = 0.596;
    const yBottom = 0.056;
    const yFlatTop = 1.918; // flush directly below the black camera bar bezel
    const yShoulder = 2.045; // smooth outer curve hugging the camera bar's bottom corners
    const flatHalfX = 0.385;
    const rBot = 0.172;

    const insertShape = new THREE.Shape();
    insertShape.moveTo(xLeft + rBot, yBottom);
    insertShape.lineTo(xRight - rBot, yBottom);
    insertShape.quadraticCurveTo(xRight, yBottom, xRight, yBottom + rBot);
    insertShape.lineTo(xRight, yShoulder);
    // Smooth concave upper-right shoulder cradling bottom-right corner of the camera bar
    insertShape.quadraticCurveTo(xRight - 0.05, yFlatTop + 0.012, flatHalfX, yFlatTop);
    insertShape.lineTo(-flatHalfX, yFlatTop);
    // Smooth concave upper-left shoulder cradling bottom-left corner of the camera bar
    insertShape.quadraticCurveTo(xLeft + 0.05, yFlatTop + 0.012, xLeft, yShoulder);
    insertShape.lineTo(xLeft, yBottom + rBot);
    insertShape.quadraticCurveTo(xLeft, yBottom, xLeft + rBot, yBottom);

    const insertBaseGeo = trackGeo(new THREE.ShapeGeometry(insertShape, 28));
    const insertBaseMesh = new THREE.Mesh(insertBaseGeo, baseMaterial);
    insertBaseMesh.position.z = caseHalfD + 0.002;
    insertBaseMesh.receiveShadow = true;
    group.add(insertBaseMesh);

    // Planar-UV transparent sublimation print overlay flush on insert plate
    const insertWrapGeo = trackGeo(new THREE.ShapeGeometry(insertShape, 28));
    const uvAttr = insertWrapGeo.attributes.uv;
    const posAttr = insertWrapGeo.attributes.position;
    const spanW = xRight - xLeft;
    const spanH = yShoulder - yBottom;
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      uvAttr.setXY(i, (px - xLeft) / spanW, (py - yBottom) / spanH);
    }
    uvAttr.needsUpdate = true;

    const insertWrapMesh = new THREE.Mesh(insertWrapGeo, wrapMaterial);
    insertWrapMesh.position.z = caseHalfD + 0.004;
    insertWrapMesh.receiveShadow = true;
    group.add(insertWrapMesh);

    // 6. Pro Max Tactile Side Buttons (Action + Volume on +X, Power + Camera Control on -X)
    const sideBtnSpecs: Array<[number, number, number, number]> = [
      [-caseHalfW - 0.017, 1.72, 0.3, 0.03], // Side / Power button
      [caseHalfW + 0.017, 2.04, 0.11, 0.028], // Action button
      [caseHalfW + 0.017, 1.78, 0.2, 0.03], // Volume up
      [caseHalfW + 0.017, 1.52, 0.2, 0.03], // Volume down
    ];
    for (const [bx, by, bh, bw] of sideBtnSpecs) {
      const btnGeo = trackGeo(new THREE.BoxGeometry(bw, bh, 0.062));
      const btn = new THREE.Mesh(btnGeo, tpuMat);
      btn.position.set(bx, by, 0);
      group.add(btn);
    }

    // Recessed sapphire Camera Control button on lower right edge (-X from back view)
    const camCtrlTrimGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.28, 0.056));
    const camCtrlTrim = new THREE.Mesh(camCtrlTrimGeo, metalMaterial);
    camCtrlTrim.position.set(-caseHalfW - 0.008, 0.88, 0);
    group.add(camCtrlTrim);

    const camCtrlBtnGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.25, 0.04));
    const camCtrlBtn = new THREE.Mesh(camCtrlBtnGeo, lensBarrelMat);
    camCtrlBtn.position.set(-caseHalfW - 0.01, 0.88, 0);
    group.add(camCtrlBtn);

    // Bottom USB-C port with brushed rim & precision speaker holes
    const portRimGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.012, 0.072));
    const portRim = new THREE.Mesh(portRimGeo, metalMaterial);
    portRim.position.set(0, 0.002, 0);
    group.add(portRim);

    const portGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.015, 0.052));
    const portMesh = new THREE.Mesh(portGeo, lensBarrelMat);
    portMesh.position.set(0, 0.004, 0);
    group.add(portMesh);

    const spkHoleGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 12));
    const spkPositions = [-0.39, -0.34, -0.29, -0.24, 0.24, 0.29, 0.34, 0.39];
    const spkInst = new THREE.InstancedMesh(spkHoleGeo, lensBarrelMat, spkPositions.length);
    const spkDummy = new THREE.Object3D();
    spkPositions.forEach((sx, idx) => {
      spkDummy.position.set(sx, 0.003, 0);
      spkDummy.updateMatrix();
      spkInst.setMatrixAt(idx, spkDummy.matrix);
    });
    spkInst.instanceMatrix.needsUpdate = true;
    spkInst.computeBoundingSphere();
    group.add(spkInst);

    // 7. Front Pro Max Edge-to-Edge OLED Display & Dynamic Island (visible when orbiting to front)
    const screenShape = makeRoundedRectShape(-0.585, 0.068, 1.17, 2.524, 0.17);
    const screenGeo = trackGeo(new THREE.ShapeGeometry(screenShape, 28));
    screenGeo.rotateY(Math.PI);
    const screenMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#0B0F16'),
        roughness: 0.05,
        metalness: 0.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        envMapIntensity: 1.45,
      })
    );
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.z = -(caseHalfD + 0.002);
    group.add(screenMesh);

    const islandPillGeo = trackGeo(new THREE.CapsuleGeometry(0.03, 0.17, 8, 16));
    islandPillGeo.rotateZ(Math.PI / 2);
    const islandPill = new THREE.Mesh(islandPillGeo, lensBarrelMat);
    islandPill.position.set(0, 2.47, -(caseHalfD + 0.006));
    group.add(islandPill);

    const frontCamGeo = trackGeo(new THREE.CircleGeometry(0.014, 16));
    frontCamGeo.rotateY(Math.PI);
    const frontCam = new THREE.Mesh(frontCamGeo, lensGlassMat);
    frontCam.position.set(-0.075, 2.47, -(caseHalfD + 0.008));
    group.add(frontCam);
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
