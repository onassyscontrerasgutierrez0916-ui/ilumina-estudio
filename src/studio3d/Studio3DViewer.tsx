import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  applyFinishToMaterial,
  buildVesselAssembly,
  type VesselAssembly,
} from './models';
import {
  CASE_CANVAS_HEIGHT,
  CASE_CANVAS_WIDTH,
  createCeramicBumpTexture,
  createContactShadowTexture,
  createMicroGrainTexture,
  drawSublimationCanvas,
  WRAP_CANVAS_HEIGHT,
  WRAP_CANVAS_WIDTH,
} from './textures';
import type { DesignAngleView } from '../types';
import type {
  CameraPreset,
  FinishMode,
  PhotoTransform,
  TextOverlayState,
  VesselId,
} from './types';

export interface Studio3DHandle {
  captureSnapshot: () => string | null;
  captureMultiAngleSnapshots: () => DesignAngleView[];
  capturePrintTexture: () => string | null;
  resetView: () => void;
  setZoomLevel: (normalized: number) => void; // 0 = far, 1 = close
}

interface Studio3DViewerProps {
  vesselId: VesselId;
  baseColor: string;
  accentColor: string;
  finish: FinishMode;
  isDarkPage: boolean;
  photoImage: HTMLImageElement | null;
  photoTransform: PhotoTransform;
  textOverlay: TextOverlayState;
  cameraPreset: { preset: CameraPreset; nonce: number };
  autoRotate: boolean;
  onUserInteract?: () => void;
  onZoomChange?: (normalized: number) => void;
}

const MIN_ZOOM_DIST = 2.6;
const MAX_ZOOM_DIST = 8.4;

const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _zoomDir = new THREE.Vector3();

function getPresetPose(
  vesselId: VesselId,
  preset: CameraPreset
): { pos: [number, number, number]; target: [number, number, number] } {
  if (vesselId === 'funda_iphone') {
    const cy = 1.33;
    const dist = 5.25;
    switch (preset) {
      case 'angulo':
        return { pos: [dist * 0.66, cy + 0.36, dist * 0.72], target: [0, cy, 0] };
      case 'atras':
        return { pos: [-dist * 0.24, cy + 0.18, -dist * 0.96], target: [0, cy, 0] };
      case 'arriba':
        return { pos: [dist * 0.22, cy + dist * 0.64, dist * 0.56], target: [0, cy * 0.92, 0] };
      case 'frente':
      default:
        return { pos: [0.0, cy + 0.1, dist], target: [0, cy, 0] };
    }
  }

  const isTall = vesselId === 'termo_skinny' || vesselId === 'termo_botella';
  const cy = vesselId === 'termo_botella' ? 1.56 : vesselId === 'termo_skinny' ? 1.5 : 0.96;
  const dist = isTall ? 5.6 : 4.35;

  switch (preset) {
    case 'angulo':
      return { pos: [dist * 0.62, cy + 0.78, dist * 0.78], target: [0, cy, 0] };
    case 'atras':
      return { pos: [-dist * 0.32, cy + 0.42, -dist * 0.94], target: [0, cy, 0] };
    case 'arriba':
      return { pos: [dist * 0.22, cy + dist * 0.72, dist * 0.58], target: [0, cy * 0.9, 0] };
    case 'frente':
    default:
      return { pos: [0.0, cy + 0.28, dist], target: [0, cy, 0] };
  }
}

interface AnglePoseDef {
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
}

function getDesignerAnglePoses(vesselId: VesselId): AnglePoseDef[] {
  if (vesselId === 'funda_iphone') {
    const cy = 1.33;
    const dist = 5.35;
    return [
      { label: 'Frente', pos: [0.0, cy + 0.08, dist], target: [0, cy, 0] },
      { label: 'Ángulo 3/4', pos: [dist * 0.68, cy + 0.32, dist * 0.72], target: [0, cy, 0] },
      { label: 'Atrás', pos: [-dist * 0.22, cy + 0.16, -dist * 0.96], target: [0, cy, 0] },
      { label: 'Arriba', pos: [dist * 0.2, cy + dist * 0.56, dist * 0.62], target: [0, cy * 0.94, 0] },
    ];
  }

  const isMug = vesselId === 'taza' || vesselId === 'taza_conica';
  const isTall = vesselId === 'termo_skinny' || vesselId === 'termo_botella';
  const cy = vesselId === 'termo_botella' ? 1.56 : vesselId === 'termo_skinny' ? 1.5 : 0.96;
  const dist = isTall ? 5.95 : 4.75;
  const tx = isMug ? 0.14 : 0;

  return [
    {
      label: 'Frente',
      pos: [0.0, cy + 0.24, dist],
      target: [tx, cy, 0],
    },
    {
      label: isMug ? 'Lado / Asa' : 'Lado der.',
      pos: [dist * 0.92, cy + 0.34, dist * 0.36],
      target: [tx, cy, 0],
    },
    {
      label: isMug ? 'Otro lado' : 'Lado izq.',
      pos: [-dist * 0.92, cy + 0.34, dist * 0.36],
      target: [isMug ? 0.05 : 0, cy, 0],
    },
    {
      label: 'Atrás',
      pos: [0.0, cy + 0.26, -dist],
      target: [tx, cy, 0],
    },
  ];
}

/**
 * Copies the WebGL canvas onto a crisp #FFFFFF studio card, auto-cropping
 * around the solid rendered 3D object so every angle fills ~82% of the card.
 */
function frameSnapshotOnWhite(
  glCanvas: HTMLCanvasElement,
  outW = 520,
  outH = 440
): string | null {
  const sw = glCanvas.width;
  const sh = glCanvas.height;
  if (!sw || !sh) return null;

  try {
    // Downsample briefly to locate tight non-transparent bounding box quickly
    const probeScale = Math.min(1, 180 / Math.max(sw, sh));
    const pw = Math.max(1, Math.round(sw * probeScale));
    const ph = Math.max(1, Math.round(sh * probeScale));
    const probe = document.createElement('canvas');
    probe.width = pw;
    probe.height = ph;
    const pCtx = probe.getContext('2d', { willReadFrequently: true });

    let cropX = 0;
    let cropY = 0;
    let cropW = sw;
    let cropH = sh;

    if (pCtx) {
      pCtx.drawImage(glCanvas, 0, 0, pw, ph);
      const data = pCtx.getImageData(0, 0, pw, ph).data;
      let minX = pw;
      let minY = ph;
      let maxX = -1;
      let maxY = -1;

      for (let y = 0; y < ph; y++) {
        const rowOff = y * pw * 4;
        for (let x = 0; x < pw; x++) {
          // Threshold alpha > 90 ignores faint outer contact shadow feathering
          if (data[rowOff + x * 4 + 3] > 90) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX > minX && maxY > minY) {
        const invX = sw / pw;
        const invY = sh / ph;
        const rawX = minX * invX;
        const rawY = minY * invY;
        const rawW = (maxX - minX + 1) * invX;
        const rawH = (maxY - minY + 1) * invY;

        // Add balanced studio padding around the 3D object
        const padX = rawW * 0.14;
        const padY = rawH * 0.14;
        cropX = Math.max(0, rawX - padX);
        cropY = Math.max(0, rawY - padY);
        cropW = Math.min(sw - cropX, rawW + padX * 2);
        cropH = Math.min(sh - cropY, rawH + padY * 2);
      }
    }

    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const oCtx = out.getContext('2d');
    if (!oCtx) return null;

    oCtx.fillStyle = '#FFFFFF';
    oCtx.fillRect(0, 0, outW, outH);

    // Subtle soft studio backdrop vignette so pure white mugs pop crisply
    const bgGrad = oCtx.createRadialGradient(
      outW * 0.5,
      outH * 0.48,
      outW * 0.08,
      outW * 0.5,
      outH * 0.5,
      outW * 0.65
    );
    bgGrad.addColorStop(0, '#FFFFFF');
    bgGrad.addColorStop(1, '#F1F5F9');
    oCtx.fillStyle = bgGrad;
    oCtx.fillRect(0, 0, outW, outH);

    const scale = Math.min((outW * 0.92) / cropW, (outH * 0.92) / cropH);
    const drawW = cropW * scale;
    const drawH = cropH * scale;
    const dx = (outW - drawW) * 0.5;
    const dy = (outH - drawH) * 0.5;

    oCtx.drawImage(glCanvas, cropX, cropY, cropW, cropH, dx, dy, drawW, drawH);
    return out.toDataURL('image/jpeg', 0.86);
  } catch {
    return null;
  }
}

export const Studio3DViewer = forwardRef<Studio3DHandle, Studio3DViewerProps>(
  function Studio3DViewer(
    {
      vesselId,
      baseColor,
      accentColor,
      finish,
      isDarkPage,
      photoImage,
      photoTransform,
      textOverlay,
      cameraPreset,
      autoRotate,
      onUserInteract,
      onZoomChange,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const engineRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      controls: OrbitControls;
      wrapCanvas: HTMLCanvasElement;
      wrapTexture: THREE.CanvasTexture;
      caseCanvas: HTMLCanvasElement;
      caseTexture: THREE.CanvasTexture;
      ceramicGrain: THREE.CanvasTexture;
      ceramicBump: THREE.CanvasTexture;
      brushedGrain: THREE.CanvasTexture;
      vessel: VesselAssembly | null;
      contactShadowMesh: THREE.Mesh;
      contactShadowMat: THREE.MeshBasicMaterial;
      shadowCatcherMat: THREE.ShadowMaterial;
      hemiLight: THREE.HemisphereLight;
      keyLight: THREE.DirectionalLight;
      rimLight: THREE.DirectionalLight;
      fillLight: THREE.DirectionalLight;
      isSoftwareGl: boolean;
      currentVesselId: VesselId;
      transitionActive: boolean;
      autoRotateActive: boolean;
      requestRender: () => void;
    } | null>(null);

    const drawOptionsRef = useRef({ vesselId, baseColor, image: photoImage, photoTransform, textOverlay });
    drawOptionsRef.current = { vesselId, baseColor, image: photoImage, photoTransform, textOverlay };

    const onUserInteractRef = useRef(onUserInteract);
    onUserInteractRef.current = onUserInteract;
    const onZoomChangeRef = useRef(onZoomChange);
    onZoomChangeRef.current = onZoomChange;
    const lastReportedZoomRef = useRef(-1);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => {
        const engine = engineRef.current;
        if (!engine) return null;
        const { renderer, scene, camera } = engine;
        const ratio = renderer.getPixelRatio();
        const canvas = renderer.domElement;
        try {
          // Renderiza en grande (2400 px el lado mayor) solo para la descarga.
          renderer.setPixelRatio(2400 / Math.max(1, canvas.clientWidth, canvas.clientHeight));
          renderer.render(scene, camera);
          return canvas.toDataURL('image/png');
        } catch {
          return null;
        } finally {
          renderer.setPixelRatio(ratio);
          renderer.render(scene, camera);
        }
      },
      captureMultiAngleSnapshots: () => {
        const engine = engineRef.current;
        if (!engine) return [];

        const { renderer, scene, camera, controls, currentVesselId } = engine;
        const prevPos = camera.position.clone();
        const prevTarget = controls.target.clone();
        const prevDamping = controls.enableDamping;
        const prevAutoRotate = engine.autoRotateActive;
        const prevTransition = engine.transitionActive;

        controls.enableDamping = false;
        controls.autoRotate = false;
        engine.autoRotateActive = false;
        engine.transitionActive = false;

        const views: DesignAngleView[] = [];
        const poses = getDesignerAnglePoses(currentVesselId);
        const gl = renderer.getContext();

        try {
          for (const pose of poses) {
            camera.position.set(...pose.pos);
            controls.target.set(...pose.target);
            controls.update();
            camera.updateMatrixWorld(true);
            renderer.render(scene, camera);
            if (gl && typeof gl.finish === 'function') {
              gl.finish();
            }
            const dataUrl = frameSnapshotOnWhite(renderer.domElement, 520, 440);
            if (dataUrl) {
              views.push({ label: pose.label, dataUrl });
            }
          }
        } catch {
          // Return whatever angle frames succeeded cleanly
        } finally {
          camera.position.copy(prevPos);
          controls.target.copy(prevTarget);
          controls.enableDamping = prevDamping;
          engine.autoRotateActive = prevAutoRotate;
          engine.transitionActive = prevTransition;
          controls.update();
          camera.updateMatrixWorld(true);
          renderer.render(scene, camera);
        }

        return views;
      },
      capturePrintTexture: () => {
        const engine = engineRef.current;
        if (!engine) return null;
        try {
          const isCase = engine.currentVesselId === 'funda_iphone';
          const print = document.createElement('canvas');
          print.width = (isCase ? CASE_CANVAS_WIDTH : WRAP_CANVAS_WIDTH) * 2;
          print.height = (isCase ? CASE_CANVAS_HEIGHT : WRAP_CANVAS_HEIGHT) * 2;
          drawSublimationCanvas(print, drawOptionsRef.current, 2);
          return print.toDataURL('image/png');
        } catch {
          return null;
        }
      },
      resetView: () => {
        const engine = engineRef.current;
        if (!engine) return;
        const pose = getPresetPose(engine.currentVesselId, 'frente');
        _camGoalPos.set(...pose.pos);
        _camGoalTarget.set(...pose.target);
        engine.transitionActive = true;
        engine.requestRender();
      },
      setZoomLevel: (normalized: number) => {
        const engine = engineRef.current;
        if (!engine) return;
        const clamped = Math.max(0, Math.min(1, normalized));
        const targetDist = MAX_ZOOM_DIST - clamped * (MAX_ZOOM_DIST - MIN_ZOOM_DIST);
        _zoomDir.subVectors(engine.camera.position, engine.controls.target);
        if (_zoomDir.lengthSq() < 0.0001) {
          _zoomDir.set(0, 0, 1);
        } else {
          _zoomDir.normalize();
        }
        engine.transitionActive = false;
        engine.camera.position.copy(engine.controls.target).addScaledVector(_zoomDir, targetDist);
        engine.controls.update();
        lastReportedZoomRef.current = Math.round(clamped * 100);
        engine.requestRender();
      },
    }));

    // 1. Mount transparent WebGL canvas ONCE (seamlessly blends onto the webpage surface)
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: true,
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
      });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = isDarkPage ? 1.08 : 1.0;
      // En teléfonos, menos píxeles para no agotar la memoria.
      const maxRatio = window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, maxRatio));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      container.appendChild(renderer.domElement);

      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      renderer.setSize(width, height, false);

      const scene = new THREE.Scene();

      // Studio environment reflections (RoomEnvironment) on EVERY device
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmremGenerator.dispose();

      // Perspective camera sized so the product fills the transparent stage cleanly
      const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
      const initPose = getPresetPose(vesselId, 'frente');
      camera.position.set(...initPose.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      // Deslizar hacia arriba o abajo mueve la página; de lado gira; dos dedos acercan.
      renderer.domElement.style.touchAction = 'pan-y';
      controls.target.set(...initPose.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.enablePan = false;
      controls.minDistance = MIN_ZOOM_DIST;
      controls.maxDistance = MAX_ZOOM_DIST;
      controls.minPolarAngle = 0.14;
      controls.maxPolarAngle = Math.PI * 0.5;
      controls.autoRotate = false;
      controls.autoRotateSpeed = 1.25;
      controls.update();

      // Balanced studio lighting crafted for transparent light OR dark page backgrounds
      const hemiLight = new THREE.HemisphereLight(
        isDarkPage ? 0xe5edfa : 0xffffff,
        isDarkPage ? 0x262d3d : 0xd5dbe4,
        isDarkPage ? 0.78 : 0.92
      );
      hemiLight.position.set(0, 12, 0);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff9f0, isDarkPage ? 2.2 : 1.95);
      keyLight.position.set(4.6, 7.2, 4.8);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -3.2;
      keyLight.shadow.camera.right = 3.2;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -1.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      // Gentle rim + opposite fill separate white ceramic cleanly even on pure white pages
      const rimLight = new THREE.DirectionalLight(
        isDarkPage ? 0xcfe8ff : 0xcad6e6,
        isDarkPage ? 1.55 : 0.9
      );
      rimLight.position.set(-5.0, 4.4, -4.4);
      scene.add(rimLight);

      const fillLight = new THREE.DirectionalLight(0xf3eef5, isDarkPage ? 0.45 : 0.65);
      fillLight.position.set(-4.2, 2.2, 3.8);
      scene.add(fillLight);

      // Glossy studio window softboxes for lifelike curved porcelain highlights (GPU only)
      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        const softLeft = new THREE.RectAreaLight(0xffffff, 2.8, 1.0, 4.4);
        softLeft.position.set(-2.9, 1.8, 2.5);
        softLeft.lookAt(0, 1.1, 0);
        scene.add(softLeft);

        const softRight = new THREE.RectAreaLight(0xf1f7ff, 2.0, 0.85, 4.0);
        softRight.position.set(3.1, 2.0, 2.0);
        softRight.lookAt(0, 1.1, 0);
        scene.add(softRight);
      }

      // Invisible shadow-catcher plane grounds the real directional shadow directly onto the webpage
      const shadowCatcherGeo = new THREE.PlaneGeometry(8, 8);
      shadowCatcherGeo.rotateX(-Math.PI / 2);
      const shadowCatcherMat = new THREE.ShadowMaterial({
        opacity: isDarkPage ? 0.38 : 0.16,
      });
      const shadowCatcher = new THREE.Mesh(shadowCatcherGeo, shadowCatcherMat);
      shadowCatcher.position.y = -0.002;
      shadowCatcher.receiveShadow = true;
      scene.add(shadowCatcher);

      // Subtle feathered ambient occlusion contact shadow directly under the foot ring
      const shadowTex = createContactShadowTexture(512);
      const contactShadowGeo = new THREE.PlaneGeometry(2.85, 2.85);
      contactShadowGeo.rotateX(-Math.PI / 2);
      const contactShadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: isDarkPage ? 0.56 : 0.34,
      });
      const contactShadowMesh = new THREE.Mesh(contactShadowGeo, contactShadowMat);
      contactShadowMesh.position.set(
        vesselId === 'taza' || vesselId === 'taza_conica' ? -0.14 : 0,
        0.001,
        0
      );
      contactShadowMesh.scale.set(
        vesselId === 'funda_iphone' ? 0.68 : 1,
        1,
        vesselId === 'funda_iphone' ? 0.42 : 1
      );
      scene.add(contactShadowMesh);

      // High-res sublimation wrap texture canvas (mugs / tumblers)
      const wrapCanvas = document.createElement('canvas');
      wrapCanvas.width = WRAP_CANVAS_WIDTH;
      wrapCanvas.height = WRAP_CANVAS_HEIGHT;
      if (vesselId !== 'funda_iphone') {
        drawSublimationCanvas(wrapCanvas, {
          vesselId,
          baseColor,
          image: photoImage,
          photoTransform,
          textOverlay,
        });
      }

      const wrapTexture = new THREE.CanvasTexture(wrapCanvas);
      wrapTexture.colorSpace = THREE.SRGBColorSpace;
      wrapTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      wrapTexture.needsUpdate = true;

      // Dedicated vertical 1024x2048 portrait canvas for iPhone case insert
      const caseCanvas = document.createElement('canvas');
      caseCanvas.width = CASE_CANVAS_WIDTH;
      caseCanvas.height = CASE_CANVAS_HEIGHT;
      if (vesselId === 'funda_iphone') {
        drawSublimationCanvas(caseCanvas, {
          vesselId,
          baseColor,
          image: photoImage,
          photoTransform,
          textOverlay,
        });
      }

      const caseTexture = new THREE.CanvasTexture(caseCanvas);
      caseTexture.colorSpace = THREE.SRGBColorSpace;
      caseTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      caseTexture.needsUpdate = true;

      const ceramicGrain = createMicroGrainTexture('ceramic');
      const ceramicBump = createCeramicBumpTexture(512);
      const brushedGrain = createMicroGrainTexture('brushed');

      const initialVessel = buildVesselAssembly({
        vesselId,
        wrapTexture: vesselId === 'funda_iphone' ? caseTexture : wrapTexture,
        ceramicGrain,
        ceramicBump,
        brushedGrain,
        baseColor,
        accentColor,
        finish,
        isSoftwareGl,
      });
      scene.add(initialVessel.group);

      // Coalesced on-demand rendering loop with software-WebGL pacing
      let frameId = 0;
      let disposed = false;
      let renderBusy = false;
      let renderDirty = false;
      let lastTime = performance.now();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = window.requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          const now = performance.now();
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;

          const state = engineRef.current;
          if (state && state.transitionActive) {
            camera.position.x = THREE.MathUtils.damp(
              camera.position.x,
              _camGoalPos.x,
              6.5,
              dt
            );
            camera.position.y = THREE.MathUtils.damp(
              camera.position.y,
              _camGoalPos.y,
              6.5,
              dt
            );
            camera.position.z = THREE.MathUtils.damp(
              camera.position.z,
              _camGoalPos.z,
              6.5,
              dt
            );
            controls.target.x = THREE.MathUtils.damp(
              controls.target.x,
              _camGoalTarget.x,
              6.5,
              dt
            );
            controls.target.y = THREE.MathUtils.damp(
              controls.target.y,
              _camGoalTarget.y,
              6.5,
              dt
            );
            controls.target.z = THREE.MathUtils.damp(
              controls.target.z,
              _camGoalTarget.z,
              6.5,
              dt
            );

            const posDist = camera.position.distanceTo(_camGoalPos);
            const tgtDist = controls.target.distanceTo(_camGoalTarget);
            if (posDist < 0.015 && tgtDist < 0.01) {
              camera.position.copy(_camGoalPos);
              controls.target.copy(_camGoalTarget);
              state.transitionActive = false;
            } else {
              renderDirty = true;
            }
          }

          if (state && state.autoRotateActive && !isSoftwareGl) {
            controls.autoRotate = true;
            renderDirty = true;
          } else {
            controls.autoRotate = false;
          }

          controls.update();
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (renderDirty && !disposed) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      const onControlStart = () => {
        const state = engineRef.current;
        if (state) {
          state.transitionActive = false;
          state.autoRotateActive = false;
        }
        onUserInteractRef.current?.();
      };
      const syncZoomToUi = () => {
        const dist = camera.position.distanceTo(controls.target);
        const norm = Math.max(
          0,
          Math.min(1, (MAX_ZOOM_DIST - dist) / (MAX_ZOOM_DIST - MIN_ZOOM_DIST))
        );
        const pct = Math.round(norm * 100);
        if (pct !== lastReportedZoomRef.current) {
          lastReportedZoomRef.current = pct;
          onZoomChangeRef.current?.(norm);
        }
      };

      const onControlChange = () => {
        syncZoomToUi();
        requestRender();
      };
      syncZoomToUi();
      controls.addEventListener('start', onControlStart);
      controls.addEventListener('change', onControlChange);

      const resizeObserver = new ResizeObserver(() => {
        if (disposed || !container) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      });
      resizeObserver.observe(container);

      engineRef.current = {
        renderer,
        scene,
        camera,
        controls,
        wrapCanvas,
        wrapTexture,
        caseCanvas,
        caseTexture,
        ceramicGrain,
        ceramicBump,
        brushedGrain,
        vessel: initialVessel,
        contactShadowMesh,
        contactShadowMat,
        shadowCatcherMat,
        hemiLight,
        keyLight,
        rimLight,
        fillLight,
        isSoftwareGl,
        currentVesselId: vesselId,
        transitionActive: false,
        autoRotateActive: autoRotate && !isSoftwareGl,
        requestRender,
      };

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();

      return () => {
        disposed = true;
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.removeEventListener('change', onControlChange);
        controls.dispose();
        if (engineRef.current?.vessel) {
          engineRef.current.vessel.dispose();
        }
        shadowCatcherGeo.dispose();
        shadowCatcherMat.dispose();
        contactShadowGeo.dispose();
        contactShadowMat.dispose();
        shadowTex.dispose();
        wrapTexture.dispose();
        caseTexture.dispose();
        ceramicGrain.dispose();
        ceramicBump.dispose();
        brushedGrain.dispose();
        envTex.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        engineRef.current = null;
      };
      // Mount once; updates run smoothly in targeted effects below
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // 2. Rebuild composite 3D vessel when switching models
    useEffect(() => {
      const engine = engineRef.current;
      if (!engine || engine.currentVesselId === vesselId) return;

      if (engine.vessel) {
        engine.scene.remove(engine.vessel.group);
        engine.vessel.dispose();
      }

      const next = buildVesselAssembly({
        vesselId,
        wrapTexture: vesselId === 'funda_iphone' ? engine.caseTexture : engine.wrapTexture,
        ceramicGrain: engine.ceramicGrain,
        ceramicBump: engine.ceramicBump,
        brushedGrain: engine.brushedGrain,
        baseColor,
        accentColor,
        finish,
        isSoftwareGl: engine.isSoftwareGl,
      });
      engine.scene.add(next.group);
      engine.vessel = next;
      engine.currentVesselId = vesselId;

      engine.contactShadowMesh.position.x =
        vesselId === 'taza' || vesselId === 'taza_conica' ? -0.14 : 0;
      engine.contactShadowMesh.scale.set(
        vesselId === 'funda_iphone' ? 0.68 : 1,
        1,
        vesselId === 'funda_iphone' ? 0.42 : 1
      );

      const pose = getPresetPose(vesselId, 'frente');
      _camGoalPos.set(...pose.pos);
      _camGoalTarget.set(...pose.target);
      engine.transitionActive = true;
      engine.requestRender();
    }, [vesselId, baseColor, accentColor, finish]);

    // 3. Redraw high-res sublimation wrap texture
    useEffect(() => {
      const engine = engineRef.current;
      if (!engine) return;
      const isCase = vesselId === 'funda_iphone';
      const targetCanvas = isCase ? engine.caseCanvas : engine.wrapCanvas;
      const targetTexture = isCase ? engine.caseTexture : engine.wrapTexture;
      drawSublimationCanvas(targetCanvas, {
        vesselId,
        baseColor,
        image: photoImage,
        photoTransform,
        textOverlay,
      });
      targetTexture.needsUpdate = true;
      engine.requestRender();
    }, [vesselId, baseColor, photoImage, photoTransform, textOverlay]);

    // 4. Live PBR material updates
    useEffect(() => {
      const engine = engineRef.current;
      if (!engine?.vessel) return;

      engine.vessel.baseMaterial.color.set(baseColor);
      engine.vessel.accentMaterial.color.set(accentColor);
      const caseBumperMat = engine.vessel.group.userData
        .caseBumperMat as THREE.MeshPhysicalMaterial | undefined;
      if (caseBumperMat) {
        caseBumperMat.color.set(accentColor);
        caseBumperMat.needsUpdate = true;
      }
      const caseRimMat = engine.vessel.group.userData
        .caseRimMat as THREE.MeshPhysicalMaterial | undefined;
      if (caseRimMat) {
        caseRimMat.color.set(accentColor);
        caseRimMat.needsUpdate = true;
      }
      applyFinishToMaterial(engine.vessel.baseMaterial, finish);
      applyFinishToMaterial(engine.vessel.wrapMaterial, finish);
      engine.vessel.wrapMaterial.roughnessMap =
        finish === 'metalico' ? engine.brushedGrain : engine.ceramicGrain;
      engine.vessel.wrapMaterial.bumpMap =
        finish === 'metalico' ? null : engine.ceramicBump;
      engine.vessel.wrapMaterial.needsUpdate = true;
      engine.vessel.accentMaterial.roughness = finish === 'mate' ? 0.54 : 0.11;
      engine.vessel.accentMaterial.clearcoat = finish === 'mate' ? 0.08 : 1.0;
      engine.vessel.accentMaterial.needsUpdate = true;
      engine.requestRender();
    }, [baseColor, accentColor, finish]);

    // 5. Adapt subtle shadows & rim contrast automatically to the page theme
    useEffect(() => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.renderer.toneMappingExposure = isDarkPage ? 1.08 : 1.0;
      engine.contactShadowMat.opacity = isDarkPage ? 0.56 : 0.34;
      engine.shadowCatcherMat.opacity = isDarkPage ? 0.38 : 0.16;
      engine.hemiLight.color.setHex(isDarkPage ? 0xe5edfa : 0xffffff);
      engine.hemiLight.groundColor.setHex(isDarkPage ? 0x262d3d : 0xd5dbe4);
      engine.hemiLight.intensity = isDarkPage ? 0.78 : 0.92;
      engine.keyLight.intensity = isDarkPage ? 2.2 : 1.95;
      engine.rimLight.color.setHex(isDarkPage ? 0xcfe8ff : 0xcad6e6);
      engine.rimLight.intensity = isDarkPage ? 1.55 : 0.9;
      engine.fillLight.intensity = isDarkPage ? 0.45 : 0.65;
      engine.requestRender();
    }, [isDarkPage]);

    // 6. Smooth damped camera preset transitions
    useEffect(() => {
      const engine = engineRef.current;
      if (!engine || cameraPreset.nonce === 0) return;
      const pose = getPresetPose(engine.currentVesselId, cameraPreset.preset);
      _camGoalPos.set(...pose.pos);
      _camGoalTarget.set(...pose.target);
      engine.transitionActive = true;
      engine.requestRender();
    }, [cameraPreset]);

    // 7. Auto-rotate toggle
    useEffect(() => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.autoRotateActive = autoRotate && !engine.isSoftwareGl;
      engine.requestRender();
    }, [autoRotate]);

    return (
      <div
        ref={mountRef}
        className="h-full w-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Visor 3D interactivo de tazas, termos y covers"
      />
    );
  }
);
