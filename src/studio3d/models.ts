import * as THREE from 'three';
import type { FinishMode, VesselId } from './types';

export const MUG_HANDLE_GAP_HALF = 0.255;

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
  tpuBump: THREE.CanvasTexture;
  flashFresnelTex?: THREE.CanvasTexture | null;
  bottomMugTex?: THREE.CanvasTexture | null;
  bottomTumblerTex?: THREE.CanvasTexture | null;
  oledScreenTex?: THREE.CanvasTexture | null;
  baseColor: string;
  accentColor: string;
  finish: FinishMode;
  isSoftwareGl: boolean;
}

const _Z_AXIS = new THREE.Vector3(0, 0, 1);

export function applyFinishToMaterial(
  mat: THREE.MeshPhysicalMaterial,
  finish: FinishMode
): void {
  const prevClearcoat = mat.clearcoat > 0;
  const prevAnisotropy = mat.anisotropy > 0;

  if (finish === 'mate') {
    mat.metalness = 0.0;
    mat.roughness = 0.66;
    mat.clearcoat = 0.04;
    mat.clearcoatRoughness = 0.56;
    mat.envMapIntensity = 0.68;
    mat.anisotropy = 0.0;
  } else if (finish === 'metalico') {
    mat.metalness = 0.9;
    mat.roughness = 0.2;
    mat.clearcoat = 0.42;
    mat.clearcoatRoughness = 0.12;
    mat.envMapIntensity = 1.5;
    mat.anisotropy = 0.85;
  } else {
    // High-gloss kiln-fired porcelain glaze for crisp studio softbox reflections
    mat.metalness = 0.02;
    mat.roughness = 0.095;
    mat.clearcoat = 1.0;
    mat.clearcoatRoughness = 0.035;
    mat.envMapIntensity = 1.38;
    mat.anisotropy = 0.0;
  }

  // Only recompile shader program when USE_* define toggles actually change
  if (prevClearcoat !== mat.clearcoat > 0 || prevAnisotropy !== mat.anisotropy > 0) {
    mat.needsUpdate = true;
  }
}

export function syncMaterialSurfaceMaps(
  mat: THREE.MeshPhysicalMaterial,
  finish: FinishMode,
  ceramicGrain: THREE.CanvasTexture,
  ceramicBump: THREE.CanvasTexture,
  brushedGrain: THREE.CanvasTexture
): void {
  const nextRough = finish === 'metalico' ? brushedGrain : ceramicGrain;
  const nextBump = finish === 'metalico' ? null : ceramicBump;
  const roughDefineChanged = (mat.roughnessMap !== null) !== (nextRough !== null);
  const bumpDefineChanged = (mat.bumpMap !== null) !== (nextBump !== null);
  mat.roughnessMap = nextRough;
  mat.bumpMap = nextBump;
  if (roughDefineChanged || bumpDefineChanged) {
    mat.needsUpdate = true;
  }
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
 * Offsets a bottom-to-top 2D lathe profile outward along its curve normal and
 * resamples it uniformly by arc length so UV.v distributes evenly with zero
 * stretching across curved foot bevels and rolled upper shoulders.
 */
function buildOffsetArcLengthProfile(
  rawPts: Array<[number, number]>,
  offset: number,
  sampleCount = 48
): Array<[number, number]> {
  const cumLen: number[] = [0];
  for (let i = 1; i < rawPts.length; i++) {
    const dr = rawPts[i][0] - rawPts[i - 1][0];
    const dy = rawPts[i][1] - rawPts[i - 1][1];
    cumLen.push(cumLen[i - 1] + Math.hypot(dr, dy));
  }
  const totalLen = cumLen[cumLen.length - 1] || 1;

  // Resample densely and uniformly by arc length
  const resampled: Array<[number, number]> = [];
  let seg = 0;
  for (let i = 0; i <= sampleCount; i++) {
    const target = (i / sampleCount) * totalLen;
    while (seg < cumLen.length - 2 && cumLen[seg + 1] < target) {
      seg++;
    }
    const segLen = Math.max(1e-6, cumLen[seg + 1] - cumLen[seg]);
    const t = Math.max(0, Math.min(1, (target - cumLen[seg]) / segLen));
    resampled.push([
      rawPts[seg][0] + (rawPts[seg + 1][0] - rawPts[seg][0]) * t,
      rawPts[seg][1] + (rawPts[seg + 1][1] - rawPts[seg][1]) * t,
    ]);
  }

  // Offset outward along averaged 2D curve normal (+dy, -dr) for bottom-to-top curves
  return resampled.map((pt, i) => {
    const prev = resampled[Math.max(0, i - 1)];
    const next = resampled[Math.min(resampled.length - 1, i + 1)];
    const dr = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dr, dy) || 1;
    const nr = dy / len;
    const ny = -dr / len;
    return [pt[0] + nr * offset, pt[1] + ny * offset];
  });
}

function makeRoundedRectShape(
  x0: number,
  y0: number,
  w: number,
  h: number,
  r: number
): THREE.Shape {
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
}

function makeRoundedRectPath(
  x0: number,
  y0: number,
  w: number,
  h: number,
  r: number
): THREE.Path {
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
}

function applyCavityAoVertexColors(
  geo: THREE.BufferGeometry,
  yBottom: number,
  yTop: number,
  minShade = 0.64
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const span = Math.max(0.001, yTop - yBottom);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, (y - yBottom) / span));
    // Deep gentle bounce-shadow near bottom corner, opening cleanly to full glaze near rim
    const shade = minShade + (1 - minShade) * Math.pow(t, 0.58);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.992;
    colors[i * 3 + 2] = shade * 0.985;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds an ergonomic cast-porcelain mug handle or flattened carry strap with
 * smooth oval/squircle cross-section, gentle thumb-rest contour, and flared
 * slip-cast root shoulders that conform cleanly to the vessel wall.
 */
function buildSculptedHandleGeometry(
  points: THREE.Vector3[],
  tubularSegments = 88,
  radialSegments = 36,
  baseRadiusX = 0.105,
  baseRadiusZ = 0.125,
  flareAmount = 0.58,
  planeAxis: 'z' | 'y' = 'z',
  wallRadiusAtY?: (y: number) => number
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
  const refAxis = planeAxis === 'y' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);

    const tangent = frames.tangents[i];
    B.copy(refAxis);
    N.crossVectors(B, tangent);
    if (N.lengthSq() < 0.0001) {
      N.set(1, 0, 0);
    } else {
      N.normalize();
    }
    B.crossVectors(tangent, N).normalize();

    // Smooth slip-cast ceramic root flare near t=0 and t=1
    const rootDist = Math.min(t, 1 - t);
    const rootBlend = Math.max(0, 1 - rootDist / 0.22);
    const flare = 1 + flareAmount * Math.pow(rootBlend, 2.35);

    // Subtle ergonomic ribbon slimming toward the outer grip apex
    const gripTaper = 1 - 0.1 * Math.sin(t * Math.PI);

    const rInPlane = baseRadiusX * gripTaper * (1 + (flare - 1) * 0.85);
    const rSide = baseRadiusZ * gripTaper * (1 + (flare - 1) * 0.92);

    // Slightly flatter outer ribbon face for a genuine cast-porcelain comfort grip
    const flatExp = 0.78 + 0.1 * Math.pow(rootBlend, 1.5);

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const sqCos = Math.sign(cos) * Math.pow(Math.abs(cos), flatExp);
      const sqSin = Math.sign(sin) * Math.pow(Math.abs(sin), flatExp);

      V.copy(P)
        .addScaledVector(N, sqCos * rInPlane)
        .addScaledVector(B, sqSin * rSide);

      // Conform root vertices radially inside the curved mug wall for a seamless fillet seam
      if (wallRadiusAtY && rootBlend > 0.01) {
        const wallR = wallRadiusAtY(V.y);
        const angleOnWall = Math.atan2(V.z, Math.max(0.05, V.x));
        const targetX = Math.cos(angleOnWall) * (wallR - 0.022);
        const conformMix = Math.pow(rootBlend, 3.2);
        if (V.x > targetX) {
          V.x = THREE.MathUtils.lerp(V.x, targetX, conformMix * 0.95);
        }
      }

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
 * Builds one of five high-fidelity multi-part sublimation product assemblies grounded flush at y = 0.
 */
export function buildVesselAssembly(params: BuildVesselParams): VesselAssembly {
  const {
    vesselId,
    wrapTexture,
    ceramicGrain,
    ceramicBump,
    brushedGrain,
    tpuBump,
    flashFresnelTex,
    bottomMugTex,
    bottomTumblerTex,
    oledScreenTex,
    baseColor,
    accentColor,
    finish,
    isSoftwareGl,
  } = params;

  const group = new THREE.Group();
  group.name = `vessel-${vesselId}`;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const accentClones: THREE.MeshPhysicalMaterial[] = [];
  const instancedMeshes: THREE.InstancedMesh[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackAccentClone = (
    overrides: Partial<THREE.MeshPhysicalMaterialParameters> = {}
  ): THREE.MeshPhysicalMaterial => {
    const m = trackMat(accentMaterial.clone());
    Object.assign(m, overrides);
    m.needsUpdate = true;
    accentClones.push(m);
    return m;
  };

  // Core shared PBR materials with kiln micro-bump for lifelike reflections
  const baseMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(baseColor),
      roughnessMap: finish === 'metalico' ? brushedGrain : ceramicGrain,
      bumpMap: finish === 'metalico' ? null : ceramicBump,
      bumpScale: 0.00022,
    })
  );
  applyFinishToMaterial(baseMaterial, finish);

  const wrapMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: wrapTexture,
      transparent: true,
      depthWrite: false,
      roughnessMap: finish === 'metalico' ? brushedGrain : ceramicGrain,
      bumpMap: finish === 'metalico' ? null : ceramicBump,
      bumpScale: 0.00018,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  applyFinishToMaterial(wrapMaterial, finish);

  const accentMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(accentColor),
      roughness: finish === 'mate' ? 0.56 : 0.1,
      metalness: 0.03,
      clearcoat: finish === 'mate' ? 0.06 : 1.0,
      clearcoatRoughness: 0.04,
      bumpMap: ceramicBump,
      bumpScale: 0.00022,
      envMapIntensity: 1.34,
    })
  );
  if (vesselId === 'taza' || vesselId === 'taza_conica') {
    syncMaterialSurfaceMaps(accentMaterial, finish, ceramicGrain, ceramicBump, brushedGrain);
    applyFinishToMaterial(accentMaterial, finish);
  }

  const metalMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#DDE3EA'),
      metalness: 0.96,
      roughness: 0.15,
      roughnessMap: brushedGrain,
      anisotropy: 0.9,
      anisotropyRotation: Math.PI * 0.5,
      envMapIntensity: 1.55,
    })
  );

  const stonewareMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#DDD5C6'),
      roughness: 0.94,
      metalness: 0.0,
      bumpMap: tpuBump,
      bumpScale: 0.0024,
    })
  );

  const siliconeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#20252E'),
      roughness: 0.78,
      metalness: 0.02,
      bumpMap: tpuBump,
      bumpScale: 0.0022,
    })
  );

  const cavityDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#090C11'),
      roughness: 0.92,
      metalness: 0.05,
    })
  );

  let lidMaterial: THREE.MeshPhysicalMaterial | undefined;

  if (vesselId === 'taza') {
    // --- 1. TAZA CERÁMICA 11 OZ — Studio-grade thick-walled kiln-fired porcelain ---
    // Scale: ~1 unit ≈ 5 cm -> height ~1.94 units (9.7 cm), diameter ~1.64 (8.2 cm)
    const mugWallRadiusAtY = (y: number) => {
      // Subtle taut porcelain curve (+0.004 mid-height crown) for rich vertical softbox reflections
      const t = Math.max(0, Math.min(1, (y - 0.19) / 1.63));
      return 0.822 + 0.0045 * Math.sin(t * Math.PI);
    };

    const outerPts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.056),
      new THREE.Vector2(0.64, 0.056),
      new THREE.Vector2(0.676, 0.036),
      new THREE.Vector2(0.692, 0.036),
      new THREE.Vector2(0.738, 0.038),
      new THREE.Vector2(0.764, 0.054),
      new THREE.Vector2(0.79, 0.088),
      new THREE.Vector2(0.809, 0.132),
      new THREE.Vector2(0.819, 0.175),
    ];
    // Smooth sampled outer cylinder wall catching silky vertical studio window reflections
    for (let i = 0; i <= 16; i++) {
      const y = 0.19 + (i / 16) * 1.63;
      outerPts.push(new THREE.Vector2(mugWallRadiusAtY(y), y));
    }
    // Rounded upper shoulder smoothly rolling into the outer rim crest (glaze break sits cleanly at crest)
    outerPts.push(
      new THREE.Vector2(0.819, 1.855),
      new THREE.Vector2(0.811, 1.894),
      new THREE.Vector2(0.796, 1.92),
      new THREE.Vector2(0.774, 1.936),
      new THREE.Vector2(0.758, 1.94)
    );
    const outerGeo = trackGeo(new THREE.LatheGeometry(outerPts, 144));
    outerGeo.computeVertexNormals();
    const outerBody = new THREE.Mesh(outerGeo, baseMaterial);
    outerBody.castShadow = true;
    outerBody.receiveShadow = true;
    group.add(outerBody);

    // Subtle dipped-glaze foot margin ring right above unglazed bisque stoneware foot
    const glazeTrimGeo = trackGeo(new THREE.TorusGeometry(0.756, 0.011, 16, 128));
    glazeTrimGeo.rotateX(Math.PI / 2);
    const glazeTrim = new THREE.Mesh(glazeTrimGeo, baseMaterial);
    glazeTrim.position.y = 0.049;
    group.add(glazeTrim);

    // Unglazed matte bisque stoneware foot ring (grounded flush at y = 0)
    const footGeo = trackGeo(new THREE.TorusGeometry(0.712, 0.025, 24, 128));
    footGeo.rotateX(Math.PI / 2);
    const footRing = new THREE.Mesh(footGeo, stonewareMat);
    footRing.position.y = 0.025;
    footRing.receiveShadow = true;
    group.add(footRing);

    // Recessed glazed bottom disc with subtle ceramic kiln stamp (visible from low angles)
    const bottomDiscMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: bottomMugTex,
        roughness: 0.36,
        metalness: 0.0,
      })
    );
    const bottomDiscGeo = trackGeo(new THREE.CircleGeometry(0.66, 72));
    bottomDiscGeo.rotateX(Math.PI / 2);
    const bottomDisc = new THREE.Mesh(bottomDiscGeo, bottomDiscMat);
    bottomDisc.position.y = 0.052;
    group.add(bottomDisc);

    // Seamless thick-walled rolled porcelain lip + interior cavity (FrontSide, zero Z-fighting, AO shaded)
    const innerPts: THREE.Vector2[] = [];
    // Semicircular rolled lip arch starting directly at the outer rim crest (0.758, 1.94)
    const rimCx = 0.758;
    const rimCy = 1.883;
    const rimR = 0.057;
    for (let i = 0; i <= 10; i++) {
      const ang = Math.PI * 0.5 + (i / 10) * Math.PI * 0.5;
      innerPts.push(
        new THREE.Vector2(rimCx + Math.cos(ang) * rimR, rimCy + Math.sin(ang) * rimR)
      );
    }
    // Slight smooth vertical taper into deep curved floor well
    innerPts.push(
      new THREE.Vector2(0.7, 1.76),
      new THREE.Vector2(0.696, 1.2),
      new THREE.Vector2(0.692, 0.42),
      new THREE.Vector2(0.684, 0.3),
      new THREE.Vector2(0.666, 0.232),
      new THREE.Vector2(0.632, 0.194),
      new THREE.Vector2(0.575, 0.175),
      new THREE.Vector2(0.32, 0.168),
      new THREE.Vector2(0.0, 0.166)
    );
    const innerGeo = trackGeo(new THREE.LatheGeometry(innerPts, 144));
    innerGeo.computeVertexNormals();
    applyCavityAoVertexColors(innerGeo, 0.166, 1.94, 0.62);

    const innerMat = trackAccentClone({
      side: THREE.FrontSide,
      vertexColors: true,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.receiveShadow = true;
    group.add(innerMesh);

    // Classic ergonomic cast-porcelain ribbon C-handle with smooth wall-conforming root flares
    const handleGeo = trackGeo(
      buildSculptedHandleGeometry(
        [
          new THREE.Vector3(0.76, 1.56, 0),
          new THREE.Vector3(1.06, 1.57, 0),
          new THREE.Vector3(1.29, 1.49, 0),
          new THREE.Vector3(1.395, 1.26, 0),
          new THREE.Vector3(1.405, 0.96, 0),
          new THREE.Vector3(1.345, 0.66, 0),
          new THREE.Vector3(1.18, 0.45, 0),
          new THREE.Vector3(0.98, 0.4, 0),
          new THREE.Vector3(0.76, 0.415, 0),
        ],
        96,
        36,
        0.098,
        0.122,
        0.58,
        'z',
        mugWallRadiusAtY
      )
    );
    const handle = new THREE.Mesh(handleGeo, accentMaterial);
    handle.castShadow = true;
    handle.receiveShadow = true;
    group.add(handle);

    // Full-bleed top-to-bottom sublimation wrap hugging from just above bisque foot up to the rim crest
    const mugWrapSource: Array<[number, number]> = [
      [0.766, 0.056],
      [0.79, 0.088],
      [0.809, 0.132],
      [0.819, 0.175],
    ];
    for (let i = 0; i <= 16; i++) {
      const y = 0.19 + (i / 16) * 1.63;
      mugWrapSource.push([mugWallRadiusAtY(y), y]);
    }
    mugWrapSource.push(
      [0.819, 1.855],
      [0.811, 1.894],
      [0.796, 1.92],
      [0.774, 1.936],
      [0.758, 1.94]
    );
    const wrapProfile = buildOffsetArcLengthProfile(mugWrapSource, 0.0022, 56);
    const wrapGeo = trackGeo(
      makeSublimationWrapGeometry(
        wrapProfile,
        Math.PI * 0.5 + MUG_HANDLE_GAP_HALF,
        Math.PI * 2 - MUG_HANDLE_GAP_HALF * 2,
        144
      )
    );
    const wrapMesh = new THREE.Mesh(wrapGeo, wrapMaterial);
    wrapMesh.castShadow = false;
    wrapMesh.receiveShadow = true;
    group.add(wrapMesh);

    group.position.x = -0.18;
  } else if (vesselId === 'termo_skinny') {
    // --- 2. TERMO SKINNY 20 OZ — Double-wall stainless steel + crystal acrylic slider lid ---
    const bodyPts = [
      new THREE.Vector2(0.0, 0.045),
      new THREE.Vector2(0.54, 0.045),
      new THREE.Vector2(0.59, 0.018),
      new THREE.Vector2(0.625, 0.055),
      new THREE.Vector2(0.648, 0.16),
      new THREE.Vector2(0.654, 0.24),
      new THREE.Vector2(0.655, 2.74),
      new THREE.Vector2(0.648, 2.835),
      new THREE.Vector2(0.625, 2.875),
      new THREE.Vector2(0.595, 2.875),
    ];
    const body = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(bodyPts, 128)), baseMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Laser-etched recessed brushed stainless base disc
    const baseStampMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: bottomTumblerTex,
        metalness: 0.85,
        roughness: 0.28,
      })
    );
    const bottomDiscGeo = trackGeo(new THREE.CircleGeometry(0.56, 64));
    bottomDiscGeo.rotateX(Math.PI / 2);
    const bottomDisc = new THREE.Mesh(bottomDiscGeo, baseStampMat);
    bottomDisc.position.y = 0.042;
    group.add(bottomDisc);

    // Brushed stainless bottom rim collar (shows real uncoated metal edge at bottom!)
    const baseRimPts = [
      new THREE.Vector2(0.56, 0.0),
      new THREE.Vector2(0.618, 0.026),
      new THREE.Vector2(0.644, 0.095),
      new THREE.Vector2(0.656, 0.18),
      new THREE.Vector2(0.656, 0.225),
      new THREE.Vector2(0.62, 0.225),
    ];
    const baseRim = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(baseRimPts, 128)),
      metalMaterial
    );
    baseRim.receiveShadow = true;
    group.add(baseRim);

    // Double-wall stainless upper lip collar & inner steel cavity visible through clear lid
    const upperNeckPts = [
      new THREE.Vector2(0.657, 2.74),
      new THREE.Vector2(0.657, 2.84),
      new THREE.Vector2(0.635, 2.892),
      new THREE.Vector2(0.595, 2.905),
      new THREE.Vector2(0.578, 2.89),
      new THREE.Vector2(0.575, 2.45),
      new THREE.Vector2(0.0, 2.45),
    ];
    const upperNeck = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(upperNeckPts, 128)),
      metalMaterial
    );
    upperNeck.castShadow = true;
    group.add(upperNeck);

    // Ribbed matte silicone sealing gasket ring tucked cleanly inside clear lid rim
    const gasketPts = [
      new THREE.Vector2(0.572, 2.80),
      new THREE.Vector2(0.606, 2.815),
      new THREE.Vector2(0.606, 2.85),
      new THREE.Vector2(0.585, 2.868),
      new THREE.Vector2(0.606, 2.885),
      new THREE.Vector2(0.606, 2.92),
      new THREE.Vector2(0.572, 2.93),
    ];
    const gasket = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(gasketPts, 96)),
      siliconeMat
    );
    group.add(gasket);

    // Crystal-clear push-on Tritan acrylic splash lid
    lidMaterial = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#EEF5FC'),
        roughness: 0.055,
        metalness: 0.0,
        transmission: isSoftwareGl ? 0 : 0.9,
        transparent: true,
        opacity: isSoftwareGl ? 0.44 : 0.96,
        ior: 1.49,
        thickness: 0.36,
        clearcoat: 1.0,
        clearcoatRoughness: 0.035,
        depthWrite: false,
      })
    );
    const lidPts = [
      new THREE.Vector2(0.0, 2.985),
      new THREE.Vector2(0.56, 2.985),
      new THREE.Vector2(0.63, 2.978),
      new THREE.Vector2(0.662, 2.948),
      new THREE.Vector2(0.666, 2.91),
      new THREE.Vector2(0.66, 2.865),
      new THREE.Vector2(0.602, 2.865),
    ];
    const lidMesh = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(lidPts, 128)), lidMaterial);
    lidMesh.position.y = 0.025;
    lidMesh.renderOrder = 2;
    group.add(lidMesh);

    // Recessed dark sip drinking slot under the slide latch
    const sipSlotShape = makeRoundedRectShape(-0.085, -0.055, 0.17, 0.11, 0.045);
    const sipSlotGeo = trackGeo(new THREE.ShapeGeometry(sipSlotShape, 16));
    sipSlotGeo.rotateX(-Math.PI / 2);
    const sipSlot = new THREE.Mesh(sipSlotGeo, cavityDarkMat);
    sipSlot.position.set(0, 3.012, 0.37);
    group.add(sipSlot);

    // Sculpted beveled pill-shaped magnetic/friction slider latch
    const sliderShape = makeRoundedRectShape(-0.125, -0.22, 0.25, 0.44, 0.095);
    const sliderGeo = trackGeo(
      new THREE.ExtrudeGeometry(sliderShape, {
        depth: 0.034,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 4,
        curveSegments: 20,
      })
    );
    sliderGeo.rotateX(-Math.PI / 2);
    const sliderMat = trackAccentClone({ roughness: 0.38, clearcoat: 0.35 });
    const slider = new THREE.Mesh(sliderGeo, sliderMat);
    slider.position.set(0, 3.015, 0.22);
    slider.castShadow = true;
    group.add(slider);

    // Subtle molded thumb grip ridges on the slider latch
    const ridgeGeo = trackGeo(new THREE.CapsuleGeometry(0.008, 0.13, 6, 12));
    ridgeGeo.rotateZ(Math.PI / 2);
    for (const rz of [0.16, 0.2, 0.24]) {
      const ridge = new THREE.Mesh(ridgeGeo, siliconeMat);
      ridge.position.set(0, 3.063, rz);
      group.add(ridge);
    }

    // Silicone center straw grommet ring
    const grommetGeo = trackGeo(new THREE.TorusGeometry(0.068, 0.019, 14, 32));
    grommetGeo.rotateX(Math.PI / 2);
    const grommet = new THREE.Mesh(grommetGeo, siliconeMat);
    grommet.position.set(-0.075, 3.015, -0.055);
    group.add(grommet);

    // Slightly curved polished stainless steel reusable straw with real hollow bore
    const strawCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.065, 2.38, -0.045),
      new THREE.Vector3(-0.08, 3.08, -0.058),
      new THREE.Vector3(-0.1, 3.56, -0.08),
      new THREE.Vector3(-0.165, 3.86, -0.115),
    ]);
    const strawGeo = trackGeo(new THREE.TubeGeometry(strawCurve, 44, 0.048, 28, false));
    const straw = new THREE.Mesh(strawGeo, metalMaterial);
    straw.castShadow = true;
    group.add(straw);

    // Straw rolled lip + inner hollow dark opening at very tip
    const strawTipPoint = strawCurve.getPoint(1);
    const strawTipDir = strawCurve.getTangent(1);
    const strawLipGeo = trackGeo(new THREE.TorusGeometry(0.045, 0.007, 12, 28));
    const strawLip = new THREE.Mesh(strawLipGeo, metalMaterial);
    strawLip.position.copy(strawTipPoint);
    strawLip.quaternion.setFromUnitVectors(_Z_AXIS, strawTipDir);
    group.add(strawLip);

    const strawBoreGeo = trackGeo(new THREE.CircleGeometry(0.039, 24));
    const strawBore = new THREE.Mesh(strawBoreGeo, cavityDarkMat);
    strawBore.position.copy(strawTipPoint).addScaledVector(strawTipDir, 0.002);
    strawBore.quaternion.setFromUnitVectors(_Z_AXIS, strawTipDir);
    group.add(strawBore);

    // Full 360° sublimation wrap revealing subtle real stainless steel top & bottom rims
    const wrapGeo = trackGeo(
      makeSublimationWrapGeometry(
        [
          [0.6565, 0.228],
          [0.6585, 2.74],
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
    // --- 3. BOTELLA TÉRMICA SPORT 24 OZ — Wide-mouth hydro flask style ---
    const bottlePts = [
      new THREE.Vector2(0.0, 0.042),
      new THREE.Vector2(0.62, 0.042),
      new THREE.Vector2(0.69, 0.025),
      new THREE.Vector2(0.735, 0.11),
      new THREE.Vector2(0.742, 0.22),
      new THREE.Vector2(0.742, 2.08),
      new THREE.Vector2(0.71, 2.27),
      new THREE.Vector2(0.62, 2.43),
      new THREE.Vector2(0.51, 2.54),
      new THREE.Vector2(0.468, 2.60),
      new THREE.Vector2(0.468, 2.79),
    ];
    const bottle = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(bottlePts, 128)),
      baseMaterial
    );
    bottle.castShadow = true;
    bottle.receiveShadow = true;
    group.add(bottle);

    // Recessed brushed steel bottom stamp
    const baseStampMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: bottomTumblerTex,
        metalness: 0.85,
        roughness: 0.28,
      })
    );
    const bottomDiscGeo = trackGeo(new THREE.CircleGeometry(0.64, 64));
    bottomDiscGeo.rotateX(Math.PI / 2);
    const bottomDisc = new THREE.Mesh(bottomDiscGeo, baseStampMat);
    bottomDisc.position.y = 0.036;
    group.add(bottomDisc);

    // Textured matte silicone protective boot with beveled top lip & groove
    const bootPts = [
      new THREE.Vector2(0.62, 0.0),
      new THREE.Vector2(0.695, 0.012),
      new THREE.Vector2(0.748, 0.068),
      new THREE.Vector2(0.764, 0.16),
      new THREE.Vector2(0.764, 0.285),
      new THREE.Vector2(0.752, 0.305),
      new THREE.Vector2(0.742, 0.31),
    ];
    const bootMat = trackAccentClone({
      roughness: 0.78,
      metalness: 0.0,
      clearcoat: 0.03,
      bumpMap: tpuBump,
      bumpScale: 0.0028,
    });
    const boot = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(bootPts, 128)), bootMat);
    boot.castShadow = true;
    boot.receiveShadow = true;
    group.add(boot);

    // Machined brushed stainless steel neck collar with delicate thread grooves
    const neckPts = [
      new THREE.Vector2(0.466, 2.57),
      new THREE.Vector2(0.495, 2.595),
      new THREE.Vector2(0.495, 2.635),
      new THREE.Vector2(0.482, 2.65),
      new THREE.Vector2(0.498, 2.665),
      new THREE.Vector2(0.498, 2.69),
      new THREE.Vector2(0.482, 2.705),
      new THREE.Vector2(0.498, 2.72),
      new THREE.Vector2(0.498, 2.755),
      new THREE.Vector2(0.466, 2.78),
    ];
    const neck = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(neckPts, 96)), metalMaterial);
    neck.castShadow = true;
    group.add(neck);

    // Sculpted beveled wide-mouth sport lid with concave thumb well on top
    const capPts = [
      new THREE.Vector2(0.485, 2.72),
      new THREE.Vector2(0.518, 2.735),
      new THREE.Vector2(0.522, 3.09),
      new THREE.Vector2(0.498, 3.155),
      new THREE.Vector2(0.455, 3.185),
      new THREE.Vector2(0.36, 3.185),
      new THREE.Vector2(0.31, 3.145),
      new THREE.Vector2(0.0, 3.135),
    ];
    const capMat = trackAccentClone({
      roughness: 0.56,
      metalness: 0.02,
      clearcoat: 0.08,
      bumpMap: tpuBump,
      bumpScale: 0.0022,
    });
    const cap = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(capPts, 96)), capMat);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    // Rounded vertical tactile grip ribs around the cap collar
    const ribGeo = trackGeo(new THREE.CapsuleGeometry(0.014, 0.24, 6, 12));
    const ribCount = 34;
    const ribs = new THREE.InstancedMesh(ribGeo, siliconeMat, ribCount);
    instancedMeshes.push(ribs);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < ribCount; i++) {
      const angle = (i / ribCount) * Math.PI * 2;
      dummy.position.set(Math.sin(angle) * 0.52, 2.91, Math.cos(angle) * 0.52);
      dummy.rotation.set(0, angle, 0);
      dummy.updateMatrix();
      ribs.setMatrixAt(i, dummy.matrix);
    }
    ribs.instanceMatrix.needsUpdate = true;
    ribs.computeBoundingSphere();
    group.add(ribs);

    // Articulated brushed steel hinge lugs & pivot pins holding the carry strap
    for (const side of [-1, 1]) {
      const lugGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.095, 28));
      lugGeo.rotateZ(Math.PI / 2);
      const lug = new THREE.Mesh(lugGeo, capMat);
      lug.position.set(side * 0.495, 3.035, 0);
      lug.castShadow = true;
      group.add(lug);

      const pinGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.12, 24));
      pinGeo.rotateZ(Math.PI / 2);
      const pin = new THREE.Mesh(pinGeo, metalMaterial);
      pin.position.set(side * 0.515, 3.035, 0);
      group.add(pin);
    }

    // Ergonomic flattened wide carry handle strap
    const loopGeo = trackGeo(
      buildSculptedHandleGeometry(
        [
          new THREE.Vector3(-0.48, 3.04, 0),
          new THREE.Vector3(-0.47, 3.38, 0),
          new THREE.Vector3(-0.28, 3.57, 0),
          new THREE.Vector3(0, 3.63, 0),
          new THREE.Vector3(0.28, 3.57, 0),
          new THREE.Vector3(0.47, 3.38, 0),
          new THREE.Vector3(0.48, 3.04, 0),
        ],
        64,
        24,
        0.052,
        0.105,
        0.18
      )
    );
    const loop = new THREE.Mesh(loopGeo, siliconeMat);
    loop.castShadow = true;
    loop.receiveShadow = true;
    group.add(loop);

    // Sublimation print sleeve wrapped smoothly around straight cylinder wall
    const wrapGeo = trackGeo(
      makeSublimationWrapGeometry(
        [
          [0.7445, 0.34],
          [0.7445, 2.05],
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
    const conicaWallRadiusAtY = (y: number) => {
      const t = Math.max(0, Math.min(1, (y - 0.14) / (2.025 - 0.14)));
      return 0.635 + (0.922 - 0.635) * t;
    };

    const outerPts = [
      new THREE.Vector2(0.0, 0.048),
      new THREE.Vector2(0.54, 0.048),
      new THREE.Vector2(0.585, 0.026),
      new THREE.Vector2(0.618, 0.08),
      new THREE.Vector2(0.635, 0.14),
      new THREE.Vector2(0.922, 2.025),
      new THREE.Vector2(0.919, 2.078),
      new THREE.Vector2(0.908, 2.114),
      new THREE.Vector2(0.892, 2.134),
      new THREE.Vector2(0.87, 2.144),
    ];
    const outerGeo = trackGeo(new THREE.LatheGeometry(outerPts, 144));
    outerGeo.computeVertexNormals();
    const outerBody = new THREE.Mesh(outerGeo, baseMaterial);
    outerBody.castShadow = true;
    outerBody.receiveShadow = true;
    group.add(outerBody);

    const glazeTrimGeo = trackGeo(new THREE.TorusGeometry(0.612, 0.01, 16, 128));
    glazeTrimGeo.rotateX(Math.PI / 2);
    const glazeTrim = new THREE.Mesh(glazeTrimGeo, baseMaterial);
    glazeTrim.position.y = 0.046;
    group.add(glazeTrim);

    const footGeo = trackGeo(new THREE.TorusGeometry(0.585, 0.024, 24, 128));
    footGeo.rotateX(Math.PI / 2);
    const footRing = new THREE.Mesh(footGeo, stonewareMat);
    footRing.position.y = 0.024;
    footRing.receiveShadow = true;
    group.add(footRing);

    const bottomDiscMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: bottomMugTex,
        roughness: 0.36,
        metalness: 0.0,
      })
    );
    const bottomDiscGeo = trackGeo(new THREE.CircleGeometry(0.555, 72));
    bottomDiscGeo.rotateX(Math.PI / 2);
    const bottomDisc = new THREE.Mesh(bottomDiscGeo, bottomDiscMat);
    bottomDisc.position.y = 0.044;
    group.add(bottomDisc);

    // Rolled porcelain lip + tapered interior cavity with subtle AO bounce shadow
    const innerPts: THREE.Vector2[] = [];
    const rimCx = 0.87;
    const rimCy = 2.09;
    const rimR = 0.054;
    for (let i = 0; i <= 10; i++) {
      const ang = Math.PI * 0.5 + (i / 10) * Math.PI * 0.5;
      innerPts.push(
        new THREE.Vector2(rimCx + Math.cos(ang) * rimR, rimCy + Math.sin(ang) * rimR)
      );
    }
    innerPts.push(
      new THREE.Vector2(0.81, 2.0),
      new THREE.Vector2(0.542, 0.255),
      new THREE.Vector2(0.512, 0.205),
      new THREE.Vector2(0.465, 0.18),
      new THREE.Vector2(0.28, 0.174),
      new THREE.Vector2(0.0, 0.172)
    );
    const innerGeo = trackGeo(new THREE.LatheGeometry(innerPts, 144));
    innerGeo.computeVertexNormals();
    applyCavityAoVertexColors(innerGeo, 0.172, 2.144, 0.62);

    const innerMat = trackAccentClone({
      side: THREE.FrontSide,
      vertexColors: true,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.receiveShadow = true;
    group.add(innerMesh);

    const handleGeo = trackGeo(
      buildSculptedHandleGeometry(
        [
          new THREE.Vector3(0.82, 1.72, 0),
          new THREE.Vector3(1.16, 1.78, 0),
          new THREE.Vector3(1.38, 1.62, 0),
          new THREE.Vector3(1.41, 1.3, 0),
          new THREE.Vector3(1.31, 0.9, 0),
          new THREE.Vector3(1.12, 0.56, 0),
          new THREE.Vector3(0.9, 0.465, 0),
          new THREE.Vector3(0.66, 0.48, 0),
        ],
        96,
        36,
        0.094,
        0.112,
        0.54,
        'z',
        conicaWallRadiusAtY
      )
    );
    const handle = new THREE.Mesh(handleGeo, accentMaterial);
    handle.castShadow = true;
    handle.receiveShadow = true;
    group.add(handle);

    // Full-bleed top-to-bottom conical wrap sleeve from foot margin up to rim crest
    const conicaWrapSource: Array<[number, number]> = [
      [0.614, 0.056],
      [0.62, 0.088],
      [0.635, 0.14],
    ];
    for (let i = 1; i <= 16; i++) {
      const y = 0.14 + (i / 16) * (2.025 - 0.14);
      conicaWrapSource.push([conicaWallRadiusAtY(y), y]);
    }
    conicaWrapSource.push(
      [0.919, 2.078],
      [0.908, 2.114],
      [0.892, 2.134],
      [0.87, 2.144]
    );
    const wrapProfile = buildOffsetArcLengthProfile(conicaWrapSource, 0.0022, 56);
    const wrapGeo = trackGeo(
      makeSublimationWrapGeometry(
        wrapProfile,
        Math.PI * 0.5 + MUG_HANDLE_GAP_HALF,
        Math.PI * 2 - MUG_HANDLE_GAP_HALF * 2,
        144
      )
    );
    const wrapMesh = new THREE.Mesh(wrapGeo, wrapMaterial);
    wrapMesh.receiveShadow = true;
    group.add(wrapMesh);

    group.position.x = -0.18;
  } else {
    // --- 5. COVER IPHONE 18 PRO MAX SUBLIMABLE ---
    // Full-width horizontal titanium camera bar + beveled glossy aluminum sublimation plate
    const caseW = 1.28;
    const caseH = 2.66;
    const caseHalfW = caseW / 2;
    const caseHalfD = 0.086;
    const outerR = 0.218;

    const camX0 = -0.545;
    const camW = 1.09;
    const camY0 = 1.955;
    const camH = 0.57;
    const camR = 0.16;

    // 1. Matte textured rubberized TPU outer bumper (tinted by accentColor, default #14171D)
    const tpuMat = trackAccentClone({
      roughness: 0.7,
      metalness: 0.04,
      clearcoat: 0.14,
      clearcoatRoughness: 0.4,
      bumpMap: tpuBump,
      bumpScale: 0.0022,
    });

    const outerShape = makeRoundedRectShape(-caseHalfW, 0.016, caseW, caseH - 0.032, outerR);
    const bumperGeo = trackGeo(
      new THREE.ExtrudeGeometry(outerShape, {
        depth: caseHalfD * 2 - 0.032,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.016,
        bevelSegments: 7,
        curveSegments: 32,
      })
    );
    bumperGeo.translate(0, 0, -(caseHalfD - 0.016));
    const bumperMesh = new THREE.Mesh(bumperGeo, tpuMat);
    bumperMesh.castShadow = true;
    bumperMesh.receiveShadow = true;
    group.add(bumperMesh);

    group.userData.caseBumperMat = tpuMat;

    // Solid raised protective bezel lip framing the full-width camera bar cutout
    const rimPad = 0.029;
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
        depth: 0.046,
        bevelEnabled: true,
        bevelThickness: 0.011,
        bevelSize: 0.009,
        bevelSegments: 6,
        curveSegments: 28,
      })
    );
    const camRimMat = trackAccentClone({
      roughness: 0.36,
      metalness: 0.06,
      clearcoat: 0.52,
      clearcoatRoughness: 0.16,
      bumpMap: tpuBump,
      bumpScale: 0.0012,
    });
    const camFrame = new THREE.Mesh(camFrameGeo, camRimMat);
    camFrame.position.z = caseHalfD - 0.004;
    camFrame.castShadow = true;
    camFrame.receiveShadow = true;
    group.userData.caseRimMat = camRimMat;
    group.add(camFrame);

    // 2. Brushed Satin Titanium Full-Width Camera Plateau inside protective bezel
    const plateauMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#393F4B'),
        metalness: 0.84,
        roughness: 0.28,
        roughnessMap: brushedGrain,
        anisotropy: 0.72,
        clearcoat: 0.48,
        clearcoatRoughness: 0.16,
        envMapIntensity: 1.55,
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
        depth: 0.028,
        bevelEnabled: true,
        bevelThickness: 0.007,
        bevelSize: 0.004,
        bevelSegments: 5,
        curveSegments: 28,
      })
    );
    const plateauMesh = new THREE.Mesh(plateauGeo, plateauMat);
    plateauMesh.position.z = caseHalfD - 0.006;
    plateauMesh.receiveShadow = true;
    group.add(plateauMesh);

    // 3. Flagship Triple-Lens Pro Camera Cluster (authentic multi-stepped optical depth)
    const lensBezelMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#191E28'),
        metalness: 0.94,
        roughness: 0.16,
        envMapIntensity: 1.75,
      })
    );
    const lensBaffleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#0B0E14'),
        roughness: 0.72,
        metalness: 0.35,
      })
    );
    const lensGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#0D182C'),
        metalness: 0.26,
        roughness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.01,
        iridescence: 0.85,
        iridescenceIOR: 1.52,
        envMapIntensity: 2.35,
      })
    );
    const catchlightMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#DCEBFF'),
        transparent: true,
        opacity: 0.82,
      })
    );
    const catchlightSecMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#6AD1B8'),
        transparent: true,
        opacity: 0.7,
      })
    );

    const lensPositions: Array<[number, number, number]> = [
      [-0.365, 2.362, 0.114], // Main 48MP Wide
      [-0.365, 2.112, 0.114], // Ultra-Wide
      [-0.128, 2.237, 0.117], // Periscope Telephoto
    ];

    for (const [lx, ly, rOuter] of lensPositions) {
      // Machined titanium outer ring collar
      const collarGeo = trackGeo(
        new THREE.CylinderGeometry(rOuter, rOuter + 0.008, 0.052, 56)
      );
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, lensBezelMat);
      collar.position.set(lx, ly, caseHalfD + 0.024);
      collar.castShadow = true;
      group.add(collar);

      // Diamond-cut bright metallic bevel ring
      const chamferGeo = trackGeo(new THREE.TorusGeometry(rOuter - 0.01, 0.01, 18, 56));
      const chamfer = new THREE.Mesh(chamferGeo, metalMaterial);
      chamfer.position.set(lx, ly, caseHalfD + 0.05);
      group.add(chamfer);

      // Deep matte inner lens housing barrel
      const barrelGeo = trackGeo(
        new THREE.CylinderGeometry(rOuter - 0.022, rOuter - 0.022, 0.028, 48)
      );
      barrelGeo.rotateX(Math.PI / 2);
      const barrel = new THREE.Mesh(barrelGeo, cavityDarkMat);
      barrel.position.set(lx, ly, caseHalfD + 0.042);
      group.add(barrel);

      // Stepped concentric optical baffle rings inside barrel for photoreal depth
      for (const frac of [0.68, 0.5]) {
        const baffleGeo = trackGeo(new THREE.TorusGeometry(rOuter * frac, 0.004, 10, 40));
        const baffle = new THREE.Mesh(baffleGeo, lensBaffleMat);
        baffle.position.set(lx, ly, caseHalfD + 0.05);
        group.add(baffle);
      }

      // Curved multi-coated sapphire optical lens element (subtle convex dome!)
      const glassGeo = trackGeo(
        new THREE.SphereGeometry(rOuter * 1.15, 32, 18, 0, Math.PI * 2, 0, 0.62)
      );
      glassGeo.rotateX(Math.PI / 2);
      glassGeo.scale(1, 1, 0.24);
      const glass = new THREE.Mesh(glassGeo, lensGlassMat);
      glass.position.set(lx, ly, caseHalfD + 0.036);
      group.add(glass);

      // Nested inner dark camera pupil iris
      const irisGeo = trackGeo(new THREE.CircleGeometry(rOuter * 0.28, 32));
      const iris = new THREE.Mesh(irisGeo, cavityDarkMat);
      iris.position.set(lx, ly, caseHalfD + 0.058);
      group.add(iris);

      // Subtle elongated softbox reflection arcs across sapphire glass
      const specGeo = trackGeo(new THREE.CircleGeometry(0.013, 18));
      const spec = new THREE.Mesh(specGeo, catchlightMat);
      spec.position.set(lx - 0.022, ly + 0.024, caseHalfD + 0.06);
      group.add(spec);

      const spec2Geo = trackGeo(new THREE.CircleGeometry(0.007, 14));
      const spec2 = new THREE.Mesh(spec2Geo, catchlightSecMat);
      spec2.position.set(lx + 0.019, ly - 0.017, caseHalfD + 0.06);
      group.add(spec2);
    }

    // 4. Right Side of Full-Width Bar: Fresnel Adaptive True Tone Flash, LiDAR & Mic
    const flashX = 0.355;
    const flashY = 2.37;
    const flashRingGeo = trackGeo(new THREE.TorusGeometry(0.054, 0.0085, 16, 40));
    const flashRing = new THREE.Mesh(flashRingGeo, metalMaterial);
    flashRing.position.set(flashX, flashY, caseHalfD + 0.029);
    group.add(flashRing);

    const flashMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: flashFresnelTex,
        emissive: new THREE.Color('#FAF0D2'),
        emissiveIntensity: 0.14,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      })
    );
    const flashGeo = trackGeo(new THREE.CircleGeometry(0.051, 36));
    const flashMesh = new THREE.Mesh(flashGeo, flashMat);
    flashMesh.position.set(flashX, flashY, caseHalfD + 0.029);
    group.add(flashMesh);

    const lidarX = 0.355;
    const lidarY = 2.1;
    const lidarRingGeo = trackGeo(new THREE.TorusGeometry(0.057, 0.0075, 16, 40));
    const lidarRing = new THREE.Mesh(lidarRingGeo, lensBezelMat);
    lidarRing.position.set(lidarX, lidarY, caseHalfD + 0.029);
    group.add(lidarRing);

    const lidarMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#101319'),
        roughness: 0.08,
        metalness: 0.28,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
      })
    );
    const lidarGeo = trackGeo(new THREE.CircleGeometry(0.054, 36));
    const lidarMesh = new THREE.Mesh(lidarGeo, lidarMat);
    lidarMesh.position.set(lidarX, lidarY, caseHalfD + 0.029);
    group.add(lidarMesh);

    const micBezelGeo = trackGeo(new THREE.TorusGeometry(0.02, 0.004, 10, 24));
    const micBezel = new THREE.Mesh(micBezelGeo, lensBezelMat);
    micBezel.position.set(0.355, 2.235, caseHalfD + 0.028);
    group.add(micBezel);

    const micGeo = trackGeo(new THREE.CircleGeometry(0.017, 20));
    const micMesh = new THREE.Mesh(micGeo, cavityDarkMat);
    micMesh.position.set(0.355, 2.235, caseHalfD + 0.029);
    group.add(micMesh);

    // 5. Beveled Extruded Aluminum Sublimation Back Plate strictly below the camera bar
    const xLeft = -0.596;
    const xRight = 0.596;
    const yBottom = 0.056;
    const yFlatTop = 1.918;
    const yShoulder = 2.045;
    const flatHalfX = 0.385;
    const rBot = 0.172;

    const insertShape = new THREE.Shape();
    insertShape.moveTo(xLeft + rBot, yBottom);
    insertShape.lineTo(xRight - rBot, yBottom);
    insertShape.quadraticCurveTo(xRight, yBottom, xRight, yBottom + rBot);
    insertShape.lineTo(xRight, yShoulder);
    insertShape.quadraticCurveTo(xRight - 0.05, yFlatTop + 0.012, flatHalfX, yFlatTop);
    insertShape.lineTo(-flatHalfX, yFlatTop);
    insertShape.quadraticCurveTo(xLeft + 0.05, yFlatTop + 0.012, xLeft, yShoulder);
    insertShape.lineTo(xLeft, yBottom + rBot);
    insertShape.quadraticCurveTo(xLeft, yBottom, xLeft + rBot, yBottom);

    const insertBaseGeo = trackGeo(
      new THREE.ExtrudeGeometry(insertShape, {
        depth: 0.006,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.002,
        bevelSegments: 3,
        curveSegments: 28,
      })
    );
    const insertBaseMesh = new THREE.Mesh(insertBaseGeo, baseMaterial);
    insertBaseMesh.position.z = caseHalfD - 0.002;
    insertBaseMesh.receiveShadow = true;
    group.add(insertBaseMesh);

    // Planar-UV transparent sublimation artwork flush on front face of aluminum plate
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
    insertWrapMesh.position.z = caseHalfD + 0.0085;
    insertWrapMesh.receiveShadow = true;
    group.add(insertWrapMesh);

    // 6. Sculpted Pill-Shaped Tactile Side Buttons (Action + Volume on +X, Power + Camera Control on -X)
    const addSidePillButton = (x: number, y: number, h: number, w: number) => {
      const shape = makeRoundedRectShape(-w / 2, -h / 2, w, h, w * 0.44);
      const geo = trackGeo(
        new THREE.ExtrudeGeometry(shape, {
          depth: 0.056,
          bevelEnabled: true,
          bevelThickness: 0.007,
          bevelSize: 0.006,
          bevelSegments: 3,
          curveSegments: 12,
        })
      );
      geo.translate(0, 0, -0.028);
      const mesh = new THREE.Mesh(geo, tpuMat);
      mesh.position.set(x, y, 0);
      group.add(mesh);
    };

    addSidePillButton(-caseHalfW - 0.015, 1.72, 0.29, 0.022); // Power
    addSidePillButton(caseHalfW + 0.015, 2.04, 0.115, 0.022); // Action button
    addSidePillButton(caseHalfW + 0.015, 1.78, 0.195, 0.022); // Volume up
    addSidePillButton(caseHalfW + 0.015, 1.52, 0.195, 0.022); // Volume down

    // Recessed sapphire Camera Control button on lower side edge
    const camCtrlTrimShape = makeRoundedRectShape(-0.01, -0.14, 0.02, 0.28, 0.009);
    const camCtrlTrimGeo = trackGeo(
      new THREE.ExtrudeGeometry(camCtrlTrimShape, {
        depth: 0.056,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.003,
        bevelSegments: 2,
      })
    );
    camCtrlTrimGeo.translate(0, 0, -0.028);
    const camCtrlTrim = new THREE.Mesh(camCtrlTrimGeo, metalMaterial);
    camCtrlTrim.position.set(-caseHalfW - 0.005, 0.88, 0);
    group.add(camCtrlTrim);

    const camCtrlBtnGeo = trackGeo(new THREE.CapsuleGeometry(0.014, 0.21, 6, 12));
    const camCtrlBtn = new THREE.Mesh(camCtrlBtnGeo, cavityDarkMat);
    camCtrlBtn.position.set(-caseHalfW - 0.009, 0.88, 0);
    group.add(camCtrlBtn);

    // Bottom USB-C rounded-oval port with brushed titanium collar + inner pin bar
    const portRimShape = makeRoundedRectShape(-0.11, -0.036, 0.22, 0.072, 0.03);
    const portRimGeo = trackGeo(new THREE.ShapeGeometry(portRimShape, 16));
    portRimGeo.rotateX(Math.PI / 2);
    const portRim = new THREE.Mesh(portRimGeo, metalMaterial);
    portRim.position.set(0, -0.001, 0);
    group.add(portRim);

    const portHoleShape = makeRoundedRectShape(-0.09, -0.024, 0.18, 0.048, 0.022);
    const portHoleGeo = trackGeo(new THREE.ShapeGeometry(portHoleShape, 16));
    portHoleGeo.rotateX(Math.PI / 2);
    const portHole = new THREE.Mesh(portHoleGeo, cavityDarkMat);
    portHole.position.set(0, -0.002, 0);
    group.add(portHole);

    const usbTongueGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.006, 0.012));
    const usbTongue = new THREE.Mesh(usbTongueGeo, metalMaterial);
    usbTongue.position.set(0, -0.002, 0);
    group.add(usbTongue);

    // Precision acoustic speaker grilles (left & right of USB-C port)
    const spkHoleGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 14));
    const spkPositions = [-0.41, -0.355, -0.3, -0.245, 0.245, 0.3, 0.355, 0.41];
    const spkInst = new THREE.InstancedMesh(spkHoleGeo, cavityDarkMat, spkPositions.length);
    instancedMeshes.push(spkInst);
    const spkDummy = new THREE.Object3D();
    spkPositions.forEach((sx, idx) => {
      spkDummy.position.set(sx, -0.001, 0);
      spkDummy.updateMatrix();
      spkInst.setMatrixAt(idx, spkDummy.matrix);
    });
    spkInst.instanceMatrix.needsUpdate = true;
    spkInst.computeBoundingSphere();
    group.add(spkInst);

    // 7. Front Pro Max Edge-to-Edge OLED Display, Dynamic Island & Earpiece Slit
    const screenShape = makeRoundedRectShape(-0.585, 0.068, 1.17, 2.524, 0.175);
    const screenGeo = trackGeo(new THREE.ShapeGeometry(screenShape, 32));
    const sUv = screenGeo.attributes.uv;
    const sPos = screenGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      sUv.setXY(i, (sPos.getX(i) + 0.585) / 1.17, (sPos.getY(i) - 0.068) / 2.524);
    }
    sUv.needsUpdate = true;
    screenGeo.rotateY(Math.PI);

    const screenMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: oledScreenTex,
        roughness: 0.04,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.025,
        envMapIntensity: 1.6,
      })
    );
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.z = -(caseHalfD + 0.002);
    group.add(screenMesh);

    // Earpiece speaker micro-slit flush at top bezel
    const earpieceGeo = trackGeo(new THREE.CapsuleGeometry(0.008, 0.22, 6, 12));
    earpieceGeo.rotateZ(Math.PI / 2);
    const earpiece = new THREE.Mesh(earpieceGeo, cavityDarkMat);
    earpiece.position.set(0, 2.565, -(caseHalfD + 0.006));
    group.add(earpiece);

    // Dynamic Island pill with recessed dual optical sensors
    const islandPillGeo = trackGeo(new THREE.CapsuleGeometry(0.032, 0.175, 8, 18));
    islandPillGeo.rotateZ(Math.PI / 2);
    const islandPill = new THREE.Mesh(islandPillGeo, cavityDarkMat);
    islandPill.position.set(0, 2.47, -(caseHalfD + 0.007));
    group.add(islandPill);

    const frontCamGeo = trackGeo(new THREE.CircleGeometry(0.015, 18));
    frontCamGeo.rotateY(Math.PI);
    const frontCam = new THREE.Mesh(frontCamGeo, lensGlassMat);
    frontCam.position.set(-0.072, 2.47, -(caseHalfD + 0.009));
    group.add(frontCam);

    const faceIdGeo = trackGeo(new THREE.CircleGeometry(0.011, 14));
    faceIdGeo.rotateY(Math.PI);
    const faceId = new THREE.Mesh(faceIdGeo, lensBaffleMat);
    faceId.position.set(0.068, 2.47, -(caseHalfD + 0.009));
    group.add(faceId);
  }

  group.userData.accentClones = accentClones;

  return {
    group,
    wrapMaterial,
    baseMaterial,
    accentMaterial,
    metalMaterial,
    lidMaterial,
    dispose: () => {
      for (const inst of instancedMeshes) inst.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      group.userData = {};
    },
  };
}
