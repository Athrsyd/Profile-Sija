import * as THREE from "three";

export interface WearpackRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  leftSleevePivot: THREE.Group;
  rightSleevePivot: THREE.Group;
  dispose: () => void;
}

const PALETTE = {
  skyBlue: "#72AEFA",
  skyBlueShade: "#5A97E8",
  navy: "#1D2C4D",
  navyDeep: "#14203A",
  orange: "#FF5C1E",
  orangeDark: "#D9430B",
  stitchLight: "rgba(255, 255, 255, 0.22)",
  stitchDark: "rgba(9, 18, 38, 0.45)",
  gold: "#FACC15",
} as const;

// Torso circumference (~2.65 units) vs torso height (1.44 units) -> UV horizontal stretch factor ~1.84.
// Compensating text & badge X scale by 0.56 ensures circles, shields, and typography render crisp & unstretched.
const UV_X_COMP = 0.56;

/**
 * Generates high-resolution (2048x2048) PBR fabric textures for the SIJA wearpack torso:
 * - Albedo color map with authentic SMKN 26 SIJA color blocking, topstitching, nametag, and shield crest
 * - Cotton drill / twill weave bump map for realistic cloth tactility
 */
function createTorsoTextures() {
  const size = 2048;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = 1024;
  bumpCanvas.height = 1024;
  const bCtx = bumpCanvas.getContext("2d");

  if (ctx) {
    // Base deep wearpack navy
    ctx.fillStyle = PALETTE.navy;
    ctx.fillRect(0, 0, size, size);

    const seamY = Math.round(size * 0.35);
    const backYokeY = Math.round(size * 0.28);
    const hemY = Math.round(size * 0.915);

    // Upper chest sky-blue yoke (front: u in [0.22, 0.78])
    const frontLeftX = Math.round(size * 0.22);
    const frontWidth = Math.round(size * 0.56);
    ctx.fillStyle = PALETTE.skyBlue;
    ctx.fillRect(frontLeftX, 0, frontWidth, seamY);

    // Upper back sky-blue yoke (u in [0, 0.22] and [0.78, 1])
    ctx.fillRect(0, 0, frontLeftX + 8, backYokeY);
    ctx.fillRect(
      frontLeftX + frontWidth - 8,
      0,
      size - (frontLeftX + frontWidth) + 8,
      backYokeY,
    );

    // Signature light-blue vertical side gusset panels (visible on side/back seam in wp.png)
    const sideStripW = Math.round(size * 0.044);
    ctx.fillStyle = PALETTE.skyBlueShade;
    ctx.fillRect(
      Math.round(size * 0.218) - sideStripW / 2,
      backYokeY - 4,
      sideStripW,
      hemY - backYokeY + 8,
    );
    ctx.fillRect(
      Math.round(size * 0.782) - sideStripW / 2,
      backYokeY - 4,
      sideStripW,
      hemY - backYokeY + 8,
    );

    // Diagonal cotton drill twill grain across the albedo
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
    ctx.lineWidth = 1;
    for (let i = -size; i < size * 2; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(5, 15, 35, 0.035)";
    for (let i = -size; i < size * 2; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i + 3, 0);
      ctx.lineTo(i + 3 + size, size);
      ctx.stroke();
    }
    ctx.restore();

    // Soft vertical drape folds on lower navy torso
    const drapePositions = [0.33, 0.42, 0.58, 0.67, 0.12, 0.88];
    drapePositions.forEach((uPos, idx) => {
      const gx = uPos * size;
      const grad = ctx.createLinearGradient(gx - 50, 0, gx + 50, 0);
      const alpha = idx < 4 ? 0.095 : 0.06;
      grad.addColorStop(0, "rgba(8, 15, 32, 0)");
      grad.addColorStop(0.5, `rgba(8, 15, 32, ${alpha})`);
      grad.addColorStop(1, "rgba(8, 15, 32, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(gx - 50, seamY, 100, hemY - seamY);
    });

    // Bottom bright orange hem band + double-needle stitching
    ctx.fillStyle = PALETTE.orange;
    ctx.fillRect(0, hemY, size, size - hemY);
    ctx.fillStyle = PALETTE.orangeDark;
    ctx.fillRect(0, hemY, size, 4);
    drawDashedLine(ctx, 0, hemY + 14, size, hemY + 14, "rgba(120, 30, 5, 0.45)", 3, [14, 10]);
    drawDashedLine(ctx, 0, size - 16, size, size - 16, "rgba(120, 30, 5, 0.45)", 3, [14, 10]);

    // Front chest yoke seam shadow + topstitching
    ctx.fillStyle = "rgba(10, 18, 38, 0.26)";
    ctx.fillRect(frontLeftX, seamY - 3, frontWidth, 7);
    drawDashedLine(
      ctx,
      frontLeftX,
      seamY - 12,
      frontLeftX + frontWidth,
      seamY - 12,
      PALETTE.stitchDark,
      2.5,
      [12, 8],
    );
    drawDashedLine(
      ctx,
      frontLeftX,
      seamY + 12,
      frontLeftX + frontWidth,
      seamY + 12,
      PALETTE.stitchLight,
      2.5,
      [12, 8],
    );

    // Back yoke seam + topstitching
    ctx.fillStyle = "rgba(10, 18, 38, 0.24)";
    ctx.fillRect(0, backYokeY - 2, frontLeftX, 5);
    ctx.fillRect(frontLeftX + frontWidth, backYokeY - 2, size - (frontLeftX + frontWidth), 5);
    drawDashedLine(ctx, 0, backYokeY - 11, frontLeftX, backYokeY - 11, PALETTE.stitchDark, 2.5, [12, 8]);
    drawDashedLine(
      ctx,
      frontLeftX + frontWidth,
      backYokeY - 11,
      size,
      backYokeY - 11,
      PALETTE.stitchDark,
      2.5,
      [12, 8],
    );

    // Back yoke crisp UV-aspect-compensated SIJA typography (wraps cleanly around u = 0 / 1)
    const drawBackBranding = (cx: number) => {
      ctx.save();
      ctx.translate(cx, backYokeY - 62);
      ctx.scale(UV_X_COMP, 1);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.fillStyle = PALETTE.orange;
      roundRectPath(ctx, -125, -48, 250, 9, 4);
      ctx.fill();

      ctx.fillStyle = PALETTE.navyDeep;
      ctx.font = "900 italic 66px system-ui, -apple-system, sans-serif";
      ctx.fillText("SIJA", 0, -4);

      ctx.font = "800 24px system-ui, -apple-system, sans-serif";
      ctx.fillText("SMKN 26 JAKARTA", 0, 34);
      ctx.restore();
    };
    drawBackBranding(0);
    drawBackBranding(size);

    // Center front placket (u = 0.50)
    const centerX = size * 0.5;
    const placketW = 54;
    ctx.fillStyle = "rgba(10, 18, 38, 0.22)";
    ctx.fillRect(centerX - placketW / 2 - 4, 0, placketW + 8, size);
    ctx.fillStyle = PALETTE.skyBlue;
    ctx.fillRect(centerX - placketW / 2, 0, placketW, seamY);
    ctx.fillStyle = PALETTE.navy;
    ctx.fillRect(centerX - placketW / 2, seamY, placketW, hemY - seamY);
    ctx.fillStyle = PALETTE.orange;
    ctx.fillRect(centerX - placketW / 2, hemY, placketW, size - hemY);
    drawDashedLine(
      ctx,
      centerX - placketW / 2 + 7,
      0,
      centerX - placketW / 2 + 7,
      size,
      PALETTE.stitchDark,
      2.5,
      [10, 8],
    );
    drawDashedLine(
      ctx,
      centerX + placketW / 2 - 7,
      0,
      centerX + placketW / 2 - 7,
      size,
      PALETTE.stitchDark,
      2.5,
      [10, 8],
    );

    // Chest pocket pouches beneath the 3D orange flaps
    const drawPocketBody = (cx: number) => {
      const pw = 148;
      const ph = 188;
      const px = cx - pw / 2;
      const py = seamY + 12;
      ctx.save();
      ctx.fillStyle = "rgba(8, 15, 32, 0.30)";
      roundRectPath(ctx, px + 4, py + 6, pw, ph, 14);
      ctx.fill();
      ctx.fillStyle = "#213358";
      roundRectPath(ctx, px, py, pw, ph, 14);
      ctx.fill();
      ctx.strokeStyle = PALETTE.stitchLight;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 7]);
      roundRectPath(ctx, px + 8, py + 8, pw - 16, ph - 16, 10);
      ctx.stroke();
      ctx.restore();
    };
    drawPocketBody(size * 0.395);
    drawPocketBody(size * 0.605);

    // RIGHT CHEST (viewer's left, u ≈ 0.395): Yellow-bordered nametag badge
    drawNameTagBadge(ctx, size * 0.395, Math.round(size * 0.258));

    // LEFT CHEST (viewer's right, u ≈ 0.605): SMKN 26 Jakarta Shield Emblem Patch
    drawSchoolCrestPatch(ctx, size * 0.605, Math.round(size * 0.244));
  }

  // Build tactile cotton twill bump canvas
  if (bCtx) {
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, 1024, 1024);

    bCtx.strokeStyle = "#969696";
    bCtx.lineWidth = 1.5;
    for (let i = -1024; i < 2048; i += 4) {
      bCtx.beginPath();
      bCtx.moveTo(i, 0);
      bCtx.lineTo(i + 1024, 1024);
      bCtx.stroke();
    }
    bCtx.strokeStyle = "#6e6e6e";
    for (let i = -1024; i < 2048; i += 8) {
      bCtx.beginPath();
      bCtx.moveTo(i, 1024);
      bCtx.lineTo(i + 1024, 0);
      bCtx.stroke();
    }

    bCtx.fillStyle = "#484848";
    bCtx.fillRect(0, Math.round(1024 * 0.35), 1024, 4);
    bCtx.fillRect(0, Math.round(1024 * 0.915), 1024, 4);
    bCtx.fillRect(512 - 14, 0, 3, 1024);
    bCtx.fillRect(512 + 12, 0, 3, 1024);
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 8;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  return { colorMap, bumpMap };
}

function createSleeveTexture() {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = PALETTE.skyBlue;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
    ctx.lineWidth = 1;
    for (let i = -size; i < size * 2; i += 5) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }

    // Thick bright orange sleeve cuff band (~24% bottom)
    const cuffY = Math.round(size * 0.76);
    ctx.fillStyle = PALETTE.orange;
    ctx.fillRect(0, cuffY, size, size - cuffY);
    ctx.fillStyle = PALETTE.orangeDark;
    ctx.fillRect(0, cuffY, size, 4);
    drawDashedLine(ctx, 0, cuffY + 14, size, cuffY + 14, "rgba(120, 30, 5, 0.45)", 3, [12, 8]);
    drawDashedLine(ctx, 0, size - 16, size, size - 16, "rgba(120, 30, 5, 0.45)", 3, [12, 8]);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;
  return map;
}

function createOrangeFabricTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = PALETTE.orange;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    for (let i = -size; i < size * 2; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(125, 32, 4, 0.45)";
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(18, 18, size - 36, size - 36);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

function drawDashedLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
  dash: number[],
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawNameTagBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  const w = 186;
  const h = 46;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(UV_X_COMP, 1);

  ctx.fillStyle = "rgba(10, 18, 38, 0.35)";
  roundRectPath(ctx, -w / 2 + 3, -h / 2 + 4, w, h, 6);
  ctx.fill();

  ctx.fillStyle = PALETTE.gold;
  roundRectPath(ctx, -w / 2, -h / 2, w, h, 6);
  ctx.fill();

  ctx.fillStyle = "#101B36";
  roundRectPath(ctx, -w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 3);
  ctx.fill();

  ctx.fillStyle = PALETTE.gold;
  ctx.font = "900 22px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SIJA • 26", 0, 1);
  ctx.restore();
}

function drawSchoolCrestPatch(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(UV_X_COMP, 1);

  const traceShield = (scale: number) => {
    ctx.beginPath();
    ctx.moveTo(0, -76 * scale);
    ctx.quadraticCurveTo(50 * scale, -74 * scale, 64 * scale, -48 * scale);
    ctx.lineTo(58 * scale, 12 * scale);
    ctx.quadraticCurveTo(52 * scale, 56 * scale, 0, 82 * scale);
    ctx.quadraticCurveTo(-52 * scale, 56 * scale, -58 * scale, 12 * scale);
    ctx.lineTo(-64 * scale, -48 * scale);
    ctx.quadraticCurveTo(-50 * scale, -74 * scale, 0, -76 * scale);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(3, 5);
  traceShield(1.03);
  ctx.fillStyle = "rgba(10, 18, 38, 0.32)";
  ctx.fill();
  ctx.restore();

  traceShield(1.03);
  ctx.fillStyle = "#0C1830";
  ctx.fill();

  traceShield(0.95);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();

  traceShield(0.84);
  ctx.fillStyle = "#5BC0F8";
  ctx.fill();

  ctx.save();
  traceShield(0.84);
  ctx.clip();
  ctx.fillStyle = "#1E3A8A";
  ctx.fillRect(-70, -80, 140, 42);

  // Stylized industrial gear emblem
  ctx.strokeStyle = "#0F172A";
  ctx.fillStyle = PALETTE.gold;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 8, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4;
    ctx.save();
    ctx.translate(0, 8);
    ctx.rotate(angle);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(-5, -33, 10, 9);
    ctx.restore();
  }

  ctx.fillStyle = "#1D4ED8";
  ctx.beginPath();
  ctx.arc(0, 8, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(5, 16);
  ctx.lineTo(-5, 16);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#101B36";
  ctx.fillRect(-52, 42, 104, 18);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = "900 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SMKN 26", 0, -52);
  ctx.font = "800 11px system-ui, sans-serif";
  ctx.fillText("SIJA", 0, 51);

  ctx.restore();
  ctx.restore();
}

/**
 * Evaluates tailored anatomical shirt torso surface for t in [0, 1] (0 = hem, 1 = neck rim)
 * and theta (0 = +Z exact center front, +PI/2 = +X wearer's left, -PI/2 = -X wearer's right).
 * Features broad tailored shirt shoulders sloping cleanly from collar to armhole seam.
 */
function sampleTorsoSurface(t: number, theta: number) {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  // Broad tailored shirt width profile: keeps crisp structured shoulders up to t = 0.85,
  // then curves smoothly inward across the shoulder slope to neck radius ~0.185 at t = 1.0
  let rx = 0.45;
  if (t > 0.82) {
    const u = (t - 0.82) / 0.18;
    // Smooth eased slope from broad shoulder cap (0.485) into collar neck base (0.185)
    const slope = u * u * (3 - 2 * u);
    rx = 0.485 - 0.30 * slope;
  } else {
    const waistCurve = Math.sin(((t - 0.12) / 0.70) * Math.PI);
    rx = 0.445 - 0.025 * Math.max(0, waistCurve) + 0.04 * Math.pow(t / 0.82, 1.8);
  }

  // Tailored torso front-to-back thickness
  let rz = rx * 0.50;
  if (t > 0.82) {
    // Keep neck opening realistically rounded rather than overly flat
    const u = (t - 0.82) / 0.18;
    rz = rx * (0.50 + 0.32 * u);
  }
  if (cosT > 0) {
    const chestFullness = Math.exp(-Math.pow((t - 0.70) / 0.22, 2)) * 0.032 * Math.pow(cosT, 1.6);
    rz += chestFullness;
  } else {
    const backFullness = Math.exp(-Math.pow((t - 0.74) / 0.22, 2)) * 0.020 * Math.pow(-cosT, 1.5);
    rz += backFullness;
  }

  const superPow = 0.88;
  const xBase = Math.sign(sinT) * Math.pow(Math.abs(sinT), superPow) * rx;
  const zBase = Math.sign(cosT) * Math.pow(Math.abs(cosT), superPow) * rz;

  // Subtle organic cloth folds along lower torso
  const drapeStrength = (1 - t) * 0.008;
  const drapeWave =
    Math.sin(theta * 5 + 0.4) * drapeStrength +
    Math.cos(theta * 3 - 0.7) * (drapeStrength * 0.6);

  const x = xBase + sinT * drapeWave;
  const z = zBase + cosT * drapeWave;

  // Vertical profile: bottom hem y = -1.32, shoulder top y = +0.02 -> neck collar base y = +0.13
  let y = -1.32 + t * 1.45;
  if (t > 0.80) {
    const topBlend = (t - 0.80) / 0.20;
    // Crisp open V-neck scoop in center front for real neck alignment
    const frontV = cosT > 0 ? Math.pow(cosT, 3.0) * 0.165 * topBlend : 0;
    // Tailored downward shoulder slope toward armholes
    const sideSlope = Math.pow(Math.abs(sinT), 1.4) * 0.085 * topBlend;
    y -= frontV + sideSlope;
  }

  return new THREE.Vector3(x, y, z);
}

function createTorsoGeometry(): THREE.BufferGeometry {
  const radialSegs = 72;
  const heightSegs = 60;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegs; iy += 1) {
    const v = iy / heightSegs;
    for (let ix = 0; ix <= radialSegs; ix += 1) {
      const u = ix / radialSegs;
      const theta = (u - 0.5) * Math.PI * 2;
      const p = sampleTorsoSurface(v, theta);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let iy = 0; iy < heightSegs; iy += 1) {
    for (let ix = 0; ix < radialSegs; ix += 1) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Tailored short-sleeve geometry tucked smoothly into the shoulder armhole seam
 * (natural shirt drape without exaggerated shoulder-pad bulge).
 */
function createSleeveGeometry(): THREE.BufferGeometry {
  const radialSegs = 40;
  const lengthSegs = 28;
  const length = 0.53;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= lengthSegs; iy += 1) {
    const t = iy / lengthSegs; // 0 = bottom orange cuff, 1 = armhole top cap
    const y = -length * (1 - t);

    // Sleek tailored workwear sleeve radius tapering gracefully toward cuff
    let r = 0.146 + 0.022 * t;
    let yOffset = 0;
    if (t > 0.78) {
      const cap = (t - 0.78) / 0.22;
      r *= Math.cos(cap * Math.PI * 0.45);
      yOffset = Math.sin(cap * Math.PI * 0.5) * 0.028;
    }

    for (let ix = 0; ix <= radialSegs; ix += 1) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;
      const rx = r * 0.92;
      const rz = r * 1.05;
      const ripple = (1 - t) * 0.004 * Math.sin(theta * 4);
      const px = Math.cos(theta) * (rx + ripple);
      const pz = Math.sin(theta) * (rz + ripple);
      positions.push(px, y + yOffset, pz);
      uvs.push(u, t);
    }
  }

  const stride = radialSegs + 1;
  for (let iy = 0; iy < lengthSegs; iy += 1) {
    for (let ix = 0; ix < radialSegs; ix += 1) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, d, b, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the crisp 3D folded bright-orange SIJA shirt collar wrapping around the neck.
 */
function createCollarGroup(orangeMat: THREE.MeshStandardMaterial): THREE.Group {
  const collar = new THREE.Group();
  const standRadial = 48;
  const standHeight = 8;
  const stride = standRadial + 1;

  // 1. Inner neckband stand
  const standPos: number[] = [];
  const standUvs: number[] = [];
  const standIdx: number[] = [];
  const startAngle = 0.25;
  const endAngle = Math.PI * 2 - 0.25;

  for (let iy = 0; iy <= standHeight; iy += 1) {
    const v = iy / standHeight;
    for (let ix = 0; ix <= standRadial; ix += 1) {
      const u = ix / standRadial;
      const theta = startAngle + u * (endAngle - startAngle);
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const base = sampleTorsoSurface(0.99, theta);
      const standRise = (0.082 - Math.max(0, cosT) * 0.032) * v;
      const flareOut = 0.012 * v;
      standPos.push(
        base.x + sinT * flareOut,
        base.y + standRise,
        base.z + cosT * flareOut,
      );
      standUvs.push(u, v);
    }
  }

  for (let iy = 0; iy < standHeight; iy += 1) {
    for (let ix = 0; ix < standRadial; ix += 1) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      standIdx.push(a, b, d, a, d, c);
    }
  }

  const standGeo = new THREE.BufferGeometry();
  standGeo.setAttribute("position", new THREE.Float32BufferAttribute(standPos, 3));
  standGeo.setAttribute("uv", new THREE.Float32BufferAttribute(standUvs, 2));
  standGeo.setIndex(standIdx);
  standGeo.computeVertexNormals();
  collar.add(new THREE.Mesh(standGeo, orangeMat));

  // 2. Folded outer collar leaf with sharp front shirt lapel points
  const leafPos: number[] = [];
  const leafUvs: number[] = [];
  const leafIdx: number[] = [];
  const leafStart = 0.20;
  const leafEnd = Math.PI * 2 - 0.20;

  for (let iy = 0; iy <= standHeight; iy += 1) {
    const v = iy / standHeight;
    for (let ix = 0; ix <= standRadial; ix += 1) {
      const u = ix / standRadial;
      const theta = leafStart + u * (leafEnd - leafStart);
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const base = sampleTorsoSurface(0.99, theta);
      const creaseY = base.y + (0.084 - Math.max(0, cosT) * 0.032);
      const pointFactor = Math.max(0, cosT);
      const drop = (0.092 + pointFactor * 0.098) * v;
      const outward = 0.014 + (0.05 + pointFactor * 0.028) * Math.sin(v * Math.PI * 0.62);

      leafPos.push(
        base.x + sinT * outward,
        creaseY - drop,
        base.z + cosT * outward,
      );
      leafUvs.push(u, 1 - v);
    }
  }

  for (let iy = 0; iy < standHeight; iy += 1) {
    for (let ix = 0; ix < standRadial; ix += 1) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      leafIdx.push(a, d, b, a, c, d);
    }
  }

  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute("position", new THREE.Float32BufferAttribute(leafPos, 3));
  leafGeo.setAttribute("uv", new THREE.Float32BufferAttribute(leafUvs, 2));
  leafGeo.setIndex(leafIdx);
  leafGeo.computeVertexNormals();
  collar.add(new THREE.Mesh(leafGeo, orangeMat));

  return collar;
}

/**
 * Curved 3D patch mesh conforming cleanly to the torso surface (chest pocket flaps & epaulettes).
 */
function createTorsoConformingPatch(
  tMin: number,
  tMax: number,
  thetaMin: number,
  thetaMax: number,
  offset: number,
  upwardBias = 0,
  segU = 16,
  segV = 12,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segV; iy += 1) {
    const v = iy / segV;
    const t = tMin + v * (tMax - tMin);
    for (let ix = 0; ix <= segU; ix += 1) {
      const u = ix / segU;
      const theta = thetaMin + u * (thetaMax - thetaMin);
      const p = sampleTorsoSurface(t, theta);

      const radial = new THREE.Vector3(Math.sin(theta), upwardBias, Math.cos(theta)).normalize();
      const edgeBevel =
        Math.min(u, 1 - u, v, 1 - v) < 0.08 ? offset * 0.45 : offset;
      p.addScaledVector(radial, edgeBevel);

      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iy = 0; iy < segV; iy += 1) {
    for (let ix = 0; ix < segU; ix += 1) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Single seamless extruded beveled 3D pentagon utility/pen pocket for the outer left sleeve.
 */
function createPenPocketGeometry(): THREE.BufferGeometry {
  const w = 0.056; // half-width along sleeve depth (Z)
  const topY = 0.12;
  const sideBottomY = -0.095;
  const tipY = -0.145;

  const shape = new THREE.Shape();
  shape.moveTo(-w, topY);
  shape.lineTo(w, topY);
  shape.lineTo(w, sideBottomY);
  shape.lineTo(0, tipY);
  shape.lineTo(-w, sideBottomY);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  // Orient outward normal along +X (outer left sleeve face)
  extrude.rotateY(Math.PI / 2);
  extrude.center();
  return extrude;
}

function createButtonMesh(orangeBtnMat: THREE.MeshStandardMaterial, radius = 0.018) {
  const geo = new THREE.CylinderGeometry(radius, radius * 1.06, 0.011, 20);
  geo.rotateX(Math.PI / 2);
  return new THREE.Mesh(geo, orangeBtnMat);
}

/**
 * Builds the complete HD 3D SIJA Wearpack rig matching SMKN 26 Jakarta's official uniform in public/wp/wp.png.
 */
export function createSijaWearpackRig(): WearpackRig {
  const root = new THREE.Group();
  const torsoGroup = new THREE.Group();
  root.add(torsoGroup);

  const { colorMap, bumpMap } = createTorsoTextures();
  const sleeveMap = createSleeveTexture();
  const orangeMap = createOrangeFabricTexture();

  const torsoMat = new THREE.MeshStandardMaterial({
    map: colorMap,
    bumpMap,
    bumpScale: 0.012,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const sleeveMat = new THREE.MeshStandardMaterial({
    map: sleeveMap,
    bumpMap,
    bumpScale: 0.011,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const orangeMat = new THREE.MeshStandardMaterial({
    map: orangeMap,
    bumpMap,
    bumpScale: 0.01,
    roughness: 0.72,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });

  const buttonMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#FF6321"),
    roughness: 0.35,
    metalness: 0.08,
  });

  // 1. Sculpted Tailored Torso
  const torsoGeo = createTorsoGeometry();
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  // 2. Sculpted 3D Folded Orange Collar
  const collarGroup = createCollarGroup(orangeMat);
  torsoGroup.add(collarGroup);

  // 3. Raised 3D Orange Chest Pocket Flaps aligned right over chest seam
  const rightChestFlapGeo = createTorsoConformingPatch(0.575, 0.655, -0.78, -0.26, 0.016, 0);
  const leftChestFlapGeo = createTorsoConformingPatch(0.575, 0.655, 0.26, 0.78, 0.016, 0);
  torsoGroup.add(new THREE.Mesh(rightChestFlapGeo, orangeMat));
  torsoGroup.add(new THREE.Mesh(leftChestFlapGeo, orangeMat));

  // 4. Sculpted 3D Orange Shoulder Epaulettes clearly visible across both tailored shoulders
  const rightEpauletteGeo = createTorsoConformingPatch(0.84, 0.96, -1.78, -1.32, 0.024, 0.85);
  const leftEpauletteGeo = createTorsoConformingPatch(0.84, 0.96, 1.32, 1.78, 0.024, 0.85);
  torsoGroup.add(new THREE.Mesh(rightEpauletteGeo, orangeMat));
  torsoGroup.add(new THREE.Mesh(leftEpauletteGeo, orangeMat));

  // Epaulette miniature buttons near neck
  [-1.55, 1.55].forEach((theta) => {
    const p = sampleTorsoSurface(0.94, theta);
    const btn = createButtonMesh(buttonMat, 0.014);
    btn.position.set(p.x, p.y + 0.024, p.z);
    btn.rotation.set(-Math.PI / 2, 0, 0);
    torsoGroup.add(btn);
  });

  // 5. Raised 3D Orange Center Placket Buttons
  [0.80, 0.64, 0.48, 0.32, 0.16].forEach((t) => {
    const p = sampleTorsoSurface(t, 0);
    const btn = createButtonMesh(buttonMat, 0.018);
    btn.position.set(p.x, p.y, p.z + 0.012);
    torsoGroup.add(btn);
  });

  // 6. Articulated Tailored Short Sleeves tucked cleanly into shoulder armholes
  const sleeveGeo = createSleeveGeometry();

  // Wearer's RIGHT sleeve (-X)
  const rightSleevePivot = new THREE.Group();
  rightSleevePivot.position.set(-0.445, -0.145, -0.008);
  rightSleevePivot.rotation.set(0.04, 0, -0.32);
  const rightSleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
  rightSleeveMesh.castShadow = true;
  rightSleevePivot.add(rightSleeveMesh);
  torsoGroup.add(rightSleevePivot);

  // Wearer's LEFT sleeve (+X) with seamless extruded 3D orange utility/pen pocket
  const leftSleevePivot = new THREE.Group();
  leftSleevePivot.position.set(0.445, -0.145, -0.008);
  leftSleevePivot.rotation.set(0.04, 0, 0.32);
  const leftSleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
  leftSleeveMesh.castShadow = true;
  leftSleevePivot.add(leftSleeveMesh);

  const penPocketGeo = createPenPocketGeometry();
  const penPocketMesh = new THREE.Mesh(penPocketGeo, orangeMat);
  penPocketMesh.position.set(0.148, -0.23, 0.012);
  penPocketMesh.rotation.z = -0.04;
  leftSleevePivot.add(penPocketMesh);

  torsoGroup.add(leftSleevePivot);

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    colorMap.dispose();
    bumpMap.dispose();
    sleeveMap.dispose();
    orangeMap.dispose();
  };

  return {
    root,
    torsoGroup,
    leftSleevePivot,
    rightSleevePivot,
    dispose,
  };
}
