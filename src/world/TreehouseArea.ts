import * as THREE from 'three';
import { COVE2_ORIGIN, getTerrainHeight } from './Terrain';
import { buildGiantRainTree } from './GiantRainTree';

export interface DeckSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  roomName?: string;
}

export interface RampSurface {
  x0: number;
  z0: number;
  y0: number;
  x1: number;
  z1: number;
  y1: number;
  halfWidth: number;
  sag: number;
  label?: string;
  curvePoints?: Array<{ x: number; y: number; z: number }>;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export interface RoomInfo {
  id: number;
  name: string;
  level: number;
  centerX: number;
  centerZ: number;
  floorY: number;
  deckW: number;
  deckD: number;
}

// Local coordinates within the Phase 2 coastal treehouse cove
const LANDED_BALLOON_LOCAL = { x: -19.8, z: 2.2 };
const LOCKBOX_LOCAL = { x: 2.35, y: 1.42, z: 15.6 };
const BOAT_MOOR_LOCAL = { x: 5.1, y: 0.04, z: 16.0 };

// Exported world-space coordinates anchored on the main island at COVE2_ORIGIN
export const PHASE2_SPAWN = { x: COVE2_ORIGIN.x - 5.2, z: COVE2_ORIGIN.z + 7.4, yaw: 0.0 };
export const LANDED_BALLOON_POS = {
  x: COVE2_ORIGIN.x + LANDED_BALLOON_LOCAL.x,
  z: COVE2_ORIGIN.z + LANDED_BALLOON_LOCAL.z,
};
export const LOCKBOX_POS = {
  x: COVE2_ORIGIN.x + LOCKBOX_LOCAL.x,
  y: LOCKBOX_LOCAL.y,
  z: COVE2_ORIGIN.z + LOCKBOX_LOCAL.z,
};
export const BOAT_MOOR_POS = {
  x: COVE2_ORIGIN.x + BOAT_MOOR_LOCAL.x,
  y: BOAT_MOOR_LOCAL.y,
  z: COVE2_ORIGIN.z + BOAT_MOOR_LOCAL.z,
};

const TREEHOUSE_ROOMS_LOCAL: RoomInfo[] = [
  { id: 1, name: 'Room 1: Beach Pavilion', level: 1, centerX: -5.2, centerZ: -1.2, floorY: 2.8, deckW: 9.2, deckD: 7.2 },
  { id: 2, name: 'Room 2: Bamboo Study', level: 2, centerX: -13.4, centerZ: -9.6, floorY: 5.8, deckW: 7.6, deckD: 6.4 },
  { id: 3, name: 'Room 3: Lagoon Veranda', level: 2, centerX: 8.2, centerZ: -1.0, floorY: 4.2, deckW: 8.0, deckD: 6.6 },
  { id: 4, name: 'Room 4: Banyan Heart', level: 2, centerX: 0.6, centerZ: -20.8, floorY: 6.8, deckW: 7.8, deckD: 6.6 },
  { id: 5, name: 'Room 5: Canopy Lookout', level: 3, centerX: -6.2, centerZ: -14.0, floorY: 9.6, deckW: 6.4, deckD: 6.2 },
  { id: 6, name: 'Room 6: Cliffside Gazebo', level: 3, centerX: 8.4, centerZ: -13.8, floorY: 9.6, deckW: 6.4, deckD: 6.2 },
];

export const TREEHOUSE_ROOMS: RoomInfo[] = TREEHOUSE_ROOMS_LOCAL.map((r) => ({
  ...r,
  centerX: r.centerX + COVE2_ORIGIN.x,
  centerZ: r.centerZ + COVE2_ORIGIN.z,
}));

export function getPhase2TerrainHeight(worldX: number, worldZ: number): number {
  return getTerrainHeight(worldX, worldZ);
}

function getLocalTerrainHeight(lx: number, lz: number): number {
  return getTerrainHeight(COVE2_ORIGIN.x + lx, COVE2_ORIGIN.z + lz);
}

function loadRepeatTex(loader: THREE.TextureLoader, path: string, rx: number, ry: number, isColor: boolean): THREE.Texture {
  const tex = loader.load(path);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignTexture(title: string, subtitle?: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = subtitle ? 200 : 160;
  const ctx = canvas.getContext('2d')!;

  // Warm dark teak wooden plank backing
  ctx.fillStyle = '#3b2414';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle horizontal wood grain streaks
  ctx.fillStyle = 'rgba(255, 215, 160, 0.06)';
  for (let y = 12; y < canvas.height; y += 20) {
    ctx.fillRect(0, y, canvas.width, 4);
  }

  // Crisp gold/sand border inset cleanly from the plaque edge
  const borderInset = 10;
  ctx.strokeStyle = '#e5b869';
  ctx.lineWidth = 8;
  ctx.strokeRect(borderInset, borderInset, canvas.width - borderInset * 2, canvas.height - borderInset * 2);

  // Generous horizontal padding inside the border so text has comfortable breathing room
  const padX = 64;
  const maxTextW = canvas.width - padX * 2;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff6e3';

  let titleSize = 36;
  ctx.font = `bold ${titleSize}px "Varela Round", Arial, sans-serif`;
  while (titleSize > 20 && ctx.measureText(title).width > maxTextW) {
    titleSize -= 2;
    ctx.font = `bold ${titleSize}px "Varela Round", Arial, sans-serif`;
  }
  ctx.fillText(title, canvas.width / 2, subtitle ? 76 : canvas.height / 2);

  if (subtitle) {
    ctx.fillStyle = '#8cff2e';
    let subSize = 24;
    ctx.font = `bold ${subSize}px "Varela Round", Arial, sans-serif`;
    while (subSize > 16 && ctx.measureText(subtitle).width > maxTextW) {
      subSize -= 2;
      ctx.font = `bold ${subSize}px "Varela Round", Arial, sans-serif`;
    }
    ctx.fillText(subtitle, canvas.width / 2, 134);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class TreehouseArea {
  public readonly group = new THREE.Group();
  public readonly decks: DeckSurface[] = [];
  public readonly ramps: RampSurface[] = [];
  public readonly colliders: ColliderBox[] = [];

  public boatGroup = new THREE.Group();
  public lockboxGroup = new THREE.Group();
  public chainMesh!: THREE.Mesh;
  public landedBalloonGroup = new THREE.Group();

  private woodMat!: THREE.MeshStandardMaterial;
  private darkWoodMat!: THREE.MeshStandardMaterial;
  private bambooMat!: THREE.MeshStandardMaterial;
  private thatchMat!: THREE.MeshStandardMaterial;
  private ropeMat!: THREE.MeshStandardMaterial;
  private lanternMat!: THREE.MeshStandardMaterial;
  private lockboxGlowLight!: THREE.PointLight;
  private modelsAttached = false;

  constructor(scene: THREE.Scene) {
    const loader = new THREE.TextureLoader();

    const woodTex = loadRepeatTex(loader, 'assets/textures/wood_planks.png', 2, 2, true);
    const bambooTex = loadRepeatTex(loader, 'assets/textures/bamboo_wall.png', 2, 1, true);
    const thatchTex = loadRepeatTex(loader, 'assets/textures/thatch_roof.png', 3, 2, true);

    this.woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78, metalness: 0.02 });
    this.darkWoodMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.84, metalness: 0.02 });
    this.bambooMat = new THREE.MeshStandardMaterial({ map: bambooTex, roughness: 0.74, metalness: 0.02 });
    this.thatchMat = new THREE.MeshStandardMaterial({
      map: thatchTex,
      emissive: '#2c1e0f',
      emissiveIntensity: 0.32,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.ropeMat = new THREE.MeshStandardMaterial({ color: '#c4a46c', roughness: 0.92 });
    this.lanternMat = new THREE.MeshStandardMaterial({
      color: '#fff2b2',
      emissive: '#ffbe3b',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });

    buildGiantRainTree(this.group, this.colliders);
    this.buildSixRoomTreehouse();
    this.buildPierAndDock();

    // Warm tropical lantern fill lights inside Room 1 Pavilion & cabins 2, 3, 4
    const porchLight = new THREE.PointLight(0xffd28a, 3.2, 16, 1.5);
    porchLight.position.set(-5.2, 5.1, -1.2);
    this.group.add(porchLight);

    for (const idx of [1, 2, 3]) {
      const rm = TREEHOUSE_ROOMS_LOCAL[idx];
      const cabinLight = new THREE.PointLight(0xffd699, 2.4, 11, 1.6);
      cabinLight.position.set(rm.centerX, rm.floorY + 2.5, rm.centerZ);
      this.group.add(cabinLight);
    }

    // Permanently mounted on the main island sandy cove at COVE2_ORIGIN
    this.group.position.set(COVE2_ORIGIN.x, 0, COVE2_ORIGIN.z);
    this.group.visible = true;
    scene.add(this.group);
  }

  public setLandedBalloonVisible(visible: boolean): void {
    this.landedBalloonGroup.visible = visible;
  }

  public getBoatWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(
      COVE2_ORIGIN.x + this.boatGroup.position.x,
      this.boatGroup.position.y,
      COVE2_ORIGIN.z + this.boatGroup.position.z
    );
  }

  public attachLoadedModels(cloneTemplate: (path: string) => THREE.Group): void {
    if (this.modelsAttached) return;
    this.modelsAttached = true;

    // 1. Landed Purple Mushroom Balloon on the western sandy cove (shown once Phase 2 storm lands)
    const balloon = cloneTemplate('assets/models/mushroom_balloon.glb');
    const bBox = new THREE.Box3().setFromObject(balloon);
    if (!bBox.isEmpty()) balloon.position.y -= bBox.min.y;
    this.landedBalloonGroup.add(balloon);
    const by = getLocalTerrainHeight(LANDED_BALLOON_LOCAL.x, LANDED_BALLOON_LOCAL.z);
    this.landedBalloonGroup.position.set(LANDED_BALLOON_LOCAL.x, by - 0.08, LANDED_BALLOON_LOCAL.z);
    this.landedBalloonGroup.rotation.set(0.14, 0.5, -0.18); // Slightly tilted after storm landing
    this.landedBalloonGroup.visible = false;
    this.group.add(this.landedBalloonGroup);

    // 2. Purple Wooden Escape Boat with Lime-Green Spots moored at the pier
    const boat = cloneTemplate('assets/models/escape_boat.glb');
    const boatBox = new THREE.Box3().setFromObject(boat);
    if (!boatBox.isEmpty()) boat.position.y -= boatBox.min.y;
    boat.scale.setScalar(1.08);
    this.boatGroup.add(boat);
    this.boatGroup.position.set(BOAT_MOOR_LOCAL.x, BOAT_MOOR_LOCAL.y, BOAT_MOOR_LOCAL.z);
    this.boatGroup.rotation.y = Math.PI * 0.06; // Bow pointing out toward open turquoise sea (+Z)
    this.group.add(this.boatGroup);

    // 3. Locked Chain Box on the pier beside the moored boat
    const lockbox = cloneTemplate('assets/models/chain_lockbox.glb');
    const lbBox = new THREE.Box3().setFromObject(lockbox);
    if (!lbBox.isEmpty()) lockbox.position.y -= lbBox.min.y;
    lockbox.rotation.y = Math.PI; // Keypad facing player walking down pier
    this.lockboxGroup.add(lockbox);
    this.lockboxGroup.position.set(LOCKBOX_LOCAL.x, LOCKBOX_LOCAL.y, LOCKBOX_LOCAL.z);
    this.group.add(this.lockboxGroup);

    this.lockboxGlowLight = new THREE.PointLight(0xff4d5e, 0.85, 6, 1.8);
    this.lockboxGlowLight.position.set(LOCKBOX_LOCAL.x, LOCKBOX_LOCAL.y + 1.5, LOCKBOX_LOCAL.z - 0.35);
    this.group.add(this.lockboxGlowLight);

    // 4. Coastal palms, rainforest trees, and ferns framing the cove
    const palms: Array<[number, number, number, boolean]> = [
      [-21.5, 4.5, 1.08, true],
      [-20.2, -5.8, 1.08, true],
      [-19.2, -18.5, 1.15, false],
      [18.5, 3.5, 1.10, true],
      [22.5, -3.0, 1.14, false],
      [21.0, -14.0, 1.06, true],
      [24.5, 6.0, 1.02, true],
    ];
    for (const [px, pz, sc, lean] of palms) {
      const p = cloneTemplate(lean ? 'assets/models/palm_tree_lean.glb' : 'assets/models/palm_tree.glb');
      p.scale.setScalar(sc);
      p.rotation.y = Math.atan2(-(16 - pz), 0 - px);
      p.position.set(px, getLocalTerrainHeight(px, pz) - 0.16, pz);
      this.group.add(p);
    }

    const jungleTrees: Array<[number, number, number, boolean]> = [
      [-16, -30, 1.18, false],
      [0, -31, 1.25, true],
      [14, -29, 1.2, false],
      [23, -22, 1.15, true],
      [25, -12, 1.12, false],
    ];
    for (const [tx, tz, sc, tall] of jungleTrees) {
      const t = cloneTemplate(tall ? 'assets/models/rainforest_tree_b.glb' : 'assets/models/rainforest_tree_a.glb');
      t.scale.setScalar(sc);
      t.rotation.y = (tx * 0.7 + tz * 0.3) % (Math.PI * 2);
      t.position.set(tx, getLocalTerrainHeight(tx, tz) - 0.22, tz);
      this.group.add(t);
    }

    const ferns: Array<[number, number, number]> = [
      [-12.5, 1.2, 1.2],
      [-11.0, -4.5, 1.3],
      [14.5, 1.5, 1.25],
      [15.5, -5.5, 1.3],
      [-2.0, -7.2, 1.2],
      [4.0, -8.0, 1.15],
      [-18.6, -9.2, 1.35],
    ];
    for (const [fx, fz, sc] of ferns) {
      const f = cloneTemplate('assets/models/tropical_fern.glb');
      f.scale.setScalar(sc);
      f.rotation.y = fx * 0.9;
      f.position.set(fx, getLocalTerrainHeight(fx, fz) - 0.06, fz);
      this.group.add(f);
    }
  }

  private addBoxMesh(
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    castShadow = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(cx, cy, cz);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  private addStilt(x: number, z: number, topY: number): void {
    const botY = getLocalTerrainHeight(x, z) - 0.5;
    const h = Math.max(0.5, topY - botY);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, h, 8), this.darkWoodMat);
    post.position.set(x, botY + h * 0.5, z);
    post.castShadow = true;
    post.receiveShadow = true;
    this.group.add(post);
  }

  private addRailingSegment(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    floorY: number,
    addCollider = true
  ): void {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return;
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const ang = Math.atan2(dx, dz);

    // Top & mid wooden rails
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, len), this.darkWoodMat);
    topRail.position.set(mx, floorY + 0.98, mz);
    topRail.rotation.y = ang;
    topRail.castShadow = true;
    this.group.add(topRail);

    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), this.woodMat);
    midRail.position.set(mx, floorY + 0.52, mz);
    midRail.rotation.y = ang;
    this.group.add(midRail);

    // Vertical bamboo balusters
    const posts = Math.max(2, Math.round(len / 0.85));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const px = THREE.MathUtils.lerp(x0, x1, t);
      const pz = THREE.MathUtils.lerp(z0, z1, t);
      const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 6), this.darkWoodMat);
      bal.position.set(px, floorY + 0.5, pz);
      this.group.add(bal);
    }

    if (addCollider) {
      const pad = 0.07;
      this.colliders.push({
        minX: Math.min(x0, x1) - pad,
        maxX: Math.max(x0, x1) + pad,
        minZ: Math.min(z0, z1) - pad,
        maxZ: Math.max(z0, z1) + pad,
        minY: floorY,
        maxY: floorY + 1.25,
      });
    }
  }

  private addEdgeRailingsWithGaps(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    floorY: number,
    gaps: Array<[number, number]>
  ): void {
    // gaps are normalized [tStart, tEnd] along segment 0..1
    const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
    let cur = 0;
    for (const [g0, g1] of sorted) {
      if (g0 > cur + 0.02) {
        this.addRailingSegment(
          THREE.MathUtils.lerp(x0, x1, cur),
          THREE.MathUtils.lerp(z0, z1, cur),
          THREE.MathUtils.lerp(x0, x1, g0),
          THREE.MathUtils.lerp(z0, z1, g0),
          floorY
        );
      }
      cur = Math.max(cur, g1);
    }
    if (cur < 0.98) {
      this.addRailingSegment(
        THREE.MathUtils.lerp(x0, x1, cur),
        THREE.MathUtils.lerp(z0, z1, cur),
        x1,
        z1,
        floorY
      );
    }
  }

  private addThatchedRoof(cx: number, baseY: number, cz: number, w: number, d: number, height: number, conical = false): void {
    if (conical) {
      const r = Math.max(w, d) * 0.68;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, height, 8), this.thatchMat);
      cone.position.set(cx, baseY + height * 0.5, cz);
      cone.rotation.y = Math.PI / 8;
      cone.castShadow = true;
      cone.receiveShadow = true;
      this.group.add(cone);

      const trim = new THREE.Mesh(new THREE.ConeGeometry(r * 1.06, 0.38, 8), this.thatchMat);
      trim.position.set(cx, baseY + 0.14, cz);
      trim.rotation.y = Math.PI / 8;
      this.group.add(trim);
    } else {
      // Four-sided hipped/gabled thatched roof
      const r = Math.hypot(w, d) * 0.56;
      const pyr = new THREE.Mesh(new THREE.ConeGeometry(r, height, 4), this.thatchMat);
      pyr.position.set(cx, baseY + height * 0.5, cz);
      pyr.rotation.y = Math.PI / 4;
      pyr.scale.set(w / Math.max(w, d), 1.0, d / Math.max(w, d));
      pyr.castShadow = true;
      pyr.receiveShadow = true;
      this.group.add(pyr);
    }
  }

  private addRoomSign(x: number, y: number, z: number, rotY: number, title: string, subtitle?: string): void {
    const tex = createSignTexture(title, subtitle);
    const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
    const materials = [
      this.darkWoodMat,
      this.darkWoodMat,
      this.darkWoodMat,
      this.darkWoodMat,
      faceMat,
      faceMat,
    ];
    const w = subtitle ? 2.4 : 2.3;
    const h = subtitle ? 0.76 : 0.58;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), materials);
    sign.position.set(x, y, z);
    sign.rotation.y = rotY;
    this.group.add(sign);
  }

  private addLantern(x: number, y: number, z: number): void {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), this.ropeMat);
    cord.position.set(x, y + 0.22, z);
    this.group.add(cord);

    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.28, 8), this.lanternMat);
    bulb.position.set(x, y, z);
    this.group.add(bulb);
  }

  private addLandingPlatform(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    floorY: number,
    roomName: string
  ): void {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    // Main wooden landing deck flush with adjacent room deck
    this.addBoxMesh(cx, floorY - 0.14, cz, w, 0.28, d, this.woodMat);

    // Under-deck perimeter timber girders
    const inset = 0.24;
    this.addBoxMesh(cx, floorY - 0.36, minZ + inset, w - 0.2, 0.22, 0.2, this.darkWoodMat);
    this.addBoxMesh(cx, floorY - 0.36, maxZ - inset, w - 0.2, 0.22, 0.2, this.darkWoodMat);
    this.addBoxMesh(minX + inset, floorY - 0.36, cz, 0.2, 0.22, d - 0.2, this.darkWoodMat);
    this.addBoxMesh(maxX - inset, floorY - 0.36, cz, 0.2, 0.22, d - 0.2, this.darkWoodMat);

    // Solid ground-seated stilts under all four corners of the landing
    for (const sx of [minX + 0.3, maxX - 0.3]) {
      for (const sz of [minZ + 0.3, maxZ - 0.3]) {
        this.addStilt(sx, sz, floorY - 0.2);
      }
    }

    this.decks.push({
      minX,
      maxX,
      minZ,
      maxZ,
      y: floorY,
      roomName,
    });
  }

  private addWoodenStairs(
    x0: number,
    z0: number,
    y0: number,
    x1: number,
    z1: number,
    y1: number,
    width: number,
    label: string,
    options?: { groundBase?: boolean; midStilts?: boolean }
  ): void {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const run = Math.hypot(dx, dz);
    const rise = y1 - y0;
    const ang = Math.atan2(dx, dz);
    const steps = Math.max(6, Math.round(Math.abs(rise) / 0.25));
    const stepRun = run / steps;

    // Railings and stringers align at exact offset width/2 + 0.07 so treads seat 1cm into stringers (flush, no gaps)
    const railOffset = width * 0.5 + 0.07;
    const perpUnitX = dz / run;
    const perpUnitZ = -dx / run;
    const perpX = perpUnitX * railOffset;
    const perpZ = perpUnitZ * railOffset;

    const fullLen = Math.hypot(run, rise);
    const pitch = -Math.atan2(rise, run);

    // Even, flush wooden treads with clean 6cm nosing overlap (no awkward overhang at ends)
    const treadDepth = stepRun + 0.06;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sx = THREE.MathUtils.lerp(x0, x1, t);
      const sz = THREE.MathUtils.lerp(z0, z1, t);
      const sy = THREE.MathUtils.lerp(y0, y1, t);
      const tread = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.12, treadDepth), this.woodMat);
      tread.position.set(sx, sy - 0.06, sz);
      tread.rotation.y = ang;
      tread.castShadow = true;
      tread.receiveShadow = true;
      this.group.add(tread);
    }

    // Solid bottom ledger sill & top header beam so stair ends seat cleanly onto landing/ground/deck
    const baseSill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.26, 0.22), this.darkWoodMat);
    baseSill.position.set(x0, y0 - 0.14, z0);
    baseSill.rotation.y = ang;
    baseSill.castShadow = true;
    baseSill.receiveShadow = true;
    this.group.add(baseSill);

    const topHeader = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.26, 0.22), this.darkWoodMat);
    topHeader.position.set(x1, y1 - 0.14, z1);
    topHeader.rotation.y = ang;
    topHeader.castShadow = true;
    topHeader.receiveShadow = true;
    this.group.add(topHeader);

    // Ground-seated apron skirt when starting on sloped sand so bottom step never floats above terrain
    if (options?.groundBase) {
      const minGround = Math.min(
        getLocalTerrainHeight(x0 - perpX, z0 - perpZ),
        getLocalTerrainHeight(x0 + perpX, z0 + perpZ),
        getLocalTerrainHeight(x0, z0)
      );
      const skirtH = Math.max(0.28, y0 - (minGround - 0.35));
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, skirtH, 0.24), this.darkWoodMat);
      skirt.position.set(x0, y0 - skirtH * 0.5 - 0.02, z0);
      skirt.rotation.y = ang;
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      this.group.add(skirt);
    }

    // Twin sloped stringers, top handrails, mid rails, and vertical balusters matching deck railings
    const balusterCount = Math.max(2, Math.round(run / 0.95));
    for (const side of [-1, 1]) {
      const ox = perpX * side;
      const oz = perpZ * side;
      const mx = (x0 + x1) * 0.5 + ox;
      const my = (y0 + y1) * 0.5;
      const mz = (z0 + z1) * 0.5 + oz;

      // Deep sloped stringer cleanly enclosing tread ends
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.3, fullLen), this.darkWoodMat);
      stringer.position.set(mx, my - 0.14, mz);
      stringer.rotation.order = 'YXZ';
      stringer.rotation.y = ang;
      stringer.rotation.x = pitch;
      stringer.castShadow = true;
      stringer.receiveShadow = true;
      this.group.add(stringer);

      // Sloped top handrail matching deck top rail height (+0.98)
      const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, fullLen + 0.06), this.darkWoodMat);
      handrail.position.set(mx, my + 0.98, mz);
      handrail.rotation.order = 'YXZ';
      handrail.rotation.y = ang;
      handrail.rotation.x = pitch;
      handrail.castShadow = true;
      this.group.add(handrail);

      // Sloped mid rail matching deck mid rail height (+0.52)
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, fullLen), this.woodMat);
      midRail.position.set(mx, my + 0.52, mz);
      midRail.rotation.order = 'YXZ';
      midRail.rotation.y = ang;
      midRail.rotation.x = pitch;
      this.group.add(midRail);

      // Vertical balusters + sturdy end newel posts at exact t=0 and t=1 connecting seamlessly into deck railings
      for (let i = 0; i <= balusterCount; i++) {
        const t = i / balusterCount;
        const px = THREE.MathUtils.lerp(x0, x1, t) + ox;
        const py = THREE.MathUtils.lerp(y0, y1, t);
        const pz = THREE.MathUtils.lerp(z0, z1, t) + oz;
        const isEnd = i === 0 || i === balusterCount;
        const postRadius = isEnd ? 0.065 : 0.045;
        const postH = isEnd ? 1.24 : 1.08;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(postRadius, postRadius, postH, 7), this.darkWoodMat);
        post.position.set(px, py + 1.03 - postH * 0.5, pz);
        post.castShadow = true;
        this.group.add(post);
      }

      // Ground-anchored support posts at the stair base when seated on sand/ground
      if (options?.groundBase) {
        this.addStilt(x0 + ox, z0 + oz, y0 - 0.05);
      }

      // Mid-span support stilts down to terrain for long elevated stairs
      if (options?.midStilts) {
        this.addStilt(mx, mz, my - 0.18);
      }
    }

    // Register exact visual stair endpoints so ramp height matches treads & decks seamlessly
    this.ramps.push({
      x0,
      z0,
      y0,
      x1,
      z1,
      y1,
      halfWidth: width * 0.56,
      sag: 0,
      label,
    });
  }

  private addRopeBridge(
    x0: number,
    z0: number,
    y0: number,
    x1: number,
    z1: number,
    y1: number,
    width: number,
    sag: number,
    label: string
  ): void {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const span = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    const slats = Math.max(8, Math.round(span / 0.34));

    const perpX = (dz / span) * (width * 0.5 + 0.06);
    const perpZ = (-dx / span) * (width * 0.5 + 0.06);

    const leftTopPts: THREE.Vector3[] = [];
    const rightTopPts: THREE.Vector3[] = [];
    const leftBotPts: THREE.Vector3[] = [];
    const rightBotPts: THREE.Vector3[] = [];

    for (let i = 0; i <= slats; i++) {
      const t = i / slats;
      const sx = THREE.MathUtils.lerp(x0, x1, t);
      const sz = THREE.MathUtils.lerp(z0, z1, t);
      const sagY = -Math.sin(t * Math.PI) * sag;
      const sy = THREE.MathUtils.lerp(y0, y1, t) + sagY;

      if (i < slats) {
        const tm = (i + 0.5) / slats;
        const mx = THREE.MathUtils.lerp(x0, x1, tm);
        const mz = THREE.MathUtils.lerp(z0, z1, tm);
        const my = THREE.MathUtils.lerp(y0, y1, tm) - Math.sin(tm * Math.PI) * sag;
        const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.09, 0.28), this.woodMat);
        plank.position.set(mx, my - 0.04, mz);
        plank.rotation.y = ang;
        plank.castShadow = true;
        plank.receiveShadow = true;
        this.group.add(plank);
      }

      leftBotPts.push(new THREE.Vector3(sx - perpX, sy, sz - perpZ));
      rightBotPts.push(new THREE.Vector3(sx + perpX, sy, sz + perpZ));
      leftTopPts.push(new THREE.Vector3(sx - perpX, sy + 1.02, sz - perpZ));
      rightTopPts.push(new THREE.Vector3(sx + perpX, sy + 1.02, sz + perpZ));

      // Vertical rope ties every 2 slats
      if (i % 2 === 0) {
        for (const side of [-1, 1]) {
          const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.02, 5), this.ropeMat);
          tie.position.set(sx + perpX * side, sy + 0.51, sz + perpZ * side);
          this.group.add(tie);
        }
      }
    }

    // Thick suspension ropes along top & bottom edges
    for (const pts of [leftTopPts, rightTopPts, leftBotPts, rightBotPts]) {
      const curve = new THREE.CatmullRomCurve3(pts);
      const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.048, 6, false), this.ropeMat);
      this.group.add(rope);
    }

    // Anchor posts at both ends
    for (const [ex, ez, ey] of [
      [x0, z0, y0],
      [x1, z1, y1],
    ]) {
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.25, 7), this.darkWoodMat);
        post.position.set(ex + perpX * side, ey + 0.58, ez + perpZ * side);
        this.group.add(post);
      }
    }

    // Register exact visual bridge endpoints so height matches planks & deck edges seamlessly
    this.ramps.push({
      x0,
      z0,
      y0,
      x1,
      z1,
      y1,
      halfWidth: width * 0.58,
      sag,
      label,
    });
  }

  private buildTaperedPlankGeometry(
    l0: THREE.Vector3,
    r0: THREE.Vector3,
    l1: THREE.Vector3,
    r1: THREE.Vector3,
    thickness: number
  ): THREE.BufferGeometry {
    const lb0 = l0.clone().setY(l0.y - thickness);
    const rb0 = r0.clone().setY(r0.y - thickness);
    const lb1 = l1.clone().setY(l1.y - thickness);
    const rb1 = r1.clone().setY(r1.y - thickness);

    const positions: number[] = [];
    const uvs: number[] = [];

    const pushQuad = (
      a: THREE.Vector3,
      b: THREE.Vector3,
      c: THREE.Vector3,
      d: THREE.Vector3,
      uMax: number,
      vMax: number
    ) => {
      positions.push(
        a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
        a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z
      );
      uvs.push(
        0, 0, uMax, 0, uMax, vMax,
        0, 0, uMax, vMax, 0, vMax
      );
    };

    // Top face (+Y)
    pushQuad(l0, r0, r1, l1, 1.0, 0.25);
    // Bottom face (-Y)
    pushQuad(lb0, lb1, rb1, rb0, 1.0, 0.25);
    // Back edge (tA)
    pushQuad(l0, lb0, rb0, r0, 1.0, 0.12);
    // Front edge (tB)
    pushQuad(r1, rb1, lb1, l1, 1.0, 0.12);
    // Left side
    pushQuad(l1, lb1, lb0, l0, 0.25, 0.12);
    // Right side
    pushQuad(r0, rb0, rb1, r1, 0.25, 0.12);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.computeVertexNormals();
    return geom;
  }

  private addCurvedRopeBridge(
    x0: number,
    z0: number,
    y0: number,
    tx0: number,
    tz0: number,
    x1: number,
    z1: number,
    y1: number,
    tx1: number,
    tz1: number,
    width: number,
    sag: number,
    label: string
  ): void {
    // Quarter-ellipse cubic Bezier joining two perpendicular deck edges cleanly and flush
    const k = 0.55228475;
    const dxSpan = Math.abs(x1 - x0);
    const dzSpan = Math.abs(z1 - z0);
    const len0 = Math.abs(tx0) > Math.abs(tz0) ? dxSpan * k : dzSpan * k;
    const len1 = Math.abs(tx1) > Math.abs(tz1) ? dxSpan * k : dzSpan * k;

    const p0 = new THREE.Vector2(x0, z0);
    const p1 = new THREE.Vector2(x0 + tx0 * len0, z0 + tz0 * len0);
    const p2 = new THREE.Vector2(x1 - tx1 * len1, z1 - tz1 * len1);
    const p3 = new THREE.Vector2(x1, z1);

    const sampleCurve = (t: number) => {
      const omt = 1 - t;
      const omt2 = omt * omt;
      const t2 = t * t;
      const cx =
        omt2 * omt * p0.x + 3 * omt2 * t * p1.x + 3 * omt * t2 * p2.x + t2 * t * p3.x;
      const cz =
        omt2 * omt * p0.y + 3 * omt2 * t * p1.y + 3 * omt * t2 * p2.y + t2 * t * p3.y;
      const dxdt =
        3 * omt2 * (p1.x - p0.x) + 6 * omt * t * (p2.x - p1.x) + 3 * t2 * (p3.x - p2.x);
      const dzdt =
        3 * omt2 * (p1.y - p0.y) + 6 * omt * t * (p2.y - p1.y) + 3 * t2 * (p3.y - p2.y);
      const dLen = Math.hypot(dxdt, dzdt) || 1;
      const ux = dxdt / dLen;
      const uz = dzdt / dLen;
      // Right-hand perpendicular in XZ (at tangent (0,-1), right is (+1,0), left is (-1,0))
      const rx = -uz;
      const rz = ux;
      const cy = THREE.MathUtils.lerp(y0, y1, t) - Math.sin(t * Math.PI) * sag;
      return { cx, cy, cz, ux, uz, rx, rz };
    };

    const halfPlankW = width * 0.5;
    const railOffset = width * 0.5 + 0.06;
    const slats = 20;

    // Tapered wooden slats following the exact curve so both ends seat 100% flush with decks
    for (let i = 0; i < slats; i++) {
      const tA = (i + (i === 0 ? 0.0 : 0.06)) / slats;
      const tB = (i + (i === slats - 1 ? 1.0 : 0.94)) / slats;
      const a = sampleCurve(tA);
      const b = sampleCurve(tB);

      const l0 = new THREE.Vector3(a.cx - a.rx * halfPlankW, a.cy, a.cz - a.rz * halfPlankW);
      const r0 = new THREE.Vector3(a.cx + a.rx * halfPlankW, a.cy, a.cz + a.rz * halfPlankW);
      const l1 = new THREE.Vector3(b.cx - b.rx * halfPlankW, b.cy, b.cz - b.rz * halfPlankW);
      const r1 = new THREE.Vector3(b.cx + b.rx * halfPlankW, b.cy, b.cz + b.rz * halfPlankW);

      const plank = new THREE.Mesh(this.buildTaperedPlankGeometry(l0, r0, l1, r1, 0.1), this.woodMat);
      plank.castShadow = true;
      plank.receiveShadow = true;
      this.group.add(plank);
    }

    // Flush dark-wood header sills anchoring both bridge ends directly into each deck fascia
    for (const endT of [0, 1]) {
      const s = sampleCurve(endT);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.26, 0.2), this.darkWoodMat);
      sill.position.set(s.cx, s.cy - 0.14, s.cz);
      sill.rotation.y = Math.atan2(s.ux, s.uz);
      sill.castShadow = true;
      sill.receiveShadow = true;
      this.group.add(sill);
    }

    // Smooth suspension ropes & vertical rope ties terminating cleanly into the end posts
    const leftTopPts: THREE.Vector3[] = [];
    const rightTopPts: THREE.Vector3[] = [];
    const leftBotPts: THREE.Vector3[] = [];
    const rightBotPts: THREE.Vector3[] = [];
    const curvePoints: Array<{ x: number; y: number; z: number }> = [];

    const samples = 24;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const s = sampleCurve(t);
      curvePoints.push({ x: s.cx, y: s.cy, z: s.cz });

      leftBotPts.push(new THREE.Vector3(s.cx - s.rx * railOffset, s.cy - 0.02, s.cz - s.rz * railOffset));
      rightBotPts.push(new THREE.Vector3(s.cx + s.rx * railOffset, s.cy - 0.02, s.cz + s.rz * railOffset));
      leftTopPts.push(new THREE.Vector3(s.cx - s.rx * railOffset, s.cy + 0.98, s.cz - s.rz * railOffset));
      rightTopPts.push(new THREE.Vector3(s.cx + s.rx * railOffset, s.cy + 0.98, s.cz + s.rz * railOffset));

      // Vertical rope ties along the span (skip endpoints where solid deck anchor posts stand)
      if (i > 0 && i < samples && i % 2 === 0) {
        for (const side of [-1, 1]) {
          const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 5), this.ropeMat);
          tie.position.set(s.cx + s.rx * railOffset * side, s.cy + 0.48, s.cz + s.rz * railOffset * side);
          this.group.add(tie);
        }
      }
    }

    for (const pts of [leftTopPts, rightTopPts, leftBotPts, rightBotPts]) {
      const curve = new THREE.CatmullRomCurve3(pts);
      const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.048, 6, false), this.ropeMat);
      rope.castShadow = true;
      this.group.add(rope);
    }

    // Sturdy dark-wood anchor posts seated directly on both deck edges, matching deck railing tone & height
    for (const endT of [0, 1]) {
      const s = sampleCurve(endT);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 1.22, 8), this.darkWoodMat);
        post.position.set(s.cx + s.rx * railOffset * side, s.cy + 0.47, s.cz + s.rz * railOffset * side);
        post.castShadow = true;
        post.receiveShadow = true;
        this.group.add(post);
      }
    }

    this.ramps.push({
      x0,
      z0,
      y0,
      x1,
      z1,
      y1,
      halfWidth: width * 0.58,
      sag,
      label,
      curvePoints,
    });
  }

  private buildCabinWalls(
    cx: number,
    cz: number,
    floorY: number,
    w: number,
    d: number,
    wallH: number,
    doorSides: Array<'N' | 'S' | 'E' | 'W'>
  ): void {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const t = 0.18;
    const halfT = 0.09; // Exact visual half-thickness so doorways & verandas stay wide and unobstructed
    const doorW = 2.6;

    // Corner timber posts
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, wallH + 0.15, 8), this.darkWoodMat);
        post.position.set(cx + sx * hw, floorY + wallH * 0.5, cz + sz * hd);
        post.castShadow = true;
        this.group.add(post);
      }
    }

    const buildWallAxis = (
      side: 'N' | 'S' | 'E' | 'W',
      isHorizontal: boolean,
      fixedCoord: number,
      spanStart: number,
      spanEnd: number
    ) => {
      const spanLen = spanEnd - spanStart;
      const mid = (spanStart + spanEnd) * 0.5;
      const hasDoor = doorSides.includes(side);

      if (hasDoor) {
        const effectiveDoorW = Math.min(doorW, spanLen - 0.5);
        const segLen = (spanLen - effectiveDoorW) * 0.5;
        if (segLen > 0.2) {
          for (const dir of [-1, 1]) {
            const segCenter = mid + dir * (effectiveDoorW * 0.5 + segLen * 0.5);
            const jambCoord = mid + dir * (effectiveDoorW * 0.5);
            // Trim collider slightly back from doorway jamb for snag-free walk-through
            const colHalfLen = Math.max(0.08, segLen * 0.5 - 0.04);
            const colCenter = segCenter + dir * 0.04;
            if (isHorizontal) {
              this.addBoxMesh(segCenter, floorY + wallH * 0.5, fixedCoord, segLen, wallH, t, this.bambooMat);
              this.addBoxMesh(jambCoord, floorY + wallH * 0.5, fixedCoord, 0.12, wallH, t + 0.04, this.darkWoodMat);
              this.colliders.push({
                minX: colCenter - colHalfLen,
                maxX: colCenter + colHalfLen,
                minZ: fixedCoord - halfT,
                maxZ: fixedCoord + halfT,
                minY: floorY,
                maxY: floorY + wallH,
              });
            } else {
              this.addBoxMesh(fixedCoord, floorY + wallH * 0.5, segCenter, t, wallH, segLen, this.bambooMat);
              this.addBoxMesh(fixedCoord, floorY + wallH * 0.5, jambCoord, t + 0.04, wallH, 0.12, this.darkWoodMat);
              this.colliders.push({
                minX: fixedCoord - halfT,
                maxX: fixedCoord + halfT,
                minZ: colCenter - colHalfLen,
                maxZ: colCenter + colHalfLen,
                minY: floorY,
                maxY: floorY + wallH,
              });
            }
          }
        }
        // High timber lintel header over wide open doorway (leaves ~2.78m clear headroom!)
        const headerH = 0.42;
        if (isHorizontal) {
          this.addBoxMesh(mid, floorY + wallH - headerH * 0.5, fixedCoord, effectiveDoorW + 0.24, headerH, t + 0.04, this.darkWoodMat);
        } else {
          this.addBoxMesh(fixedCoord, floorY + wallH - headerH * 0.5, mid, t + 0.04, headerH, effectiveDoorW + 0.24, this.darkWoodMat);
        }
      } else {
        // Wall with a breezy open tropical window in the center
        const sillH = 1.05;
        const lintelH = 0.5;
        const winW = Math.min(2.2, spanLen * 0.48);
        const sideW = (spanLen - winW) * 0.5;

        if (isHorizontal) {
          this.addBoxMesh(mid, floorY + sillH * 0.5, fixedCoord, spanLen, sillH, t, this.bambooMat);
          this.addBoxMesh(mid, floorY + wallH - lintelH * 0.5, fixedCoord, spanLen, lintelH, t, this.bambooMat);
          for (const dir of [-1, 1]) {
            const sc = mid + dir * (winW * 0.5 + sideW * 0.5);
            this.addBoxMesh(sc, floorY + wallH * 0.5, fixedCoord, sideW, wallH, t, this.bambooMat);
          }
          this.colliders.push({
            minX: spanStart,
            maxX: spanEnd,
            minZ: fixedCoord - halfT,
            maxZ: fixedCoord + halfT,
            minY: floorY,
            maxY: floorY + wallH,
          });
        } else {
          this.addBoxMesh(fixedCoord, floorY + sillH * 0.5, mid, t, sillH, spanLen, this.bambooMat);
          this.addBoxMesh(fixedCoord, floorY + wallH - lintelH * 0.5, mid, t, lintelH, spanLen, this.bambooMat);
          for (const dir of [-1, 1]) {
            const sc = mid + dir * (winW * 0.5 + sideW * 0.5);
            this.addBoxMesh(fixedCoord, floorY + wallH * 0.5, sc, t, wallH, sideW, this.bambooMat);
          }
          this.colliders.push({
            minX: fixedCoord - halfT,
            maxX: fixedCoord + halfT,
            minZ: spanStart,
            maxZ: spanEnd,
            minY: floorY,
            maxY: floorY + wallH,
          });
        }
      }
    };

    buildWallAxis('N', true, cz - hd, cx - hw, cx + hw);
    buildWallAxis('S', true, cz + hd, cx - hw, cx + hw);
    buildWallAxis('W', false, cx - hw, cz - hd, cz + hd);
    buildWallAxis('E', false, cx + hw, cz - hd, cz + hd);
  }

  private addTimberBrace(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    radius = 0.13
  ): void {
    const p0 = new THREE.Vector3(x0, y0, z0);
    const p1 = new THREE.Vector3(x1, y1, z1);
    const dir = p1.clone().sub(p0);
    const len = dir.length();
    if (len < 0.2) return;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.12, len, 8), this.darkWoodMat);
    beam.position.copy(p0).add(p1).multiplyScalar(0.5);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    beam.castShadow = true;
    beam.receiveShadow = true;
    this.group.add(beam);
  }

  private addTrunkCollar(x: number, floorY: number, z: number, radius = 0.62): void {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.09, 8, 16), this.darkWoodMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(x, floorY + 0.05, z);
    collar.castShadow = true;
    this.group.add(collar);
  }

  private buildRoomDeckAndStilts(room: RoomInfo, supportMode: 'stilts' | 'hybrid' | 'branch' = 'stilts'): void {
    const hw = room.deckW * 0.5;
    const hd = room.deckD * 0.5;
    this.addBoxMesh(room.centerX, room.floorY - 0.14, room.centerZ, room.deckW, 0.28, room.deckD, this.woodMat);

    // Heavy under-deck timber perimeter girders (gives branch-mounted decks authentic carpentry)
    this.addBoxMesh(room.centerX, room.floorY - 0.38, room.centerZ - hd + 0.35, room.deckW - 0.3, 0.24, 0.22, this.darkWoodMat);
    this.addBoxMesh(room.centerX, room.floorY - 0.38, room.centerZ + hd - 0.35, room.deckW - 0.3, 0.24, 0.22, this.darkWoodMat);
    this.addBoxMesh(room.centerX - hw + 0.35, room.floorY - 0.38, room.centerZ, 0.22, 0.24, room.deckD - 0.3, this.darkWoodMat);
    this.addBoxMesh(room.centerX + hw - 0.35, room.floorY - 0.38, room.centerZ, 0.22, 0.24, room.deckD - 0.3, this.darkWoodMat);

    if (supportMode === 'stilts') {
      // Lower pavilion stilts down to sandy ground
      for (const sx of [-1, 0, 1]) {
        for (const sz of [-1, 1]) {
          if (sx === 0 && room.deckW < 7.5) continue;
          this.addStilt(room.centerX + sx * (hw - 0.35), room.centerZ + sz * (hd - 0.35), room.floorY - 0.2);
        }
      }
    } else if (supportMode === 'hybrid') {
      // Branch-cradled mid-level decks: only 2 outer helper posts + angled braces onto the cradling bough underneath
      this.addStilt(room.centerX - (hw - 0.45), room.centerZ + (hd - 0.45), room.floorY - 0.2);
      this.addStilt(room.centerX + (hw - 0.45), room.centerZ - (hd - 0.45), room.floorY - 0.2);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          this.addTimberBrace(
            room.centerX + sx * (hw - 0.65),
            room.floorY - 0.36,
            room.centerZ + sz * (hd - 0.65),
            room.centerX + sx * 0.55,
            room.floorY - 1.35,
            room.centerZ + sz * 0.35,
            0.13
          );
        }
      }
    } else {
      // Pure branch-mounted high cabins (Rooms 5 & 6): ZERO ground stilts!
      // 4 heavy angled timber knee-braces bolting the deck corners directly onto the thick diagonal boughs
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          this.addTimberBrace(
            room.centerX + sx * (hw - 0.55),
            room.floorY - 0.36,
            room.centerZ + sz * (hd - 0.55),
            room.centerX + sx * 0.35,
            room.floorY - 1.55,
            room.centerZ + sz * 0.35,
            0.15
          );
        }
      }
    }

    this.decks.push({
      minX: room.centerX - hw,
      maxX: room.centerX + hw,
      minZ: room.centerZ - hd,
      maxZ: room.centerZ + hd,
      y: room.floorY,
      roomName: room.name,
    });
  }

  private buildSixRoomTreehouse(): void {
    // ── ROOM 1: Beach Pavilion (Level 1, open-air grand porch on stilts + back-west corner trunk) ──
    const r1 = TREEHOUSE_ROOMS_LOCAL[0]; // center (-5.2, -1.2), 9.2 x 7.2 -> X: [-9.8, -0.6], Z: [-4.8, 2.4]
    this.buildRoomDeckAndStilts(r1, 'stilts');
    this.addTrunkCollar(-9.5, r1.floorY, -4.5, 0.56);
    const r1WallH = 3.2;
    for (const sx of [-4.2, -2.0, 2.0, 4.2]) {
      for (const sz of [-3.2, 3.2]) {
        if (sx < -4.0 && sz < -3.0) continue;
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, r1WallH, 8), this.darkWoodMat);
        p.position.set(r1.centerX + sx, r1.floorY + r1WallH * 0.5, r1.centerZ + sz);
        p.castShadow = true;
        this.group.add(p);
      }
    }
    this.addThatchedRoof(r1.centerX, r1.floorY + r1WallH, r1.centerZ, r1.deckW + 1.4, r1.deckD + 1.4, 2.2, false);
    this.addRoomSign(r1.centerX, r1.floorY + r1WallH - 0.15, r1.centerZ + 3.65, 0, 'Room 1: Beach Pavilion');
    this.addLantern(r1.centerX - 2.0, r1.floorY + r1WallH - 0.55, r1.centerZ + 2.0);
    this.addLantern(r1.centerX + 2.0, r1.floorY + r1WallH - 0.55, r1.centerZ + 2.0);
    // Exact railing openings matching stair/landing handrails: South beach stair (x=-5.2), West Landing A (z=-1.6..1.2), East stair B (z=-1.6)
    this.addEdgeRailingsWithGaps(-9.8, 2.4, -0.6, 2.4, r1.floorY, [[0.2967, 0.7033]]);
    this.addEdgeRailingsWithGaps(-9.8, -4.8, -0.6, -4.8, r1.floorY, [[0.0, 0.10]]);
    this.addEdgeRailingsWithGaps(-9.8, -4.8, -9.8, 2.4, r1.floorY, [
      [0.0, 0.14],
      [0.4444, 0.8333],
    ]);
    this.addEdgeRailingsWithGaps(-0.6, -4.8, -0.6, 2.4, r1.floorY, [[0.2542, 0.6347]]);

    // ── ROOM 2: Bamboo Study (Level 2 Mid-West Cabin cradled by Bough 3 + West Balcony Trunk) ──
    const r2 = TREEHOUSE_ROOMS_LOCAL[1]; // center (-13.4, -9.6), 7.6 x 6.4 -> X: [-17.2, -9.6], Z: [-12.8, -6.4]
    this.buildRoomDeckAndStilts(r2, 'hybrid');
    this.addTrunkCollar(-16.8, r2.floorY, -6.8, 0.68);
    this.buildCabinWalls(r2.centerX, r2.centerZ, r2.floorY, 4.6, 3.6, 3.2, ['S', 'N']);
    this.addThatchedRoof(r2.centerX, r2.floorY + 3.2, r2.centerZ, 7.2, 6.0, 2.2, false);
    this.addRoomSign(r2.centerX, r2.floorY + 3.0, r2.centerZ + 1.92, 0, 'Room 2: Bamboo Study');
    this.addLantern(r2.centerX, r2.floorY + 2.65, r2.centerZ);
    // Exact railing openings: South stair A (x=-13.4), North Landing C (x=-17.2..-14.6), trunk cutout at front-west corner
    this.addEdgeRailingsWithGaps(-17.2, -6.4, -9.6, -6.4, r2.floorY, [
      [0.0, 0.14],
      [0.3197, 0.6803],
    ]);
    this.addEdgeRailingsWithGaps(-17.2, -12.8, -9.6, -12.8, r2.floorY, [[0.0, 0.3421]]);
    this.addEdgeRailingsWithGaps(-17.2, -12.8, -17.2, -6.4, r2.floorY, [[0.84, 1.0]]);
    this.addEdgeRailingsWithGaps(-9.6, -12.8, -9.6, -6.4, r2.floorY, []);

    // ── ROOM 3: Lagoon Veranda (Level 2 Mid-East Cabin cradled by Bough 4 + East Balcony Trunk) ──
    const r3 = TREEHOUSE_ROOMS_LOCAL[2]; // center (8.2, -1.0), 8.0 x 6.6 -> X: [4.2, 12.2], Z: [-4.3, 2.3]
    this.buildRoomDeckAndStilts(r3, 'hybrid');
    this.addTrunkCollar(11.9, r3.floorY, -4.0, 0.62);
    this.buildCabinWalls(r3.centerX, r3.centerZ, r3.floorY, 4.8, 3.6, 3.2, ['W', 'S', 'N']);
    this.addThatchedRoof(r3.centerX, r3.floorY + 3.2, r3.centerZ, 7.4, 6.2, 2.0, false);
    this.addRoomSign(r3.centerX, r3.floorY + 3.0, r3.centerZ + 1.92, 0, 'Room 3: Lagoon Veranda');
    this.addLantern(r3.centerX, r3.floorY + 2.65, r3.centerZ);
    // Exact railing openings: South beach stair (x=8.2), North stair D (x=8.4), West stair B (z=-1.6), trunk cutout at back-east corner
    this.addEdgeRailingsWithGaps(4.2, 2.3, 12.2, 2.3, r3.floorY, [[0.3163, 0.6838]]);
    this.addEdgeRailingsWithGaps(4.2, -4.3, 12.2, -4.3, r3.floorY, [
      [0.3538, 0.6963],
      [0.86, 1.0],
    ]);
    this.addEdgeRailingsWithGaps(4.2, -4.3, 4.2, 2.3, r3.floorY, [[0.2015, 0.6167]]);
    this.addEdgeRailingsWithGaps(12.2, -4.3, 12.2, 2.3, r3.floorY, [[0.0, 0.16]]);

    // ── ROOM 4: Banyan Heart Chamber (Level 2.5 Rear Hub cradled by Bough 5 behind the central trunk) ──
    const r4 = TREEHOUSE_ROOMS_LOCAL[3]; // center (0.6, -20.8), 7.8 x 6.6 -> X: [-3.3, 4.5], Z: [-24.1, -17.5]
    this.buildRoomDeckAndStilts(r4, 'hybrid');
    this.buildCabinWalls(r4.centerX, r4.centerZ, r4.floorY, 4.6, 3.6, 3.2, ['W', 'E', 'S']);
    this.addThatchedRoof(r4.centerX, r4.floorY + 3.2, r4.centerZ, 7.2, 6.2, 2.3, false);
    this.addRoomSign(r4.centerX, r4.floorY + 3.0, r4.centerZ + 1.92, 0, 'Room 4: Banyan Heart');
    this.addLantern(r4.centerX, r4.floorY + 2.65, r4.centerZ);
    // Wide railing openings: West canopy bridge (z=-20.8), East canopy bridge (z=-20.8)
    this.addEdgeRailingsWithGaps(-3.3, -17.5, 4.5, -17.5, r4.floorY, []);
    this.addEdgeRailingsWithGaps(-3.3, -24.1, 4.5, -24.1, r4.floorY, []);
    this.addEdgeRailingsWithGaps(-3.3, -24.1, -3.3, -17.5, r4.floorY, [[0.30909, 0.69091]]);
    this.addEdgeRailingsWithGaps(4.5, -24.1, 4.5, -17.5, r4.floorY, [[0.30909, 0.69091]]);

    // ── ROOM 5: Canopy Lookout (Level 3 High West Branch-Mounted Treehouse — ZERO ground stilts!) ──
    const r5 = TREEHOUSE_ROOMS_LOCAL[4]; // center (-6.2, -14.0), 6.4 x 6.2 -> X: [-9.4, -3.0], Z: [-17.1, -10.9]
    this.buildRoomDeckAndStilts(r5, 'branch');
    for (const sx of [-2.8, 2.8]) {
      for (const sz of [-2.7, 2.7]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.2, 8), this.darkWoodMat);
        p.position.set(r5.centerX + sx, r5.floorY + 1.6, r5.centerZ + sz);
        this.group.add(p);
      }
    }
    this.addThatchedRoof(r5.centerX, r5.floorY + 3.2, r5.centerZ, 6.8, 6.6, 2.5, true);
    this.addRoomSign(r5.centerX, r5.floorY + 2.95, r5.centerZ + 2.95, 0, 'Room 5: Canopy Lookout');
    this.addLantern(r5.centerX, r5.floorY + 2.6, r5.centerZ);
    // Exact railing openings: West stair C (z=-14.5), North bridge to Room 4 (x=-6.2), East sky bridge to Room 6 (z=-15.8)
    this.addEdgeRailingsWithGaps(-9.4, -10.9, -3.0, -10.9, r5.floorY, []);
    this.addEdgeRailingsWithGaps(-9.4, -17.1, -3.0, -17.1, r5.floorY, [[0.303125, 0.696875]]);
    this.addEdgeRailingsWithGaps(-9.4, -17.1, -9.4, -10.9, r5.floorY, [[0.1984, 0.6403]]);
    this.addEdgeRailingsWithGaps(-3.0, -17.1, -3.0, -10.9, r5.floorY, [[0.02, 0.46]]);

    // ── ROOM 6: Cliffside Gazebo (Level 3 High East Branch-Mounted Treehouse — ZERO ground stilts!) ──
    const r6 = TREEHOUSE_ROOMS_LOCAL[5]; // center (8.4, -13.8), 6.4 x 6.2 -> X: [5.2, 11.6], Z: [-16.9, -10.7]
    this.buildRoomDeckAndStilts(r6, 'branch');
    this.addTrunkCollar(11.65, r6.floorY, -10.7, 0.54);
    for (const sx of [-2.8, 2.8]) {
      for (const sz of [-2.7, 2.7]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.2, 8), this.darkWoodMat);
        p.position.set(r6.centerX + sx, r6.floorY + 1.6, r6.centerZ + sz);
        this.group.add(p);
      }
    }
    this.addThatchedRoof(r6.centerX, r6.floorY + 3.2, r6.centerZ, 6.8, 6.6, 2.5, true);
    this.addRoomSign(r6.centerX, r6.floorY + 2.95, r6.centerZ + 2.95, 0, 'Room 6: Cliffside Gazebo');
    this.addLantern(r6.centerX, r6.floorY + 2.6, r6.centerZ);
    // Exact railing openings: South stair D (x=8.4), North bridge to Room 4 (x=7.8), West sky bridge to Room 5 (z=-15.6)
    this.addEdgeRailingsWithGaps(5.2, -10.7, 11.6, -10.7, r6.floorY, [
      [0.2859, 0.7141],
      [0.90, 1.0],
    ]);
    this.addEdgeRailingsWithGaps(5.2, -16.9, 11.6, -16.9, r6.floorY, [[0.209375, 0.603125]]);
    this.addEdgeRailingsWithGaps(5.2, -16.9, 5.2, -10.7, r6.floorY, [[0.02, 0.44]]);
    this.addEdgeRailingsWithGaps(11.6, -16.9, 11.6, -10.7, r6.floorY, [[0.90, 1.0]]);

    // ── WOODEN STAIRCASES & LANDINGS (orthogonal, flush, solidly supported, snag-free) ──
    // Beach -> Room 1 (wide grand entry stairs seated solidly into the sand)
    const beachStairY0 = getLocalTerrainHeight(-5.2, 5.6);
    this.addWoodenStairs(-5.2, 5.6, beachStairY0, -5.2, 2.4, r1.floorY, 3.6, 'Beach Stairs', { groundBase: true });
    for (const side of [-1, 1]) {
      const postX = -5.2 + side * 2.05;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 8), this.darkWoodMat);
      post.position.set(postX, beachStairY0 + 1.7, 5.6);
      post.castShadow = true;
      this.group.add(post);
      this.addLantern(postX, beachStairY0 + 2.35, 5.6);
    }
    this.addBoxMesh(-5.2, beachStairY0 + 3.4, 5.6, 4.6, 0.22, 0.24, this.darkWoodMat, true);
    this.addBoxMesh(-5.2, beachStairY0 + 2.86, 5.6, 4.3, 0.16, 0.2, this.darkWoodMat, true);
    for (const sx of [-0.9, 0.9]) {
      this.addBoxMesh(-5.2 + sx, beachStairY0 + 3.13, 5.6, 0.14, 0.54, 0.18, this.darkWoodMat, true);
    }
    this.addRoomSign(-5.2, beachStairY0 + 3.13, 5.74, 0, 'TREEHOUSE ENTRANCE', 'Walk Up to Rooms 1-6');

    // Beach -> Room 3 (wide gentle eastern beach stairs seated solidly into the sand)
    const lagoonStairY0 = getLocalTerrainHeight(8.2, 6.8);
    this.addWoodenStairs(8.2, 6.8, lagoonStairY0, 8.2, 2.3, r3.floorY, 2.8, 'Lagoon Stairs', { groundBase: true });
    for (const side of [-1, 1]) {
      const postX = 8.2 + side * 1.65;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.4, 7), this.darkWoodMat);
      post.position.set(postX, lagoonStairY0 + 1.15, 6.8);
      this.group.add(post);
      this.addLantern(postX, lagoonStairY0 + 1.9, 6.8);
    }

    // West Landing A + Stairs A: Room 1 West -> solid timber landing -> straight North into Room 2 South
    this.addLandingPlatform(-14.77, -9.8, -1.6, 1.2, r1.floorY, r1.name);
    this.addRailingSegment(-14.77, 1.2, -9.8, 1.2, r1.floorY);
    this.addRailingSegment(-14.77, -1.6, -14.77, 1.2, r1.floorY);
    this.addRailingSegment(-12.03, -1.6, -9.8, -1.6, r1.floorY);
    this.addWoodenStairs(-13.4, -1.6, r1.floorY, -13.4, -6.4, r2.floorY, 2.6, 'West Stairs', { midStilts: true });

    // Stairs B: Room 1 East -> Room 3 West (gentle cross-courtyard stair)
    this.addWoodenStairs(-0.6, -1.6, r1.floorY, 4.2, -1.6, r3.floorY, 2.6, 'East Stairs', { midStilts: true });

    // North Landing C + Stairs C: Room 2 North -> solid timber landing -> straight East into Room 5 West
    this.addLandingPlatform(-17.2, -14.6, -15.87, -12.8, r2.floorY, r2.name);
    this.addRailingSegment(-17.2, -15.87, -17.2, -12.8, r2.floorY);
    this.addRailingSegment(-17.2, -15.87, -14.6, -15.87, r2.floorY);
    this.addRailingSegment(-14.6, -13.13, -14.6, -12.8, r2.floorY);
    this.addWoodenStairs(-14.6, -14.5, r2.floorY, -9.4, -14.5, r5.floorY, 2.6, 'Canopy Stairs', { midStilts: true });

    // Stairs D: Room 3 North -> Room 6 South (climbs straight up to the high east branch cabin!)
    this.addWoodenStairs(8.4, -4.3, r3.floorY, 8.4, -10.7, r6.floorY, 2.6, 'Gazebo Stairs', { midStilts: true });

    // ── SUSPENSION ROPE BRIDGES (weaving around the giant central trunk!) ──
    // High Canopy Sky Bridge: Room 5 East <-> Room 6 West (passes right behind the massive central trunk!)
    this.addRopeBridge(-3.0, -15.8, r5.floorY, 5.2, -15.6, r6.floorY, 2.4, 0.32, 'High Canopy Bridge');
    // West Banyan Bridge: Room 5 North <-> Room 4 West (smooth curved bridge flush into both deck edges)
    this.addCurvedRopeBridge(-6.2, -17.1, r5.floorY, 0, -1, -3.3, -20.8, r4.floorY, 1, 0, 2.4, 0.24, 'West Banyan Bridge');
    // East Banyan Bridge: Room 6 North <-> Room 4 East (smooth curved bridge flush into both deck edges)
    this.addCurvedRopeBridge(7.8, -16.9, r6.floorY, 0, -1, 4.5, -20.8, r4.floorY, -1, 0, 2.4, 0.24, 'East Banyan Bridge');
  }

  private buildPierAndDock(): void {
    const pierX = 1.2;
    const pierY = 1.42;
    const pierW = 3.2;

    // Gentle wooden entry ramp from sand onto pier
    this.addWoodenStairs(pierX, 3.0, getLocalTerrainHeight(pierX, 3.0), pierX, 4.6, pierY, pierW, 'Pier Ramp', {
      groundBase: true,
    });

    // Main wooden pier boardwalk extending out into turquoise lagoon (z=4.6 to 17.2)
    const pierLen = 12.6;
    const pierMidZ = 4.6 + pierLen * 0.5;
    this.addBoxMesh(pierX, pierY - 0.14, pierMidZ, pierW, 0.28, pierLen, this.woodMat);

    this.decks.push({
      minX: pierX - pierW * 0.5,
      maxX: pierX + pierW * 0.5,
      minZ: 4.5,
      maxZ: 17.2,
      y: pierY,
      roomName: 'Escape Boat Pier',
    });

    // Walkable deck surface on the moored escape boat so players can step aboard
    this.decks.push({
      minX: BOAT_MOOR_LOCAL.x - 1.45,
      maxX: BOAT_MOOR_LOCAL.x + 1.45,
      minZ: BOAT_MOOR_LOCAL.z - 2.6,
      maxZ: BOAT_MOOR_LOCAL.z + 2.6,
      y: 0.72,
      roomName: 'Purple Escape Boat',
    });

    // Lockbox pedestal collider on pier edge
    this.colliders.push({
      minX: LOCKBOX_LOCAL.x - 0.38,
      maxX: LOCKBOX_LOCAL.x + 0.38,
      minZ: LOCKBOX_LOCAL.z - 0.38,
      maxZ: LOCKBOX_LOCAL.z + 0.38,
      minY: pierY,
      maxY: pierY + 1.6,
    });

    // Pier pilings & bollards
    for (let z = 5.2; z <= 16.8; z += 2.3) {
      for (const side of [-1, 1]) {
        const px = pierX + side * (pierW * 0.5 - 0.22);
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 5.2, 8), this.darkWoodMat);
        piling.position.set(px, pierY - 2.0, z);
        piling.castShadow = true;
        this.group.add(piling);
      }
    }

    // Pier entrance sign (clean sans-serif!)
    const signPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.4, 7), this.darkWoodMat);
    signPostL.position.set(pierX - 1.35, pierY + 1.15, 5.2);
    const signPostR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.4, 7), this.darkWoodMat);
    signPostR.position.set(pierX + 1.35, pierY + 1.15, 5.2);
    this.group.add(signPostL, signPostR);
    this.addRoomSign(pierX, pierY + 2.25, 5.2, Math.PI, 'ESCAPE BOAT DOCK', '6-Digit Master Code Required');

    // Heavy iron mooring chain connecting the Locked Chain Box to the moored purple boat
    const chainPts = [
      new THREE.Vector3(LOCKBOX_LOCAL.x + 0.18, LOCKBOX_LOCAL.y + 1.12, LOCKBOX_LOCAL.z),
      new THREE.Vector3(3.4, 0.95, 15.8),
      new THREE.Vector3(4.3, 0.72, 16.4),
      new THREE.Vector3(BOAT_MOOR_LOCAL.x - 0.35, 1.18, BOAT_MOOR_LOCAL.z + 2.1),
    ];
    const chainCurve = new THREE.CatmullRomCurve3(chainPts);
    this.chainMesh = new THREE.Mesh(
      new THREE.TubeGeometry(chainCurve, 18, 0.06, 7, false),
      new THREE.MeshStandardMaterial({ color: '#39424d', metalness: 0.85, roughness: 0.35 })
    );
    this.chainMesh.castShadow = true;
    this.group.add(this.chainMesh);
  }

  public setBoatUnlockedVisual(unlocked: boolean): void {
    if (this.chainMesh) {
      this.chainMesh.visible = !unlocked;
    }
    if (this.lockboxGlowLight) {
      this.lockboxGlowLight.color.setHex(unlocked ? 0x8cff2e : 0xff4d5e);
    }
  }

  public sampleWalkableHeight(worldX: number, worldZ: number, currentFeetY: number): { y: number; roomName: string | null } {
    let bestY = getTerrainHeight(worldX, worldZ);
    let roomName: string | null = null;
    const stepUpAllowance = 1.15;

    const x = worldX - COVE2_ORIGIN.x;
    const z = worldZ - COVE2_ORIGIN.z;
    if (x < -22 || x > 22 || z < -30 || z > 24) {
      return { y: bestY, roomName: null };
    }

    for (const deck of this.decks) {
      if (x >= deck.minX - 0.28 && x <= deck.maxX + 0.28 && z >= deck.minZ - 0.28 && z <= deck.maxZ + 0.28) {
        if (deck.y <= currentFeetY + stepUpAllowance && deck.y >= bestY - 0.05) {
          bestY = deck.y;
          roomName = deck.roomName || null;
        }
      }
    }

    for (const ramp of this.ramps) {
      if (ramp.curvePoints && ramp.curvePoints.length >= 2) {
        const pts = ramp.curvePoints;
        let bestDistSq = Infinity;
        let bestRampY = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const sdx = b.x - a.x;
          const sdz = b.z - a.z;
          const sLenSq = sdx * sdx + sdz * sdz;
          if (sLenSq < 1e-6) continue;
          const sLen = Math.sqrt(sLenSq);
          const rawT = ((x - a.x) * sdx + (z - a.z) * sdz) / sLenSq;
          const minT = i === 0 ? -0.58 / sLen : 0;
          const maxT = i === pts.length - 2 ? 1 + 0.58 / sLen : 1;
          if (rawT < minT || rawT > maxT) continue;
          const tc = THREE.MathUtils.clamp(rawT, 0, 1);
          const px = a.x + sdx * tc;
          const pz = a.z + sdz * tc;
          const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestRampY = THREE.MathUtils.lerp(a.y, b.y, tc);
          }
        }
        if (bestDistSq <= (ramp.halfWidth + 0.22) * (ramp.halfWidth + 0.22)) {
          if (bestRampY <= currentFeetY + stepUpAllowance && bestRampY >= bestY - 0.05) {
            bestY = bestRampY;
            if (!roomName && ramp.label) roomName = ramp.label;
          }
        }
        continue;
      }

      const dx = ramp.x1 - ramp.x0;
      const dz = ramp.z1 - ramp.z0;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 1e-4) continue;
      const len = Math.sqrt(lenSq);
      const extT = 0.58 / len;
      const t = ((x - ramp.x0) * dx + (z - ramp.z0) * dz) / lenSq;
      if (t < -extT || t > 1 + extT) continue;
      const tc = THREE.MathUtils.clamp(t, 0, 1);
      const projX = ramp.x0 + dx * tc;
      const projZ = ramp.z0 + dz * tc;
      const perpDist = Math.hypot(x - projX, z - projZ);
      if (perpDist <= ramp.halfWidth + 0.22) {
        const rampY = THREE.MathUtils.lerp(ramp.y0, ramp.y1, tc) - Math.sin(tc * Math.PI) * ramp.sag;
        if (rampY <= currentFeetY + stepUpAllowance && rampY >= bestY - 0.05) {
          bestY = rampY;
          if (!roomName && ramp.label) roomName = ramp.label;
        }
      }
    }

    return { y: bestY, roomName };
  }

  public resolveHorizontalCollisions(pos: THREE.Vector3, feetY: number, radius = 0.36): void {
    const lx0 = pos.x - COVE2_ORIGIN.x;
    const lz0 = pos.z - COVE2_ORIGIN.z;
    if (lx0 < -22 || lx0 > 22 || lz0 < -30 || lz0 > 24) return;

    let lx = lx0;
    let lz = lz0;
    const headY = feetY + 1.65;
    for (const box of this.colliders) {
      if (headY < box.minY + 0.12 || feetY > box.maxY - 0.15) continue;
      const closestX = THREE.MathUtils.clamp(lx, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(lz, box.minZ, box.maxZ);
      const dx = lx - closestX;
      const dz = lz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          lx += (dx / dist) * push;
          lz += (dz / dist) * push;
        } else {
          // Inside box: push out along shallowest axis
          const penLeft = Math.abs(lx - box.minX);
          const penRight = Math.abs(box.maxX - lx);
          const penFront = Math.abs(lz - box.minZ);
          const penBack = Math.abs(box.maxZ - lz);
          const minPen = Math.min(penLeft, penRight, penFront, penBack);
          if (minPen === penLeft) lx = box.minX - radius;
          else if (minPen === penRight) lx = box.maxX + radius;
          else if (minPen === penFront) lz = box.minZ - radius;
          else lz = box.maxZ + radius;
        }
      }
    }

    // Keep players safely inside handrails on BOTH elevated wooden staircases AND rope bridges
    for (const ramp of this.ramps) {
      const isBridge = ramp.sag > 0;
      const isElevatedStair = Math.abs(ramp.y1 - ramp.y0) >= 0.35;
      if (!isBridge && !isElevatedStair) continue;

      if (ramp.curvePoints && ramp.curvePoints.length >= 2) {
        const pts = ramp.curvePoints;
        const segCount = pts.length - 1;
        let bestDistSq = Infinity;
        let bestProjX = 0;
        let bestProjZ = 0;
        let bestRampY = 0;
        let bestU = -1;
        for (let i = 0; i < segCount; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const sdx = b.x - a.x;
          const sdz = b.z - a.z;
          const sLenSq = sdx * sdx + sdz * sdz;
          if (sLenSq < 1e-6) continue;
          const tc = THREE.MathUtils.clamp(((lx - a.x) * sdx + (lz - a.z) * sdz) / sLenSq, 0, 1);
          const px = a.x + sdx * tc;
          const pz = a.z + sdz * tc;
          const dSq = (lx - px) * (lx - px) + (lz - pz) * (lz - pz);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestProjX = px;
            bestProjZ = pz;
            bestRampY = THREE.MathUtils.lerp(a.y, b.y, tc);
            bestU = (i + tc) / segCount;
          }
        }
        if (bestU > 0.04 && bestU < 0.96) {
          const ox = lx - bestProjX;
          const oz = lz - bestProjZ;
          const perpDist = Math.hypot(ox, oz);
          const maxLateral = Math.max(0.45, ramp.halfWidth - 0.24);
          if (perpDist > maxLateral && perpDist < ramp.halfWidth + 0.55) {
            if (Math.abs(feetY - bestRampY) < 0.9) {
              const scale = maxLateral / perpDist;
              lx = bestProjX + ox * scale;
              lz = bestProjZ + oz * scale;
            }
          }
        }
        continue;
      }

      const dx = ramp.x1 - ramp.x0;
      const dz = ramp.z1 - ramp.z0;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 1e-4) continue;
      const t = ((lx - ramp.x0) * dx + (lz - ramp.z0) * dz) / lenSq;
      if (t <= 0.04 || t >= 0.96) continue;
      const projX = ramp.x0 + dx * t;
      const projZ = ramp.z0 + dz * t;
      const ox = lx - projX;
      const oz = lz - projZ;
      const perpDist = Math.hypot(ox, oz);
      const maxLateral = Math.max(0.45, ramp.halfWidth - 0.24);
      if (perpDist > maxLateral && perpDist < ramp.halfWidth + 0.55) {
        const rampY = THREE.MathUtils.lerp(ramp.y0, ramp.y1, t) - Math.sin(t * Math.PI) * ramp.sag;
        const aboveGround = isBridge || rampY > getLocalTerrainHeight(projX, projZ) + 0.35;
        if (aboveGround && Math.abs(feetY - rampY) < 0.9) {
          const scale = maxLateral / perpDist;
          lx = projX + ox * scale;
          lz = projZ + oz * scale;
        }
      }
    }

    pos.x = lx + COVE2_ORIGIN.x;
    pos.z = lz + COVE2_ORIGIN.z;
  }

  public update(time: number, boatEscapeT: number): void {
    // Escape boat gentle bobbing or sailing out to sea!
    if (boatEscapeT > 0) {
      const sailDist = Math.pow(boatEscapeT, 1.35) * 42;
      this.boatGroup.position.set(
        BOAT_MOOR_LOCAL.x + Math.sin(boatEscapeT * 2.4) * 1.2,
        BOAT_MOOR_LOCAL.y + Math.sin(time * 3.5) * 0.06,
        BOAT_MOOR_LOCAL.z + sailDist
      );
      this.boatGroup.rotation.y = Math.PI * 0.03 + Math.sin(boatEscapeT * 2.0) * 0.06;
      this.boatGroup.rotation.z = Math.sin(time * 3.0) * 0.03;
    } else {
      this.boatGroup.position.set(
        BOAT_MOOR_LOCAL.x,
        BOAT_MOOR_LOCAL.y + Math.sin(time * 2.1) * 0.07,
        BOAT_MOOR_LOCAL.z
      );
      this.boatGroup.rotation.z = Math.sin(time * 1.7) * 0.035;
      this.boatGroup.rotation.x = Math.cos(time * 1.4) * 0.02;
    }
  }
}
