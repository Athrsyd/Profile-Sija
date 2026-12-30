import * as THREE from 'three';

export interface WearpackAtlasTextures {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

const PALETTE = {
  navy: '#1e2a3c',
  navyDeep: '#151e2c',
  skyBlue: '#82a1cc',
  skyBlueDark: '#6988b4',
  orange: '#e45d14',
  orangeDeep: '#bf4508',
  orangeStitch: '#f59254',
  greenPatch: '#135b32',
  blackBorder: '#101419',
  flagRed: '#cf2027',
  flagWhite: '#f4f6f8',
};

/**
 * Strips the white outer background around the official SMKN 26 shield logo
 * using a 4-corner BFS flood-fill so inner white/light-blue highlights stay intact.
 */
function stripOuterWhiteBackground(img: HTMLImageElement): HTMLCanvasElement {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const oCtx = off.getContext('2d')!;
  oCtx.drawImage(img, 0, 0, w, h);

  const imgData = oCtx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const isBackground = (idx: number) => {
    const r = data[idx * 4];
    const g = data[idx * 4 + 1];
    const b = data[idx * 4 + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC > 195 && maxC - minC < 38;
  };

  const enqueue = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    if (isBackground(p)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  // Seed flood-fill from all 4 borders
  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    data[p * 4 + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    enqueue(x - 1, y);
    enqueue(x + 1, y);
    enqueue(x, y - 1);
    enqueue(x, y + 1);
  }

  oCtx.putImageData(imgData, 0, 0);
  return off;
}

/**
 * Generates clean, distortion-free, bleed-padded Albedo + Bump CanvasTextures
 * matched 1-to-1 with the arc-length UV islands of `wearpack_core.wasm`.
 */
export function createWearpackAtlas(
  size: 1024 | 2048 = 1024,
  onLogoUpdated?: () => void,
): WearpackAtlasTextures {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const px = (u: number) => u * size;
  const py = (v: number) => (1 - v) * size;
  const rectUV = (
    c: CanvasRenderingContext2D,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
  ) => {
    c.fillRect(px(u0), py(v1), px(u1 - u0), (v1 - v0) * size);
  };

  const drawStitchLine = (
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    color: string,
    bumpVal = '#a8a8a8',
  ) => {
    const drawOn = (c: CanvasRenderingContext2D, stroke: string, widthPx: number) => {
      c.save();
      c.strokeStyle = stroke;
      c.lineWidth = widthPx;
      c.setLineDash([size * 0.0036, size * 0.0024]);
      c.beginPath();
      c.moveTo(px(u0), py(v0));
      c.lineTo(px(u1), py(v1));
      c.stroke();
      c.restore();
    };
    drawOn(ctx, color, Math.max(1.0, size * 0.0014));
    drawOn(bCtx, bumpVal, Math.max(1.2, size * 0.0018));
  };

  // Base neutral fill
  ctx.fillStyle = PALETTE.navy;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // =========================================================================
  // 1. FRONT TORSO ISLAND: UV [0.03..0.47] x [0.03..0.67] (+ bleed padding)
  //    u=0.03 Wearer's Right -> u=0.25 Center Placket -> u=0.47 Wearer's Left
  // =========================================================================
  ctx.fillStyle = PALETTE.orange;
  rectUV(ctx, 0.015, 0.015, 0.485, 0.094);
  ctx.fillStyle = PALETTE.navy;
  rectUV(ctx, 0.015, 0.094, 0.485, 0.515);
  ctx.fillStyle = PALETTE.skyBlue;
  rectUV(ctx, 0.015, 0.515, 0.485, 0.685);

  // Subtle center placket fold + twin stitch lines
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  rectUV(ctx, 0.244, 0.03, 0.246, 0.59);
  drawStitchLine(0.241, 0.035, 0.241, 0.585, 'rgba(255,255,255,0.16)');
  drawStitchLine(0.259, 0.035, 0.259, 0.585, 'rgba(255,255,255,0.16)');

  // Crisp horizontal chest yoke seam + waistband topstitch
  ctx.fillStyle = PALETTE.skyBlueDark;
  rectUV(ctx, 0.02, 0.514, 0.48, 0.5165);
  drawStitchLine(0.025, 0.519, 0.475, 0.519, 'rgba(235,244,255,0.34)');
  drawStitchLine(0.025, 0.096, 0.475, 0.096, 'rgba(255,195,145,0.38)');

  // Wearer's RIGHT CHEST Name Tag ("DAFFA ADITYA P" + Merah Putih) aligned directly above right pocket
  drawNameTag(ctx, bCtx, px(0.168), py(0.562), size * 0.072, size * 0.020);

  // Wearer's LEFT CHEST Crest (aspect-compensated for 374x403 * 1.19 UV/m ratio)
  const crestCx = px(0.332);
  const crestCy = py(0.576);
  const crestW = size * 0.056;
  const crestH = crestW * 1.283;
  drawFallbackCrest(ctx, bCtx, crestCx, crestCy, crestW * 0.46);

  // =========================================================================
  // 2. BACK TORSO ISLAND: UV [0.53..0.97] x [0.03..0.67] (+ bleed padding)
  // =========================================================================
  ctx.fillStyle = PALETTE.orange;
  rectUV(ctx, 0.515, 0.015, 0.985, 0.094);
  ctx.fillStyle = PALETTE.navy;
  rectUV(ctx, 0.515, 0.094, 0.985, 0.515);
  ctx.fillStyle = PALETTE.skyBlue;
  rectUV(ctx, 0.515, 0.515, 0.985, 0.685);

  ctx.fillStyle = PALETTE.skyBlueDark;
  rectUV(ctx, 0.52, 0.514, 0.98, 0.5165);
  drawStitchLine(0.525, 0.519, 0.975, 0.519, 'rgba(235,244,255,0.34)');
  drawStitchLine(0.525, 0.096, 0.975, 0.096, 'rgba(255,195,145,0.38)');

  // Back Vertical Action Pleats (aligned with 3D pleat folds at s = ±0.46 -> u = 0.648 & 0.852)
  for (const uPleat of [0.648, 0.852]) {
    ctx.fillStyle = PALETTE.navyDeep;
    rectUV(ctx, uPleat - 0.0045, 0.098, uPleat + 0.0045, 0.513);
    ctx.fillStyle = 'rgba(225,232,240,0.35)';
    rectUV(ctx, uPleat - 0.001, 0.24, uPleat + 0.001, 0.37);
    drawStitchLine(uPleat + 0.0065, 0.098, uPleat + 0.0065, 0.513, 'rgba(180,200,225,0.16)', '#5c5c5c');
    drawStitchLine(uPleat - 0.0065, 0.098, uPleat - 0.0065, 0.513, 'rgba(180,200,225,0.16)', '#5c5c5c');
  }

  // Back Waistband Side Adjuster Tabs
  for (const uTab of [0.595, 0.905]) {
    ctx.fillStyle = PALETTE.orangeDeep;
    rectUV(ctx, uTab - 0.022, 0.048, uTab + 0.022, 0.076);
    ctx.fillStyle = PALETTE.orange;
    rectUV(ctx, uTab - 0.020, 0.050, uTab + 0.020, 0.074);
    drawStitchLine(uTab - 0.019, 0.072, uTab + 0.019, 0.072, PALETTE.orangeStitch);
    drawStitchLine(uTab - 0.019, 0.052, uTab + 0.019, 0.052, PALETTE.orangeStitch);
  }

  // Centered Back Yoke Embroidery
  drawBackEmbroidery(ctx, bCtx, px(0.75), py(0.576), size);

  // =========================================================================
  // 3. LEFT SLEEVE ([0.03..0.29] x [0.73..0.97]) + PEN POCKET STRIP
  // =========================================================================
  ctx.fillStyle = PALETTE.skyBlue;
  rectUV(ctx, 0.015, 0.773, 0.305, 0.985);
  ctx.fillStyle = PALETTE.orange;
  rectUV(ctx, 0.015, 0.715, 0.305, 0.773);
  drawStitchLine(0.02, 0.775, 0.30, 0.775, 'rgba(255,220,180,0.42)');

  // Left sleeve orange pen-pocket strip centered around theta=0 (edges u=0.03 & u=0.29)
  ctx.fillStyle = PALETTE.orange;
  rectUV(ctx, 0.015, 0.785, 0.054, 0.930);
  rectUV(ctx, 0.266, 0.785, 0.305, 0.930);
  drawStitchLine(0.052, 0.787, 0.052, 0.928, PALETTE.orangeStitch);
  drawStitchLine(0.268, 0.787, 0.268, 0.928, PALETTE.orangeStitch);

  // =========================================================================
  // 4. RIGHT SLEEVE ([0.33..0.59] x [0.73..0.97]) — Pure Powder Blue + Orange Cuff
  // =========================================================================
  ctx.fillStyle = PALETTE.skyBlue;
  rectUV(ctx, 0.315, 0.773, 0.605, 0.985);
  ctx.fillStyle = PALETTE.orange;
  rectUV(ctx, 0.315, 0.715, 0.605, 0.773);
  drawStitchLine(0.32, 0.775, 0.60, 0.775, 'rgba(255,220,180,0.42)');

  // =========================================================================
  // 5. DEDICATED TRIM, SHOULDER BRIDGE, POCKETS, FLAPS & 4-HOLE BUTTONS
  // =========================================================================
  // Solid Safety Orange Swatch ([0.62..0.755] x [0.845..0.985]) -> Collar, Epaulets, Returns
  ctx.fillStyle = PALETTE.orange;
  rectUV(ctx, 0.618, 0.842, 0.758, 0.988);

  // Solid Sky Blue Swatch ([0.62..0.755] x [0.71..0.835]) -> Shoulder Top Bridges
  ctx.fillStyle = PALETTE.skyBlue;
  rectUV(ctx, 0.618, 0.708, 0.758, 0.838);

  // Chest Pocket Body ([0.77..0.87] x [0.85..0.97]) with clean inset double stitch
  ctx.fillStyle = PALETTE.orange;
  rectUV(ctx, 0.762, 0.842, 0.878, 0.982);
  drawStitchLine(0.778, 0.860, 0.778, 0.964, PALETTE.orangeStitch);
  drawStitchLine(0.862, 0.860, 0.862, 0.964, PALETTE.orangeStitch);
  drawStitchLine(0.782, 0.858, 0.858, 0.858, PALETTE.orangeStitch);

  // Chest Pocket Flap ([0.77..0.87] x [0.72..0.83]) with vertical buttonhole slit
  ctx.fillStyle = PALETTE.orange;
  rectUV(ctx, 0.762, 0.710, 0.878, 0.838);
  drawStitchLine(0.778, 0.728, 0.862, 0.728, PALETTE.orangeStitch);
  drawStitchLine(0.778, 0.728, 0.778, 0.824, PALETTE.orangeStitch);
  drawStitchLine(0.862, 0.728, 0.862, 0.824, PALETTE.orangeStitch);
  // Crisp vertical buttonhole slit
  ctx.fillStyle = '#8b2f04';
  rectUV(ctx, 0.818, 0.750, 0.822, 0.800);
  bCtx.fillStyle = '#383838';
  rectUV(bCtx, 0.818, 0.750, 0.822, 0.800);

  // 4-Hole Orange Button ([0.885..0.985] x [0.845..0.985], center 0.93, 0.91)
  ctx.fillStyle = PALETTE.orange;
  rectUV(ctx, 0.882, 0.842, 0.988, 0.988);
  drawButtonTexture(ctx, bCtx, px(0.93), py(0.91), size * 0.036);

  // Fine cotton drill micro-twill weave (delicate 4x4px tile so fabric never looks streaky!)
  const tile = document.createElement('canvas');
  tile.width = 4;
  tile.height = 4;
  const tCtx = tile.getContext('2d')!;
  tCtx.fillStyle = 'rgba(255,255,255,0.016)';
  tCtx.fillRect(0, 0, 2, 1);
  tCtx.fillRect(1, 1, 2, 1);
  tCtx.fillRect(2, 2, 2, 1);
  tCtx.fillRect(3, 3, 2, 1);
  tCtx.fillStyle = 'rgba(0,0,0,0.018)';
  tCtx.fillRect(2, 0, 2, 1);
  tCtx.fillRect(3, 1, 2, 1);
  const twillPattern = ctx.createPattern(tile, 'repeat');
  if (twillPattern) {
    ctx.save();
    ctx.fillStyle = twillPattern;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();

    bCtx.save();
    bCtx.globalAlpha = 0.22;
    bCtx.fillStyle = twillPattern;
    bCtx.fillRect(0, 0, size, size);
    bCtx.restore();
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = 4;
  albedoMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  // Composite the official SMKN 26 shield logo asynchronously once loaded
  let disposed = false;
  const logoImg = new Image();
  logoImg.crossOrigin = 'anonymous';
  logoImg.onload = () => {
    if (disposed) return;
    const cutShield = stripOuterWhiteBackground(logoImg);
    ctx.save();
    // Repaint clean sky-blue patch area behind crest before compositing cut shield
    ctx.fillStyle = PALETTE.skyBlue;
    ctx.fillRect(
      crestCx - crestW * 0.56,
      crestCy - crestH * 0.56,
      crestW * 1.12,
      crestH * 1.12,
    );
    ctx.drawImage(
      cutShield,
      crestCx - crestW * 0.5,
      crestCy - crestH * 0.5,
      crestW,
      crestH,
    );
    ctx.restore();

    bCtx.save();
    bCtx.fillStyle = '#c4c4c4';
    bCtx.beginPath();
    bCtx.ellipse(crestCx, crestCy, crestW * 0.44, crestH * 0.46, 0, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();

    albedoMap.needsUpdate = true;
    bumpMap.needsUpdate = true;
    onLogoUpdated?.();
  };
  logoImg.src = '/assets/smkn26-logo.jpg';

  return {
    albedoMap,
    bumpMap,
    dispose: () => {
      disposed = true;
      albedoMap.dispose();
      bumpMap.dispose();
    },
  };
}

function drawNameTag(
  ctx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
): void {
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;
  const border = Math.max(1.2, h * 0.11);

  ctx.save();
  ctx.fillStyle = PALETTE.blackBorder;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = PALETTE.greenPatch;
  ctx.fillRect(x + border, y + border, w - border * 2, h - border * 2);

  // Indonesian Red/White flag block on outer wearer-right side (left side in front panel UV)
  const flagW = w * 0.19;
  const innerH = h - border * 2;
  ctx.fillStyle = PALETTE.blackBorder;
  ctx.fillRect(x + flagW, y, border * 0.9, h);
  ctx.fillStyle = PALETTE.flagRed;
  ctx.fillRect(x + border, y + border, flagW - border, innerH * 0.5);
  ctx.fillStyle = PALETTE.flagWhite;
  ctx.fillRect(x + border, y + border + innerH * 0.5, flagW - border, innerH * 0.5);

  ctx.fillStyle = '#0e1712';
  ctx.font = `700 ${Math.max(6, Math.round(h * 0.48))}px "Arial Narrow", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DAFFA ADITYA P', x + flagW + (w - flagW) * 0.5, cy + h * 0.04);
  ctx.restore();

  bCtx.save();
  bCtx.fillStyle = '#c4c4c4';
  bCtx.fillRect(x, y, w, h);
  bCtx.restore();
}

function drawFallbackCrest(
  ctx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
  ctx.fillStyle = '#9cc8dc';
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.12);
  ctx.strokeStyle = PALETTE.blackBorder;
  ctx.stroke();
  ctx.restore();

  bCtx.save();
  bCtx.translate(cx, cy);
  bCtx.beginPath();
  bCtx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
  bCtx.fillStyle = '#c4c4c4';
  bCtx.fill();
  bCtx.restore();
}

function drawBackEmbroidery(
  ctx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
): void {
  const drawText = (c: CanvasRenderingContext2D, color: string) => {
    c.save();
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `800 ${Math.round(size * 0.019)}px "Arial Narrow", Arial, sans-serif`;
    c.fillText('SMKN 26 PEMBANGUNAN JAKARTA', cx, cy - size * 0.013);
    c.font = `italic 700 ${Math.round(size * 0.022)}px Georgia, serif`;
    c.fillText('Makin Hebat', cx, cy + size * 0.015);
    c.restore();
  };
  drawText(ctx, '#131822');
  drawText(bCtx, '#d2d2d2');
}

function drawButtonTexture(
  ctx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
): void {
  const grad = ctx.createRadialGradient(cx - r * 0.22, cy - r * 0.22, r * 0.1, cx, cy, r);
  grad.addColorStop(0, '#ff8d49');
  grad.addColorStop(0.65, PALETTE.orange);
  grad.addColorStop(0.88, '#c24609');
  grad.addColorStop(1, '#e86820');

  ctx.save();
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#732303';
  const hOff = r * 0.24;
  const hRad = r * 0.11;
  for (const [dx, dy] of [
    [-hOff, -hOff],
    [hOff, -hOff],
    [-hOff, hOff],
    [hOff, hOff],
  ]) {
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, hRad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  bCtx.save();
  bCtx.fillStyle = '#d8d8d8';
  bCtx.beginPath();
  bCtx.arc(cx, cy, r, 0, Math.PI * 2);
  bCtx.fill();
  bCtx.restore();
}
