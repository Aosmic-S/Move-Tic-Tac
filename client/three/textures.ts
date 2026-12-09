import * as THREE from 'three';
import type { BoardThemeId } from '../../shared';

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

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawGridLines(
  ctx: CanvasRenderingContext2D,
  size: number,
  color: string,
  width: number,
  jitter: number,
  rand: () => number,
  alpha = 0.85,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.globalAlpha = alpha;

  const pad = size * 0.08;
  const third = size / 3;
  const twoThirds = (size * 2) / 3;

  const drawJitterLine = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x =
        x1 + (x2 - x1) * t + (i > 0 && i < steps ? (rand() - 0.5) * jitter : 0);
      const y =
        y1 + (y2 - y1) * t + (i > 0 && i < steps ? (rand() - 0.5) * jitter : 0);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  drawJitterLine(third, pad, third, size - pad);
  drawJitterLine(twoThirds, pad, twoThirds, size - pad);
  drawJitterLine(pad, third, size - pad, third);
  drawJitterLine(pad, twoThirds, size - pad, twoThirds);
  ctx.restore();
}

export function generateBoardThemeAssets(
  theme: BoardThemeId,
  maxAnisotropy: number,
): BoardThemeAssets {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = seededRand(
    theme.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7),
  );

  let roughness = 0.72;
  let metalness = 0.04;
  let bumpScale = 0.025;
  let rimColor = 0x3b2818;
  let accentLineColor = 0xf59e0b;
  let backgroundColor = 0x0e0e0f;
  let fogColor = 0x0e0e0f;
  let winBarColor = 0xf59e0b;

  if (theme === 'school_desk') {
    // Rich warm oak wood planks
    const baseGrad = ctx.createLinearGradient(0, 0, size, size);
    baseGrad.addColorStop(0, '#8d613b');
    baseGrad.addColorStop(0.5, '#7a512f');
    baseGrad.addColorStop(1, '#6a4427');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, size, size);

    // Plank seams
    for (let p = 1; p <= 3; p++) {
      const py = (size / 4) * p;
      ctx.fillStyle = 'rgba(30, 16, 8, 0.35)';
      ctx.fillRect(0, py - 2, size, 4);
      bCtx.fillStyle = '#303030';
      bCtx.fillRect(0, py - 2, size, 4);
    }

    // Wood grain fibers
    for (let i = 0; i < 420; i++) {
      const y = rand() * size;
      const len = 140 + rand() * 520;
      const x = rand() * (size - len * 0.4);
      const dark = rand() > 0.45;
      ctx.strokeStyle = dark
        ? `rgba(45, 24, 10, ${0.06 + rand() * 0.12})`
        : `rgba(195, 145, 92, ${0.05 + rand() * 0.08})`;
      ctx.lineWidth = 1 + rand() * 2.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(
        x + len * 0.33,
        y + (rand() - 0.5) * 14,
        x + len * 0.66,
        y + (rand() - 0.5) * 14,
        x + len,
        y + (rand() - 0.5) * 6,
      );
      ctx.stroke();

      bCtx.strokeStyle = dark ? '#646464' : '#969696';
      bCtx.lineWidth = 1.2;
      bCtx.stroke();
    }

    // Ink stains
    for (let k = 0; k < 2; k++) {
      const ix = k === 0 ? size * 0.16 : size * 0.85;
      const iy = k === 0 ? size * 0.84 : size * 0.14;
      const r = 34 + rand() * 24;
      const ink = ctx.createRadialGradient(ix, iy, 2, ix, iy, r);
      ink.addColorStop(0, 'rgba(18, 28, 66, 0.58)');
      ink.addColorStop(0.6, 'rgba(24, 38, 86, 0.25)');
      ink.addColorStop(1, 'rgba(24, 38, 86, 0)');
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(ix, iy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Carved student initials & compass scratches
    ctx.save();
    ctx.translate(size * 0.14, size * 0.18);
    ctx.rotate(-0.18);
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillStyle = 'rgba(42, 22, 10, 0.55)';
    ctx.fillText('A + M', 0, 0);
    ctx.strokeStyle = 'rgba(218, 178, 126, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.strokeText('A + M', 1, 1);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(225, 190, 145, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(size * 0.86, size * 0.84, 52, 0.2, Math.PI * 1.6);
    ctx.stroke();
    ctx.restore();

    // Scratches
    for (let s = 0; s < 35; s++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const ang = rand() * Math.PI * 2;
      const slen = 18 + rand() * 55;
      ctx.strokeStyle = 'rgba(224, 188, 140, 0.18)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(ang) * slen, sy + Math.sin(ang) * slen);
      ctx.stroke();

      bCtx.strokeStyle = '#3c3c3c';
      bCtx.lineWidth = 1.8;
      bCtx.stroke();
    }

    // Carved 3x3 grid lines
    drawGridLines(ctx, size, '#2b1608', 11, 2.2, rand, 0.72);
    drawGridLines(ctx, size, '#c79764', 4, 1.5, rand, 0.22);
    drawGridLines(bCtx, size, '#242424', 12, 2, rand, 0.9);

    roughness = 0.62;
    bumpScale = 0.032;
    rimColor = 0x422a17;
    winBarColor = 0xf59e0b;
  } else if (theme === 'notebook_page') {
    ctx.fillStyle = '#f3eee1';
    ctx.fillRect(0, 0, size, size);

    // Subtle paper grain
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(180,170,150,0.12)' : 'rgba(255,255,255,0.2)';
      ctx.fillRect(rand() * size, rand() * size, 3, 2);
    }

    // Horizontal blue rules
    ctx.strokeStyle = 'rgba(72, 130, 212, 0.36)';
    ctx.lineWidth = 2;
    for (let y = 64; y < size; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    // Vertical pink margin line
    ctx.strokeStyle = 'rgba(225, 90, 110, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(94, 0);
    ctx.lineTo(94, size);
    ctx.stroke();

    // Spiral punch holes
    for (let h = 110; h < size; h += 160) {
      ctx.fillStyle = '#1b1b1e';
      ctx.beginPath();
      ctx.arc(38, h, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Hand-drawn ballpoint pen grid
    drawGridLines(ctx, size, '#1e3a8a', 9, 4.5, rand, 0.85);
    drawGridLines(bCtx, size, '#656565', 6, 3, rand, 0.5);

    roughness = 0.88;
    bumpScale = 0.012;
    rimColor = 0xd6d0c2;
    accentLineColor = 0x2563eb;
    winBarColor = 0xdc2626;
  } else if (theme === 'blackboard') {
    const bg = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      60,
      size * 0.5,
      size * 0.5,
      size * 0.72,
    );
    bg.addColorStop(0, '#22352e');
    bg.addColorStop(1, '#14201b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Chalk dust clouds & erased smears
    for (let i = 0; i < 45; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const cr = 30 + rand() * 90;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, cr);
      g.addColorStop(0, `rgba(235, 240, 236, ${0.03 + rand() * 0.05})`);
      g.addColorStop(1, 'rgba(235, 240, 236, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Faint old tally marks in corner
    ctx.strokeStyle = 'rgba(244, 244, 245, 0.16)';
    ctx.lineWidth = 3;
    for (let t = 0; t < 4; t++) {
      ctx.beginPath();
      ctx.moveTo(860 + t * 14, 120);
      ctx.lineTo(862 + t * 14, 165);
      ctx.stroke();
    }

    // Chalk grid
    drawGridLines(ctx, size, '#f4f4f5', 10, 5.5, rand, 0.88);
    drawGridLines(ctx, size, '#fde68a', 4, 8, rand, 0.25);

    roughness = 0.92;
    bumpScale = 0.02;
    rimColor = 0x5c3c24;
    accentLineColor = 0xfef08a;
    winBarColor = 0xfacc15;
  } else if (theme === 'back_bench') {
    // Dark varnished mahogany + compass scratches & graffiti
    const bg = ctx.createLinearGradient(0, 0, size, size);
    bg.addColorStop(0, '#3a2a21');
    bg.addColorStop(0.5, '#2e2019');
    bg.addColorStop(1, '#241812');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 320; i++) {
      const y = rand() * size;
      ctx.strokeStyle = `rgba(18, 10, 6, ${0.15 + rand() * 0.2})`;
      ctx.lineWidth = 1 + rand() * 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + (rand() - 0.5) * 20);
      ctx.stroke();
    }

    // Marker tags & correction fluid doodles
    ctx.save();
    ctx.translate(120, 880);
    ctx.rotate(-0.12);
    ctx.font = 'bold 42px monospace';
    ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
    ctx.fillText('BENCH #4', 0, 0);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(244, 244, 245, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(820, 120);
    ctx.lineTo(890, 175);
    ctx.lineTo(815, 200);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Heavy compass gouges
    for (let s = 0; s < 55; s++) {
      const x1 = rand() * size;
      const y1 = rand() * size;
      const x2 = x1 + (rand() - 0.5) * 90;
      const y2 = y1 + (rand() - 0.5) * 90;
      ctx.strokeStyle = 'rgba(195, 165, 130, 0.22)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      bCtx.strokeStyle = '#323232';
      bCtx.stroke();
    }

    drawGridLines(ctx, size, '#f4f4f5', 9, 4, rand, 0.55);
    drawGridLines(bCtx, size, '#1e1e1e', 11, 3, rand, 0.9);

    roughness = 0.58;
    bumpScale = 0.036;
    rimColor = 0x1b120e;
    accentLineColor = 0xf97316;
    winBarColor = 0xf97316;
  } else {
    // Sand: sunlit playground sand + stick-drawn grooves
    ctx.fillStyle = '#d8b780';
    ctx.fillRect(0, 0, size, size);

    // Subtle wind ripples
    for (let y = 0; y < size; y += 18) {
      ctx.strokeStyle =
        (y / 18) % 2 === 0
          ? 'rgba(255, 240, 210, 0.16)'
          : 'rgba(145, 108, 60, 0.14)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        size * 0.33,
        y + 10,
        size * 0.66,
        y - 10,
        size,
        y,
      );
      ctx.stroke();
    }

    // Sand grains & tiny pebbles
    for (let g = 0; g < 1800; g++) {
      const gx = rand() * size;
      const gy = rand() * size;
      const r = 1 + rand() * 2.2;
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(110, 78, 40, 0.22)' : 'rgba(255, 248, 232, 0.28)';
      ctx.fillRect(gx, gy, r, r);
      bCtx.fillStyle = rand() > 0.5 ? '#9c9c9c' : '#686868';
      bCtx.fillRect(gx, gy, r, r);
    }

    // Stick-drawn sunken grooves (dark shadow trough + bright ridge)
    drawGridLines(ctx, size, '#8f6939', 16, 7, rand, 0.72);
    drawGridLines(ctx, size, '#f5deb5', 5, 7, rand, 0.35);
    drawGridLines(bCtx, size, '#1a1a1a', 18, 7, rand, 0.95);

    roughness = 0.94;
    bumpScale = 0.04;
    rimColor = 0x9b794a;
    accentLineColor = 0xfbbf24;
    winBarColor = 0xd97706;
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return {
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
}
