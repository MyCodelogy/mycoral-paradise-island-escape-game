import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ColliderBox } from './TreehouseArea';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a tileable warm, natural brown textured Rain Tree (Samanea saman)
 * bark color texture and matching grayscale bump texture.
 */
function createRainTreeBarkTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const rand = mulberry32(41927);

  // Warm, natural medium chestnut-taupe bark base (readable and organic in both sun and rain)
  cctx.fillStyle = '#7b5d44';
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Layer 1: Broad organic vertical bark plates & warm tonal bands (wrapped seamlessly)
  for (let i = 0; i < 95; i++) {
    const x0 = rand() * size;
    const w = 18 + rand() * 44;
    const sway = (rand() - 0.5) * 34;
    const freq = 1 + Math.floor(rand() * 2);
    const phase = rand() * Math.PI * 2;
    const warmShift = rand();
    const r = Math.round(112 + warmShift * 42);
    const g = Math.round(85 + warmShift * 34);
    const b = Math.round(62 + warmShift * 26);
    const col = `rgba(${r}, ${g}, ${b}, ${0.22 + rand() * 0.22})`;
    const bVal = Math.round(125 + warmShift * 55);
    const bCol = `rgba(${bVal}, ${bVal}, ${bVal}, 0.35)`;

    const drawBand = (ctx: CanvasRenderingContext2D, strokeStyle: string, offsetX: number) => {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let y = -24; y <= size + 24; y += 24) {
        const u = (y / size) * Math.PI * 2 * freq + phase;
        const px = x0 + offsetX + Math.sin(u) * sway;
        if (y === -24) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    };

    for (const ox of [-size, 0, size]) {
      drawBand(cctx, col, ox);
      drawBand(bctx, bCol, ox);
    }
  }

  // Layer 2: Crisp longitudinal bark ridges and warm-umber furrows (wrapped vertically & horizontally)
  for (let i = 0; i < 240; i++) {
    const x0 = rand() * size;
    const width = 3.0 + rand() * 11.5;
    const isRidge = rand() > 0.42;
    const sway = (rand() - 0.5) * 42;
    const freq = 1 + Math.floor(rand() * 3);
    const phase = rand() * Math.PI * 2;

    const drawStroke = (
      ctx: CanvasRenderingContext2D,
      strokeStyle: string,
      lw: number,
      offsetX: number,
      shiftX = 0
    ) => {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let y = -20; y <= size + 20; y += 20) {
        const u = (y / size) * Math.PI * 2 * freq + phase;
        const px = x0 + offsetX + shiftX + Math.sin(u) * sway;
        if (y === -20) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    };

    if (isRidge) {
      const col = `rgba(${148 + Math.floor(rand() * 38)}, ${116 + Math.floor(rand() * 32)}, ${86 + Math.floor(rand() * 24)}, ${0.38 + rand() * 0.30})`;
      const hiCol = `rgba(${176 + Math.floor(rand() * 28)}, ${144 + Math.floor(rand() * 24)}, ${110 + Math.floor(rand() * 20)}, ${0.24 + rand() * 0.18})`;
      const bVal = 180 + Math.floor(rand() * 68);
      const bCol = `rgba(${bVal}, ${bVal}, ${bVal}, 0.62)`;
      for (const ox of [-size, 0, size]) {
        drawStroke(cctx, col, width, ox);
        drawStroke(cctx, hiCol, Math.max(1.5, width * 0.42), ox, -width * 0.25);
        drawStroke(bctx, bCol, width, ox);
      }
    } else {
      const col = `rgba(${56 + Math.floor(rand() * 24)}, ${41 + Math.floor(rand() * 18)}, ${30 + Math.floor(rand() * 14)}, ${0.46 + rand() * 0.30})`;
      const bVal = 24 + Math.floor(rand() * 42);
      const bCol = `rgba(${bVal}, ${bVal}, ${bVal}, 0.68)`;
      for (const ox of [-size, 0, size]) {
        drawStroke(cctx, col, width * 0.85, ox);
        drawStroke(bctx, bCol, width * 0.85, ox);
      }
    }
  }

  // Layer 3: Subtle horizontal gnarled bark rings, cross-cracks & organic knots
  for (let i = 0; i < 110; i++) {
    const y = rand() * size;
    const x = rand() * size;
    const len = 24 + rand() * 88;
    const bend = (rand() - 0.5) * 10;
    cctx.strokeStyle = `rgba(60, 44, 32, ${0.18 + rand() * 0.22})`;
    cctx.lineWidth = 1.8 + rand() * 3.4;
    cctx.beginPath();
    cctx.moveTo(x, y);
    cctx.quadraticCurveTo(x + len * 0.5, y + bend, x + len, y);
    cctx.stroke();

    // Soft warm highlight just below horizontal bark crease
    cctx.strokeStyle = `rgba(170, 140, 108, ${0.12 + rand() * 0.12})`;
    cctx.lineWidth = 1.4;
    cctx.beginPath();
    cctx.moveTo(x, y + 2.5);
    cctx.quadraticCurveTo(x + len * 0.5, y + bend + 2.5, x + len, y + 2.5);
    cctx.stroke();

    bctx.strokeStyle = 'rgba(48, 48, 48, 0.38)';
    bctx.lineWidth = 2.4;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.quadraticCurveTo(x + len * 0.5, y + bend, x + len, y);
    bctx.stroke();
  }

  // Layer 4: Soft weathered warm-gray bark patches & delicate tropical moss/lichen
  for (let i = 0; i < 55; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 14 + rand() * 38;
    const ry = 22 + rand() * 54;
    const isMoss = rand() > 0.45;
    const grad = cctx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    if (isMoss) {
      grad.addColorStop(0, `rgba(92, 110, 64, ${0.14 + rand() * 0.12})`);
      grad.addColorStop(1, 'rgba(92, 110, 64, 0)');
    } else {
      grad.addColorStop(0, `rgba(154, 140, 122, ${0.12 + rand() * 0.12})`);
      grad.addColorStop(1, 'rgba(154, 140, 122, 0)');
    }
    cctx.fillStyle = grad;
    cctx.beginPath();
    cctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    cctx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

/**
 * Generates a crisp alpha-cutout feathery bipinnate leaf-cluster texture
 * modeled after Samanea saman (Giant Rain Tree / Chamchuri) foliage.
 */
function createRainTreeLeafTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(91823);

  ctx.clearRect(0, 0, size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Fine radiating twigs inside the cluster
  const frondCount = 19;
  const fronds: Array<{ angle: number; len: number; curve: number }> = [];
  for (let f = 0; f < frondCount; f++) {
    const baseAngle = (f / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const len = size * (0.29 + rand() * 0.17);
    const curve = (rand() - 0.5) * 0.35;
    fronds.push({ angle: baseAngle, len, curve });

    ctx.strokeStyle = '#5c522c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const mx = cx + Math.cos(baseAngle + curve * 0.5) * len * 0.55;
    const my = cy + Math.sin(baseAngle + curve * 0.5) * len * 0.55;
    const ex = cx + Math.cos(baseAngle + curve) * len;
    const ey = cy + Math.sin(baseAngle + curve) * len;
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();
  }

  // Helper to draw a single oblong Samanea saman leaflet with subtle vein highlight
  const drawLeaflet = (x: number, y: number, ang: number, rx: number, ry: number, shade: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);

    // Luminous fresh tropical leaf base (high value so instanceColor tinting stays bright and sunlit)
    const r = Math.round(145 + shade * 88);
    const g = Math.round(196 + shade * 59);
    const b = Math.round(112 + shade * 56);
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle sunlit upper highlight edge for crisp tropical leaf texture
    ctx.fillStyle = `rgba(${Math.min(255, r + 32)}, ${Math.min(255, g + 26)}, ${Math.min(255, b + 14)}, 0.55)`;
    ctx.beginPath();
    ctx.ellipse(rx * 0.12, -ry * 0.16, rx * 0.62, ry * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  // Layer 1: Deeper shaded core leaflets for lush fullness (no empty holes inside the cluster)
  for (let i = 0; i < 110; i++) {
    const a = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * size * 0.28;
    const lx = cx + Math.cos(a) * dist;
    const ly = cy + Math.sin(a) * dist;
    const rx = 11 + rand() * 8;
    const ry = 5.5 + rand() * 3.8;
    drawLeaflet(lx, ly, a + (rand() - 0.5) * 1.1, rx, ry, 0.12 + rand() * 0.34);
  }

  // Layer 2: Bipinnate paired leaflets along each radiating frond stem
  for (const frond of fronds) {
    const pairs = 6 + Math.floor(rand() * 4);
    for (let p = 1; p <= pairs; p++) {
      const t = p / pairs;
      const stemAng = frond.angle + frond.curve * t;
      const sx = cx + Math.cos(stemAng) * frond.len * t;
      const sy = cy + Math.sin(stemAng) * frond.len * t;
      const taper = 1.0 - t * 0.32;
      const rx = (11.5 + rand() * 5.0) * taper;
      const ry = (5.2 + rand() * 2.4) * taper;

      for (const side of [-1, 1]) {
        const leafAng = stemAng + side * (0.72 + (rand() - 0.5) * 0.25);
        const ox = sx + Math.cos(leafAng) * rx * 0.72;
        const oy = sy + Math.sin(leafAng) * rx * 0.72;
        const shade = 0.28 + t * 0.46 + (rand() - 0.3) * 0.26;
        drawLeaflet(ox, oy, leafAng, rx, ry, THREE.MathUtils.clamp(shade, 0.08, 1.0));
      }
    }
    // Terminal tip leaflet
    const tipAng = frond.angle + frond.curve;
    const tx = cx + Math.cos(tipAng) * (frond.len + 4);
    const ty = cy + Math.sin(tipAng) * (frond.len + 4);
    drawLeaflet(tx, ty, tipAng, 9.5, 4.6, 0.72 + rand() * 0.25);
  }

  // Layer 3: Sunlit top accent leaflets scattered for rich micro-detail
  for (let i = 0; i < 65; i++) {
    const a = rand() * Math.PI * 2;
    const dist = (0.12 + rand() * 0.32) * size;
    const lx = cx + Math.cos(a) * dist;
    const ly = cy + Math.sin(a) * dist;
    drawLeaflet(lx, ly, a + (rand() - 0.5) * 1.4, 9 + rand() * 6, 4.4 + rand() * 2.6, 0.58 + rand() * 0.4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a 4-plane crossed & gently cupped foliage sprig geometry with
 * outward-upward spherical normals so dense instanced leaf clusters shade
 * smoothly like a rich organic umbrella canopy rather than flat cards.
 */
function createLeafClusterSprigGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const addPlane = (rotX: number, rotY: number, rotZ: number, scaleX: number, scaleY: number, offsetY: number) => {
    const g = new THREE.PlaneGeometry(scaleX, scaleY, 1, 1);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ'));
    m.compose(new THREE.Vector3(0, offsetY, 0), q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    parts.push(g);
  };

  // 1. Wide horizontal umbrella layer (dominant from above & below)
  addPlane(-Math.PI * 0.5 + 0.08, 0.15, 0.06, 1.16, 1.16, 0.08);
  // 2. Two angled intersecting foliage planes for full 3D volume from all viewing angles
  addPlane(-Math.PI * 0.25, 0.25, 0.08, 1.04, 0.90, -0.02);
  addPlane(-Math.PI * 0.25, 0.25 + Math.PI * 0.5, -0.06, 1.04, 0.90, -0.02);

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    throw new Error('Failed to merge foliage sprig geometry');
  }

  // Smooth outward-and-upward spherical foliage normals for soft volumetric lighting
  const pos = merged.attributes.position as THREE.BufferAttribute;
  const norm = merged.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i) + 0.72, pos.getZ(i)).normalize();
    norm.setXYZ(i, v.x, v.y, v.z);
  }
  norm.needsUpdate = true;
  return merged;
}

interface LimbShapeOptions {
  taperPower?: number;
  collarFlare?: number;
  groundFlareY?: number;
  groundFlareHeight?: number;
  groundFlareAmount?: number;
  rootLobeCount?: number;
  pinchTip?: boolean;
}

/**
 * Creates a gnarled, fluted organic bark limb geometry along a Catmull-Rom curve
 * with proportional UVs, sculpted bark ridges, optional ground-level root flare,
 * and subtle warm-to-crevice vertex color variation.
 */
function createGnarledLimbGeometry(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  segs: number,
  radSegs: number,
  fluteStrength: number,
  seed: number,
  opts: LimbShapeOptions = {}
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
  const length = curve.getLength();
  const geo = new THREE.TubeGeometry(curve, segs, 1.0, radSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const frames = curve.computeFrenetFrames(segs, false);

  const avgCircumference = Math.PI * (radiusStart + radiusEnd);
  const uTiles = Math.max(1, Math.round(avgCircumference / 2.0));
  const vTiles = Math.max(1, length / 2.8);

  const taperPower = opts.taperPower ?? 0.86;
  const collarFlare = opts.collarFlare ?? 0;
  const groundFlareY = opts.groundFlareY;
  const groundFlareHeight = opts.groundFlareHeight ?? 3.2;
  const groundFlareAmount = opts.groundFlareAmount ?? 0.32;
  const rootLobeCount = opts.rootLobeCount ?? 6;
  const pinchTip = opts.pinchTip ?? false;

  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const center = curve.getPointAt(u);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Smooth branch-collar flare: tuck u=0 cap inside parent core, swell naturally at wall (u≈0.06), then taper cleanly
    let collarScale = 1.0;
    if (collarFlare > 0) {
      if (u < 0.06) {
        collarScale = THREE.MathUtils.lerp(0.52, 1.0 + collarFlare, u / 0.06);
      } else {
        const tCollar = Math.min(1, (u - 0.06) / 0.16);
        collarScale = 1.0 + collarFlare * Math.pow(1 - tCollar, 2.0);
      }
    }

    // Gentle concave root flare anchored at actual sandy ground level (y ≈ 1.38)
    let groundT = 0;
    if (groundFlareY !== undefined) {
      const hAbove = Math.max(0, center.y - groundFlareY);
      groundT = Math.pow(Math.max(0, 1 - hAbove / groundFlareHeight), 2.1);
    }

    // Smooth organic tip pinch on canopy branches so tips taper naturally into foliage
    let tipScale = 1.0;
    if (pinchTip && u > 0.90) {
      const tTip = (u - 0.90) / 0.10;
      tipScale = THREE.MathUtils.lerp(1.0, 0.24, tTip * tTip);
    }

    const r =
      THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(u, taperPower)) *
      (collarScale + groundT * groundFlareAmount) *
      tipScale;

    // Subtle organic knot/burl swell along the limb
    const knot =
      1.0 +
      Math.sin(u * Math.PI * 5.0 + seed) * 0.045 +
      Math.cos(u * Math.PI * 9.0 + seed * 1.4) * 0.024;

    for (let j = 0; j <= radSegs; j++) {
      const idx = i * (radSegs + 1) + j;
      const ang = (j / radSegs) * Math.PI * 2;

      // Multi-harmonic longitudinal bark ridges + soft spiral twist
      const ridgeWave =
        Math.sin(ang * 5 + u * 3.4 + seed) * 0.56 +
        Math.cos(ang * 3 - u * 5.2 + seed * 1.7) * 0.28 +
        Math.sin(ang * 9 + u * 6.5 - seed * 0.8) * 0.24;

      // Soft root buttress lobes flaring smoothly into the sand at ground level
      const rootLobe =
        groundT > 0.001
          ? groundT *
            groundFlareAmount *
            0.38 *
            (0.5 + 0.5 * Math.cos(ang * rootLobeCount + seed * 0.6))
          : 0;

      const flutes = 1.0 + fluteStrength * ridgeWave + rootLobe;
      const localR = r * knot * flutes;

      const cosAng = -Math.cos(ang);
      const sinAng = Math.sin(ang);
      const ox = N.x * cosAng + B.x * sinAng;
      const oy = N.y * cosAng + B.y * sinAng;
      const oz = N.z * cosAng + B.z * sinAng;

      const vx = center.x + ox * localR;
      const vy = center.y + oy * localR;
      const vz = center.z + oz * localR;
      pos.setXYZ(idx, vx, vy, vz);
      uv.setXY(idx, (j / radSegs) * uTiles, u * vTiles);

      // Subtle warm bark vertex shading: slightly warmer on ridges & upper faces, richer in crevices & damp root base
      const upShade = THREE.MathUtils.clamp(oy * 0.12, -0.09, 0.11);
      const ridgeShade = ridgeWave * 0.075;
      const dampBase = groundFlareY !== undefined ? groundT * 0.11 : 0;
      const shade = THREE.MathUtils.clamp(0.96 + upShade + ridgeShade - dampBase, 0.76, 1.12);
      colors[idx * 3] = Math.min(1.0, shade * 1.03);
      colors[idx * 3 + 1] = Math.min(1.0, shade * 0.99);
      colors[idx * 3 + 2] = Math.min(1.0, shade * 0.94);
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Returns the minimum safe Y height for any branch or low foliage at local (x, z)
 * so all 6 treehouse rooms, roofs, stairs, and rope bridges stay 100% unobstructed.
 */
function getMinClearanceY(x: number, z: number): number {
  // Room 5 (Canopy Lookout, floor 9.6m, roof peak 15.3m)
  if (x > -10.5 && x < -2.0 && z > -18.2 && z < -9.8) return 16.4;
  // Room 6 (Cliffside Gazebo, floor 9.6m, roof peak 15.3m)
  if (x > 4.2 && x < 12.6 && z > -18.0 && z < -9.6) return 16.4;
  // Room 4 (Banyan Heart, floor 6.8m, roof peak 12.3m)
  if (x > -4.4 && x < 5.6 && z > -25.2 && z < -16.4) return 13.8;
  // Room 2 (Bamboo Study, floor 5.8m, roof peak 11.2m)
  if (x > -18.4 && x < -8.5 && z > -13.9 && z < -5.3) return 13.2;
  // Room 3 (Lagoon Veranda, floor 4.2m, roof peak 9.4m)
  if (x > 3.2 && x < 13.4 && z > -5.4 && z < 3.4) return 12.0;
  // Room 1 (Beach Pavilion, floor 2.8m, roof peak 8.2m)
  if (x > -11.0 && x < 0.6 && z > -5.9 && z < 3.5) return 11.5;
  return 11.4;
}

/**
 * Builds a massive, ancient Giant Rain Tree (Samanea saman / Chamchuri) structurally
 * integrated with the 6-room coastal treehouse:
 * 1. Colossal central trunk anchored in the heart of the complex with gentle ground-level root flare.
 * 2. Organic, naturally tapered cabin-cradling boughs that support Rooms 2, 3, 4, 5, and 6
 *    from underneath and sweep upward beside their outer balcony corners.
 * 3. Sturdy secondary trunks rising cleanly through/beside outer balcony corners.
 * 4. Broad, dense, sunlit tropical green umbrella crown (~1,700 fine leaf clusters).
 */
export function buildGiantRainTree(parentGroup: THREE.Group, colliders: ColliderBox[]): void {
  const rand = mulberry32(202607);
  const barkGeos: THREE.BufferGeometry[] = [];
  const leafAnchors: Array<{ pos: THREE.Vector3; radius: number; weight: number }> = [];

  const pushLimb = (
    pts: THREE.Vector3[],
    r0: number,
    r1: number,
    segs = 14,
    radSegs = 10,
    flute = 0.09,
    seed = rand() * 50,
    opts?: LimbShapeOptions
  ) => {
    barkGeos.push(createGnarledLimbGeometry(pts, r0, r1, segs, radSegs, flute, seed, opts));
  };

  // Colossal central ancient trunk rising right through the heart of the 6-room complex
  const tx = 0.6;
  const tz = -11.6;
  const groundY = 1.38; // Flat sandy terrace height beneath the treehouse

  // ── 1. MASSIVE CENTRAL TRUNK & GENTLE GROUND-LEVEL ROOT FLARE ──
  // Terminates naturally inside the crown crotch (y ≈ 14.0) where massive twisting crown boughs divide
  pushLimb(
    [
      new THREE.Vector3(tx, 0.0, tz),
      new THREE.Vector3(tx + 0.16, 3.8, tz - 0.12),
      new THREE.Vector3(tx - 0.14, 8.6, tz - 0.18),
      new THREE.Vector3(tx + 0.12, 12.2, tz - 0.04),
      new THREE.Vector3(tx + 0.04, 14.0, tz + 0.04),
    ],
    2.10,
    1.36,
    28,
    24,
    0.09,
    1.1,
    {
      taperPower: 0.90,
      groundFlareY: groundY,
      groundFlareHeight: 3.3,
      groundFlareAmount: 0.28,
      rootLobeCount: 7,
    }
  );

  // 7 gentle, organic surface roots emerging from inside the trunk flare and curving smoothly into the sand
  // (upper ends stay hidden inside the trunk core; outer tips bury cleanly underground, clear of stairs & decks)
  const centralRootAngles = [0.62, 1.48, 2.28, 3.08, 3.92, 4.78, 5.58];
  for (let i = 0; i < centralRootAngles.length; i++) {
    const a = centralRootAngles[i];
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const swayA = a + (i % 2 === 0 ? 0.14 : -0.13);
    const reach = 3.05 + (i % 3) * 0.28;

    pushLimb(
      [
        // Anchored cleanly inside the trunk core so no top edge ever protrudes
        new THREE.Vector3(tx + cosA * 0.35, groundY + 1.45, tz + sinA * 0.35),
        // Sweeps out smoothly through the lower root flare
        new THREE.Vector3(tx + cosA * 1.65, groundY + 0.56, tz + sinA * 1.65),
        // Hugs the sandy ground with gentle organic lateral curve
        new THREE.Vector3(tx + Math.cos(swayA) * (reach * 0.78), groundY + 0.06, tz + Math.sin(swayA) * (reach * 0.78)),
        // Tapers cleanly down well below the sand surface
        new THREE.Vector3(tx + Math.cos(swayA) * reach, groundY - 0.85, tz + Math.sin(swayA) * reach),
      ],
      0.52,
      0.08,
      16,
      10,
      0.065,
      2.5 + i * 1.7,
      { taperPower: 0.72 }
    );
  }

  // ── 2. SECONDARY TRUNKS INTEGRATED INTO OUTER BALCONY CORNERS ──
  // A. West Balcony Trunk: rises cleanly through Room 2's front-west balcony corner (-16.8, -6.8)
  pushLimb(
    [
      new THREE.Vector3(-16.9, 0.2, -6.7),
      new THREE.Vector3(-16.8, 5.8, -6.8),
      new THREE.Vector3(-16.4, 11.4, -8.8),
      new THREE.Vector3(-15.5, 14.6, -10.8),
      new THREE.Vector3(-17.4, 16.4, -12.6),
      new THREE.Vector3(-19.8, 17.8, -12.0),
    ],
    0.74,
    0.16,
    24,
    12,
    0.09,
    4.3,
    { groundFlareY: groundY, groundFlareHeight: 2.2, groundFlareAmount: 0.26, rootLobeCount: 5, pinchTip: true }
  );
  pushLimb(
    [
      new THREE.Vector3(-16.9, groundY + 1.2, -6.7),
      new THREE.Vector3(-17.8, groundY + 0.32, -6.1),
      new THREE.Vector3(-18.9, groundY - 0.72, -5.4),
    ],
    0.32,
    0.07,
    10,
    8,
    0.06,
    11.1,
    { taperPower: 0.75 }
  );
  pushLimb(
    [
      new THREE.Vector3(-16.9, groundY + 1.2, -6.9),
      new THREE.Vector3(-17.7, groundY + 0.30, -7.6),
      new THREE.Vector3(-18.7, groundY - 0.72, -8.4),
    ],
    0.30,
    0.07,
    10,
    8,
    0.06,
    12.4,
    { taperPower: 0.75 }
  );

  // B. East Balcony Trunk: rises through Room 3's back-east balcony corner (11.9, -4.0)
  //    and curves north-upward to cradle & hug Room 6's outer front-east corner (11.85, -10.7)
  pushLimb(
    [
      new THREE.Vector3(12.0, 0.2, -3.9),
      new THREE.Vector3(11.9, 4.3, -4.0),
      new THREE.Vector3(12.0, 7.6, -7.4),
      new THREE.Vector3(11.85, 9.8, -10.7),
      new THREE.Vector3(12.9, 14.2, -11.8),
      new THREE.Vector3(15.2, 16.4, -10.8),
      new THREE.Vector3(17.8, 17.9, -12.6),
    ],
    0.74,
    0.15,
    26,
    12,
    0.09,
    7.7,
    { groundFlareY: groundY, groundFlareHeight: 2.2, groundFlareAmount: 0.26, rootLobeCount: 5, pinchTip: true }
  );
  pushLimb(
    [
      new THREE.Vector3(12.0, groundY + 1.15, -3.9),
      new THREE.Vector3(12.9, groundY + 0.30, -3.3),
      new THREE.Vector3(14.0, groundY - 0.72, -2.6),
    ],
    0.32,
    0.07,
    10,
    8,
    0.06,
    13.2,
    { taperPower: 0.75 }
  );
  pushLimb(
    [
      new THREE.Vector3(12.1, groundY + 1.15, -4.1),
      new THREE.Vector3(12.9, groundY + 0.30, -4.7),
      new THREE.Vector3(14.1, groundY - 0.72, -5.4),
    ],
    0.30,
    0.07,
    10,
    8,
    0.06,
    14.6,
    { taperPower: 0.75 }
  );

  // C. Front-West Pavilion Corner Trunk: rises cleanly through Room 1's back-west outer corner (-9.5, -4.5)
  pushLimb(
    [
      new THREE.Vector3(-9.5, 0.2, -4.5),
      new THREE.Vector3(-9.5, 3.2, -4.5),
      new THREE.Vector3(-10.8, 7.6, -4.8),
      new THREE.Vector3(-13.4, 12.2, -4.2),
      new THREE.Vector3(-15.8, 14.8, -2.6),
      new THREE.Vector3(-18.6, 16.4, -3.8),
      new THREE.Vector3(-20.8, 18.0, -2.4),
    ],
    0.60,
    0.14,
    24,
    12,
    0.085,
    9.2,
    { groundFlareY: groundY, groundFlareHeight: 1.9, groundFlareAmount: 0.22, rootLobeCount: 5, pinchTip: true }
  );
  pushLimb(
    [
      new THREE.Vector3(-9.5, groundY + 1.0, -4.5),
      new THREE.Vector3(-10.3, groundY + 0.24, -4.0),
      new THREE.Vector3(-11.2, groundY - 0.72, -3.5),
    ],
    0.26,
    0.06,
    9,
    7,
    0.06,
    15.8,
    { taperPower: 0.75 }
  );

  // ── 3. CABIN-CRADLING STRUCTURAL BOUGHS (organic tapered limbs supporting Rooms 2, 3, 4, 5, 6) ──
  const structuralBoughs: Array<{
    pts: THREE.Vector3[];
    r0: number;
    r1: number;
    addCanopyTip?: boolean;
    segs?: number;
    radSegs?: number;
    flute?: number;
    opts?: LimbShapeOptions;
  }> = [
    // Bough 1A: Great West Diagonal Bough — cradles Room 5 (Canopy Lookout, floorY=9.6) directly underneath
    //           and rises cleanly beside its back-west balcony corner (-9.85, -17.1) into the crown!
    {
      pts: [
        new THREE.Vector3(tx, 5.65, tz - 0.15),
        new THREE.Vector3(-2.6, 7.4, -12.7),
        new THREE.Vector3(-6.2, 8.70, -14.0),
        new THREE.Vector3(-9.85, 9.5, -17.1),
        new THREE.Vector3(-13.8, 13.8, -19.0),
        new THREE.Vector3(-18.6, 17.2, -20.2),
      ],
      r0: 1.02,
      r1: 0.24,
      addCanopyTip: true,
      segs: 24,
      radSegs: 13,
      flute: 0.085,
      opts: { taperPower: 0.76, collarFlare: 0.12 },
    },
    // Bough 1B: Companion Front-West Cradle Fork under Room 5's front deck, rising cleanly outside front-west corner (-10.0, -10.8)
    {
      pts: [
        new THREE.Vector3(-2.8, 7.3, -12.5),
        new THREE.Vector3(-6.4, 8.65, -11.7),
        new THREE.Vector3(-10.05, 9.6, -10.8),
        new THREE.Vector3(-13.6, 14.2, -10.0),
        new THREE.Vector3(-17.8, 17.0, -9.2),
      ],
      r0: 0.66,
      r1: 0.20,
      addCanopyTip: true,
      segs: 22,
      radSegs: 12,
      flute: 0.085,
      opts: { taperPower: 0.76, collarFlare: 0.10 },
    },
    // Bough 2A: Great East Diagonal Bough — cradles Room 6 (Cliffside Gazebo, floorY=9.6) directly underneath
    //           and rises cleanly beside its back-east balcony corner (12.05, -16.8) into the crown!
    {
      pts: [
        new THREE.Vector3(tx, 5.65, tz - 0.15),
        new THREE.Vector3(4.2, 7.5, -12.8),
        new THREE.Vector3(8.4, 8.72, -13.8),
        new THREE.Vector3(12.05, 9.6, -16.8),
        new THREE.Vector3(15.8, 14.0, -18.2),
        new THREE.Vector3(20.4, 17.2, -19.0),
      ],
      r0: 1.02,
      r1: 0.24,
      addCanopyTip: true,
      segs: 24,
      radSegs: 13,
      flute: 0.085,
      opts: { taperPower: 0.76, collarFlare: 0.12 },
    },
    // Bough 2B: Companion Front-East Cradle Fork under Room 6's front deck, sweeping cleanly outside its east rim
    {
      pts: [
        new THREE.Vector3(4.4, 7.5, -12.5),
        new THREE.Vector3(8.2, 8.68, -11.6),
        new THREE.Vector3(12.1, 9.7, -12.6),
        new THREE.Vector3(16.2, 14.2, -11.4),
        new THREE.Vector3(21.0, 17.2, -9.4),
      ],
      r0: 0.64,
      r1: 0.20,
      addCanopyTip: true,
      segs: 22,
      radSegs: 12,
      flute: 0.085,
      opts: { taperPower: 0.76, collarFlare: 0.10 },
    },
    // Bough 3: Mid-West Cradling Bough — emerges cleanly from trunk core, swoops with a graceful living-oak
    //          S-curve and gradual taper underneath Room 2 (Bamboo Study, floorY=5.8) into the canopy
    {
      pts: [
        new THREE.Vector3(tx, 3.60, tz - 0.10),
        new THREE.Vector3(-1.9, 3.74, -11.35),
        new THREE.Vector3(-5.2, 3.34, -10.50),
        new THREE.Vector3(-9.2, 4.16, -9.70),
        new THREE.Vector3(-13.4, 5.10, -9.80),
        new THREE.Vector3(-17.6, 6.12, -10.10),
        new THREE.Vector3(-20.4, 11.4, -10.40),
        new THREE.Vector3(-22.8, 16.4, -10.00),
      ],
      r0: 0.74,
      r1: 0.16,
      addCanopyTip: true,
      segs: 34,
      radSegs: 16,
      flute: 0.085,
      opts: { taperPower: 0.58, collarFlare: 0.18 },
    },
    // Bough 4: Mid-East Cradling Bough — emerges cleanly from trunk core, curves gracefully east then southeast
    //          well clear of Stairs B & D, tapering organically to cradle underneath Room 3 (Lagoon Veranda, floorY=4.2)
    {
      pts: [
        new THREE.Vector3(tx, 3.55, tz + 0.05),
        new THREE.Vector3(2.4, 3.68, -10.80),
        new THREE.Vector3(5.0, 3.06, -8.80),
        new THREE.Vector3(7.6, 3.24, -5.40),
        new THREE.Vector3(9.6, 3.62, -1.60),
        new THREE.Vector3(12.6, 4.60, 2.15),
        new THREE.Vector3(15.6, 11.0, 3.10),
        new THREE.Vector3(17.8, 16.2, 3.80),
      ],
      r0: 0.72,
      r1: 0.16,
      addCanopyTip: true,
      segs: 34,
      radSegs: 16,
      flute: 0.085,
      opts: { taperPower: 0.58, collarFlare: 0.18 },
    },
    // Bough 5: Rear Hub Cradling Bough — sweeps north from central trunk directly underneath Room 4 (Banyan Heart, floorY=6.8)
    //          and rises cleanly behind its back railing (0.6, -24.3) into the crown
    {
      pts: [
        new THREE.Vector3(tx, 4.4, tz - 0.15),
        new THREE.Vector3(0.6, 5.4, -16.2),
        new THREE.Vector3(0.6, 6.08, -20.8),
        new THREE.Vector3(0.6, 7.2, -24.35),
        new THREE.Vector3(0.6, 13.6, -26.4),
        new THREE.Vector3(0.6, 17.8, -28.2),
      ],
      r0: 0.90,
      r1: 0.22,
      addCanopyTip: true,
      segs: 24,
      radSegs: 13,
      flute: 0.085,
      opts: { taperPower: 0.76, collarFlare: 0.14 },
    },
  ];

  // ── 4. HIGH UMBRELLA CROWN PRIMARY BOUGHS (gnarled, sinuous, twisting live-oak / rain-tree boughs above all 6 rooms) ──
  const crownBoughs: Array<{
    pts: THREE.Vector3[];
    r0: number;
    r1: number;
    segs?: number;
    radSegs?: number;
    flute?: number;
    opts?: LimbShapeOptions;
  }> = [
    // 1. Great South-West Sweeping Bough (bold S-curve & heavy oak arch-dip over Room 1 & western beach)
    {
      pts: [
        new THREE.Vector3(tx - 0.15, 12.6, tz + 0.25),
        new THREE.Vector3(-2.6, 14.8, -9.8),
        new THREE.Vector3(-6.4, 16.4, -7.2),
        new THREE.Vector3(-10.2, 15.2, -5.0),
        new THREE.Vector3(-14.2, 16.9, -2.0),
        new THREE.Vector3(-18.0, 16.5, 0.8),
        new THREE.Vector3(-21.6, 18.6, 2.8),
      ],
      r0: 1.06,
      r1: 0.13,
      segs: 34,
      radSegs: 13,
      flute: 0.105,
    },
    // 2. Great Due-West Gnarled Bough (muscular elbow & sinuous weave far to the west)
    {
      pts: [
        new THREE.Vector3(tx - 0.25, 13.0, tz + 0.05),
        new THREE.Vector3(-3.2, 15.6, -10.8),
        new THREE.Vector3(-7.4, 17.7, -11.9),
        new THREE.Vector3(-11.8, 16.8, -9.8),
        new THREE.Vector3(-15.6, 18.1, -11.6),
        new THREE.Vector3(-19.4, 17.3, -10.0),
        new THREE.Vector3(-22.8, 19.0, -9.2),
      ],
      r0: 1.04,
      r1: 0.13,
      segs: 34,
      radSegs: 13,
      flute: 0.105,
    },
    // 3. North-West High Arching Bough (arches cleanly above Room 5's 15.3m roof, then dips & curls)
    {
      pts: [
        new THREE.Vector3(tx - 0.2, 13.3, tz - 0.2),
        new THREE.Vector3(-2.8, 16.5, -13.6),
        new THREE.Vector3(-6.4, 18.5, -15.6),
        new THREE.Vector3(-10.6, 17.6, -18.0),
        new THREE.Vector3(-14.6, 19.0, -20.6),
        new THREE.Vector3(-18.4, 19.8, -23.4),
      ],
      r0: 0.98,
      r1: 0.13,
      segs: 30,
      radSegs: 12,
      flute: 0.10,
    },
    // 4. South Front-Center Sinuous Bough (twists boldly forward over courtyard & pier approach)
    {
      pts: [
        new THREE.Vector3(tx + 0.05, 12.9, tz + 0.35),
        new THREE.Vector3(1.5, 15.0, -8.4),
        new THREE.Vector3(-0.9, 16.3, -4.8),
        new THREE.Vector3(-2.4, 15.4, -0.8),
        new THREE.Vector3(-0.8, 16.9, 2.8),
        new THREE.Vector3(-2.2, 18.3, 5.8),
      ],
      r0: 0.96,
      r1: 0.12,
      segs: 30,
      radSegs: 12,
      flute: 0.10,
    },
    // 5. South-East Sweeping Bough (heavy live-oak arch & dip over Room 3 & eastern lagoon)
    {
      pts: [
        new THREE.Vector3(tx + 0.25, 12.7, tz + 0.3),
        new THREE.Vector3(3.8, 14.9, -9.2),
        new THREE.Vector3(7.4, 16.1, -5.8),
        new THREE.Vector3(10.0, 14.9, -2.0),
        new THREE.Vector3(12.8, 16.7, 1.4),
        new THREE.Vector3(15.6, 18.4, 4.4),
      ],
      r0: 1.00,
      r1: 0.13,
      segs: 32,
      radSegs: 13,
      flute: 0.105,
    },
    // 6. Great Due-East Gnarled Bough (arches high above Room 6, dips & weaves outward)
    {
      pts: [
        new THREE.Vector3(tx + 0.3, 13.1, tz),
        new THREE.Vector3(4.2, 16.1, -11.0),
        new THREE.Vector3(8.6, 18.0, -12.1),
        new THREE.Vector3(13.0, 16.9, -10.2),
        new THREE.Vector3(17.2, 18.2, -11.8),
        new THREE.Vector3(20.4, 17.6, -10.4),
        new THREE.Vector3(22.6, 19.2, -9.6),
      ],
      r0: 1.02,
      r1: 0.13,
      segs: 34,
      radSegs: 13,
      flute: 0.105,
    },
    // 7. North-East High Arching Bough
    {
      pts: [
        new THREE.Vector3(tx + 0.25, 13.3, tz - 0.2),
        new THREE.Vector3(3.8, 16.3, -14.8),
        new THREE.Vector3(7.8, 18.3, -18.2),
        new THREE.Vector3(11.8, 17.5, -21.2),
        new THREE.Vector3(15.4, 19.0, -24.4),
        new THREE.Vector3(18.6, 19.8, -27.0),
      ],
      r0: 0.94,
      r1: 0.12,
      segs: 30,
      radSegs: 12,
      flute: 0.10,
    },
    // 8. High Central-West Twisting Crown Leader (replaces vertical pole; snakes up & arches west-southwest)
    {
      pts: [
        new THREE.Vector3(tx - 0.2, 13.0, tz + 0.1),
        new THREE.Vector3(-0.6, 15.6, -10.4),
        new THREE.Vector3(-2.6, 17.9, -8.4),
        new THREE.Vector3(-5.8, 19.6, -6.0),
        new THREE.Vector3(-9.2, 18.8, -3.4),
        new THREE.Vector3(-12.6, 20.6, -0.8),
      ],
      r0: 0.94,
      r1: 0.12,
      segs: 32,
      radSegs: 12,
      flute: 0.10,
    },
    // 9. High Central-East Twisting Crown Leader (partner crown leader twisting up & east)
    {
      pts: [
        new THREE.Vector3(tx + 0.25, 13.1, tz - 0.05),
        new THREE.Vector3(1.8, 15.8, -11.4),
        new THREE.Vector3(3.8, 18.1, -10.2),
        new THREE.Vector3(7.2, 19.8, -8.8),
        new THREE.Vector3(11.2, 19.0, -7.4),
        new THREE.Vector3(15.2, 20.8, -5.6),
      ],
      r0: 0.92,
      r1: 0.12,
      segs: 32,
      radSegs: 12,
      flute: 0.10,
    },
    // 10. High Central-North Crown Leader (domed umbrella loft curving north over Room 4)
    {
      pts: [
        new THREE.Vector3(tx, 13.2, tz - 0.15),
        new THREE.Vector3(1.4, 16.2, -14.2),
        new THREE.Vector3(-0.6, 18.7, -17.6),
        new THREE.Vector3(1.2, 20.4, -21.4),
        new THREE.Vector3(-0.8, 21.2, -26.2),
      ],
      r0: 0.88,
      r1: 0.12,
      segs: 28,
      radSegs: 11,
      flute: 0.095,
    },
    // 11. High Central-South Crown Leader (domed umbrella loft twisting forward-upward)
    {
      pts: [
        new THREE.Vector3(tx, 13.3, tz + 0.15),
        new THREE.Vector3(-0.8, 16.4, -9.2),
        new THREE.Vector3(1.1, 19.1, -5.6),
        new THREE.Vector3(-1.2, 20.5, -1.8),
        new THREE.Vector3(-3.0, 21.4, 2.2),
      ],
      r0: 0.86,
      r1: 0.11,
      segs: 28,
      radSegs: 11,
      flute: 0.095,
    },
  ];

  // Enforce strict cabin roof & walkway clearance on every crown bough control point (except trunk anchor at i=0)
  for (const cb of crownBoughs) {
    for (let i = 1; i < cb.pts.length; i++) {
      const p = cb.pts[i];
      const u = i / (cb.pts.length - 1);
      const approxR = THREE.MathUtils.lerp(cb.r0, cb.r1, u);
      p.y = Math.max(p.y, getMinClearanceY(p.x, p.z) + approxR + 0.35);
    }
  }

  const primaryBoughs = [...structuralBoughs, ...crownBoughs];

  // Helper to build a sinuous, tangentially emerging curved sub-branch with gentle elbow bends & strict roof clearance
  const buildCurvedBranchPoints = (
    origin: THREE.Vector3,
    parentTangent: THREE.Vector3,
    targetDir: THREE.Vector3,
    length: number,
    sideVec: THREE.Vector3,
    swaySign: number,
    archAmp: number,
    dipAmp: number,
    clearanceMargin: number
  ): THREE.Vector3[] => {
    // Tuck start slightly backward inside the parent limb so collar blends seamlessly
    const p0 = origin.clone().addScaledVector(parentTangent, -0.22);

    // First elbow: flows tangentially out of parent before bending smoothly toward targetDir
    const p1Dir = parentTangent.clone().lerp(targetDir, 0.45).normalize();
    const p1 = origin
      .clone()
      .addScaledVector(p1Dir, length * 0.26)
      .addScaledVector(sideVec, swaySign * length * 0.05);
    p1.y += archAmp * 0.50;

    // Second elbow: graceful live-oak lateral S-curve & gentle arch crest
    const p2 = origin
      .clone()
      .addScaledVector(targetDir, length * 0.56)
      .addScaledVector(sideVec, swaySign * length * 0.15);
    p2.y += archAmp * 0.80 - dipAmp * 0.30;

    // Third elbow: subtle counter-twist & gentle dip before curling upward into the canopy
    const p3 = origin
      .clone()
      .addScaledVector(targetDir, length * 0.82)
      .addScaledVector(sideVec, -swaySign * length * 0.07);
    p3.y += archAmp * 0.25 - dipAmp * 0.50;

    // Tapered tip curling organically upward toward sunlight
    const p4 = origin
      .clone()
      .addScaledVector(targetDir, length)
      .addScaledVector(sideVec, swaySign * length * 0.03);
    p4.y += archAmp * 0.85;

    for (const pt of [p1, p2, p3, p4]) {
      pt.y = Math.max(pt.y, getMinClearanceY(pt.x, pt.z) + clearanceMargin);
    }
    return [p0, p1, p2, p3, p4];
  };

  // Build primary boughs + procedural sinuous secondary limbs, terminal Y-forks & tertiary branches
  const upVec = new THREE.Vector3(0, 1, 0);

  for (let bIdx = 0; bIdx < primaryBoughs.length; bIdx++) {
    const bough = primaryBoughs[bIdx];
    const isStructural = bIdx < structuralBoughs.length;
    pushLimb(
      bough.pts,
      bough.r0,
      bough.r1,
      bough.segs ?? 30,
      bough.radSegs ?? (isStructural ? 13 : 12),
      bough.flute ?? (isStructural ? 0.095 : 0.10),
      bIdx * 3.1,
      bough.opts ?? { taperPower: 0.72, collarFlare: isStructural ? 0.15 : 0.24, pinchTip: !isStructural }
    );

    const curve = new THREE.CatmullRomCurve3(bough.pts, false, 'centripetal', 0.5);
    const boughLen = curve.getLength();

    // Add foliage anchor at primary bough tip
    const tipPt = curve.getPointAt(1.0);
    leafAnchors.push({ pos: tipPt.clone().add(new THREE.Vector3(0, 0.9, 0)), radius: 4.0, weight: 1.25 });

    // Natural terminal Y-fork near every primary bough tip so no limb ends as a single straight pole
    {
      const termU = 0.84;
      const termOrigin = curve.getPointAt(termU);
      const termTan = curve.getTangentAt(termU).normalize();
      const termSide = new THREE.Vector3().crossVectors(termTan, upVec);
      if (termSide.lengthSq() < 0.001) termSide.set(1, 0, 0);
      else termSide.normalize();
      const termSign = bIdx % 2 === 0 ? 1 : -1;
      const termAngle = termSign * (0.42 + rand() * 0.24);
      const termDir = termTan
        .clone()
        .multiplyScalar(Math.cos(termAngle))
        .addScaledVector(termSide, Math.sin(termAngle));
      termDir.y = THREE.MathUtils.clamp(termDir.y + 0.16 + rand() * 0.18, 0.08, 0.52);
      termDir.normalize();
      const termLen = 3.2 + rand() * 2.2;
      const termPts = buildCurvedBranchPoints(
        termOrigin,
        termTan,
        termDir,
        termLen,
        termSide,
        termSign,
        0.55 + rand() * 0.45,
        0.35 + rand() * 0.35,
        0.75
      );
      const termR0 = THREE.MathUtils.lerp(bough.r0, bough.r1, Math.pow(termU, 0.72)) * 0.74;
      const termR1 = Math.max(0.055, termR0 * 0.24);
      pushLimb(termPts, termR0, termR1, 14, 8, 0.08, bIdx * 5.7 + 1.3, {
        taperPower: 0.74,
        collarFlare: 0.20,
        pinchTip: true,
      });
      leafAnchors.push({ pos: termPts[4].clone().add(new THREE.Vector3(0, 0.8, 0)), radius: 3.6, weight: 1.05 });
    }

    // For structural cabin-cradling boughs, only sprout secondary canopy forks on the upper outer half
    // (past the cabins!) so no stray branches ever poke into room interiors or doorways.
    const forkUs = isStructural
      ? [0.76, 0.90]
      : boughLen > 18
        ? [0.28, 0.48, 0.67, 0.82]
        : [0.34, 0.58, 0.78];

    for (let f = 0; f < forkUs.length; f++) {
      const u = forkUs[f];
      const origin = curve.getPointAt(u);
      const tangent = curve.getTangentAt(u).normalize();
      const sideSign = (f + bIdx) % 2 === 0 ? 1 : -1;
      const sideVec = new THREE.Vector3().crossVectors(tangent, upVec);
      if (sideVec.lengthSq() < 0.001) sideVec.set(1, 0, 0);
      else sideVec.normalize();

      const spreadAngle = sideSign * (0.46 + rand() * 0.34);
      const secDir = tangent
        .clone()
        .multiplyScalar(Math.cos(spreadAngle))
        .addScaledVector(sideVec, Math.sin(spreadAngle));
      secDir.y = 0.14 + rand() * 0.26;
      secDir.normalize();

      const secLen = 4.4 + rand() * 3.8;
      const secPts = buildCurvedBranchPoints(
        origin,
        tangent,
        secDir,
        secLen,
        sideVec,
        sideSign,
        0.75 + rand() * 0.75,
        0.55 + rand() * 0.65,
        0.65
      );

      const parentR = THREE.MathUtils.lerp(bough.r0, bough.r1, Math.pow(u, 0.72));
      const secR0 = parentR * 0.66;
      const secR1 = Math.max(0.06, secR0 * 0.22);
      pushLimb(secPts, secR0, secR1, 16, 8, 0.085, bIdx * 7.1 + f * 2.9, {
        taperPower: 0.72,
        collarFlare: 0.22,
        pinchTip: true,
      });

      const secCurve = new THREE.CatmullRomCurve3(secPts, false, 'centripetal', 0.5);
      leafAnchors.push({ pos: secPts[2].clone().add(new THREE.Vector3(0, 1.0, 0)), radius: 3.4, weight: 0.9 });
      leafAnchors.push({ pos: secPts[4].clone().add(new THREE.Vector3(0, 0.9, 0)), radius: 3.8, weight: 1.15 });

      // Sprout 2 sinuous, curved tertiary sub-branches off each secondary limb with natural elbow bends
      const tertUs = [0.46, 0.74];
      for (let tIdx = 0; tIdx < tertUs.length; tIdx++) {
        const tu = tertUs[tIdx];
        const tOrigin = secCurve.getPointAt(tu);
        const tParentTan = secCurve.getTangentAt(tu).normalize();
        const tSideVec = new THREE.Vector3().crossVectors(tParentTan, upVec);
        if (tSideVec.lengthSq() < 0.001) tSideVec.set(0, 0, 1);
        else tSideVec.normalize();
        const tSide = tIdx === 0 ? -sideSign : sideSign;
        const tAngle = tSide * (0.44 + rand() * 0.36);
        const tDir = tParentTan
          .clone()
          .multiplyScalar(Math.cos(tAngle))
          .addScaledVector(tSideVec, Math.sin(tAngle));
        tDir.y = 0.22 + rand() * 0.28;
        tDir.normalize();

        const tLen = 2.4 + rand() * 2.1;
        const tPts = buildCurvedBranchPoints(
          tOrigin,
          tParentTan,
          tDir,
          tLen,
          tSideVec,
          tSide,
          0.45 + rand() * 0.45,
          0.25 + rand() * 0.35,
          0.95
        );

        const secRAtT = THREE.MathUtils.lerp(secR0, secR1, Math.pow(tu, 0.72));
        const tR0 = Math.max(0.065, secRAtT * 0.66);
        const tR1 = Math.max(0.032, tR0 * 0.26);
        pushLimb(tPts, tR0, tR1, 10, 6, 0.06, bIdx * 11.3 + f * 4.1 + tIdx * 1.9, {
          taperPower: 0.76,
          collarFlare: 0.16,
          pinchTip: true,
        });
        leafAnchors.push({ pos: tPts[4].clone().add(new THREE.Vector3(0, 0.6, 0)), radius: 3.0, weight: 0.85 });
      }
    }
  }

  // Merge all gnarled trunk, root, primary, secondary, and tertiary branch geometries into 1 draw call
  const mergedBark = mergeGeometries(barkGeos, false);
  for (const g of barkGeos) g.dispose();
  if (!mergedBark) {
    throw new Error('Failed to merge Giant Rain Tree bark geometry');
  }

  const { map: barkMap, bumpMap: barkBump } = createRainTreeBarkTextures();
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkMap,
    bumpMap: barkBump,
    bumpScale: 0.34,
    roughness: 0.86,
    metalness: 0.0,
    vertexColors: true,
    emissive: new THREE.Color('#3a2719'),
    emissiveIntensity: 0.20,
  });

  const barkMesh = new THREE.Mesh(mergedBark, barkMat);
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  parentGroup.add(barkMesh);

  // ── 5. LUSH, FULL UMBRELLA CROWN (INSTANCED FINE LEAF CLUSTERS) ──
  interface LeafInstanceData {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    rx: number;
    ry: number;
    rz: number;
    sunFactor: number;
  }

  const instances: LeafInstanceData[] = [];

  // Umbrella dome center & radii covering the entire 6-room treehouse complex
  const domeCX = 0.0;
  const domeCZ = -11.4;
  const domeRX = 25.0;
  const domeRZ = 19.2;

  const sampleUmbrellaRoofY = (x: number, z: number): number => {
    const nx = (x - domeCX) / domeRX;
    const nz = (z - domeCZ) / domeRZ;
    const r2 = nx * nx + nz * nz;
    const lobeWave =
      Math.sin(Math.atan2(nz, nx) * 5.0 + 0.6) * 0.06 +
      Math.cos(Math.atan2(nz, nx) * 3.0 - 0.9) * 0.05;
    const domeFactor = Math.max(0, 1.0 - r2 * (0.86 + lobeWave));
    return 17.6 + Math.pow(domeFactor, 0.58) * 5.6;
  };

  // A. Branch-anchored sub-crown clusters
  for (const anchor of leafAnchors) {
    const count = Math.max(3, Math.round(5.2 * anchor.weight));
    for (let i = 0; i < count; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.62) * anchor.radius;
      const lx = anchor.pos.x + Math.cos(ang) * dist;
      const lz = anchor.pos.z + Math.sin(ang) * dist;
      const roofY = sampleUmbrellaRoofY(lx, lz);
      const minSafeY = getMinClearanceY(lx, lz) + 1.4;
      const rawY = anchor.pos.y + (rand() - 0.28) * 2.4;
      const ly = THREE.MathUtils.clamp(rawY, minSafeY, roofY + 1.2);

      const baseScale = 2.45 + rand() * 1.45;
      const sy = baseScale * (0.68 + rand() * 0.24);
      const sunFactor = THREE.MathUtils.clamp((ly - 16.4) / 6.6 + (rand() - 0.5) * 0.22, 0, 1);

      instances.push({
        x: lx,
        y: ly,
        z: lz,
        sx: baseScale * (0.9 + rand() * 0.22),
        sy,
        sz: baseScale * (0.9 + rand() * 0.22),
        rx: (rand() - 0.5) * 0.34,
        ry: rand() * Math.PI * 2,
        rz: (rand() - 0.5) * 0.34,
        sunFactor,
      });
    }
  }

  // B. Continuous lush overlapping umbrella roof blanket (~540 fine clusters filling the full dome)
  const blanketCount = 540;
  for (let i = 0; i < blanketCount; i++) {
    const frac = (i + rand() * 0.85) / blanketCount;
    const rad = Math.pow(frac, 0.54);
    const theta = i * 2.39996323 + (rand() - 0.5) * 0.35;

    const edgeLobe = 1.0 + 0.11 * Math.sin(theta * 5.0 + 0.4) + 0.07 * Math.cos(theta * 7.0 - 0.8);
    const lx = domeCX + Math.cos(theta) * domeRX * rad * edgeLobe;
    const lz = domeCZ + Math.sin(theta) * domeRZ * rad * edgeLobe;

    const roofY = sampleUmbrellaRoofY(lx, lz);
    const minSafeY = getMinClearanceY(lx, lz) + 1.6;
    const thickness = THREE.MathUtils.lerp(3.2, 1.5, rad);
    const ly = Math.max(minSafeY, roofY - rand() * thickness + 0.45);

    const baseScale = THREE.MathUtils.lerp(3.1, 2.15, rad) * (0.84 + rand() * 0.36);
    const sunFactor = THREE.MathUtils.clamp((ly - 16.6) / 6.0 + (1 - rad) * 0.12 + (rand() - 0.5) * 0.2, 0, 1);

    instances.push({
      x: lx,
      y: ly,
      z: lz,
      sx: baseScale * (0.92 + rand() * 0.2),
      sy: baseScale * (0.64 + rand() * 0.22),
      sz: baseScale * (0.92 + rand() * 0.2),
      rx: (rand() - 0.5) * 0.28,
      ry: rand() * Math.PI * 2,
      rz: (rand() - 0.5) * 0.28,
      sunFactor,
    });
  }

  // C. Feathery outer-rim & sunlit crown-top accent clusters (~160 smaller fine tufts)
  for (let i = 0; i < 160; i++) {
    const theta = rand() * Math.PI * 2;
    const rad = 0.72 + rand() * 0.34;
    const edgeLobe = 1.0 + 0.11 * Math.sin(theta * 5.0 + 0.4) + 0.07 * Math.cos(theta * 7.0 - 0.8);
    const lx = domeCX + Math.cos(theta) * domeRX * rad * edgeLobe;
    const lz = domeCZ + Math.sin(theta) * domeRZ * rad * edgeLobe;
    const roofY = sampleUmbrellaRoofY(lx, lz);
    const minSafeY = getMinClearanceY(lx, lz) + 1.5;
    const ly = Math.max(minSafeY, roofY + (rand() - 0.42) * 1.7);

    const sc = 1.65 + rand() * 1.1;
    instances.push({
      x: lx,
      y: ly,
      z: lz,
      sx: sc,
      sy: sc * 0.72,
      sz: sc,
      rx: (rand() - 0.5) * 0.36,
      ry: rand() * Math.PI * 2,
      rz: (rand() - 0.5) * 0.36,
      sunFactor: THREE.MathUtils.clamp(0.45 + rand() * 0.52, 0, 1),
    });
  }

  const leafTex = createRainTreeLeafTexture();
  const leafGeo = createLeafClusterSprigGeometry();
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.52,
    metalness: 0.0,
    emissive: new THREE.Color('#28881e'),
    emissiveIntensity: 0.34,
  });

  const canopyInstanced = new THREE.InstancedMesh(leafGeo, leafMat, instances.length);
  canopyInstanced.castShadow = true;
  canopyInstanced.receiveShadow = false;
  canopyInstanced.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: leafTex,
    alphaTest: 0.32,
  });

  const dummy = new THREE.Object3D();
  const shadeCol = new THREE.Color('#2ba330'); // Fresh tropical leaf-green interior/underside
  const midCol = new THREE.Color('#4fd42e');   // Vibrant sun-lit tropical leaf-green & emerald
  const sunCol = new THREE.Color('#a6f236');   // Sunlit lime-emerald highlights on outer/upper leaves
  const tmpCol = new THREE.Color();

  for (let i = 0; i < instances.length; i++) {
    const inst = instances[i];
    dummy.position.set(inst.x, inst.y, inst.z);
    dummy.rotation.set(inst.rx, inst.ry, inst.rz, 'YXZ');
    dummy.scale.set(inst.sx, inst.sy, inst.sz);
    dummy.updateMatrix();
    canopyInstanced.setMatrixAt(i, dummy.matrix);

    const nx = (inst.x - domeCX) / domeRX;
    const nz = (inst.z - domeCZ) / domeRZ;
    const radialDist = Math.sqrt(nx * nx + nz * nz);
    const outerRimBoost = THREE.MathUtils.smoothstep(radialDist, 0.58, 1.05) * 0.24;
    const t = THREE.MathUtils.clamp(inst.sunFactor + outerRimBoost, 0, 1);
    if (t < 0.5) {
      tmpCol.copy(shadeCol).lerp(midCol, t * 2.0);
    } else {
      tmpCol.copy(midCol).lerp(sunCol, (t - 0.5) * 2.0);
    }
    canopyInstanced.setColorAt(i, tmpCol);
  }
  canopyInstanced.instanceMatrix.needsUpdate = true;
  if (canopyInstanced.instanceColor) {
    canopyInstanced.instanceColor.needsUpdate = true;
  }

  parentGroup.add(canopyInstanced);

  // ── 6. COMPACT TRUNK CORE COLLIDERS (strictly outside all room interiors, doorways, stairs, and bridges) ──
  colliders.push(
    // Central trunk core
    { minX: tx - 1.65, maxX: tx + 1.65, minZ: tz - 1.65, maxZ: tz + 1.65, minY: 0, maxY: 16 },
    // West Balcony Trunk (Room 2 outer front-west balcony corner)
    { minX: -17.25, maxX: -16.35, minZ: -7.25, maxZ: -6.35, minY: 0, maxY: 15 },
    // East Balcony Trunk (Room 3 outer back-east corner & Room 6 outer front-east corner)
    { minX: 11.5, maxX: 12.3, minZ: -4.4, maxZ: -3.6, minY: 0, maxY: 7.0 },
    { minX: 11.45, maxX: 12.25, minZ: -11.1, maxZ: -10.3, minY: 8.8, maxY: 15 },
    // Front-West Pavilion Corner Trunk (Room 1 outer back-west corner)
    { minX: -9.85, maxX: -9.15, minZ: -4.85, maxZ: -4.15, minY: 0, maxY: 7.0 }
  );
}
