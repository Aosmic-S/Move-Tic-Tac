import * as THREE from 'three';
import type { BoardThemeId } from '../../shared';

export const DESK_WORLD_WIDTH = 14.0;
export const DESK_WORLD_DEPTH = 7.0;

export interface BoardThemeAssets {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughness: number;
  metalness: number;
  bumpScale: number;
  rimColor: number;
  accentLineColor: number;
  backgroundColor: number;
  fogColor: number;
  winBarColor: number;
}

const THEME_TEXTURE_WIDTH = 1024;
const THEME_TEXTURE_HEIGHT = 512;
const TEX_SCALE = THEME_TEXTURE_WIDTH / 2048;

const themeAssetsCache = new Map<BoardThemeId, BoardThemeAssets>();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface NodeGraphStyle {
  lineColor: string;
  lineWidth: number;
  highlightLineColor?: string;
  highlightLineWidth?: number;
  padFill: string;
  padHatch: string;
  padBorder: string;
  padBorderWidth: number;
  jitter: number;
  alpha?: number;
}

const NODE_GRAPH_EDGES: Array<[number, number, number, number]> = [
  // Outer boundary square
  [0, 0, 2, 0],
  [2, 0, 2, 2],
  [2, 2, 0, 2],
  [0, 2, 0, 0],
  // Center crosshairs (+)
  [0, 1, 2, 1],
  [1, 0, 1, 2],
  // Main diagonals (X)
  [0, 0, 2, 2],
  [2, 0, 0, 2],
];

function drawJitterSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  jitter: number,
  rand: () => number,
): void {
  ctx.beginPath();
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const jx = i > 0 && i < steps ? (rand() - 0.5) * jitter : 0;
    const jy = i > 0 && i < steps ? (rand() - 0.5) * jitter : 0;
    const x = x1 + (x2 - x1) * t + jx;
    const y = y1 + (y2 - y1) * t + jy;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function getPlayGridMetrics(width: number, height: number) {
  const pxPerUnit = width / DESK_WORLD_WIDTH;
  const offsetPx = 1.42 * pxPerUnit;
  const cx = width * 0.5;
  const cy = height * 0.5;
  return {
    pxPerUnit,
    xs: [cx - offsetPx, cx, cx + offsetPx],
    ys: [cy - offsetPx, cy, cy + offsetPx],
    padSize: 0.6 * pxPerUnit,
  };
}

function drawNodeGraphBoard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  style: NodeGraphStyle,
  rand: () => number,
): void {
  const { xs, ys, padSize } = getPlayGridMetrics(width, height);
  const halfPad = padSize * 0.5;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = style.alpha ?? 0.92;

  if (style.highlightLineColor && style.highlightLineWidth) {
    ctx.strokeStyle = style.highlightLineColor;
    ctx.lineWidth = style.highlightLineWidth * TEX_SCALE;
    for (const [c1, r1, c2, r2] of NODE_GRAPH_EDGES) {
      drawJitterSegment(
        ctx,
        xs[c1] + 1.5 * TEX_SCALE,
        ys[r1] + 1.5 * TEX_SCALE,
        xs[c2] + 1.5 * TEX_SCALE,
        ys[r2] + 1.5 * TEX_SCALE,
        style.jitter * 0.8 * TEX_SCALE,
        rand,
      );
    }
  }

  ctx.strokeStyle = style.lineColor;
  ctx.lineWidth = style.lineWidth * TEX_SCALE;
  for (const [c1, r1, c2, r2] of NODE_GRAPH_EDGES) {
    drawJitterSegment(
      ctx,
      xs[c1],
      ys[r1],
      xs[c2],
      ys[r2],
      style.jitter * TEX_SCALE,
      rand,
    );
  }

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const left = xs[col] - halfPad;
      const top = ys[row] - halfPad;

      ctx.fillStyle = style.padFill;
      ctx.fillRect(left, top, padSize, padSize);

      ctx.save();
      ctx.beginPath();
      ctx.rect(left + 1, top + 1, padSize - 2, padSize - 2);
      ctx.clip();
      ctx.strokeStyle = style.padHatch;
      ctx.lineWidth = Math.max(1, style.padBorderWidth * 0.45 * TEX_SCALE);
      const step = 8.5 * TEX_SCALE;
      for (let d = -padSize; d <= padSize * 1.6; d += step) {
        ctx.beginPath();
        ctx.moveTo(left + d, top + padSize);
        ctx.lineTo(left + d + padSize * 0.85, top);
        ctx.stroke();
      }
      ctx.restore();

      ctx.strokeStyle = style.padBorder;
      ctx.lineWidth = Math.max(1.2, style.padBorderWidth * TEX_SCALE);
      const bJitter = style.jitter * 0.45 * TEX_SCALE;
      drawJitterSegment(ctx, left, top, left + padSize, top, bJitter, rand);
      drawJitterSegment(
        ctx,
        left + padSize,
        top,
        left + padSize,
        top + padSize,
        bJitter,
        rand,
      );
      drawJitterSegment(
        ctx,
        left + padSize,
        top + padSize,
        left,
        top + padSize,
        bJitter,
        rand,
      );
      drawJitterSegment(ctx, left, top + padSize, left, top, bJitter, rand);
    }
  }

  ctx.restore();
}

function drawNodeGraphBump(
  bCtx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lineColor: string,
  lineWidth: number,
  padRecess: string,
  padBorderColor: string,
  jitter: number,
  rand: () => number,
): void {
  const { xs, ys, padSize } = getPlayGridMetrics(width, height);
  const halfPad = padSize * 0.5;
  const scaledWidth = Math.max(1.5, lineWidth * TEX_SCALE);

  bCtx.save();
  bCtx.lineCap = 'round';
  bCtx.lineJoin = 'round';
  bCtx.strokeStyle = lineColor;
  bCtx.lineWidth = scaledWidth;

  for (const [c1, r1, c2, r2] of NODE_GRAPH_EDGES) {
    drawJitterSegment(
      bCtx,
      xs[c1],
      ys[r1],
      xs[c2],
      ys[r2],
      jitter * TEX_SCALE,
      rand,
    );
  }

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const left = xs[col] - halfPad;
      const top = ys[row] - halfPad;
      bCtx.fillStyle = padRecess;
      bCtx.fillRect(left, top, padSize, padSize);
      bCtx.strokeStyle = padBorderColor;
      bCtx.lineWidth = Math.max(1.5, scaledWidth * 0.72);
      bCtx.strokeRect(left, top, padSize, padSize);
    }
  }
  bCtx.restore();
}

function paintWoodenClassroomDeskBase(
  ctx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rand: () => number,
  darkMode = false,
): void {
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  if (darkMode) {
    baseGrad.addColorStop(0, '#4a3121');
    baseGrad.addColorStop(0.5, '#3b2619');
    baseGrad.addColorStop(1, '#2b1b11');
  } else {
    baseGrad.addColorStop(0, '#8b5c34');
    baseGrad.addColorStop(0.45, '#784c29');
    baseGrad.addColorStop(1, '#5e3a1e');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // Horizontal classroom bench plank seams
  const planks = 4;
  for (let p = 1; p < planks; p++) {
    const py = (height / planks) * p;
    ctx.fillStyle = 'rgba(20, 10, 4, 0.36)';
    ctx.fillRect(0, py - 1, width, 2);
    bCtx.fillStyle = '#303030';
    bCtx.fillRect(0, py - 1, width, 2);
  }

  // Wood grain fibers running across the wide desk
  for (let i = 0; i < 340; i++) {
    const y = rand() * height;
    const len = (240 + rand() * 820) * TEX_SCALE;
    const x = rand() * (width - len * 0.3);
    const dark = rand() > 0.45;
    ctx.strokeStyle = dark
      ? `rgba(34, 16, 6, ${0.08 + rand() * 0.14})`
      : `rgba(206, 152, 96, ${0.06 + rand() * 0.1})`;
    ctx.lineWidth = (1 + rand() * 2.4) * TEX_SCALE;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(
      x + len * 0.33,
      y + (rand() - 0.5) * 14 * TEX_SCALE,
      x + len * 0.66,
      y + (rand() - 0.5) * 14 * TEX_SCALE,
      x + len,
      y + (rand() - 0.5) * 6 * TEX_SCALE,
    );
    ctx.stroke();

    bCtx.strokeStyle = dark ? '#666666' : '#969696';
    bCtx.lineWidth = 0.8;
    bCtx.stroke();
  }

  // Subtle vignette wear along front & back desk edges
  const edgeGrad = ctx.createLinearGradient(0, 0, 0, height);
  edgeGrad.addColorStop(0, 'rgba(12, 7, 4, 0.36)');
  edgeGrad.addColorStop(0.14, 'rgba(12, 7, 4, 0)');
  edgeGrad.addColorStop(0.86, 'rgba(12, 7, 4, 0)');
  edgeGrad.addColorStop(1, 'rgba(12, 7, 4, 0.42)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, width, height);

  // Carved school desk graffiti & compass scratches outside the central play grid
  const drawCarvedText = (
    text: string,
    tx: number,
    ty: number,
    rot: number,
    fontSize: number,
  ) => {
    const px = Math.round(fontSize * TEX_SCALE);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(rot);
    ctx.font = `700 ${px}px Georgia, serif`;
    ctx.fillStyle = darkMode
      ? 'rgba(18, 10, 5, 0.68)'
      : 'rgba(38, 19, 8, 0.52)';
    ctx.fillText(text, 0, 0);
    ctx.strokeStyle = darkMode
      ? 'rgba(180, 140, 100, 0.16)'
      : 'rgba(228, 188, 140, 0.25)';
    ctx.lineWidth = 0.8;
    ctx.strokeText(text, 1, 1);
    ctx.restore();

    bCtx.save();
    bCtx.translate(tx, ty);
    bCtx.rotate(rot);
    bCtx.font = `700 ${px}px Georgia, serif`;
    bCtx.fillStyle = '#383838';
    bCtx.fillText(text, 0, 0);
    bCtx.restore();
  };

  drawCarvedText('EXAM KAB HAI?', width * 0.43, height * 0.13, -0.04, 30);
  drawCarvedText('CHIN 100*', width * 0.28, height * 0.87, -0.05, 34);
  drawCarvedText('BENCH #4', width * 0.72, height * 0.83, 0.08, 28);
  drawCarvedText('A + M', width * 0.21, height * 0.24, -0.18, 26);

  // Desk scratches & compass marks
  for (let s = 0; s < 36; s++) {
    const sx = rand() * width;
    const sy = rand() * height;
    const ang = rand() * Math.PI * 2;
    const slen = (20 + rand() * 75) * TEX_SCALE;
    ctx.strokeStyle = 'rgba(228, 192, 144, 0.16)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * slen, sy + Math.sin(ang) * slen);
    ctx.stroke();

    bCtx.strokeStyle = '#3d3d3d';
    bCtx.lineWidth = 1.0;
    bCtx.stroke();
  }

  // Ink drops off to the side
  for (let k = 0; k < 2; k++) {
    const ix = k === 0 ? width * 0.24 : width * 0.77;
    const iy = k === 0 ? height * 0.68 : height * 0.22;
    const r = (24 + rand() * 18) * TEX_SCALE;
    const ink = ctx.createRadialGradient(ix, iy, 1, ix, iy, r);
    ink.addColorStop(0, 'rgba(18, 30, 72, 0.5)');
    ink.addColorStop(0.65, 'rgba(24, 40, 88, 0.22)');
    ink.addColorStop(1, 'rgba(24, 40, 88, 0)');
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(ix, iy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function generateBoardThemeAssets(
  theme: BoardThemeId,
  maxAnisotropy: number,
): BoardThemeAssets {
  const cached = themeAssetsCache.get(theme);
  if (cached) {
    if (cached.map.anisotropy < maxAnisotropy) {
      cached.map.anisotropy = maxAnisotropy;
      cached.bumpMap.anisotropy = maxAnisotropy;
      cached.map.needsUpdate = true;
      cached.bumpMap.needsUpdate = true;
    }
    return cached;
  }

  const width = THEME_TEXTURE_WIDTH;
  const height = THEME_TEXTURE_HEIGHT;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, width, height);

  const rand = seededRand(
    theme.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7),
  );

  let roughness = 0.68;
  const metalness = 0.04;
  let bumpScale = 0.028;
  let rimColor = 0x3b2617;
  let accentLineColor = 0xff5a0a;
  const backgroundColor = 0x110d0a;
  const fogColor = 0x110d0a;
  const winBarColor = 0xff5a0a;

  if (theme === 'school_desk') {
    paintWoodenClassroomDeskBase(ctx, bCtx, width, height, rand, false);

    drawNodeGraphBoard(
      ctx,
      width,
      height,
      {
        lineColor: '#271306',
        lineWidth: 7.5,
        highlightLineColor: 'rgba(232, 192, 142, 0.34)',
        highlightLineWidth: 3,
        padFill: 'rgba(38, 19, 8, 0.32)',
        padHatch: 'rgba(24, 11, 4, 0.56)',
        padBorder: '#221005',
        padBorderWidth: 4.8,
        jitter: 1.5,
        alpha: 0.94,
      },
      rand,
    );
    drawNodeGraphBump(
      bCtx,
      width,
      height,
      '#222222',
      8,
      '#585858',
      '#1a1a1a',
      1.3,
      rand,
    );

    roughness = 0.64;
    bumpScale = 0.03;
    rimColor = 0x3c2514;
  } else if (theme === 'notebook_page') {
    paintWoodenClassroomDeskBase(ctx, bCtx, width, height, rand, false);

    const nbW = Math.round(820 * TEX_SCALE);
    const nbH = Math.round(820 * TEX_SCALE);
    const nbLeft = (width - nbW) * 0.5;
    const nbTop = (height - nbH) * 0.5;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 6, 3, 0.45)';
    ctx.fillRect(
      nbLeft + 14 * TEX_SCALE,
      nbTop + 16 * TEX_SCALE,
      nbW,
      nbH,
    );
    ctx.restore();

    ctx.fillStyle = '#f3eee1';
    ctx.fillRect(nbLeft, nbTop, nbW, nbH);
    bCtx.fillStyle = '#a4a4a4';
    bCtx.fillRect(nbLeft, nbTop, nbW, nbH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(nbLeft, nbTop, nbW, nbH);
    ctx.clip();

    for (let i = 0; i < 210; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(180,170,150,0.14)' : 'rgba(255,255,255,0.2)';
      ctx.fillRect(nbLeft + rand() * nbW, nbTop + rand() * nbH, 2, 1.5);
    }

    ctx.strokeStyle = 'rgba(72, 130, 212, 0.38)';
    ctx.lineWidth = 1.2;
    for (
      let y = nbTop + 48 * TEX_SCALE;
      y < nbTop + nbH;
      y += 36 * TEX_SCALE
    ) {
      ctx.beginPath();
      ctx.moveTo(nbLeft, y);
      ctx.lineTo(nbLeft + nbW, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(225, 90, 110, 0.58)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(nbLeft + 74 * TEX_SCALE, nbTop);
    ctx.lineTo(nbLeft + 74 * TEX_SCALE, nbTop + nbH);
    ctx.stroke();

    for (
      let h = nbTop + 72 * TEX_SCALE;
      h < nbTop + nbH - 40 * TEX_SCALE;
      h += 112 * TEX_SCALE
    ) {
      ctx.fillStyle = '#2a180d';
      ctx.beginPath();
      ctx.arc(nbLeft + 28 * TEX_SCALE, h, 10 * TEX_SCALE, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawNodeGraphBoard(
      ctx,
      width,
      height,
      {
        lineColor: '#1e3a8a',
        lineWidth: 6,
        padFill: 'rgba(235, 229, 214, 0.9)',
        padHatch: 'rgba(30, 58, 138, 0.36)',
        padBorder: '#0f172a',
        padBorderWidth: 4.5,
        jitter: 2.5,
        alpha: 0.92,
      },
      rand,
    );
    drawNodeGraphBump(
      bCtx,
      width,
      height,
      '#686868',
      5,
      '#848484',
      '#585858',
      2,
      rand,
    );

    roughness = 0.78;
    bumpScale = 0.02;
    rimColor = 0x3b2617;
    accentLineColor = 0x2563eb;
  } else if (theme === 'blackboard') {
    const bg = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      40,
      width * 0.5,
      height * 0.5,
      width * 0.58,
    );
    bg.addColorStop(0, '#22352e');
    bg.addColorStop(1, '#121c18');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < 42; i++) {
      const cx = rand() * width;
      const cy = rand() * height;
      const cr = (36 + rand() * 110) * TEX_SCALE;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, cr);
      g.addColorStop(0, `rgba(235, 240, 236, ${0.03 + rand() * 0.05})`);
      g.addColorStop(1, 'rgba(235, 240, 236, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
    }

    drawNodeGraphBoard(
      ctx,
      width,
      height,
      {
        lineColor: '#f4f4f5',
        lineWidth: 6.5,
        highlightLineColor: 'rgba(255, 198, 120, 0.24)',
        highlightLineWidth: 3,
        padFill: 'rgba(24, 38, 33, 0.85)',
        padHatch: 'rgba(244, 244, 245, 0.34)',
        padBorder: '#fafaf9',
        padBorderWidth: 4.5,
        jitter: 3.0,
        alpha: 0.9,
      },
      rand,
    );
    drawNodeGraphBump(
      bCtx,
      width,
      height,
      '#989898',
      6,
      '#7a7a7a',
      '#a8a8a8',
      2.4,
      rand,
    );

    roughness = 0.92;
    bumpScale = 0.02;
    rimColor = 0x5c3c24;
  } else if (theme === 'back_bench') {
    paintWoodenClassroomDeskBase(ctx, bCtx, width, height, rand, true);

    drawNodeGraphBoard(
      ctx,
      width,
      height,
      {
        lineColor: '#fbf2e1',
        lineWidth: 6,
        highlightLineColor: 'rgba(12, 8, 5, 0.65)',
        highlightLineWidth: 9,
        padFill: 'rgba(24, 17, 12, 0.78)',
        padHatch: 'rgba(251, 242, 225, 0.24)',
        padBorder: '#fbf2e1',
        padBorderWidth: 4.2,
        jitter: 2.2,
        alpha: 0.82,
      },
      rand,
    );
    drawNodeGraphBump(
      bCtx,
      width,
      height,
      '#1e1e1e',
      8,
      '#505050',
      '#161616',
      2.2,
      rand,
    );

    roughness = 0.58;
    bumpScale = 0.036;
    rimColor = 0x1b120e;
  } else {
    ctx.fillStyle = '#d8b780';
    ctx.fillRect(0, 0, width, height);

    const stepY = Math.max(6, Math.round(18 * TEX_SCALE));
    for (let y = 0; y < height; y += stepY) {
      ctx.strokeStyle =
        (y / stepY) % 2 === 0
          ? 'rgba(255, 240, 210, 0.16)'
          : 'rgba(145, 108, 60, 0.14)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        width * 0.33,
        y + 5,
        width * 0.66,
        y - 5,
        width,
        y,
      );
      ctx.stroke();
    }

    for (let g = 0; g < 1100; g++) {
      const gx = rand() * width;
      const gy = rand() * height;
      const r = 1 + rand() * 1.4;
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(110, 78, 40, 0.22)' : 'rgba(255, 248, 232, 0.28)';
      ctx.fillRect(gx, gy, r, r);
      bCtx.fillStyle = rand() > 0.5 ? '#9c9c9c' : '#686868';
      bCtx.fillRect(gx, gy, r, r);
    }

    drawNodeGraphBoard(
      ctx,
      width,
      height,
      {
        lineColor: '#78552b',
        lineWidth: 10,
        highlightLineColor: 'rgba(247, 224, 181, 0.45)',
        highlightLineWidth: 4,
        padFill: 'rgba(182, 144, 92, 0.55)',
        padHatch: 'rgba(104, 71, 32, 0.48)',
        padBorder: '#69471f',
        padBorderWidth: 5.5,
        jitter: 3.5,
        alpha: 0.88,
      },
      rand,
    );
    drawNodeGraphBump(
      bCtx,
      width,
      height,
      '#1a1a1a',
      12,
      '#484848',
      '#141414',
      3.5,
      rand,
    );

    roughness = 0.94;
    bumpScale = 0.04;
    rimColor = 0x9b794a;
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.userData.shared = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.userData.shared = true;

  const assets: BoardThemeAssets = {
    map,
    bumpMap,
    roughness,
    metalness,
    bumpScale,
    rimColor,
    accentLineColor,
    backgroundColor,
    fogColor,
    winBarColor,
  };
  themeAssetsCache.set(theme, assets);
  return assets;
}
