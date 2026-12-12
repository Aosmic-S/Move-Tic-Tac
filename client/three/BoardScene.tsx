import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  getCellRowCol,
  getNextShiftSpec,
  getOldestPlayerPiece,
  willShiftOnNextTurn,
} from '../../shared';
import type {
  BoardThemeId,
  CellIndex,
  DeskObjectId,
  GameState,
  PlayerId,
} from '../../shared';
import { createDeskObjectGroup } from './deskObjects';
import {
  DESK_WORLD_DEPTH,
  DESK_WORLD_WIDTH,
  generateBoardThemeAssets,
} from './textures';
import type { BoardThemeAssets } from './textures';
import {
  createContactShadowTexture,
  detectSoftwareGl,
  disposeMaterial,
  disposeObject3D,
  isWebGLAvailable,
} from './webglUtils';

export interface BoardSceneProps {
  mode: 'showcase' | 'backdrop' | 'match';
  theme: BoardThemeId;
  cameraView: 'angled' | 'top';
  reducedMotion: boolean;
  gameState: GameState | null;
  playerObjects: Record<PlayerId, DeskObjectId>;
  selectedCell: CellIndex | null;
  validTargetCells: CellIndex[];
  selectablePieceCells: CellIndex[];
  blockedPlacementCells?: CellIndex[];
  keyboardCursor: CellIndex | null;
  interactive: boolean;
  onCellClick: (cell: CellIndex) => void;
}

const CELL_SPACING = 1.42;
const PARTICLE_POOL_SIZE = 96;

function cellToWorld(cell: CellIndex): { x: number; z: number } {
  const { row, col } = getCellRowCol(cell);
  return {
    x: (col - 1) * CELL_SPACING,
    z: (row - 1) * CELL_SPACING,
  };
}

interface ShowcaseActor {
  id: DeskObjectId;
  owner: PlayerId;
  group: THREE.Group;
  shadow: THREE.Mesh;
  cell: CellIndex;
}

interface ShowcaseMoveStep {
  actorIndex: number;
  from: CellIndex;
  to: CellIndex;
}

const SHOWCASE_INITIAL_CAST: Array<{
  id: DeskObjectId;
  owner: PlayerId;
  cell: CellIndex;
}> = [
  { id: 'eraser', owner: 'P1', cell: 0 },
  { id: 'marble', owner: 'P2', cell: 2 },
  { id: 'sharpener', owner: 'P1', cell: 6 },
  { id: 'pen_cap', owner: 'P2', cell: 8 },
];

const SHOWCASE_CHOREOGRAPHY: ShowcaseMoveStep[] = [
  { actorIndex: 0, from: 0, to: 1 },
  { actorIndex: 3, from: 8, to: 5 },
  { actorIndex: 1, from: 2, to: 4 },
  { actorIndex: 2, from: 6, to: 3 },
  { actorIndex: 0, from: 1, to: 0 },
  { actorIndex: 3, from: 5, to: 8 },
  { actorIndex: 1, from: 4, to: 2 },
  { actorIndex: 2, from: 3, to: 6 },
];


interface PieceAnimState {
  pieceId: string;
  objectId: DeskObjectId;
  owner: PlayerId;
  cell: CellIndex;
  group: THREE.Group;
  shadow: THREE.Mesh;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  progress: number;
  duration: number;
  kind: 'place' | 'slide' | 'shift';
  squashTime: number;
  trailAccum: number;
}

interface VanishingPieceState {
  group: THREE.Group;
  shadow: THREE.Mesh;
  progress: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  colorHex: number;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();
const _dummyColor = new THREE.Color();
const _bgMatchColor = new THREE.Color(0x0e0e0f);
const _fogMatchColor = new THREE.Color(0x0e0e0f);

const HOME_BACKDROP_URL =
  '/src/assets/images/nostalgic_classroom_sunset_1796838253407.jpg';

export function BoardScene({
  mode,
  theme,
  cameraView,
  reducedMotion,
  gameState,
  playerObjects,
  selectedCell,
  validTargetCells,
  selectablePieceCells,
  blockedPlacementCells = [],
  keyboardCursor,
  interactive,
  onCellClick,
}: BoardSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglSupported] = useState(() => isWebGLAvailable());

  const latestPropsRef = useRef({
    mode,
    theme,
    cameraView,
    reducedMotion,
    gameState,
    playerObjects,
    selectedCell,
    validTargetCells,
    selectablePieceCells,
    blockedPlacementCells,
    keyboardCursor,
    interactive,
    onCellClick,
  });
  latestPropsRef.current = {
    mode,
    theme,
    cameraView,
    reducedMotion,
    gameState,
    playerObjects,
    selectedCell,
    validTargetCells,
    selectablePieceCells,
    blockedPlacementCells,
    keyboardCursor,
    interactive,
    onCellClick,
  };

  const syncThemeRef = useRef<((themeId: BoardThemeId) => void) | null>(null);
  const syncBoardRef = useRef<(() => void) | null>(null);
  const wakeRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!webglSupported) return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5),
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(300, container.clientWidth);
    const initH = Math.max(300, container.clientHeight);
    renderer.setSize(initW, initH);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initIsShowcase = latestPropsRef.current.mode === 'showcase';
    scene.background = null;
    scene.fog = new THREE.FogExp2(0x110d0a, 0.042);
    renderer.setClearColor(0x000000, 0);

    if (!isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 70);
    const currentCamPos = new THREE.Vector3(
      initIsShowcase ? -1.6 : 0,
      initIsShowcase ? 2.48 : 6.4,
      initIsShowcase ? 5.45 : 4.4,
    );
    const currentLookAt = new THREE.Vector3(
      initIsShowcase ? -1.1 : 0,
      initIsShowcase ? 0.12 : 0,
      initIsShowcase ? -0.18 : 0.12,
    );
    camera.position.copy(currentCamPos);
    camera.lookAt(currentLookAt);

    // Warm classroom window key light + soft room fill + amber rim highlight
    const keyLight = new THREE.DirectionalLight(0xffe7c2, 2.55);
    keyLight.position.set(4.8, 7.6, 3.6);
    keyLight.castShadow = !isSoftwareGl;
    const shadowRes = initW < 768 ? 512 : 1024;
    keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    keyLight.shadow.camera.left = -6.5;
    keyLight.shadow.camera.right = 6.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemi = new THREE.HemisphereLight(0xfde6c4, 0x1c140e, 0.85);
    scene.add(hemi);

    const rimLight = new THREE.DirectionalLight(0xffb870, 1.05);
    rimLight.position.set(-5.2, 3.8, -4.4);
    scene.add(rimLight);

    // Grounded classroom backdrop architecture (floor, steel legs, background bench & desk)
    const classroomGroup = new THREE.Group();
    scene.add(classroomGroup);

    const floorGeo = new THREE.PlaneGeometry(42, 42);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x191512,
      roughness: 0.94,
      metalness: 0.04,
    });
    const classroomFloor = new THREE.Mesh(floorGeo, floorMat);
    classroomFloor.position.y = -3.0;
    classroomFloor.receiveShadow = true;
    classroomGroup.add(classroomFloor);

    // Dark-green tubular steel classroom desk frame & legs (classic Indian school bench)
    const steelGreenMat = new THREE.MeshStandardMaterial({
      color: 0x1d3d30,
      roughness: 0.48,
      metalness: 0.42,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0x4d301a,
      roughness: 0.72,
      metalness: 0.04,
    });

    const legGeo = new THREE.BoxGeometry(0.16, 2.76, 0.16);
    const legPositions: Array<[number, number]> = [
      [-6.1, -2.9],
      [6.1, -2.9],
      [-6.1, 2.9],
      [6.1, 2.9],
    ];
    for (const [lx, lz] of legPositions) {
      const leg = new THREE.Mesh(legGeo, steelGreenMat);
      leg.position.set(lx, -1.62, lz);
      classroomGroup.add(leg);
    }

    // Wooden under-desk book shelf visible beneath the main bench
    const underShelf = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 0.12, 4.6),
      darkWoodMat,
    );
    underShelf.position.set(0, -1.35, -0.3);
    classroomGroup.add(underShelf);

    // Second school desk + wooden bench row behind the main desk for classroom depth
    const backBenchGroup = new THREE.Group();
    backBenchGroup.position.set(0.4, 0.25, -6.2);
    const backDeskPlankFront = new THREE.Mesh(
      new THREE.BoxGeometry(14.0, 0.18, 1.4),
      darkWoodMat,
    );
    backDeskPlankFront.position.set(0, 0.35, 0.72);
    const backDeskPlankRear = new THREE.Mesh(
      new THREE.BoxGeometry(14.0, 0.18, 1.4),
      darkWoodMat,
    );
    backDeskPlankRear.position.set(0, 0.35, -0.74);
    const backSeat = new THREE.Mesh(
      new THREE.BoxGeometry(14.0, 0.14, 1.3),
      darkWoodMat,
    );
    backSeat.position.set(0, -0.85, 1.95);
    const backSupportL = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 2.8, 0.18),
      steelGreenMat,
    );
    backSupportL.position.set(-4.2, -0.95, 0.85);
    const backSupportM = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 2.8, 0.18),
      steelGreenMat,
    );
    backSupportM.position.set(0, -0.95, 0.85);
    const backSupportR = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 2.8, 0.18),
      steelGreenMat,
    );
    backSupportR.position.set(4.2, -0.95, 0.85);
    const backApron = new THREE.Mesh(
      new THREE.BoxGeometry(13.6, 0.28, 0.12),
      steelGreenMat,
    );
    backApron.position.set(0, 0.12, 1.25);
    backBenchGroup.add(
      backDeskPlankFront,
      backDeskPlankRear,
      backSeat,
      backSupportL,
      backSupportM,
      backSupportR,
      backApron,
    );
    classroomGroup.add(backBenchGroup);

    // Wide continuous classroom school desk (14.0 x 7.0) with no square board rim
    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    const maxAnisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy() || 1,
    );
    let currentThemeAssets: BoardThemeAssets = generateBoardThemeAssets(
      latestPropsRef.current.theme,
      maxAnisotropy,
    );

    const topGeo = new THREE.BoxGeometry(
      DESK_WORLD_WIDTH,
      0.24,
      DESK_WORLD_DEPTH,
    );
    const topMat = new THREE.MeshStandardMaterial({
      map: currentThemeAssets.map,
      bumpMap: currentThemeAssets.bumpMap,
      bumpScale: currentThemeAssets.bumpScale,
      roughness: currentThemeAssets.roughness,
      metalness: currentThemeAssets.metalness,
      color: 0xffffff,
    });
    const tableSlab = new THREE.Mesh(topGeo, topMat);
    tableSlab.position.y = -0.12;
    tableSlab.receiveShadow = true;
    boardGroup.add(tableSlab);

    const rimGeo = new THREE.BoxGeometry(
      DESK_WORLD_WIDTH + 0.08,
      0.26,
      DESK_WORLD_DEPTH + 0.08,
    );
    const rimMat = new THREE.MeshStandardMaterial({
      color: currentThemeAssets.rimColor,
      roughness: 0.72,
      metalness: 0.06,
    });
    const tableRim = new THREE.Mesh(rimGeo, rimMat);
    tableRim.position.y = -0.15;
    tableRim.receiveShadow = true;
    boardGroup.add(tableRim);

    // Classroom desk props placed strictly OUTSIDE [-2.25, +2.25] central play zone
    const pencilGroup = new THREE.Group();
    const pencilBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 2.25, 6),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 }),
    );
    pencilBody.rotation.z = Math.PI / 2;
    const pencilStripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 2.24, 6),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.55 }),
    );
    pencilStripe.rotation.z = Math.PI / 2;
    pencilStripe.scale.set(1, 0.99, 0.55);
    const pencilTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.056, 0.25, 6),
      new THREE.MeshStandardMaterial({ color: 0xe7c697, roughness: 0.8 }),
    );
    pencilTip.rotation.z = -Math.PI / 2;
    pencilTip.position.x = 1.24;
    const pencilLead = new THREE.Mesh(
      new THREE.ConeGeometry(0.02, 0.09, 6),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4 }),
    );
    pencilLead.rotation.z = -Math.PI / 2;
    pencilLead.position.x = 1.35;
    const pencilEraser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 }),
    );
    pencilEraser.rotation.z = Math.PI / 2;
    pencilEraser.position.x = -1.18;
    pencilGroup.add(
      pencilBody,
      pencilStripe,
      pencilTip,
      pencilLead,
      pencilEraser,
    );
    pencilGroup.position.set(-3.75, 0.058, -1.25);
    pencilGroup.rotation.y = -0.18;

    // Second resting prop: classic ballpoint pen on the RIGHT flank of the desk
    const deskPen = new THREE.Group();
    const deskPenBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.056, 2.1, 10),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.32, metalness: 0.12 }),
    );
    deskPenBarrel.rotation.z = Math.PI / 2;
    const deskPenCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.06, 0.72, 10),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35 }),
    );
    deskPenCap.rotation.z = Math.PI / 2;
    deskPenCap.position.x = -0.82;
    const deskPenTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.048, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.75, roughness: 0.25 }),
    );
    deskPenTip.rotation.z = -Math.PI / 2;
    deskPenTip.position.x = 1.15;
    deskPen.add(deskPenBarrel, deskPenCap, deskPenTip);
    deskPen.position.set(3.45, 0.058, 0.55);
    deskPen.rotation.y = Math.PI / 2 + 0.34;

    // Third resting prop: closed classroom register/notebook on the far LEFT of the desk
    const deskNotebook = new THREE.Group();
    const nbCover = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.14, 2.85),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.78 }),
    );
    const nbPages = new THREE.Mesh(
      new THREE.BoxGeometry(2.08, 0.11, 2.78),
      new THREE.MeshStandardMaterial({ color: 0xf5efe2, roughness: 0.9 }),
    );
    nbPages.position.x = 0.03;
    deskNotebook.add(nbCover, nbPages);
    deskNotebook.position.set(-5.25, 0.07, 1.35);
    deskNotebook.rotation.y = 0.22;

    const propsGroup = new THREE.Group();
    propsGroup.add(pencilGroup, deskPen, deskNotebook);
    propsGroup.traverse((m) => {
      if (m instanceof THREE.Mesh) {
        m.castShadow = !isSoftwareGl;
        m.receiveShadow = true;
      }
    });
    boardGroup.add(propsGroup);

    // Subtle glowing square target frame attached to boardGroup for showcase demo slide previews
    const showcaseRingGeo = new THREE.RingGeometry(0.45, 0.51, 4);
    showcaseRingGeo.rotateX(-Math.PI / 2);
    showcaseRingGeo.rotateY(Math.PI / 4);
    const showcaseRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const showcaseTargetRing = new THREE.Mesh(showcaseRingGeo, showcaseRingMat);
    showcaseTargetRing.position.set(0, 0.022, 0);
    showcaseTargetRing.visible = false;
    boardGroup.add(showcaseTargetRing);

    // Zero-GC Pooled Particle Ring Buffer (InstancedMesh)
    const particleGeo = new THREE.OctahedronGeometry(0.04, 0);
    const particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const particleMesh = new THREE.InstancedMesh(
      particleGeo,
      particleMat,
      PARTICLE_POOL_SIZE,
    );
    particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    particleMesh.frustumCulled = false;
    scene.add(particleMesh);

    const particlePool: ParticleSlot[] = Array.from(
      { length: PARTICLE_POOL_SIZE },
      () => ({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        gravity: 0,
        colorHex: 0xffffff,
      }),
    );
    let particleCursor = 0;

    function spawnParticle(
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      maxLife: number,
      scale: number,
      gravity: number,
      colorHex: number,
    ) {
      if (latestPropsRef.current.reducedMotion) return;
      const slot = particlePool[particleCursor];
      particleCursor = (particleCursor + 1) % PARTICLE_POOL_SIZE;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = vx;
      slot.vy = vy;
      slot.vz = vz;
      slot.life = 0;
      slot.maxLife = maxLife;
      slot.scale = scale;
      slot.gravity = gravity;
      slot.colorHex = colorHex;
    }

    function emitBurst(
      x: number,
      y: number,
      z: number,
      count: number,
      speed: number,
      colorHex: number,
      upBias = 1.6,
      scale = 0.9,
      gravity = -4.8,
    ) {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const spd = speed * (0.65 + Math.random() * 0.6);
        spawnParticle(
          x + (Math.random() - 0.5) * 0.14,
          y,
          z + (Math.random() - 0.5) * 0.14,
          Math.cos(ang) * spd,
          upBias * (0.7 + Math.random() * 0.65),
          Math.sin(ang) * spd,
          0.38 + Math.random() * 0.34,
          scale * (0.75 + Math.random() * 0.5),
          gravity,
          colorHex,
        );
      }
    }

    // Seed subtle warm classroom dust motes
    if (initIsShowcase && !latestPropsRef.current.reducedMotion) {
      for (let i = 0; i < 14; i++) {
        spawnParticle(
          (Math.random() - 0.5) * 7,
          0.4 + Math.random() * 2.2,
          (Math.random() - 0.5) * 4.5 - 1,
          0.08 + Math.random() * 0.12,
          0.05 + Math.random() * 0.08,
          (Math.random() - 0.5) * 0.06,
          2.6 + Math.random() * 2.4,
          0.22 + Math.random() * 0.24,
          0.01,
          i % 3 === 0 ? 0xffb870 : 0xfde68a,
        );
      }
    }

    // Interactive cell hit-targets (layer 1) + visual highlight rings
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();

    const hitPlanes: THREE.Mesh[] = [];
    const cellHighlightRings: THREE.Mesh[] = [];
    const cellFillPads: THREE.Mesh[] = [];
    const keyboardFrameMeshes: THREE.Mesh[] = [];
    const oldestWarningRings: THREE.Mesh[] = [];

    const hitGeo = new THREE.PlaneGeometry(1.38, 1.38);
    hitGeo.rotateX(-Math.PI / 2);
    const hitMat = new THREE.MeshBasicMaterial({
      visible: false,
    });

    const ringGeo = new THREE.RingGeometry(0.45, 0.51, 4);
    ringGeo.rotateX(-Math.PI / 2);
    ringGeo.rotateY(Math.PI / 4);

    const padGeo = new THREE.PlaneGeometry(0.64, 0.64);
    padGeo.rotateX(-Math.PI / 2);

    const kbGeo = new THREE.RingGeometry(0.62, 0.69, 4);
    kbGeo.rotateX(-Math.PI / 2);
    kbGeo.rotateY(Math.PI / 4);

    const warnGeo = new THREE.RingGeometry(0.53, 0.6, 4);
    warnGeo.rotateX(-Math.PI / 2);
    warnGeo.rotateY(Math.PI / 4);

    for (let i = 0; i < 9; i++) {
      const { x, z } = cellToWorld(i as CellIndex);

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.set(x, 0.05, z);
      hit.layers.set(1);
      hit.userData.cellIndex = i;
      scene.add(hit);
      hitPlanes.push(hit);

      const pad = new THREE.Mesh(
        padGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
      );
      pad.position.set(x, 0.015, z);
      scene.add(pad);
      cellFillPads.push(pad);

      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      ring.position.set(x, 0.02, z);
      scene.add(ring);
      cellHighlightRings.push(ring);

      const kb = new THREE.Mesh(
        kbGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        }),
      );
      kb.position.set(x, 0.024, z);
      scene.add(kb);
      keyboardFrameMeshes.push(kb);

      const warn = new THREE.Mesh(
        warnGeo,
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      warn.position.set(x, 0.022, z);
      scene.add(warn);
      oldestWarningRings.push(warn);
    }

    // Shifting board telegraph arrow
    const shiftArrowShape = new THREE.Shape();
    shiftArrowShape.moveTo(0, 0.22);
    shiftArrowShape.lineTo(0.22, -0.14);
    shiftArrowShape.lineTo(0.08, -0.14);
    shiftArrowShape.lineTo(0.08, -0.34);
    shiftArrowShape.lineTo(-0.08, -0.34);
    shiftArrowShape.lineTo(-0.08, -0.14);
    shiftArrowShape.lineTo(-0.22, -0.14);
    shiftArrowShape.closePath();
    const shiftArrowGeo = new THREE.ShapeGeometry(shiftArrowShape);
    shiftArrowGeo.rotateX(-Math.PI / 2);
    const shiftArrowMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const shiftArrow = new THREE.Mesh(shiftArrowGeo, shiftArrowMat);
    shiftArrow.visible = false;
    shiftArrow.position.y = 0.035;
    scene.add(shiftArrow);

    // Win strike-through bar
    const winBarGeo = new THREE.CylinderGeometry(0.065, 0.065, 1, 16);
    winBarGeo.rotateZ(Math.PI / 2);
    const winBarMat = new THREE.MeshStandardMaterial({
      color: currentThemeAssets.winBarColor,
      emissive: currentThemeAssets.winBarColor,
      emissiveIntensity: 0.6,
      roughness: 0.25,
      metalness: 0.2,
    });
    const winBar = new THREE.Mesh(winBarGeo, winBarMat);
    winBar.visible = false;
    scene.add(winBar);

    const contactShadowTex = createContactShadowTexture();
    const shadowDiscGeo = new THREE.CircleGeometry(0.46, 20);
    shadowDiscGeo.rotateX(-Math.PI / 2);

    const activePieces = new Map<string, PieceAnimState>();
    const vanishingPieces: VanishingPieceState[] = [];
    const showcaseActors: ShowcaseActor[] = [];
    let showcaseStepIndex = 0;
    let showcaseStepTime = 0;
    let showcaseBurstFired = false;
    let hoveredCell: CellIndex | null = null;
    let pointerParallaxX = 0;
    let pointerParallaxY = 0;
    let targetParallaxX = 0;
    let targetParallaxY = 0;
    let winBarProgress = 0;
    let winBarTargetLength = 0;
    let lastTurnCountSeen = -1;
    let boardJoltTimer = 0;
    let boardJoltX = 0;
    let boardJoltZ = 0;
    let cameraTrauma = 0;
    let ambientMoteTimer = 0;

    function clearShowcasePieces() {
      for (const actor of showcaseActors) {
        boardGroup.remove(actor.group);
        boardGroup.remove(actor.shadow);
        disposeObject3D(actor.group);
        disposeObject3D(actor.shadow);
      }
      showcaseActors.length = 0;
      showcaseTargetRing.visible = false;
    }

    function buildShowcasePieces() {
      clearShowcasePieces();
      showcaseStepIndex = 0;
      showcaseStepTime = 0;
      showcaseBurstFired = false;
      for (const s of SHOWCASE_INITIAL_CAST) {
        const g = createDeskObjectGroup(s.id, s.owner, isSoftwareGl);
        const { x, z } = cellToWorld(s.cell);
        g.position.set(x, 0, z);
        g.rotation.y = s.cell * 0.45;
        const shadow = new THREE.Mesh(
          shadowDiscGeo,
          new THREE.MeshBasicMaterial({
            map: contactShadowTex,
            transparent: true,
            opacity: 0.44,
            depthWrite: false,
          }),
        );
        shadow.position.set(x, 0.012, z);
        boardGroup.add(shadow);
        boardGroup.add(g);
        showcaseActors.push({
          id: s.id,
          owner: s.owner,
          group: g,
          shadow,
          cell: s.cell,
        });
      }
    }

    let lastWinningLineKey = '';

    function syncPiecesWithState() {
      const props = latestPropsRef.current;

      if (props.mode === 'showcase' || props.mode === 'backdrop' || !props.gameState) {
        for (const p of activePieces.values()) {
          scene.remove(p.group);
          scene.remove(p.shadow);
          disposeObject3D(p.group);
          disposeObject3D(p.shadow);
        }
        activePieces.clear();
        winBar.visible = false;
        shiftArrow.visible = false;
        lastWinningLineKey = '';
        lastTurnCountSeen = -1;
        if (props.mode === 'showcase') {
          if (showcaseActors.length === 0) {
            buildShowcasePieces();
          }
        } else {
          clearShowcasePieces();
        }
        return;
      }

      clearShowcasePieces();
      const gs = props.gameState;
      const seenIds = new Set<string>();
      const durPlace = props.reducedMotion ? 0.01 : 0.34;
      const durSlide = props.reducedMotion ? 0.01 : 0.36;

      // Board shift feedback when a shift just occurred
      if (gs.turnCount !== lastTurnCountSeen) {
        if (
          gs.lastShift &&
          gs.lastShift.turnCount === gs.turnCount &&
          !props.reducedMotion
        ) {
          const { axis, direction } = gs.lastShift;
          boardJoltTimer = 0.28;
          boardJoltX = axis === 'row' ? direction * 0.14 : 0;
          boardJoltZ = axis === 'col' ? direction * 0.14 : 0;
          cameraTrauma = Math.min(1, cameraTrauma + 0.35);
        }
        lastTurnCountSeen = gs.turnCount;
      }

      for (let i = 0; i < 9; i++) {
        const piece = gs.board[i];
        if (!piece) continue;
        seenIds.add(piece.id);
        const cell = i as CellIndex;
        const { x, z } = cellToWorld(cell);
        const targetY =
          props.selectedCell === cell && gs.status === 'playing' ? 0.24 : 0;
        const objId = props.playerObjects[piece.owner];
        const accentHex = piece.owner === 'P1' ? 0xfbbf24 : 0x60a5fa;

        const existing = activePieces.get(piece.id);
        if (!existing) {
          const group = createDeskObjectGroup(objId, piece.owner, isSoftwareGl);
          const shadow = new THREE.Mesh(
            shadowDiscGeo,
            new THREE.MeshBasicMaterial({
              map: contactShadowTex,
              transparent: true,
              opacity: 0.42,
              depthWrite: false,
            }),
          );
          const startY = props.reducedMotion ? 0 : 1.18;
          group.position.set(x, startY, z);
          shadow.position.set(x, 0.012, z);
          scene.add(shadow);
          scene.add(group);
          activePieces.set(piece.id, {
            pieceId: piece.id,
            objectId: objId,
            owner: piece.owner,
            cell,
            group,
            shadow,
            startX: x,
            startY,
            startZ: z,
            targetX: x,
            targetY,
            targetZ: z,
            progress: 0,
            duration: durPlace,
            kind: 'place',
            squashTime: -1,
            trailAccum: 0,
          });
        } else {
          if (existing.objectId !== objId) {
            scene.remove(existing.group);
            disposeObject3D(existing.group);
            const newGroup = createDeskObjectGroup(objId, piece.owner, isSoftwareGl);
            newGroup.position.copy(existing.group.position);
            scene.add(newGroup);
            existing.group = newGroup;
            existing.objectId = objId;
          }

          existing.cell = cell;
          const movedCell =
            Math.abs(existing.targetX - x) > 0.05 ||
            Math.abs(existing.targetZ - z) > 0.05;
          const changedLift = Math.abs(existing.targetY - targetY) > 0.02;

          if (movedCell || changedLift) {
            existing.startX = existing.group.position.x;
            existing.startY = existing.group.position.y;
            existing.startZ = existing.group.position.z;
            existing.targetX = x;
            existing.targetY = targetY;
            existing.targetZ = z;
            existing.progress = 0;
            existing.duration = movedCell ? durSlide : 0.16;
            existing.kind = movedCell ? 'slide' : 'place';
            existing.squashTime = -1;
            existing.trailAccum = 0;
            if (movedCell) {
              emitBurst(existing.startX, 0.06, existing.startZ, 5, 0.9, accentHex, 0.9, 0.65);
            }
          }
        }
      }

      // Remove vanished or cleared pieces
      for (const [id, item] of activePieces.entries()) {
        if (!seenIds.has(id)) {
          activePieces.delete(id);
          if (
            gs.lastMove?.vanished?.pieceId === id &&
            !props.reducedMotion
          ) {
            emitBurst(item.group.position.x, 0.16, item.group.position.z, 10, 1.3, 0xf87171, 2.0, 0.85, -1.5);
            vanishingPieces.push({
              group: item.group,
              shadow: item.shadow,
              progress: 0,
            });
          } else {
            scene.remove(item.group);
            scene.remove(item.shadow);
            disposeObject3D(item.group);
            disposeObject3D(item.shadow);
          }
        }
      }

      // Winning strike-through bar & confetti burst
      if (gs.status === 'won' && gs.winningLine) {
        const key = gs.winningLine.join('-');
        if (key !== lastWinningLineKey) {
          lastWinningLineKey = key;
          winBarProgress = props.reducedMotion ? 1 : 0;
          const pA = cellToWorld(gs.winningLine[0]);
          const pC = cellToWorld(gs.winningLine[2]);
          _vecA.set(pA.x, 0.38, pA.z);
          _vecB.set(pC.x, 0.38, pC.z);
          const dist = _vecA.distanceTo(_vecB) + 0.68;
          winBarTargetLength = dist;
          const midX = (pA.x + pC.x) / 2;
          const midZ = (pA.z + pC.z) / 2;
          winBar.position.set(midX, 0.38, midZ);
          const angle = Math.atan2(pC.z - pA.z, pC.x - pA.x);
          winBar.rotation.set(0, -angle, 0);
          winBar.visible = true;

          cameraTrauma = Math.min(1, cameraTrauma + 0.48);
          const winColor = gs.winner === 'P1' ? 0xfbbf24 : 0x60a5fa;
          emitBurst(pA.x, 0.25, pA.z, 12, 2.2, winColor, 3.1, 1.05, -5.5);
          emitBurst(midX, 0.32, midZ, 18, 2.6, 0xfef08a, 3.6, 1.15, -5.5);
          emitBurst(pC.x, 0.25, pC.z, 12, 2.2, winColor, 3.1, 1.05, -5.5);
        }
      } else {
        winBar.visible = false;
        lastWinningLineKey = '';
      }

      // Shifting board telegraph
      if (
        gs.status === 'playing' &&
        gs.config.shiftingBoard &&
        willShiftOnNextTurn(gs)
      ) {
        const spec = getNextShiftSpec(gs);
        if (spec) {
          shiftArrow.visible = true;
          const offset = (spec.index - 1) * CELL_SPACING;
          if (spec.axis === 'row') {
            shiftArrow.position.set(
              spec.direction > 0 ? 2.55 : -2.55,
              0.04,
              offset,
            );
            shiftArrow.rotation.y = spec.direction > 0 ? -Math.PI / 2 : Math.PI / 2;
          } else {
            shiftArrow.position.set(
              offset,
              0.04,
              spec.direction > 0 ? 2.55 : -2.55,
            );
            shiftArrow.rotation.y = spec.direction > 0 ? Math.PI : 0;
          }
        } else {
          shiftArrow.visible = false;
        }
      } else {
        shiftArrow.visible = false;
      }
    }

    syncThemeRef.current = (newTheme: BoardThemeId) => {
      const nextAssets = generateBoardThemeAssets(newTheme, maxAnisotropy);
      currentThemeAssets = nextAssets;

      const matDirty =
        topMat.map !== nextAssets.map || topMat.bumpMap !== nextAssets.bumpMap;
      topMat.map = nextAssets.map;
      topMat.bumpMap = nextAssets.bumpMap;
      topMat.bumpScale = nextAssets.bumpScale;
      topMat.roughness = nextAssets.roughness;
      topMat.metalness = nextAssets.metalness;
      if (matDirty) {
        topMat.needsUpdate = true;
      }

      rimMat.color.setHex(nextAssets.rimColor);
      winBarMat.color.setHex(nextAssets.winBarColor);
      winBarMat.emissive.setHex(nextAssets.winBarColor);

      wakeRenderRef.current?.();
    };

    syncBoardRef.current = () => {
      syncPiecesWithState();
      wakeRenderRef.current?.();
    };

    syncPiecesWithState();

    // Pointer raycasting for click/tap and hover
    const updatePointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickCell = (clientX: number, clientY: number): CellIndex | null => {
      updatePointer(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitPlanes, false);
      if (hits.length === 0) return null;
      const idx = hits[0].object.userData.cellIndex;
      return typeof idx === 'number' ? (idx as CellIndex) : null;
    };

    let lastMoveCheck = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (latestPropsRef.current.mode === 'showcase') {
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          targetParallaxX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
          targetParallaxY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        }
      }
      if (!latestPropsRef.current.interactive) {
        if (hoveredCell !== null) {
          hoveredCell = null;
          renderer.domElement.style.cursor = 'default';
          wakeRenderRef.current?.();
        }
        return;
      }
      const now = performance.now();
      if (now - lastMoveCheck < 40) return;
      lastMoveCheck = now;

      const hit = pickCell(e.clientX, e.clientY);
      if (hit !== hoveredCell) {
        hoveredCell = hit;
        const p = latestPropsRef.current;
        const actionable =
          hit !== null &&
          (p.validTargetCells.includes(hit) ||
            p.selectablePieceCells.includes(hit));
        renderer.domElement.style.cursor = actionable ? 'pointer' : 'default';
        wakeRenderRef.current?.();
      }
    };

    let pointerDownPos: { x: number; y: number } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!latestPropsRef.current.interactive || !pointerDownPos) return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      pointerDownPos = null;
      if (Math.hypot(dx, dy) > 22) return;

      const hit = pickCell(e.clientX, e.clientY);
      if (hit !== null) {
        latestPropsRef.current.onCellClick(hit);
      }
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      frameId = 0;
    };
    const handleContextRestored = () => {
      wakeRenderRef.current?.();
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      handleContextRestored,
    );

    let aspect = initW / initH;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, entry.contentRect.width);
      const h = Math.max(200, entry.contentRect.height);
      aspect = w / h;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
      wakeRenderRef.current?.();
    });
    ro.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let needsFrames = 4;
    let particleBufferDirty = true;

    wakeRenderRef.current = () => {
      if (disposed || document.hidden) return;
      needsFrames = Math.max(needsFrames, 6);
      if (frameId === 0) {
        lastTime = performance.now();
        scheduleNext();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        frameId = 0;
      } else {
        lastTime = performance.now();
        wakeRenderRef.current?.();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (disposed || document.hidden) return;
        polls += 1;
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED && polls < 18) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function scheduleNext() {
      if (disposed || document.hidden) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const tick = () => {
      frameId = 0;
      if (disposed || document.hidden) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      const props = latestPropsRef.current;
      const isShowcase = props.mode === 'showcase';
      const isBackdropOnly = props.mode === 'backdrop';
      const distScale =
        aspect < 1 ? Math.min(1.92, Math.max(1.2, 0.88 / aspect)) : 1.0;

      // Keep WebGL canvas transparent over warm classroom backdrop
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      classroomGroup.visible = true;
      boardGroup.visible = true;
      propsGroup.visible = true;

      // Smooth pointer parallax for showcase framing
      const parallaxDamp = props.reducedMotion ? 1 : 1 - Math.exp(-4.5 * dt);
      if (isShowcase && !props.reducedMotion) {
        pointerParallaxX += (targetParallaxX - pointerParallaxX) * parallaxDamp;
        pointerParallaxY += (targetParallaxY - pointerParallaxY) * parallaxDamp;
      } else {
        pointerParallaxX += (0 - pointerParallaxX) * parallaxDamp;
        pointerParallaxY += (0 - pointerParallaxY) * parallaxDamp;
      }

      // Grounded classroom desk (no floating plank in air)
      boardGroup.rotation.set(0, 0, 0);
      if (!isShowcase && !isBackdropOnly && boardJoltTimer > 0 && !props.reducedMotion) {
        boardJoltTimer = Math.max(0, boardJoltTimer - dt);
        const s = Math.sin((boardJoltTimer / 0.28) * Math.PI);
        boardGroup.position.set(boardJoltX * s, 0, boardJoltZ * s);
      } else {
        boardGroup.position.set(0, 0, 0);
      }

      // Target camera pose
      let targetCamX = 0;
      let targetCamY = 6.2 * distScale;
      let targetCamZ = 4.35 * distScale;
      let lookX = 0;
      let lookY = 0;
      let lookZ = 0.12;

      if (isShowcase || isBackdropOnly) {
        if (aspect < 1) {
          // Mobile portrait: low cinematic diagonal view looking across the carved school desk & background bench
          const sweep = props.reducedMotion ? 0 : Math.sin(elapsed * 0.26) * 0.38;
          targetCamX = -0.35 + sweep;
          targetCamY = (2.35 + (props.reducedMotion ? 0 : Math.sin(elapsed * 0.34) * 0.18)) * Math.min(1.45, distScale);
          targetCamZ = (4.85 + (props.reducedMotion ? 0 : Math.cos(elapsed * 0.24) * 0.24)) * Math.min(1.45, distScale);
          lookX = 0.08;
          lookY = 0.32;
          lookZ = -0.55;
        } else {
          // Desktop/Landscape: sweeping cinematic camera placing the live grid on the right half clear of left menu stack
          const orbitSwing = props.reducedMotion ? 0 : Math.sin(elapsed * 0.24) * 0.55;
          const craneElevation = props.reducedMotion ? 0 : Math.sin(elapsed * 0.32) * 0.28;
          const dollyWave = props.reducedMotion ? 0 : Math.cos(elapsed * 0.22) * 0.32;
          targetCamX = -1.6 + orbitSwing + pointerParallaxX * 0.36;
          targetCamY = 2.48 + craneElevation - pointerParallaxY * 0.2;
          targetCamZ = 5.45 + dollyWave;
          lookX = -1.1 + pointerParallaxX * 0.12;
          lookY = 0.12;
          lookZ = -0.18;
        }
      } else if (props.cameraView === 'top') {
        targetCamX = 0;
        targetCamY = 7.7 * distScale;
        targetCamZ = 0.08;
        lookZ = 0;
      }

      const dampFactor = props.reducedMotion ? 1 : 1 - Math.exp(-7.5 * dt);
      currentCamPos.x += (targetCamX - currentCamPos.x) * dampFactor;
      currentCamPos.y += (targetCamY - currentCamPos.y) * dampFactor;
      currentCamPos.z += (targetCamZ - currentCamPos.z) * dampFactor;
      currentLookAt.x += (lookX - currentLookAt.x) * dampFactor;
      currentLookAt.y += (lookY - currentLookAt.y) * dampFactor;
      currentLookAt.z += (lookZ - currentLookAt.z) * dampFactor;

      camera.position.copy(currentCamPos);
      if (cameraTrauma > 0.002 && !props.reducedMotion) {
        const shake = cameraTrauma * cameraTrauma * 0.16;
        camera.position.x += (Math.random() - 0.5) * shake;
        camera.position.y += (Math.random() - 0.5) * shake;
        cameraTrauma = Math.max(0, cameraTrauma - dt * 2.2);
      } else {
        cameraTrauma = 0;
      }
      camera.lookAt(currentLookAt);

      const camStillMoving =
        Math.abs(targetCamX - currentCamPos.x) +
          Math.abs(targetCamY - currentCamPos.y) +
          Math.abs(targetCamZ - currentCamPos.z) >
        0.004;

      const gs = props.gameState;
      const hasVanishingWarning =
        Boolean(gs && gs.config.vanishingMarks && gs.status === 'playing') &&
        (gs?.board.filter((x) => x?.owner === gs.currentPlayer).length ?? 0) >=
          (gs?.config.maxPiecesPerPlayer ?? 3);

      const hasInteractivePulse =
        props.selectedCell !== null ||
        hasVanishingWarning ||
        (shiftArrow.visible && !props.reducedMotion) ||
        gs?.status === 'won';

      let animActive =
        camStillMoving ||
        (isShowcase && !props.reducedMotion) ||
        boardJoltTimer > 0 ||
        cameraTrauma > 0 ||
        (hasInteractivePulse && !props.reducedMotion);

      // Choreographed live sliding pieces on the rotating homescreen board
      if (isShowcase && showcaseActors.length > 0) {
        if (props.reducedMotion) {
          showcaseTargetRing.visible = false;
          for (let i = 0; i < showcaseActors.length; i++) {
            const actor = showcaseActors[i];
            const wPos = cellToWorld(actor.cell);
            actor.group.position.set(wPos.x, 0, wPos.z);
            actor.group.rotation.set(0, i * 0.45, 0);
            actor.group.scale.set(1, 1, 1);
            actor.shadow.position.set(wPos.x, 0.012, wPos.z);
            actor.shadow.scale.setScalar(1);
          }
        } else {
          const stepDur = 1.9;
          const slideDur = 0.58;
          showcaseStepTime += dt;
          if (showcaseStepTime >= stepDur) {
            showcaseStepTime -= stepDur;
            const finishedStep = SHOWCASE_CHOREOGRAPHY[showcaseStepIndex];
            const finishedActor = showcaseActors[finishedStep.actorIndex];
            if (finishedActor) {
              finishedActor.cell = finishedStep.to;
            }
            showcaseStepIndex =
              (showcaseStepIndex + 1) % SHOWCASE_CHOREOGRAPHY.length;
            showcaseBurstFired = false;
          }

          const step = SHOWCASE_CHOREOGRAPHY[showcaseStepIndex];
          const fromPos = cellToWorld(step.from);
          const toPos = cellToWorld(step.to);
          const isSliding = showcaseStepTime < slideDur;

          if (isSliding) {
            showcaseTargetRing.visible = true;
            showcaseTargetRing.position.set(toPos.x, 0.022, toPos.z);
            showcaseRingMat.color.setHex(
              showcaseActors[step.actorIndex]?.owner === 'P2'
                ? 0x60a5fa
                : 0xfde68a,
            );
            showcaseRingMat.opacity =
              0.75 * Math.sin((showcaseStepTime / slideDur) * Math.PI);
          } else {
            showcaseTargetRing.visible = false;
            if (!showcaseBurstFired) {
              showcaseBurstFired = true;
              const landingActor = showcaseActors[step.actorIndex];
              if (landingActor) {
                boardGroup.updateMatrixWorld();
                _vecA.set(toPos.x, 0.06, toPos.z);
                boardGroup.localToWorld(_vecA);
                emitBurst(
                  _vecA.x,
                  _vecA.y,
                  _vecA.z,
                  8,
                  1.25,
                  landingActor.owner === 'P2' ? 0x60a5fa : 0xfde68a,
                  1.3,
                  0.7,
                  -3.8,
                );
              }
            }
          }

          for (let i = 0; i < showcaseActors.length; i++) {
            const actor = showcaseActors[i];
            if (i === step.actorIndex) {
              if (isSliding) {
                const rawT = showcaseStepTime / slideDur;
                const ease = 1 - Math.pow(1 - rawT, 3);
                const nx = fromPos.x + (toPos.x - fromPos.x) * ease;
                const nz = fromPos.z + (toPos.z - fromPos.z) * ease;
                const arc = Math.sin(rawT * Math.PI) * 0.34;
                actor.group.position.set(nx, arc, nz);
                actor.group.rotation.set(
                  actor.id === 'marble' ? rawT * Math.PI * 1.8 : Math.sin(rawT * Math.PI) * 0.22,
                  i * 0.45 + rawT * Math.PI * 0.65,
                  0,
                );
                actor.group.scale.set(1, 1, 1);
                actor.shadow.position.set(nx, 0.012, nz);
                actor.shadow.scale.setScalar(Math.max(0.65, 1 - arc * 0.7));
              } else {
                const settleT = Math.min(1, (showcaseStepTime - slideDur) / 0.28);
                const damp =
                  settleT < 1
                    ? Math.exp(-7 * settleT) * Math.sin(settleT * Math.PI * 2.5)
                    : 0;
                actor.group.position.set(toPos.x, 0, toPos.z);
                actor.group.rotation.set(
                  0,
                  i * 0.45 + Math.sin(elapsed * 0.9 + i) * 0.14,
                  0,
                );
                actor.group.scale.set(1 + damp * 0.16, 1 - damp * 0.22, 1 + damp * 0.16);
                actor.shadow.position.set(toPos.x, 0.012, toPos.z);
                actor.shadow.scale.setScalar(1);
              }
            } else {
              const wPos = cellToWorld(actor.cell);
              const bob = Math.sin(elapsed * 1.8 + i * 1.4) * 0.014;
              actor.group.position.set(wPos.x, Math.max(0, bob), wPos.z);
              actor.group.rotation.set(
                0,
                i * 0.45 + Math.sin(elapsed * 0.9 + i) * 0.14,
                0,
              );
              actor.group.scale.set(1, 1, 1);
              actor.shadow.position.set(wPos.x, 0.012, wPos.z);
              actor.shadow.scale.setScalar(1);
            }
          }
        }
      } else {
        showcaseTargetRing.visible = false;
      }

      // Emit subtle warm classroom dust motes only during live showcase
      if (isShowcase && !props.reducedMotion) {
        ambientMoteTimer += dt;
        if (ambientMoteTimer >= 0.48) {
          ambientMoteTimer = 0;
          spawnParticle(
            (Math.random() - 0.5) * 7.5,
            0.12 + Math.random() * 1.4,
            (Math.random() - 0.5) * 4.5 - 0.8,
            0.09 + Math.random() * 0.12,
            0.06 + Math.random() * 0.09,
            (Math.random() - 0.5) * 0.05,
            2.8 + Math.random() * 1.8,
            0.22 + Math.random() * 0.22,
            0.008,
            Math.random() > 0.35 ? 0xfde68a : 0xffb870,
          );
        }
      }

      // Animate active board pieces
      for (const p of activePieces.values()) {
        const isWinningPiece =
          gs?.status === 'won' && gs.winningLine?.includes(p.cell);
        const isSelectedPiece =
          props.selectedCell === p.cell && gs?.status === 'playing';

        if (p.progress < 1) {
          animActive = true;
          p.progress = Math.min(1, p.progress + dt / p.duration);
          const t = p.progress;
          const ease =
            p.kind === 'place' && p.startY > 0.3
              ? t * t // gravity drop acceleration
              : 1 - Math.pow(1 - t, 3);
          const nx = p.startX + (p.targetX - p.startX) * ease;
          const nz = p.startZ + (p.targetZ - p.startZ) * ease;
          let arc = 0;
          if (!props.reducedMotion && p.kind === 'slide') {
            const arcPeak =
              p.objectId === 'paper_ball'
                ? 0.48
                : p.objectId === 'coin'
                  ? 0.38
                  : p.objectId === 'eraser'
                    ? 0.08
                    : 0.22;
            arc = Math.sin(t * Math.PI) * arcPeak;
            p.trailAccum += dt;
            if (p.trailAccum > 0.065) {
              p.trailAccum = 0;
              spawnParticle(
                nx,
                0.06 + arc * 0.4,
                nz,
                (Math.random() - 0.5) * 0.25,
                0.22,
                (Math.random() - 0.5) * 0.25,
                0.28,
                0.45,
                -0.8,
                p.owner === 'P1' ? 0xfde68a : 0xbfdbfe,
              );
            }
          }
          const ny = p.startY + (p.targetY - p.startY) * ease + arc;
          p.group.position.set(nx, ny, nz);
          p.shadow.position.set(nx, 0.012, nz);

          // Object-specific mid-air motion
          if (!props.reducedMotion && p.kind === 'slide') {
            const dx = p.targetX - p.startX;
            const dz = p.targetZ - p.startZ;
            if (p.objectId === 'coin') {
              p.group.rotation.y = t * Math.PI * 2.5;
              p.group.rotation.x = Math.sin(t * Math.PI) * 0.7;
            } else if (p.objectId === 'marble') {
              p.group.rotation.x = (dz / CELL_SPACING) * t * Math.PI * 1.6;
              p.group.rotation.z = -(dx / CELL_SPACING) * t * Math.PI * 1.6;
            } else if (p.objectId === 'bottle_cap') {
              p.group.rotation.y = t * Math.PI * 3;
            } else if (p.objectId === 'paper_ball') {
              p.group.rotation.x = t * Math.PI * 2;
              p.group.rotation.z = t * Math.PI * 1.4;
            } else if (p.objectId === 'eraser') {
              p.group.rotation.x = Math.sin(t * Math.PI) * (dz > 0 ? 0.22 : -0.22);
              p.group.rotation.z = Math.sin(t * Math.PI) * (dx > 0 ? -0.22 : 0.22);
            }
          }

          if (t >= 1) {
            p.group.rotation.set(0, 0, 0);
            if (!props.reducedMotion && p.targetY < 0.05) {
              p.squashTime = 0;
              emitBurst(
                p.targetX,
                0.04,
                p.targetZ,
                p.kind === 'place' ? 10 : 6,
                1.35,
                p.owner === 'P1' ? 0xfbbf24 : 0x60a5fa,
                1.3,
                0.7,
              );
            }
          }
        } else {
          // Settled state: apply squash-and-stretch settle, selection hover bob, or victory hop
          let yOffset = 0;
          let rotY = 0;
          let scaleXZ = 1;
          let scaleY = 1;

          if (p.squashTime >= 0 && !props.reducedMotion) {
            animActive = true;
            p.squashTime += dt;
            if (p.squashTime < 0.28) {
              const sProgress = p.squashTime / 0.28;
              const damp = Math.exp(-7 * sProgress) * Math.sin(sProgress * Math.PI * 2.5);
              scaleY = 1 - damp * 0.24;
              scaleXZ = 1 + damp * 0.16;
            } else {
              p.squashTime = -1;
            }
          }

          if (isSelectedPiece && !props.reducedMotion) {
            yOffset = Math.sin(elapsed * 4.4) * 0.036;
            rotY = Math.sin(elapsed * 2.2) * 0.14;
          } else if (isWinningPiece && !props.reducedMotion) {
            const hop = Math.abs(Math.sin(elapsed * 4.6 + p.cell * 0.65));
            yOffset = hop * 0.22;
            rotY = elapsed * 2.2 + p.cell;
            scaleY = 1 + hop * 0.08;
            scaleXZ = 1 - hop * 0.04;
          }

          p.group.position.set(p.targetX, p.targetY + yOffset, p.targetZ);
          p.group.rotation.set(0, rotY, 0);
          p.group.scale.set(scaleXZ, scaleY, scaleXZ);
          p.shadow.position.set(p.targetX, 0.012, p.targetZ);
          const shadowScale = Math.max(0.65, 1 - (p.targetY + yOffset) * 0.45);
          p.shadow.scale.setScalar(shadowScale);
        }
      }

      // Animate vanishing pieces
      for (let i = vanishingPieces.length - 1; i >= 0; i--) {
        animActive = true;
        const vp = vanishingPieces[i];
        vp.progress += dt / 0.28;
        const s = Math.max(0.01, 1 - vp.progress);
        vp.group.scale.setScalar(s);
        vp.group.position.y += dt * 1.4;
        vp.group.rotation.y += dt * 9;
        if (vp.progress >= 1) {
          scene.remove(vp.group);
          scene.remove(vp.shadow);
          disposeObject3D(vp.group);
          disposeObject3D(vp.shadow);
          vanishingPieces.splice(i, 1);
        }
      }

      // Update pooled particles in-place (zero allocations, skip GPU uploads when idle)
      let anyParticleActive = false;
      for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
        if (particlePool[i].active) {
          anyParticleActive = true;
          break;
        }
      }

      if (anyParticleActive || particleBufferDirty) {
        for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
          const pt = particlePool[i];
          if (!pt.active) {
            _dummyObj.position.set(0, -100, 0);
            _dummyObj.scale.setScalar(0.0001);
            _dummyObj.updateMatrix();
            particleMesh.setMatrixAt(i, _dummyObj.matrix);
            continue;
          }
          animActive = true;
          pt.life += dt;
          if (pt.life >= pt.maxLife) {
            pt.active = false;
            _dummyObj.position.set(0, -100, 0);
            _dummyObj.scale.setScalar(0.0001);
            _dummyObj.updateMatrix();
            particleMesh.setMatrixAt(i, _dummyObj.matrix);
            continue;
          }

          pt.vy += pt.gravity * dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.z += pt.vz * dt;
          if (pt.y < 0.03 && pt.vy < 0) {
            pt.y = 0.03;
            pt.vy *= -0.35;
            pt.vx *= 0.72;
            pt.vz *= 0.72;
          }

          const lifeFrac = pt.life / pt.maxLife;
          const fadeScale =
            lifeFrac < 0.2 ? lifeFrac / 0.2 : 1 - (lifeFrac - 0.2) / 0.8;
          _dummyObj.position.set(pt.x, pt.y, pt.z);
          _dummyObj.rotation.set(pt.life * 4, pt.life * 3, 0);
          _dummyObj.scale.setScalar(Math.max(0.001, pt.scale * fadeScale));
          _dummyObj.updateMatrix();
          particleMesh.setMatrixAt(i, _dummyObj.matrix);
          _dummyColor.setHex(pt.colorHex);
          particleMesh.setColorAt(i, _dummyColor);
        }
        particleMesh.instanceMatrix.needsUpdate = true;
        if (particleMesh.instanceColor) {
          particleMesh.instanceColor.needsUpdate = true;
        }
        particleBufferDirty = anyParticleActive;
      }
      if (anyParticleActive) animActive = true;

      // Animate win strike-through bar
      if (winBar.visible && winBarProgress < 1) {
        animActive = true;
        winBarProgress = Math.min(1, winBarProgress + dt / 0.32);
        const ease = 1 - Math.pow(1 - winBarProgress, 3);
        winBar.scale.set(Math.max(0.01, winBarTargetLength * ease), 1, 1);
      } else if (winBar.visible) {
        winBar.scale.set(winBarTargetLength, 1, 1);
      }

      // Pulse shift arrow telegraph
      if (shiftArrow.visible && !props.reducedMotion) {
        const pulse = 1 + Math.sin(elapsed * 5.2) * 0.14;
        shiftArrow.scale.setScalar(pulse);
      } else {
        shiftArrow.scale.setScalar(1);
      }

      // Update cell highlights & keyboard cursor & vanishing warning
      const oldestCell =
        gs && gs.config.vanishingMarks && gs.status === 'playing'
          ? getOldestPlayerPiece(gs.board, gs.currentPlayer)?.cell ?? null
          : null;
      const oldestActiveCount =
        gs && gs.config.vanishingMarks
          ? gs.board.filter((x) => x?.owner === gs.currentPlayer).length
          : 0;

      const ringPulse = props.reducedMotion
        ? 1
        : 1 + Math.sin(elapsed * 4.2) * 0.045;

      for (let i = 0; i < 9; i++) {
        const c = i as CellIndex;
        const isSelected = props.selectedCell === c;
        const isValidTarget = props.validTargetCells.includes(c);
        const isSelectablePiece = props.selectablePieceCells.includes(c);
        const isBlockedPlacement =
          !isBackdropOnly &&
          !isShowcase &&
          (props.blockedPlacementCells?.includes(c) ?? false);
        const isHovered = hoveredCell === c && (isValidTarget || isSelectablePiece);
        const isKb = props.keyboardCursor === c;

        const ringMesh = cellHighlightRings[i];
        const ringMat = ringMesh.material as THREE.MeshBasicMaterial;
        const padMat = cellFillPads[i].material as THREE.MeshBasicMaterial;
        const kbMat = keyboardFrameMeshes[i].material as THREE.MeshBasicMaterial;
        const warnMat = oldestWarningRings[i].material as THREE.MeshBasicMaterial;

        if (isBackdropOnly || isShowcase) {
          ringMat.opacity = 0;
          padMat.opacity = 0;
          kbMat.opacity = 0;
          warnMat.opacity = 0;
          continue;
        }

        if (isSelected) {
          ringMat.color.setHex(0xfbbf24);
          ringMat.opacity = 0.94;
          ringMesh.scale.setScalar(1.06);
          padMat.color.setHex(0xfbbf24);
          padMat.opacity = 0.18;
        } else if (isValidTarget) {
          ringMat.color.setHex(
            gs?.currentPlayer === 'P2' ? 0x60a5fa : 0xf59e0b,
          );
          ringMat.opacity = isHovered ? 0.9 : 0.38;
          ringMesh.scale.setScalar(isHovered ? 1.09 : ringPulse);
          padMat.color.setHex(
            gs?.currentPlayer === 'P2' ? 0x3b82f6 : 0xf59e0b,
          );
          padMat.opacity = isHovered ? 0.2 : 0.05;
        } else if (isSelectablePiece) {
          ringMat.color.setHex(0xf4f4f5);
          ringMat.opacity = isHovered ? 0.78 : 0.28;
          ringMesh.scale.setScalar(isHovered ? 1.07 : 1);
          padMat.opacity = isHovered ? 0.12 : 0;
        } else if (isBlockedPlacement) {
          ringMat.color.setHex(0xf87171);
          ringMat.opacity = 0.42;
          ringMesh.scale.setScalar(0.92);
          padMat.color.setHex(0xef4444);
          padMat.opacity = 0.08;
        } else {
          ringMat.opacity = 0;
          ringMesh.scale.setScalar(1);
          padMat.opacity = 0;
        }

        kbMat.opacity = isKb ? 0.92 : 0;

        if (
          oldestCell === c &&
          oldestActiveCount >= (gs?.config.maxPiecesPerPlayer ?? 3)
        ) {
          warnMat.opacity = props.reducedMotion
            ? 0.72
            : 0.45 + 0.35 * Math.sin(elapsed * 5.5);
        } else {
          warnMat.opacity = 0;
        }
      }

      renderer.render(scene, camera);

      if (animActive || needsFrames > 0) {
        if (needsFrames > 0) needsFrames--;
        scheduleNext();
      }
    };

    tick();

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener(
        'webglcontextlost',
        handleContextLost,
      );
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored,
      );

      clearShowcasePieces();
      for (const p of activePieces.values()) {
        disposeObject3D(p.group);
        disposeObject3D(p.shadow);
      }
      activePieces.clear();
      for (const vp of vanishingPieces) {
        disposeObject3D(vp.group);
        disposeObject3D(vp.shadow);
      }
      vanishingPieces.length = 0;

      hitGeo.dispose();
      hitMat.dispose();
      ringGeo.dispose();
      padGeo.dispose();
      kbGeo.dispose();
      warnGeo.dispose();
      shadowDiscGeo.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      showcaseRingGeo.dispose();
      showcaseRingMat.dispose();
      disposeObject3D(boardGroup);
      disposeObject3D(classroomGroup);
      disposeObject3D(propsGroup);
      disposeObject3D(shiftArrow);
      disposeObject3D(winBar);
      hitPlanes.forEach((m) => disposeMaterial(m.material as THREE.Material));
      cellHighlightRings.forEach((m) =>
        disposeMaterial(m.material as THREE.Material),
      );
      cellFillPads.forEach((m) => disposeMaterial(m.material as THREE.Material));
      keyboardFrameMeshes.forEach((m) =>
        disposeMaterial(m.material as THREE.Material),
      );
      oldestWarningRings.forEach((m) =>
        disposeMaterial(m.material as THREE.Material),
      );

      scene.environment?.dispose();
      renderer.dispose();
    };
  }, [webglSupported]);

  useEffect(() => {
    syncThemeRef.current?.(theme);
  }, [theme]);

  useEffect(() => {
    syncBoardRef.current?.();
  }, [
    mode,
    gameState,
    playerObjects,
    selectedCell,
    validTargetCells,
    selectablePieceCells,
    blockedPlacementCells,
    keyboardCursor,
    cameraView,
    reducedMotion,
  ]);

  if (!webglSupported) {
    return (
      <div
        className="relative w-full h-full flex flex-col items-center justify-center p-6 overflow-hidden"
        style={{
          background:
            'linear-gradient(180deg, #1b130d 0%, #2a1a10 58%, #150e0a 100%)',
        }}
        data-testid="webgl-fallback"
      >
        <img
          src={HOME_BACKDROP_URL}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(14, 11, 9, 0.72) 0%, rgba(14, 11, 9, 0.45) 50%, rgba(14, 11, 9, 0.78) 100%)',
          }}
        />
        <p className="relative z-10 text-xs font-semibold uppercase tracking-[0.18em] text-[#fbf2e1] menu-item-shadow mb-4">
          2D Classroom Desk Mode
        </p>
        <div className="relative z-10 grid grid-cols-3 gap-2.5 w-72 h-72 p-4 rounded-[2px] bg-[#6e4524] border border-[#fbf2e1]/25 shadow-2xl">
          {Array.from({ length: 9 }).map((_, idx) => {
            const cell = idx as CellIndex;
            const piece = gameState?.board[cell] ?? null;
            const isSelected = selectedCell === cell;
            const isValid = validTargetCells.includes(cell);
            const isBlocked = blockedPlacementCells.includes(cell);
            const isKb = keyboardCursor === cell;
            return (
              <button
                key={cell}
                type="button"
                disabled={!interactive}
                onClick={() => onCellClick(cell)}
                aria-label={`Cell ${cell + 1}${piece ? ` occupied by ${piece.owner}` : isBlocked ? ' blocked placement' : ' empty'}`}
                className={`rounded-[2px] flex items-center justify-center font-bold text-lg transition-colors border-2 ${
                  isSelected
                    ? 'border-[#ff5a0a] bg-[#ff5a0a]/25'
                    : isValid
                      ? 'border-[#fbf2e1] bg-[#fbf2e1]/15'
                      : isBlocked
                        ? 'border-red-400/60 bg-red-500/15'
                        : isKb
                          ? 'border-white bg-white/15'
                          : 'border-[#271306]/70 bg-[#271306]/28'
                }`}
              >
                {piece ? (
                  <span
                    className={
                      piece.owner === 'P1' ? 'text-[#fbf2e1]' : 'text-[#ff5a0a]'
                    }
                  >
                    {piece.owner}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        background:
          'linear-gradient(180deg, #1b130d 0%, #241810 58%, #110d0a 100%)',
      }}
    >
      {/* Warm Nostalgic Classroom Backdrop behind the 3D school bench & desk */}
      <img
        src={HOME_BACKDROP_URL}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-55"
      />

      {/* Warm Obsidian Readability Scrim between Backdrop and 3D Desk + UI */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-500"
        style={{
          background:
            mode === 'showcase'
              ? 'linear-gradient(180deg, rgba(14, 11, 9, 0.48) 0%, rgba(14, 11, 9, 0.14) 48%, rgba(14, 11, 9, 0.62) 100%)'
              : mode === 'backdrop'
                ? 'linear-gradient(180deg, rgba(14, 11, 9, 0.56) 0%, rgba(14, 11, 9, 0.34) 50%, rgba(14, 11, 9, 0.68) 100%)'
                : 'linear-gradient(180deg, rgba(14, 11, 9, 0.34) 0%, rgba(14, 11, 9, 0.08) 48%, rgba(14, 11, 9, 0.34) 100%)',
        }}
      />

      <div
        ref={mountRef}
        data-testid="board-canvas-container"
        className="relative z-10 w-full h-full"
      />
    </div>
  );
}
