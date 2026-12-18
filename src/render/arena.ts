import * as THREE from 'three';

/**
 * P0 WP3 — abstract 360° arena renderer.
 *
 * Camera convention (fixed position, rotation only, order 'YXZ'):
 *   camera.rotation.y = -degToRad(yawDeg)  → increasing yaw turns right
 *   camera.rotation.x =  degToRad(pitchDeg) → positive pitch looks up
 * The world is static; only `render(view)` moves the camera and the deterministic
 * toy animations (driven exclusively by `view.timeS`).
 */
export class WebGLUnavailableError extends Error {
  constructor(
    message = 'WebGL2 is not available in this browser. Try a current browser with hardware acceleration enabled.',
  ) {
    super(message);
    this.name = 'WebGLUnavailableError';
  }
}

export interface RenderView {
  yawDeg: number;
  pitchDeg: number;
  /** Visual animation time in seconds (frozen while paused/idle; app owns clock). */
  timeS: number;
}

export interface RenderStats {
  fps: number;
  frameMsP50: number;
  frameMsP95: number;
  drawCalls: number;
  triangles: number;
  pixelRatio: number;
  width: number;
  height: number;
}

export interface ArenaRenderer {
  resize(): void;
  render(view: RenderView): void;
  getStats(): RenderStats;
  setReducedMotion(reduced: boolean): void;
  dispose(): void;
}

const DEG2RAD = Math.PI / 180;
const MAX_PIXEL_RATIO = 2;
const STATS_MAX_FRAMES = 120;
const STATS_WINDOW_MS = 2000;
const BACKGROUND = 0x0b0f14;
const MARKER_RADIUS = 48;
const MARKER_COLORS = [0x2ee6c8, 0xffb347, 0x59c8ff, 0xff6f61] as const;

type TargetShape = 'sphere' | 'icosa' | 'octa' | 'box' | 'cone' | 'torus';

interface TargetSpec {
  shape: TargetShape;
  color: number;
  azimuthDeg: number;
  elevationDeg: number;
  distance: number;
  scale: number;
  orbitDegPerS?: number;
  bobAmp?: number;
  bobSpeed?: number;
  phase?: number;
  spinXDegPerS?: number;
  spinYDegPerS?: number;
  spinZDegPerS?: number;
  wireframe?: boolean;
}

interface AnimatedTarget {
  mesh: THREE.Mesh;
  azimuthRad: number;
  elevationRad: number;
  distance: number;
  orbitRadPerS: number;
  bobAmp: number;
  bobSpeed: number;
  phase: number;
  spinX: number;
  spinY: number;
  spinZ: number;
}

interface FrameMetrics {
  fps: number;
  frameMsP50: number;
  frameMsP95: number;
  drawCalls: number;
  triangles: number;
}

const TARGET_SPECS: readonly TargetSpec[] = [
  {
    shape: 'sphere',
    color: 0x2ee6c8,
    azimuthDeg: 18,
    elevationDeg: 7,
    distance: 30,
    scale: 1.1,
    orbitDegPerS: 1.2,
    bobAmp: 0.35,
    bobSpeed: 1.3,
    phase: 0,
  },
  {
    shape: 'icosa',
    color: 0xffb347,
    azimuthDeg: 52,
    elevationDeg: 20,
    distance: 38,
    scale: 1.2,
    bobAmp: 0.5,
    bobSpeed: 0.9,
    phase: 1.7,
    spinYDegPerS: 9,
  },
  {
    shape: 'octa',
    color: 0x59c8ff,
    azimuthDeg: 88,
    elevationDeg: 11,
    distance: 34,
    scale: 1.0,
    orbitDegPerS: 2.4,
    spinYDegPerS: 12,
  },
  {
    shape: 'box',
    color: 0xff6f61,
    azimuthDeg: 124,
    elevationDeg: -9,
    distance: 27,
    scale: 1.0,
    spinYDegPerS: 8,
  },
  {
    shape: 'cone',
    color: 0xc7d6e0,
    azimuthDeg: 158,
    elevationDeg: 3,
    distance: 44,
    scale: 1.4,
    bobAmp: 0.3,
    bobSpeed: 0.7,
    phase: 2.4,
  },
  {
    shape: 'torus',
    color: 0x2ee6c8,
    azimuthDeg: 196,
    elevationDeg: 16,
    distance: 40,
    scale: 1.1,
    orbitDegPerS: 1.6,
    spinXDegPerS: 6,
  },
  {
    shape: 'icosa',
    color: 0xffb347,
    azimuthDeg: 228,
    elevationDeg: -7,
    distance: 31,
    scale: 1.2,
    spinYDegPerS: 5,
    wireframe: true,
  },
  {
    shape: 'sphere',
    color: 0x59c8ff,
    azimuthDeg: 258,
    elevationDeg: 27,
    distance: 43,
    scale: 0.9,
    bobAmp: 0.6,
    bobSpeed: 1.1,
    phase: 0.8,
  },
  {
    shape: 'octa',
    color: 0xff6f61,
    azimuthDeg: 292,
    elevationDeg: 5,
    distance: 23,
    scale: 0.9,
    orbitDegPerS: 3.2,
    spinZDegPerS: 10,
  },
  {
    shape: 'box',
    color: 0x2ee6c8,
    azimuthDeg: 320,
    elevationDeg: -6.5,
    distance: 37,
    scale: 1.3,
    spinXDegPerS: 4,
  },
  {
    shape: 'icosa',
    color: 0xc7d6e0,
    azimuthDeg: 344,
    elevationDeg: 24,
    distance: 46,
    scale: 1.0,
    bobAmp: 0.45,
    bobSpeed: 0.8,
    phase: 3.1,
  },
  {
    shape: 'torus',
    color: 0xffb347,
    azimuthDeg: 70,
    elevationDeg: -7,
    distance: 21,
    scale: 0.8,
    orbitDegPerS: 4.0,
    spinYDegPerS: 14,
  },
];

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function getPixelRatio(): number {
  const raw = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
  const ratio = Number.isFinite(raw) && raw > 0 ? raw : 1;
  return Math.min(ratio, MAX_PIXEL_RATIO);
}

function getCanvasSize(canvas: HTMLCanvasElement): { width: number; height: number } {
  let width = canvas.clientWidth > 0 ? canvas.clientWidth : canvas.width;
  let height = canvas.clientHeight > 0 ? canvas.clientHeight : canvas.height;
  if (!(width > 0) || !(height > 0)) {
    width = typeof window !== 'undefined' ? window.innerWidth : 1;
    height = typeof window !== 'undefined' ? window.innerHeight : 1;
  }
  return { width: Math.max(1, Math.floor(width)), height: Math.max(1, Math.floor(height)) };
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function targetGeometry(shape: TargetShape): THREE.BufferGeometry {
  switch (shape) {
    case 'sphere':
      return new THREE.SphereGeometry(1.5, 18, 14);
    case 'icosa':
      return new THREE.IcosahedronGeometry(1.6, 0);
    case 'octa':
      return new THREE.OctahedronGeometry(1.6, 0);
    case 'box':
      return new THREE.BoxGeometry(2.2, 2.2, 2.2);
    case 'cone':
      return new THREE.ConeGeometry(1.3, 2.8, 5);
    case 'torus':
      return new THREE.TorusGeometry(1.5, 0.34, 8, 28);
  }
}

function markerColor(index: number): number {
  return MARKER_COLORS[index % MARKER_COLORS.length] ?? MARKER_COLORS[0];
}

export function createArenaRenderer(canvas: HTMLCanvasElement): ArenaRenderer {
  if (typeof WebGL2RenderingContext === 'undefined') {
    throw new WebGLUnavailableError();
  }

  let context: WebGL2RenderingContext | null = null;
  try {
    context = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
  } catch {
    context = null;
  }
  if (!context) {
    throw new WebGLUnavailableError();
  }

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    throw new WebGLUnavailableError();
  }

  renderer.setClearColor(BACKGROUND, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKGROUND);
  scene.fog = new THREE.FogExp2(BACKGROUND, 0.0075);

  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 240);
  camera.position.set(0, 0, 0);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  scene.add(new THREE.HemisphereLight(0x79c6d8, 0x0a1218, 1.55));
  const keyLight = new THREE.DirectionalLight(0xffd2a0, 2.1);
  keyLight.position.set(28, 42, -18);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x2b8ea6, 0.85);
  rimLight.position.set(-24, 18, 30);
  scene.add(rimLight);

  // ---------------------------------------------------------------------------
  // Static arena: sea, ground disc, ground grid, bastion platform, horizon.
  // ---------------------------------------------------------------------------
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(200, 64),
    new THREE.MeshStandardMaterial({ color: 0x081722, roughness: 0.7, metalness: 0.35 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -6.25;
  scene.add(sea);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(60, 96),
    new THREE.MeshStandardMaterial({ color: 0x131e29, roughness: 0.92, metalness: 0.12 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -6;
  scene.add(ground);

  const gridVertices: number[] = [];
  const gridY = -5.94;
  for (const radius of [6, 12, 18, 24, 30, 36, 42, 48, 54]) {
    const segments = 96;
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      gridVertices.push(
        Math.sin(a0) * radius,
        gridY,
        -Math.cos(a0) * radius,
        Math.sin(a1) * radius,
        gridY,
        -Math.cos(a1) * radius,
      );
    }
  }
  for (let i = 0; i < 24; i += 1) {
    const angle = (i / 24) * Math.PI * 2;
    const inner = 5;
    const outer = 54;
    gridVertices.push(
      Math.sin(angle) * inner,
      gridY,
      -Math.cos(angle) * inner,
      Math.sin(angle) * outer,
      gridY,
      -Math.cos(angle) * outer,
    );
  }
  const gridGeometry = new THREE.BufferGeometry();
  gridGeometry.setAttribute('position', new THREE.Float32BufferAttribute(gridVertices, 3));
  const grid = new THREE.LineSegments(
    gridGeometry,
    new THREE.LineBasicMaterial({
      color: 0x2a6474,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  scene.add(grid);

  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 4.2, 0.5, 24),
    new THREE.MeshStandardMaterial({ color: 0x172530, roughness: 0.45, metalness: 0.55 }),
  );
  platform.position.y = -5.75;
  scene.add(platform);

  const platformRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.8, 0.06, 6, 64),
    new THREE.MeshBasicMaterial({
      color: 0x2ee6c8,
      toneMapped: false,
      transparent: true,
      opacity: 0.7,
    }),
  );
  platformRing.rotation.x = Math.PI / 2;
  platformRing.position.y = -5.46;
  scene.add(platformRing);

  const horizon = new THREE.Mesh(
    new THREE.TorusGeometry(56, 0.16, 6, 128),
    new THREE.MeshBasicMaterial({ color: 0x2c95a5, transparent: true, opacity: 0.88 }),
  );
  horizon.rotation.x = Math.PI / 2;
  horizon.position.y = -0.55;
  scene.add(horizon);

  const horizonUpper = new THREE.Mesh(
    new THREE.TorusGeometry(58, 0.055, 6, 96),
    new THREE.MeshBasicMaterial({ color: 0x1c5a69, transparent: true, opacity: 0.5 }),
  );
  horizonUpper.rotation.x = Math.PI / 2;
  horizonUpper.position.y = 1.8;
  scene.add(horizonUpper);

  const islandMaterial = new THREE.MeshBasicMaterial({ color: 0x0a141c });
  const islandSpecs = [
    { azimuthDeg: 20, distance: 82, radius: 12, height: 6, scaleY: 0.55 },
    { azimuthDeg: 150, distance: 90, radius: 16, height: 7, scaleY: 0.45 },
    { azimuthDeg: 286, distance: 86, radius: 10, height: 5, scaleY: 0.6 },
  ];
  for (const spec of islandSpecs) {
    const island = new THREE.Mesh(
      new THREE.ConeGeometry(spec.radius, spec.height, 5),
      islandMaterial,
    );
    const angle = spec.azimuthDeg * DEG2RAD;
    island.position.set(Math.sin(angle) * spec.distance, -5.6, -Math.cos(angle) * spec.distance);
    island.scale.y = spec.scaleY;
    island.rotation.y = angle;
    scene.add(island);
  }

  // ---------------------------------------------------------------------------
  // Eight azimuth markers: instanced pillars, caps and face-on rings.
  // Marker 0 sits dead ahead (-Z) at yaw 0. Colours repeat in a 4-step palette.
  // ---------------------------------------------------------------------------
  const markerDummy = new THREE.Object3D();
  const forward = new THREE.Vector3(0, 0, 1);
  const ringDirection = new THREE.Vector3();
  const markerColorCache = new THREE.Color();

  const pillars = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.3, 0.48, 6, 6),
    new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.74 }),
    8,
  );
  const coneCaps = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.95, 2.0, 4),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    4,
  );
  const octaCaps = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1.05, 0),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    4,
  );
  const markerRings = new THREE.InstancedMesh(
    new THREE.TorusGeometry(1.65, 0.09, 6, 40),
    new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.9 }),
    8,
  );
  for (const instanced of [pillars, coneCaps, octaCaps, markerRings]) {
    instanced.frustumCulled = false;
    instanced.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    scene.add(instanced);
  }

  let coneCapIndex = 0;
  let octaCapIndex = 0;
  for (let index = 0; index < 8; index += 1) {
    const azimuth = index * (Math.PI / 4);
    const x = Math.sin(azimuth) * MARKER_RADIUS;
    const z = -Math.cos(azimuth) * MARKER_RADIUS;
    const color = markerColor(index);
    markerColorCache.setHex(color);

    markerDummy.position.set(x, -3, z);
    markerDummy.rotation.set(0, azimuth, 0);
    markerDummy.scale.setScalar(1);
    markerDummy.updateMatrix();
    pillars.setMatrixAt(index, markerDummy.matrix);
    pillars.setColorAt(index, markerColorCache);

    const capY = index % 2 === 0 ? 2.35 : 1.75;
    markerDummy.position.set(x, capY, z);
    markerDummy.rotation.set(0, azimuth + Math.PI / 4, 0);
    markerDummy.updateMatrix();
    if (index % 2 === 0) {
      coneCaps.setMatrixAt(coneCapIndex, markerDummy.matrix);
      coneCaps.setColorAt(coneCapIndex, markerColorCache);
      coneCapIndex += 1;
    } else {
      octaCaps.setMatrixAt(octaCapIndex, markerDummy.matrix);
      octaCaps.setColorAt(octaCapIndex, markerColorCache);
      octaCapIndex += 1;
    }

    markerDummy.position.set(x, capY, z);
    ringDirection.set(-x, 0, -z).normalize();
    markerDummy.quaternion.setFromUnitVectors(forward, ringDirection);
    markerDummy.scale.setScalar(1);
    markerDummy.updateMatrix();
    markerRings.setMatrixAt(index, markerDummy.matrix);
    markerRings.setColorAt(index, markerColorCache);
  }
  for (const instanced of [pillars, coneCaps, octaCaps, markerRings]) {
    instanced.instanceMatrix.needsUpdate = true;
    if (instanced.instanceColor) {
      instanced.instanceColor.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------------------
  // Toy targets around the full 360° (air + low ground), deterministic layout.
  // ---------------------------------------------------------------------------
  const targets: AnimatedTarget[] = [];
  for (const spec of TARGET_SPECS) {
    const material = new THREE.MeshStandardMaterial({
      color: spec.color,
      emissive: new THREE.Color(spec.color).multiplyScalar(0.34),
      emissiveIntensity: 1.1,
      roughness: 0.45,
      metalness: 0.15,
      flatShading: spec.shape !== 'sphere' && spec.shape !== 'torus',
      wireframe: spec.wireframe ?? false,
    });
    const mesh = new THREE.Mesh(targetGeometry(spec.shape), material);
    mesh.scale.setScalar(spec.scale);
    scene.add(mesh);
    targets.push({
      mesh,
      azimuthRad: spec.azimuthDeg * DEG2RAD,
      elevationRad: spec.elevationDeg * DEG2RAD,
      distance: spec.distance,
      orbitRadPerS: (spec.orbitDegPerS ?? 0) * DEG2RAD,
      bobAmp: spec.bobAmp ?? 0,
      bobSpeed: spec.bobSpeed ?? 0,
      phase: spec.phase ?? 0,
      spinX: (spec.spinXDegPerS ?? 0) * DEG2RAD,
      spinY: (spec.spinYDegPerS ?? 0) * DEG2RAD,
      spinZ: (spec.spinZDegPerS ?? 0) * DEG2RAD,
    });
  }

  // Small five-drone swarm in a V formation.
  const swarmAngle = 76 * DEG2RAD;
  const swarmElevation = 15 * DEG2RAD;
  const swarmDistance = 36;
  const swarmHorizontal = Math.cos(swarmElevation) * swarmDistance;
  const swarmGroup = new THREE.Group();
  swarmGroup.position.set(
    Math.sin(swarmAngle) * swarmHorizontal,
    Math.sin(swarmElevation) * swarmDistance,
    -Math.cos(swarmAngle) * swarmHorizontal,
  );
  const swarmBaseYaw = swarmAngle;
  swarmGroup.rotation.y = swarmBaseYaw;
  const swarm = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.2 }),
    5,
  );
  const swarmOffsets: ReadonlyArray<readonly [number, number, number]> = [
    [-2.4, 0.4, -1.0],
    [-1.2, 0, 0],
    [0, 0.4, 1.2],
    [1.2, 0, 0],
    [2.4, 0.4, -1.0],
  ];
  for (let index = 0; index < swarmOffsets.length; index += 1) {
    const offset = swarmOffsets[index] ?? [0, 0, 0];
    markerDummy.position.set(offset[0], offset[1], offset[2]);
    markerDummy.rotation.set(0, 0, 0);
    markerDummy.scale.setScalar(1);
    markerDummy.updateMatrix();
    swarm.setMatrixAt(index, markerDummy.matrix);
    markerColorCache.setHex(index % 2 === 0 ? 0xffb347 : 0x2ee6c8);
    swarm.setColorAt(index, markerColorCache);
  }
  swarm.instanceMatrix.needsUpdate = true;
  if (swarm.instanceColor) {
    swarm.instanceColor.needsUpdate = true;
  }
  swarm.frustumCulled = false;
  swarmGroup.add(swarm);
  scene.add(swarmGroup);

  // Deterministic star field for looking up.
  const starCount = 420;
  const starPositions = new Float32Array(starCount * 3);
  const random = mulberry32(0xb4d5eed);
  for (let index = 0; index < starCount; index += 1) {
    const y = 0.08 + random() * 0.92;
    const horizontal = Math.sqrt(Math.max(0, 1 - y * y));
    const angle = random() * Math.PI * 2;
    const radius = 130;
    starPositions[index * 3] = Math.sin(angle) * horizontal * radius;
    starPositions[index * 3 + 1] = y * radius;
    starPositions[index * 3 + 2] = -Math.cos(angle) * horizontal * radius;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({
      color: 0x8fb4c4,
      size: 0.9,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      fog: false,
    }),
  );
  scene.add(stars);

  // ---------------------------------------------------------------------------
  // Size / stats / lifecycle state.
  // ---------------------------------------------------------------------------
  let size = getCanvasSize(canvas);
  let disposed = false;
  let contextLost = false;
  let reducedMotion = false;
  let metrics: FrameMetrics = { fps: 0, frameMsP50: 0, frameMsP95: 0, drawCalls: 0, triangles: 0 };
  const frameTimes: number[] = [];
  let resizeObserver: ResizeObserver | null = null;

  function applyRendererSize(): void {
    const ratio = getPixelRatio();
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.width, size.height, false);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
  }

  applyRendererSize();

  function resize(): void {
    if (disposed) return;
    size = getCanvasSize(canvas);
    applyRendererSize();
  }

  function onContextLost(event: Event): void {
    event.preventDefault();
    contextLost = true;
  }

  function onContextRestored(): void {
    contextLost = false;
    frameTimes.length = 0;
    metrics = { fps: 0, frameMsP50: 0, frameMsP95: 0, drawCalls: 0, triangles: 0 };
    resize();
  }

  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', resize);
  }
  if (typeof ResizeObserver !== 'undefined') {
    try {
      resizeObserver = new ResizeObserver(() => resize());
      resizeObserver.observe(canvas);
    } catch {
      resizeObserver = null;
    }
  }

  function applyView(view: RenderView): void {
    const yaw = finiteOr(view.yawDeg, 0);
    const pitch = finiteOr(view.pitchDeg, 0);
    const time = reducedMotion ? 0 : Math.max(0, finiteOr(view.timeS, 0));

    camera.rotation.x = pitch * DEG2RAD;
    camera.rotation.y = -yaw * DEG2RAD;
    camera.rotation.z = 0;

    for (const target of targets) {
      const azimuth = target.azimuthRad + target.orbitRadPerS * time;
      const horizontal = Math.cos(target.elevationRad) * target.distance;
      const bob =
        target.bobAmp === 0 ? 0 : Math.sin(time * target.bobSpeed + target.phase) * target.bobAmp;
      target.mesh.position.set(
        Math.sin(azimuth) * horizontal,
        Math.sin(target.elevationRad) * target.distance + bob,
        -Math.cos(azimuth) * horizontal,
      );
      target.mesh.rotation.set(target.spinX * time, target.spinY * time, target.spinZ * time);
    }

    swarmGroup.rotation.y = swarmBaseYaw + time * 0.05;
    swarmGroup.position.y =
      Math.sin(swarmElevation) * swarmDistance + (reducedMotion ? 0 : Math.sin(time * 0.5) * 0.4);
  }

  function computeFrameMetrics(now: number): void {
    frameTimes.push(now);
    while (frameTimes.length > STATS_MAX_FRAMES) {
      frameTimes.shift();
    }
    while (frameTimes.length > 1 && now - (frameTimes[0] ?? now) > STATS_WINDOW_MS) {
      frameTimes.shift();
    }

    const intervals: number[] = [];
    for (let index = 1; index < frameTimes.length; index += 1) {
      const previous = frameTimes[index - 1];
      const current = frameTimes[index];
      if (previous !== undefined && current !== undefined) {
        const interval = current - previous;
        if (interval > 0 && Number.isFinite(interval)) {
          intervals.push(interval);
        }
      }
    }

    let fps = 0;
    let frameMsP50 = 0;
    let frameMsP95 = 0;
    if (intervals.length > 0) {
      let total = 0;
      for (const interval of intervals) total += interval;
      const mean = total / intervals.length;
      fps = mean > 0 ? 1000 / mean : 0;
      const sorted = intervals.slice().sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      if (sorted.length % 2 === 1) {
        frameMsP50 = sorted[middle] ?? 0;
      } else {
        frameMsP50 = ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
      }
      const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * 0.95) - 1));
      frameMsP95 = sorted[rank] ?? 0;
    }

    metrics = {
      fps: Number.isFinite(fps) ? round(fps, 1) : 0,
      frameMsP50: Number.isFinite(frameMsP50) ? round(frameMsP50, 2) : 0,
      frameMsP95: Number.isFinite(frameMsP95) ? round(frameMsP95, 2) : 0,
      drawCalls: Math.max(0, Math.round(renderer.info.render.calls)),
      triangles: Math.max(0, Math.round(renderer.info.render.triangles)),
    };
  }

  function render(view: RenderView): void {
    if (disposed || contextLost) return;
    applyView(view);
    renderer.render(scene, camera);
    computeFrameMetrics(nowMs());
  }

  function getStats(): RenderStats {
    if (disposed) {
      return {
        fps: 0,
        frameMsP50: 0,
        frameMsP95: 0,
        drawCalls: 0,
        triangles: 0,
        pixelRatio: 1,
        width: 0,
        height: 0,
      };
    }
    return {
      ...metrics,
      pixelRatio: renderer.getPixelRatio(),
      width: size.width,
      height: size.height,
    };
  }

  function setReducedMotion(reduced: boolean): void {
    if (disposed) return;
    reducedMotion = reduced;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;

    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', resize);
    }
    resizeObserver?.disconnect();
    resizeObserver = null;
    canvas.removeEventListener('webglcontextlost', onContextLost, false);
    canvas.removeEventListener('webglcontextrestored', onContextRestored, false);

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    scene.traverse((object) => {
      const renderable = object as THREE.Object3D & {
        geometry?: THREE.BufferGeometry;
        material?: THREE.Material | THREE.Material[];
      };
      if (renderable.geometry) {
        geometries.add(renderable.geometry);
      }
      const material = renderable.material;
      if (Array.isArray(material)) {
        for (const entry of material) materials.add(entry);
      } else if (material) {
        materials.add(material);
      }
    });
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) {
          textures.add(value);
        }
      }
    }
    for (const texture of textures) texture.dispose();
    for (const material of materials) material.dispose();
    for (const geometry of geometries) geometry.dispose();

    scene.clear();
    frameTimes.length = 0;
    metrics = { fps: 0, frameMsP50: 0, frameMsP95: 0, drawCalls: 0, triangles: 0 };
    renderer.dispose();
  }

  return { resize, render, getStats, setReducedMotion, dispose };
}
