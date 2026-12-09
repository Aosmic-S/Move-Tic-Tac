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
import { generateBoardThemeAssets } from './textures';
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

function createSkyHorizonTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#446592');
  grad.addColorStop(0.45, '#6485b0');
  grad.addColorStop(0.74, '#88a4c4');
  grad.addColorStop(1.0, '#88a4c4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft wispy atmospheric cloud bands
  ctx.fillStyle = 'rgba(225, 236, 250, 0.14)';
  for (let i = 0; i < 18; i++) {
    const cx = ((i * 97) % 512);
    const cy = 175 + ((i * 37) % 180);
    const rx = 80 + (i % 4) * 35;
    const ry = 14 + (i % 3) * 8;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHeroMonument(): THREE.Group {
  // Dramatic red-enamel & steel drafting compass/finial landmark inspired by classic open-sky RPG title horizons
  const group = new THREE.Group();

  const redEnamel = new THREE.MeshStandardMaterial({
    color: 0xb92b27,
    roughness: 0.28,
    metalness: 0.22,
  });
  const brushedSteel = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    roughness: 0.25,
    metalness: 0.65,
  });
  const darkCore = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.55,
    metalness: 0.2,
  });
  const glassRingMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.72,
  });

  // Main upright spine planted into the desk
  const mainBeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 1.85, 0.08),
    redEnamel,
  );
  mainBeam.position.set(0, 0.92, 0);
  group.add(mainBeam);

  // Parallel twin caliper strut
  const twinStrut = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.45, 0.06),
    redEnamel,
  );
  twinStrut.position.set(0.13, 0.72, 0.02);
  twinStrut.rotation.z = 0.07;
  group.add(twinStrut);

  // Iconic circular ring guard midway up
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.065, 16, 36),
    redEnamel,
  );
  outerRing.position.set(0.04, 1.12, 0);
  group.add(outerRing);

  const innerRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.21, 0.022, 12, 32),
    brushedSteel,
  );
  innerRim.position.set(0.04, 1.12, 0);
  group.add(innerRim);

  const innerCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.19, 0.03, 28),
    glassRingMat,
  );
  innerCore.rotation.x = Math.PI / 2;
  innerCore.position.set(0.04, 1.12, 0);
  group.add(innerCore);

  // Upper drafting arm & pivot hinge finial
  const upperArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.92, 0.075),
    redEnamel,
  );
  upperArm.position.set(-0.08, 1.82, 0);
  upperArm.rotation.z = 0.24;
  group.add(upperArm);

  const pivotHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.13, 20),
    brushedSteel,
  );
  pivotHead.rotation.x = Math.PI / 2;
  pivotHead.position.set(-0.19, 2.24, 0);
  group.add(pivotHead);

  const screwCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.16, 16),
    darkCore,
  );
  screwCap.rotation.x = Math.PI / 2;
  screwCap.position.set(-0.19, 2.24, 0);
  group.add(screwCap);

  // Brass collar near planted base
  const baseCollar = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.14, 0.12),
    brushedSteel,
  );
  baseCollar.position.set(0.03, 0.14, 0);
  group.add(baseCollar);

  group.rotation.z = -0.14;
  group.rotation.y = -0.18;
  return group;
}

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
  '/src/assets/images/home_horizon_backdrop_1796835293314.jpg';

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
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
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
    scene.fog = null;
    renderer.setClearColor(0x000000, 0);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 70);
    const currentCamPos = new THREE.Vector3(
      initIsShowcase ? -1.15 : 0,
      initIsShowcase ? 1.52 : 6.8,
      initIsShowcase ? 6.2 : 4.6,
    );
    const currentLookAt = new THREE.Vector3(
      initIsShowcase ? 0.08 : 0,
      initIsShowcase ? 0.78 : 0,
      initIsShowcase ? -0.4 : 0.15,
    );
    camera.position.copy(currentCamPos);
    camera.lookAt(currentLookAt);

    // 3-point warm/cool tabletop lighting
    const keyLight = new THREE.DirectionalLight(0xfff0d6, 2.35);
    keyLight.position.set(3.8, 6.8, 3.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x261d17, 0.9);
    scene.add(hemi);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.78);
    rimLight.position.set(-4.2, 3.0, -3.5);
    scene.add(rimLight);

    // Studio tabletop apron extending beneath so board feels grounded during matches
    const underDeskGeo = new THREE.PlaneGeometry(36, 36);
    underDeskGeo.rotateX(-Math.PI / 2);
    const underDeskMat = new THREE.MeshStandardMaterial({
      color: 0x0b0b0d,
      roughness: 0.92,
      metalness: 0.04,
    });
    const underDesk = new THREE.Mesh(underDeskGeo, underDeskMat);
    underDesk.position.y = -0.265;
    underDesk.receiveShadow = true;
    underDesk.visible = false;
    scene.add(underDesk);

    // Desk slab + wooden bezel frame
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

    const topGeo = new THREE.BoxGeometry(4.56, 0.2, 4.56);
    const topMat = new THREE.MeshStandardMaterial({
      map: currentThemeAssets.map,
      bumpMap: currentThemeAssets.bumpMap,
      bumpScale: currentThemeAssets.bumpScale,
      roughness: currentThemeAssets.roughness,
      metalness: currentThemeAssets.metalness,
      color: 0xffffff,
    });
    const tableSlab = new THREE.Mesh(topGeo, topMat);
    tableSlab.position.y = -0.1;
    tableSlab.receiveShadow = true;
    boardGroup.add(tableSlab);

    const rimGeo = new THREE.BoxGeometry(4.92, 0.24, 4.92);
    const rimMat = new THREE.MeshStandardMaterial({
      color: currentThemeAssets.rimColor,
      roughness: 0.7,
      metalness: 0.08,
    });
    const tableRim = new THREE.Mesh(rimGeo, rimMat);
    tableRim.position.y = -0.14;
    tableRim.receiveShadow = true;
    boardGroup.add(tableRim);

    // Decorative wooden pencil resting outside playfield for scale & craft
    const pencilGroup = new THREE.Group();
    const pencilBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6),
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 }),
    );
    pencilBody.rotation.z = Math.PI / 2;
    const pencilTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.24, 6),
      new THREE.MeshStandardMaterial({ color: 0xe7c697, roughness: 0.8 }),
    );
    pencilTip.rotation.z = -Math.PI / 2;
    pencilTip.position.x = 1.22;
    const pencilEraser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.062, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: 0xe05a67, roughness: 0.88 }),
    );
    pencilEraser.rotation.z = Math.PI / 2;
    pencilEraser.position.x = -1.16;
    pencilGroup.add(pencilBody, pencilTip, pencilEraser);
    pencilGroup.position.set(2.85, 0.06, -0.08);
    pencilGroup.rotation.y = Math.PI / 2 - 0.1;
    pencilGroup.traverse((m) => {
      if (m instanceof THREE.Mesh) {
        m.castShadow = !isSoftwareGl;
        m.receiveShadow = true;
      }
    });
    scene.add(pencilGroup);

    // Hero Showcase Monument (only shown in Home horizon mode)
    const heroMonument = createHeroMonument();
    heroMonument.position.set(0.45, -0.02, -0.22);
    heroMonument.traverse((m) => {
      if (m instanceof THREE.Mesh) {
        m.castShadow = !isSoftwareGl;
        m.receiveShadow = true;
      }
    });
    heroMonument.visible = initIsShowcase;
    scene.add(heroMonument);

    // Zero-GC Pooled Particle Ring Buffer (InstancedMesh)
    const particleGeo = new THREE.OctahedronGeometry(0.06, 0);
    const particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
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

    // Seed initial ambient sky motes when starting in showcase
    if (initIsShowcase && !latestPropsRef.current.reducedMotion) {
      for (let i = 0; i < 24; i++) {
        spawnParticle(
          (Math.random() - 0.5) * 8,
          0.3 + Math.random() * 2.8,
          (Math.random() - 0.5) * 5 - 1,
          0.12 + Math.random() * 0.2,
          0.08 + Math.random() * 0.14,
          (Math.random() - 0.5) * 0.08,
          2.2 + Math.random() * 2.5,
          0.45 + Math.random() * 0.55,
          0.02,
          i % 3 === 0 ? 0xfef3c7 : 0xe0f2fe,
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

    const ringGeo = new THREE.RingGeometry(0.45, 0.495, 36);
    ringGeo.rotateX(-Math.PI / 2);

    const padGeo = new THREE.CircleGeometry(0.47, 36);
    padGeo.rotateX(-Math.PI / 2);

    const kbGeo = new THREE.RingGeometry(0.56, 0.63, 4);
    kbGeo.rotateX(-Math.PI / 2);
    kbGeo.rotateY(Math.PI / 4);

    const warnGeo = new THREE.RingGeometry(0.46, 0.54, 24);
    warnGeo.rotateX(-Math.PI / 2);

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
    const showcaseGroups: THREE.Group[] = [];
    let hoveredCell: CellIndex | null = null;
    let winBarProgress = 0;
    let winBarTargetLength = 0;
    let lastTurnCountSeen = -1;
    let boardJoltTimer = 0;
    let boardJoltX = 0;
    let boardJoltZ = 0;
    let cameraTrauma = 0;
    let ambientMoteTimer = 0;

    function clearShowcasePieces() {
      for (const g of showcaseGroups) {
        scene.remove(g);
        disposeObject3D(g);
      }
      showcaseGroups.length = 0;
    }

    function buildShowcasePieces() {
      clearShowcasePieces();
      const samples: Array<{
        id: DeskObjectId;
        owner: PlayerId;
        cell: CellIndex;
      }> = [
        { id: 'eraser', owner: 'P1', cell: 0 },
        { id: 'marble', owner: 'P2', cell: 2 },
        { id: 'sharpener', owner: 'P1', cell: 6 },
        { id: 'pen_cap', owner: 'P2', cell: 8 },
      ];
      for (const s of samples) {
        const g = createDeskObjectGroup(s.id, s.owner, isSoftwareGl);
        const { x, z } = cellToWorld(s.cell);
        g.position.set(x, 0, z);
        g.rotation.y = s.cell * 0.45;
        scene.add(g);
        showcaseGroups.push(g);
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
          if (showcaseGroups.length === 0) {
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
      const prevAssets = currentThemeAssets;
      currentThemeAssets = nextAssets;

      topMat.map = nextAssets.map;
      topMat.bumpMap = nextAssets.bumpMap;
      topMat.bumpScale = nextAssets.bumpScale;
      topMat.roughness = nextAssets.roughness;
      topMat.metalness = nextAssets.metalness;
      topMat.needsUpdate = true;

      rimMat.color.setHex(nextAssets.rimColor);
      winBarMat.color.setHex(nextAssets.winBarColor);
      winBarMat.emissive.setHex(nextAssets.winBarColor);

      prevAssets.map.dispose();
      prevAssets.bumpMap.dispose();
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

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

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

    wakeRenderRef.current = () => {
      needsFrames = Math.max(needsFrames, 6);
      if (frameId === 0 && !disposed) {
        lastTime = performance.now();
        scheduleNext();
      }
    };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (disposed) return;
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
      if (disposed) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const tick = () => {
      frameId = 0;
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      const props = latestPropsRef.current;
      const isShowcase = props.mode === 'showcase';
      const isBackdropOnly = props.mode === 'backdrop';
      const distScale =
        aspect < 1 ? Math.min(1.92, Math.max(1.2, 0.88 / aspect)) : 1.0;

      // Always keep transparent WebGL over the shared horizon backdrop
      scene.background = null;
      scene.fog = null;
      renderer.setClearColor(0x000000, 0);
      underDesk.visible = false;
      boardGroup.visible = !isBackdropOnly;
      pencilGroup.visible = !isBackdropOnly;

      // Animate Hero Monument in showcase mode
      if (isShowcase) {
        heroMonument.visible = true;
        if (!props.reducedMotion) {
          heroMonument.position.y = -0.02 + Math.sin(elapsed * 1.4) * 0.025;
          heroMonument.rotation.y = -0.18 + Math.sin(elapsed * 0.55) * 0.06;
        }
      } else {
        heroMonument.visible = false;
      }

      // Target camera pose
      let targetCamX = 0;
      let targetCamY = 6.5 * distScale;
      let targetCamZ = 4.6 * distScale;
      let lookX = 0;
      let lookY = 0;
      let lookZ = 0.12;

      if (isShowcase) {
        const mobileXBias = aspect < 1 ? -0.35 : 0;
        if (!props.reducedMotion) {
          targetCamX = -1.15 + mobileXBias + Math.sin(elapsed * 0.32) * 0.25;
          targetCamY = (1.52 + Math.sin(elapsed * 0.45) * 0.08) * distScale;
          targetCamZ = 6.15 * distScale;
          lookX = 0.08 + mobileXBias * 0.7;
          lookY = 0.78;
          lookZ = -0.4;
        } else {
          targetCamX = -1.1 + mobileXBias;
          targetCamY = 1.55 * distScale;
          targetCamZ = 6.1 * distScale;
          lookX = 0.08 + mobileXBias * 0.7;
          lookY = 0.78;
          lookZ = -0.4;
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

      // Shifting board jolt
      if (boardJoltTimer > 0 && !props.reducedMotion) {
        boardJoltTimer = Math.max(0, boardJoltTimer - dt);
        const s = Math.sin((boardJoltTimer / 0.28) * Math.PI);
        boardGroup.position.set(boardJoltX * s, 0, boardJoltZ * s);
      } else {
        boardGroup.position.set(0, 0, 0);
      }

      const camStillMoving =
        Math.abs(targetCamX - currentCamPos.x) +
          Math.abs(targetCamY - currentCamPos.y) +
          Math.abs(targetCamZ - currentCamPos.z) >
        0.004;

      const gs = props.gameState;
      const hasInteractivePulse =
        props.validTargetCells.length > 0 ||
        props.selectedCell !== null ||
        (shiftArrow.visible && !props.reducedMotion) ||
        gs?.status === 'won';

      let animActive =
        camStillMoving ||
        isShowcase ||
        isBackdropOnly ||
        boardJoltTimer > 0 ||
        cameraTrauma > 0 ||
        (hasInteractivePulse && !props.reducedMotion);

      // Gentle sway on showcase pieces
      if (isShowcase && !props.reducedMotion) {
        for (let i = 0; i < showcaseGroups.length; i++) {
          showcaseGroups[i].rotation.y = i * 0.45 + Math.sin(elapsed * 0.9 + i) * 0.12;
        }
      }

      // Emit ambient horizon motes across horizon backdrop states
      if ((isShowcase || isBackdropOnly) && !props.reducedMotion) {
        ambientMoteTimer += dt;
        if (ambientMoteTimer >= 0.18) {
          ambientMoteTimer = 0;
          spawnParticle(
            (Math.random() - 0.5) * 7.5,
            0.05 + Math.random() * 1.4,
            (Math.random() - 0.5) * 4.5 - 0.8,
            0.16 + Math.random() * 0.18,
            0.12 + Math.random() * 0.16,
            (Math.random() - 0.5) * 0.08,
            2.8 + Math.random() * 1.8,
            0.42 + Math.random() * 0.48,
            0.015,
            Math.random() > 0.4 ? 0xfef3c7 : 0xe0f2fe,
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

      // Update pooled particles in-place (zero allocations)
      let anyParticleActive = false;
      for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
        const pt = particlePool[i];
        if (!pt.active) {
          _dummyObj.position.set(0, -100, 0);
          _dummyObj.scale.setScalar(0.0001);
          _dummyObj.updateMatrix();
          particleMesh.setMatrixAt(i, _dummyObj.matrix);
          continue;
        }
        anyParticleActive = true;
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
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);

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

      currentThemeAssets.map.dispose();
      currentThemeAssets.bumpMap.dispose();
      contactShadowTex.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      ringGeo.dispose();
      padGeo.dispose();
      kbGeo.dispose();
      warnGeo.dispose();
      shadowDiscGeo.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      disposeObject3D(heroMonument);
      disposeObject3D(boardGroup);
      disposeObject3D(underDesk);
      disposeObject3D(pencilGroup);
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
    // Friendly accessible 2D fallback if WebGL is unavailable (styled over the same horizon backdrop)
    return (
      <div
        className="relative w-full h-full flex flex-col items-center justify-center p-6 overflow-hidden"
        style={{
          background:
            'linear-gradient(180deg, #35578d 0%, #5c81b5 58%, #4c6449 100%)',
        }}
        data-testid="webgl-fallback"
      >
        <img
          src={HOME_BACKDROP_URL}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-100"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(11, 20, 38, 0.42) 0%, rgba(11, 20, 38, 0.18) 50%, rgba(11, 20, 38, 0.45) 100%)',
          }}
        />
        <p className="relative z-10 text-sm text-[#faf6d8] menu-item-shadow mb-4">
          3D graphics unavailable on this device — using tactile 2D desk board.
        </p>
        <div className="relative z-10 grid grid-cols-3 gap-2.5 w-72 h-72 p-3 rounded-xl bg-[#0d192e]/85 border-2 border-[#faf6d8]/30 shadow-2xl">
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
                className={`rounded-lg flex items-center justify-center font-bold text-lg transition-colors border-2 ${
                  isSelected
                    ? 'border-[#faf6d8] bg-[#faf6d8]/25'
                    : isValid
                      ? 'border-amber-300/75 bg-amber-300/15'
                      : isBlocked
                        ? 'border-red-400/50 bg-red-500/10'
                        : isKb
                          ? 'border-white bg-white/15'
                          : 'border-white/20 bg-[#081020]/70'
                }`}
              >
                {piece ? (
                  <span
                    className={
                      piece.owner === 'P1' ? 'text-amber-300' : 'text-sky-300'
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
          'linear-gradient(180deg, #35578d 0%, #5c81b5 58%, #4c6449 100%)',
      }}
    >
      {/* Shared Illustrated Horizon Backdrop across the entire app */}
      <img
        src={HOME_BACKDROP_URL}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-100"
      />

      {/* Atmospheric Readability Scrim between Backdrop and Foreground 3D + UI */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-500"
        style={{
          background:
            mode === 'showcase'
              ? 'linear-gradient(90deg, rgba(11, 20, 38, 0.56) 0%, rgba(11, 20, 38, 0.24) 44%, rgba(11, 20, 38, 0) 76%)'
              : mode === 'backdrop'
                ? 'linear-gradient(180deg, rgba(11, 20, 38, 0.45) 0%, rgba(11, 20, 38, 0.25) 50%, rgba(11, 20, 38, 0.48) 100%)'
                : 'linear-gradient(180deg, rgba(11, 20, 38, 0.42) 0%, rgba(11, 20, 38, 0.08) 48%, rgba(11, 20, 38, 0.36) 100%)',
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
