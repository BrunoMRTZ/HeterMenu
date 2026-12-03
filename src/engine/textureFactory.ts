import * as THREE from 'three';
import type { MenuFaceConfig } from '../types/cube';

const FACE_CANVAS_SIZE = 1024;

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 28, g: 35, b: 48 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

function drawMicroGrain(ctx: CanvasRenderingContext2D, size: number, alpha = 0.045) {
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < 420; i++) {
    const y = (i / 420) * size;
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(0, y, size, 1.5);
  }
  ctx.restore();
}

function drawProceduralPattern(
  ctx: CanvasRenderingContext2D,
  size: number,
  face: MenuFaceConfig,
  baseColor: string,
) {
  const darkBase = mixHex(baseColor, '#07090d', 0.42);
  const lightBase = mixHex(baseColor, '#2e384b', 0.25);

  const bgGrad = ctx.createLinearGradient(0, 0, size, size);
  bgGrad.addColorStop(0, lightBase);
  bgGrad.addColorStop(0.55, baseColor);
  bgGrad.addColorStop(1, darkBase);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle accent atmospheric glow in top-right corner
  const glow = ctx.createRadialGradient(
    size * 0.82,
    size * 0.2,
    size * 0.02,
    size * 0.82,
    size * 0.2,
    size * 0.68,
  );
  const acc = hexToRgb(face.accentColor);
  glow.addColorStop(0, `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.28)`);
  glow.addColorStop(0.5, `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.06)`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  if (face.textureStyle === 'grid') {
    const step = 64;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.065)';
    ctx.lineWidth = 1.5;
    for (let x = step; x < size; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let y = step; y < size; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    // Precision crosshair ticks
    ctx.strokeStyle = `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.45)`;
    ctx.lineWidth = 2;
    const cx = size * 0.72;
    const cy = size * 0.34;
    ctx.beginPath();
    ctx.arc(cx, cy, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 74, 0, Math.PI * 1.45);
    ctx.stroke();
  } else if (face.textureStyle === 'geometric') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    for (let r = 80; r <= 340; r += 52) {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 6;
        const px = size * 0.68 + Math.cos(ang) * r;
        const py = size * 0.36 + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.42)`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(84, size * 0.56);
    ctx.lineTo(size - 84, size * 0.56);
    ctx.stroke();
  } else if (face.textureStyle === 'metallic') {
    // Diagonal brushed metallic bands
    for (let i = -size; i < size * 2; i += 28) {
      ctx.strokeStyle = i % 56 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - size * 0.6, size);
      ctx.stroke();
    }
    // Concentric machined ring emblem
    ctx.strokeStyle = `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.5)`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(size * 0.74, size * 0.32, 130, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(size * 0.74, size * 0.32, 170, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Editorial architectural minimalism
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.075)';
    ctx.lineWidth = 2;
    ctx.strokeRect(72, 72, size - 144, size - 144);

    // Subtle quarter-circle architectural curve
    ctx.strokeStyle = `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.35)`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(size - 72, 72, 320, Math.PI * 0.5, Math.PI);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(size - 72, 72, 230, Math.PI * 0.5, Math.PI);
    ctx.stroke();
  }
  ctx.restore();

  drawMicroGrain(ctx, size, 0.035);
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  size: number,
) {
  const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
  let drawW = size;
  let drawH = size;
  let offsetX = 0;
  let offsetY = 0;

  if (imgAspect > 1) {
    drawH = size;
    drawW = size * imgAspect;
    offsetX = -(drawW - size) * 0.5;
  } else {
    drawW = size;
    drawH = size / imgAspect;
    offsetY = -(drawH - size) * 0.5;
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

  // Measured contrast scrim along bottom and top edges so face typography remains legible
  const scrim = ctx.createLinearGradient(0, size * 0.42, 0, size);
  scrim.addColorStop(0, 'rgba(9, 12, 18, 0.02)');
  scrim.addColorStop(0.55, 'rgba(9, 12, 18, 0.48)');
  scrim.addColorStop(1, 'rgba(9, 12, 18, 0.86)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, size, size);

  const topScrim = ctx.createLinearGradient(0, 0, 0, size * 0.28);
  topScrim.addColorStop(0, 'rgba(9, 12, 18, 0.58)');
  topScrim.addColorStop(1, 'rgba(9, 12, 18, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, size, size * 0.28);
}

function drawFaceTypography(
  ctx: CanvasRenderingContext2D,
  size: number,
  face: MenuFaceConfig,
  hasCustomImage: boolean,
) {
  const pad = 96;

  // Inner architectural hairline frame
  ctx.save();
  ctx.strokeStyle = hasCustomImage
    ? 'rgba(255, 255, 255, 0.22)'
    : 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, size - 96, size - 96);

  // Corner registration marks
  const mark = 26;
  ctx.strokeStyle = face.accentColor;
  ctx.lineWidth = 4;
  const corners = [
    [48, 48, 1, 1],
    [size - 48, 48, -1, 1],
    [48, size - 48, 1, -1],
    [size - 48, size - 48, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * mark);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * mark, cy);
    ctx.stroke();
  }

  // Top-left editorial index number
  ctx.fillStyle = face.accentColor;
  ctx.font = '600 44px "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.fillText(face.indexLabel, pad, pad);

  // Top-right face axis label
  ctx.fillStyle = 'rgba(235, 240, 248, 0.62)';
  ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(face.faceNamePt, size - pad, pad + 8);
  ctx.textAlign = 'left';

  // Bottom accent rule
  const ruleY = size - 296;
  ctx.fillStyle = face.accentColor;
  ctx.fillRect(pad, ruleY, 72, 6);

  // Main menu title
  ctx.fillStyle = '#f6f8fb';
  ctx.font = '700 96px "Plus Jakarta Sans", sans-serif';
  ctx.textBaseline = 'alphabetic';
  const titleText = face.title.length > 14 ? `${face.title.slice(0, 13)}…` : face.title;
  ctx.fillText(titleText, pad, size - 168);

  // Subtitle
  ctx.fillStyle = 'rgba(220, 228, 240, 0.8)';
  ctx.font = '500 36px "Plus Jakarta Sans", sans-serif';
  const subText = face.subtitle.length > 28 ? `${face.subtitle.slice(0, 27)}…` : face.subtitle;
  ctx.fillText(subText, pad, size - 108);

  ctx.restore();
}

/**
 * Creates a crisp sRGB CanvasTexture for a single cube face, combining either
 * a procedural architectural finish or a user-uploaded custom image with crisp typography.
 */
export function createFaceTexture(
  face: MenuFaceConfig,
  baseColor: string,
  maxAnisotropy: number,
  customImage?: HTMLImageElement | null,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = FACE_CANVAS_SIZE;
  canvas.height = FACE_CANVAS_SIZE;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    if (customImage && customImage.complete && customImage.naturalWidth > 0) {
      drawCoverImage(ctx, customImage, FACE_CANVAS_SIZE);
      drawFaceTypography(ctx, FACE_CANVAS_SIZE, face, true);
    } else {
      drawProceduralPattern(ctx, FACE_CANVAS_SIZE, face, baseColor);
      drawFaceTypography(ctx, FACE_CANVAS_SIZE, face, false);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a subtle linear-space brushed micro-texture for PBR roughness/bump detail.
 */
export function createBrushedDetailTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      const shade = 114 + Math.floor(Math.sin(y * 0.37) * 10 + ((y * 73) % 24));
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }

    // Subtle fine streaks
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 180; i++) {
      const y = (i * 29) % size;
      const x = (i * 97) % size;
      const w = 80 + ((i * 53) % 180);
      ctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
      ctx.fillRect(x, y, w, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  // Linear space (NoColorSpace) for bump/roughness data map
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft radial contact shadow texture for grounding the cube in the studio.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.04,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.34)');
    grad.addColorStop(0.78, 'rgba(0, 0, 0, 0.08)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
