import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SPECIMEN_DEFS } from '../data/mycology';
import { MorphologyId, WorldSpecimenState } from '../types';
import { BALLOON_PAD, getTerrainHeight, KARST_FORMATIONS, RAIN_DRUM_POS } from './Terrain';

export interface SpecimenVisual extends WorldSpecimenState {
  group: THREE.Group;
  beaconRing: THREE.Mesh;
  beaconLight: THREE.PointLight;
  disguiseGroup: THREE.Group;
  specimenMesh: THREE.Group;
}

const SPECIMEN_PLACEMENTS: Record<MorphologyId, [number, number]> = {
  // 4 Underwater Mycoral specimens disguised among sea fans
  true_hyphae: [-11.5, 15.5],
  pseudohyphae: [-3.5, 22.5],
  septated_hyphae: [6.5, 17.5],
  aseptate_hyphae: [13.5, 24.5],

  // 10 Land / Jungle / Bluff Spore specimens
  arthroconidia: [-16.0, -14.5],
  phialoconidia: [-7.0, -16.5],
  ascospores: [2.5, -22.5], // Rain-sprouting
  basidiospores: [-14.0, -25.5], // Rain-sprouting (mushroom gills!)
  sporangiospores: [-25.0, -18.5],
  blastoconidia: [9.0, -21.0],
  chlamydoconidia: [-1.5, -29.0],
  zygospore: [13.5, -29.5], // Rain-sprouting
  tuberculate_macroconidia: [-21.5, -31.0],
  spherule: [24.0, -22.5],
};

export class WorldEntities {
  public readonly group = new THREE.Group();
  public readonly specimens: SpecimenVisual[] = [];
  public balloonGroup = new THREE.Group();
  public lensViewModel = new THREE.Group();
  public crabGroup = new THREE.Group();
  public rainDrumGroup = new THREE.Group();

  private ambientCrabs: Array<{ mesh: THREE.Group; cx: number; cz: number; phase: number }> = [];
  private activeStealCrab: {
    active: boolean;
    timer: number;
    duration: number;
    startPos: THREE.Vector3;
    targetPos: THREE.Vector3;
  } = {
    active: false,
    timer: 0,
    duration: 1.6,
    startPos: new THREE.Vector3(),
    targetPos: new THREE.Vector3(),
  };

  private loader = new GLTFLoader();
  private templates = new Map<string, THREE.Group>();

  public async loadAll(camera: THREE.Camera, cliffMeshes: THREE.Mesh[] = []): Promise<void> {
    const paths = [
      'assets/models/mushroom_balloon.glb',
      'assets/models/escape_boat.glb',
      'assets/models/chain_lockbox.glb',
      'assets/models/crab.glb',
      'assets/models/sea_fan.glb',
      'assets/models/palm_tree.glb',
      'assets/models/palm_tree_lean.glb',
      'assets/models/rainforest_tree_a.glb',
      'assets/models/rainforest_tree_b.glb',
      'assets/models/cliff_shrub.glb',
      'assets/models/cliff_tree_stunted.glb',
      'assets/models/cliff_crevice_patch.glb',
      'assets/models/magic_mushroom.glb',
      'assets/models/tropical_fern.glb',
      'assets/models/magnifying_lens.glb',
      'assets/models/mycoral_true.glb',
      'assets/models/mycoral_pseudo.glb',
      'assets/models/mycoral_septate.glb',
      'assets/models/mycoral_aseptate.glb',
    ];

    await Promise.all(
      paths.map(async (p) => {
        try {
          const gltf = await this.loader.loadAsync(p);
          gltf.scene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });
          this.templates.set(p, gltf.scene);
        } catch (err) {
          console.warn('Failed to load GLB:', p, err);
        }
      })
    );

    this.placeBalloon();
    this.placeLensViewModel(camera);
    this.placeCrab();
    this.placeRainDrum();
    this.populateCoveFloraAndCorals(cliffMeshes);
    this.populateSpecimens();
  }

  public cloneTemplate(path: string): THREE.Group {
    const tpl = this.templates.get(path);
    return tpl ? tpl.clone(true) : new THREE.Group();
  }

  private placeBalloon(): void {
    const model = this.cloneTemplate('assets/models/mushroom_balloon.glb');
    // Grounded cleanly on cliffside launch pad
    const box = new THREE.Box3().setFromObject(model);
    if (!box.isEmpty()) {
      model.position.y -= box.min.y;
    }
    this.balloonGroup.add(model);

    // Subtle stone platform ring beneath balloon
    const padMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(BALLOON_PAD.radius, BALLOON_PAD.radius + 0.8, 0.45, 24),
      new THREE.MeshStandardMaterial({ color: '#e6d6b8', roughness: 0.85 })
    );
    padMesh.position.set(BALLOON_PAD.x, BALLOON_PAD.y - 0.15, BALLOON_PAD.z);
    padMesh.receiveShadow = true;
    this.group.add(padMesh);

    // Bioluminescent beacon around pad
    const light = new THREE.PointLight(0x8cff2e, 2.5, 22, 1.5);
    light.position.set(0, 4.5, 0);
    this.balloonGroup.add(light);

    this.balloonGroup.position.set(BALLOON_PAD.x, BALLOON_PAD.y + 0.05, BALLOON_PAD.z);
    this.group.add(this.balloonGroup);
  }

  private lensEquipT = 0;

  public isLensVisible(): boolean {
    return this.lensEquipT > 0.01;
  }

  public resetLensHolster(): void {
    this.lensEquipT = 0;
    this.lensViewModel.visible = false;
    this.lensViewModel.position.set(0.27, -0.46, -0.54);
  }

  private placeLensViewModel(camera: THREE.Camera): void {
    const model = this.cloneTemplate('assets/models/magnifying_lens.glb');
    model.scale.setScalar(0.45);
    this.lensViewModel.add(model);
    this.lensViewModel.position.set(0.27, -0.46, -0.54);
    this.lensViewModel.rotation.set(0.16, -0.24, 0.08);
    this.lensViewModel.visible = false;
    camera.add(this.lensViewModel);
  }

  private placeCrab(): void {
    const model = this.cloneTemplate('assets/models/crab.glb');
    model.scale.setScalar(1.35);
    this.crabGroup.add(model);
    this.crabGroup.visible = false;
    this.group.add(this.crabGroup);

    // 3 ambient shoreline crabs
    const spots: Array<[number, number, number]> = [
      [-12, 5.2, 0.2],
      [6, 5.6, 2.1],
      [14, 4.8, 4.0],
    ];
    for (const [cx, cz, phase] of spots) {
      const m = this.cloneTemplate('assets/models/crab.glb');
      m.scale.setScalar(0.85);
      m.position.set(cx, getTerrainHeight(cx, cz), cz);
      this.group.add(m);
      this.ambientCrabs.push({ mesh: m, cx, cz, phase });
    }
  }

  private placeRainDrum(): void {
    const y = getTerrainHeight(RAIN_DRUM_POS.x, RAIN_DRUM_POS.z);
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.78, 0.85, 16),
      new THREE.MeshStandardMaterial({ color: '#8a5a36', roughness: 0.75 })
    );
    pedestal.position.y = 0.42;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;

    const drumHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.56, 0.14, 16),
      new THREE.MeshStandardMaterial({
        color: '#3ad6ff',
        emissive: '#1488cc',
        emissiveIntensity: 0.65,
        roughness: 0.25,
      })
    );
    drumHead.position.y = 0.88;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.05, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#ffbe3b', emissive: '#ffbe3b', emissiveIntensity: 0.35 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.92;

    this.rainDrumGroup.add(pedestal, drumHead, ring);
    this.rainDrumGroup.position.set(RAIN_DRUM_POS.x, y, RAIN_DRUM_POS.z);
    this.group.add(this.rainDrumGroup);
  }

  private isFloraSpotClear(x: number, z: number, minSpecDist = 3.5): boolean {
    if (Math.hypot(x - BALLOON_PAD.x, z - BALLOON_PAD.z) < BALLOON_PAD.radius + 2.6) return false;
    if (Math.hypot(x - RAIN_DRUM_POS.x, z - RAIN_DRUM_POS.z) < 3.8) return false;
    if (Math.hypot(x - -11, z - -4.5) < 4.0) return false; // Player spawn
    if (x > 28 && z > -12) return false; // Keep Phase 2 coastal treehouse cove clear
    for (const [sx, sz] of Object.values(SPECIMEN_PLACEMENTS)) {
      if (Math.hypot(x - sx, z - sz) < minSpecDist) return false;
    }
    return true;
  }

  private populateCoveFloraAndCorals(cliffMeshes: THREE.Mesh[]): void {
    // 1. Tall, curved shoreline coconut palms with feathery arching fronds
    // Leaning gracefully toward the turquoise lagoon
    const palmSpots: Array<[number, number, number, boolean, number]> = [
      // [x, z, scale, useStrongLean, angleJitter]
      [-28.0, 4.2, 1.08, true, 0.15],
      [-22.5, -0.2, 0.98, false, -0.22],
      [-16.8, -1.6, 1.04, true, 0.28],
      [-14.2, -9.8, 1.06, false, -0.18],
      [-6.8, -8.4, 1.12, true, 0.12],
      [1.2, -7.2, 1.04, false, -0.25],
      [5.8, -9.5, 1.10, true, 0.18],
      [11.8, -13.2, 1.02, false, -0.14],
      [27.8, 2.2, 1.08, true, -0.20],
      [29.6, -6.2, 1.14, false, 0.22],
      [-29.8, -9.2, 1.12, true, -0.15],
    ];
    for (const [x, z, sc, strongLean, jitter] of palmSpots) {
      if (!this.isFloraSpotClear(x, z, 3.0)) continue;
      const modelPath = strongLean ? 'assets/models/palm_tree_lean.glb' : 'assets/models/palm_tree.glb';
      const palm = this.cloneTemplate(modelPath);
      palm.scale.setScalar(sc);
      // Lean toward lagoon center (0, 14)
      const dx = 0 - x;
      const dz = 14 - z;
      palm.rotation.y = Math.atan2(-dz, dx) + jitter;
      palm.position.set(x, getTerrainHeight(x, z) - 0.16, z);
      palm.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.receiveShadow = false;
        }
      });
      this.group.add(palm);
    }

    // 2. Dense clusters of rounded, multi-layered tropical rainforest canopy trees in the cove interior
    const rainforestClusters: Array<[number, number, number, number]> = [
      // [cx, cz, treeCount, spreadRadius]
      [-31, -15, 3, 4.2],
      [-29, -25, 3, 4.4],
      [-26, -34, 4, 4.8],
      [-18, -35, 3, 4.5],
      [-10, -34, 4, 4.8],
      [-2, -36, 3, 4.6],
      [7, -35, 4, 4.8],
      [16, -35, 4, 4.8],
      [25, -32, 3, 4.6],
      [31, -24, 3, 4.5],
      [30, -14, 3, 4.2],
      [33, -4, 2, 3.5],
      [-21, -11, 2, 3.4],
      [-11, -20, 2, 3.4],
      [-1, -15, 2, 3.6],
      [6, -14, 2, 3.5],
      [15, -17, 2, 3.5],
      [-19, -28, 2, 3.6],
      [-6, -26, 2, 3.6],
      [7, -26, 2, 3.6],
      [20, -27, 2, 3.5],
    ];

    const placedRainforest: Array<[number, number]> = [];
    rainforestClusters.forEach(([cx, cz, count, spread], cIdx) => {
      for (let i = 0; i < count; i++) {
        const ang = cIdx * 1.7 + (i / count) * Math.PI * 2 + 0.35;
        const r = i === 0 ? spread * 0.25 : spread * (0.65 + (i % 2) * 0.28);
        const tx = cx + Math.cos(ang) * r;
        const tz = cz + Math.sin(ang) * r;
        if (!this.isFloraSpotClear(tx, tz, 3.6)) continue;
        if (placedRainforest.some(([px, pz]) => Math.hypot(tx - px, tz - pz) < 4.1)) continue;

        placedRainforest.push([tx, tz]);
        const useTall = (cIdx + i) % 2 === 1;
        const tree = this.cloneTemplate(
          useTall ? 'assets/models/rainforest_tree_b.glb' : 'assets/models/rainforest_tree_a.glb'
        );
        const sc = 0.88 + ((cIdx * 7 + i * 3) % 5) * 0.09;
        tree.scale.setScalar(sc);
        tree.rotation.y = (cIdx * 2.1 + i * 1.4) % (Math.PI * 2);
        tree.position.set(tx, getTerrainHeight(tx, tz) - 0.22, tz);
        tree.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.receiveShadow = false;
          }
        });
        this.group.add(tree);
      }
    });

    // 3. Natural Phi-Phi-inspired limestone karst cliff vegetation:
    //    dense layered crown greenery, cascading shoulder shrubs, and clinging crevice/ledge
    //    foliage with intentional pockets of bare cracked limestone rock on steep faces & bases
    if (cliffMeshes.length > 0) {
      cliffMeshes.forEach((m) => m.updateMatrixWorld(true));
      const raycaster = new THREE.Raycaster();
      const rayOrigin = new THREE.Vector3();
      const rayTarget = new THREE.Vector3();
      const rayDir = new THREE.Vector3();
      const downDir = new THREE.Vector3(0, -1, 0);
      const normalMat = new THREE.Matrix3();
      const worldNormal = new THREE.Vector3();

      // Deterministic pseudo-random helper per cliff & feature index
      const hash01 = (a: number, b: number): number => {
        const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
        return s - Math.floor(s);
      };

      const disableShadows = (obj: THREE.Object3D): void => {
        obj.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = false;
            c.receiveShadow = false;
          }
        });
      };

      // Normalize angle difference to [-PI, PI]
      const angleDiff = (a: number, b: number): number => {
        let d = (a - b) % (Math.PI * 2);
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        return d;
      };

      KARST_FORMATIONS.forEach(([cx, cz, rx, ry, rz], idx) => {
        const cliffMesh = cliffMeshes[idx];
        if (!cliffMesh) return;
        const baseY = getTerrainHeight(cx, cz) - 2.0;
        // Aim primary face vegetation toward whichever cove views this cliff
        const focusX = idx >= 8 ? 48 : 0;
        const focusZ = idx >= 8 ? 18 : 6;
        const coveAngle = Math.atan2(focusZ - cz, focusX - cx);
        const isSeaStackOrHeadland = idx === 0 || idx === 1 || idx === 7 || idx === 11;
        normalMat.getNormalMatrix(cliffMesh.matrixWorld);

        // Keep beach, water, and walking paths strictly clear by enforcing a clean lower-rock margin
        const isSafeCliffPoint = (pt: THREE.Vector3, extraClearance = 0): boolean => {
          const groundY = getTerrainHeight(pt.x, pt.z);
          const minWorldY = Math.max(4.4 + extraClearance, groundY + 3.0 + extraClearance);
          return pt.y > minWorldY;
        };

        // 1 narrow steep limestone rock-window pocket per cliff (slightly off-center) so dramatic
        // pale cracked rock faces stay boldly visible alongside lush cascading foliage drapes
        const rockWindowA = coveAngle + (idx % 2 === 0 ? 0.36 : -0.36) + (hash01(idx, 501) - 0.5) * 0.22;
        const inRockWindow = (ang: number, hFrac: number): boolean => {
          if (hFrac > 0.60) return false;
          const dA = Math.abs(angleDiff(ang, rockWindowA));
          const widthA = 0.20 + (0.60 - hFrac) * 0.22;
          return dA < widthA;
        };

        // 3A. Stunted cliff trees rooted organically across the limestone summit & upper shoulders
        const treeCount = rx >= 10.5 ? 7 : 5;
        for (let t = 0; t < treeCount; t++) {
          const ang =
            coveAngle +
            (t / treeCount) * Math.PI * 2 +
            (hash01(idx, t * 7 + 1) - 0.5) * 0.52;
          const radFrac = t < 2 ? 0.06 + hash01(idx, t * 7 + 2) * 0.24 : 0.28 + hash01(idx, t * 7 + 2) * 0.36;
          const sx = cx + Math.cos(ang) * rx * radFrac;
          const sz = cz + Math.sin(ang) * rz * radFrac;
          rayOrigin.set(sx, baseY + ry * 1.45, sz);
          raycaster.set(rayOrigin, downDir);
          const hits = raycaster.intersectObject(cliffMesh, false);
          if (hits.length > 0 && isSafeCliffPoint(hits[0].point, 1.5)) {
            const hit = hits[0];
            const tree = this.cloneTemplate('assets/models/cliff_tree_stunted.glb');
            const scXZ = 0.85 + hash01(idx, t * 7 + 3) * 0.50;
            const scY = 0.78 + hash01(idx, t * 7 + 4) * 0.48;
            tree.scale.set(scXZ, scY, scXZ * (0.88 + hash01(idx, t * 7 + 5) * 0.24));
            tree.position.set(hit.point.x, hit.point.y - 0.68, hit.point.z);
            tree.rotation.set(
              (hash01(idx, t * 7 + 6) - 0.5) * 0.20,
              hash01(idx, t * 7 + 7) * Math.PI * 2,
              (hash01(idx, t * 7 + 8) - 0.5) * 0.20
            );
            disableShadows(tree);
            this.group.add(tree);
          }
        }

        // 3B. Dense layered crown & upper-dome shrubs carpeting the karst summit contours
        const crownShrubCount = rx >= 10 ? 22 : 16;
        for (let k = 0; k < crownShrubCount; k++) {
          const ringT = k / crownShrubCount;
          const ang = idx * 1.9 + ringT * Math.PI * 2 * 2.4 + (hash01(idx, 20 + k) - 0.5) * 0.45;
          const radFrac = 0.06 + Math.sqrt(ringT) * 0.74 + (hash01(idx, 40 + k) - 0.5) * 0.08;
          const sx = cx + Math.cos(ang) * rx * Math.min(0.84, Math.max(0.05, radFrac));
          const sz = cz + Math.sin(ang) * rz * Math.min(0.84, Math.max(0.05, radFrac));
          rayOrigin.set(sx, baseY + ry * 1.45, sz);
          raycaster.set(rayOrigin, downDir);
          const hits = raycaster.intersectObject(cliffMesh, false);
          if (hits.length > 0 && isSafeCliffPoint(hits[0].point, 1.0)) {
            const hit = hits[0];
            if (hit.face) {
              worldNormal.copy(hit.face.normal).applyMatrix3(normalMat).normalize();
            } else {
              worldNormal.set(0, 1, 0);
            }
            const shrub = this.cloneTemplate('assets/models/cliff_shrub.glb');
            const scXZ = 1.15 + hash01(idx, 60 + k) * 0.75;
            const scY = 0.85 + hash01(idx, 80 + k) * 0.55;
            shrub.scale.set(scXZ, scY, scXZ * (0.86 + hash01(idx, 100 + k) * 0.28));
            shrub.position.copy(hit.point).addScaledVector(worldNormal, -0.58);
            shrub.rotation.set(
              worldNormal.z * 0.38,
              hash01(idx, 120 + k) * Math.PI * 2,
              -worldNormal.x * 0.38
            );
            disableShadows(shrub);
            this.group.add(shrub);
          }
        }

        // 3C. Upper-slope & shoulder clinging shrubs spilling in lush Phi-Phi curtains over the brow
        const rimCount = isSeaStackOrHeadland ? 22 : 18;
        const rimArc = isSeaStackOrHeadland ? Math.PI * 2.0 : Math.PI * 1.65;
        for (let s = 0; s < rimCount; s++) {
          const frac = rimCount > 1 ? s / (rimCount - 1) - 0.5 : 0;
          const ang = coveAngle + frac * rimArc + (hash01(idx, 140 + s) - 0.5) * 0.22;
          const outX = Math.cos(ang);
          const outZ = Math.sin(ang);
          // Organic drapery wave: foliage spills lower along flanking shoulders/gullies
          const drapeWave = 0.5 + 0.5 * Math.sin(ang * 2.5 + idx * 1.7);
          const hFrac = 0.56 + (1.0 - drapeWave) * 0.12 + hash01(idx, 160 + s) * 0.20;
          if (inRockWindow(ang, hFrac)) continue;

          rayOrigin.set(cx + outX * rx * 1.52, baseY + ry * (hFrac + 0.08), cz + outZ * rz * 1.52);
          rayTarget.set(cx, baseY + ry * (hFrac - 0.08), cz);
          rayDir.copy(rayTarget).sub(rayOrigin).normalize();
          raycaster.set(rayOrigin, rayDir);

          const hits = raycaster.intersectObject(cliffMesh, false);
          if (hits.length > 0 && isSafeCliffPoint(hits[0].point, 0.5)) {
            const hit = hits[0];
            if (hit.face) {
              worldNormal.copy(hit.face.normal).applyMatrix3(normalMat).normalize();
            } else {
              worldNormal.set(outX, 0.25, outZ).normalize();
            }
            const shrub = this.cloneTemplate('assets/models/cliff_shrub.glb');
            const sc = 1.05 + hash01(idx, 180 + s) * 0.65;
            shrub.scale.set(sc * (0.98 + hash01(idx, 200 + s) * 0.30), sc * 0.88, sc * 0.88);
            shrub.position.copy(hit.point).addScaledVector(worldNormal, -0.68);
            shrub.position.y -= 0.45;
            shrub.rotation.y = Math.atan2(worldNormal.x, worldNormal.z) + (hash01(idx, 220 + s) - 0.5) * 0.65;
            disableShadows(shrub);
            this.group.add(shrub);
          }
        }

        // 3D. Mid-slope cascading ledges & clinging crevice clusters draping partway down the karst walls
        //     while leaving pockets of cracked pale limestone visible on steep faces & lower bases
        const midCount = isSeaStackOrHeadland ? 30 : 24;
        const midArc = isSeaStackOrHeadland ? Math.PI * 1.98 : Math.PI * 1.60;
        for (let c = 0; c < midCount; c++) {
          const frac = midCount > 1 ? c / (midCount - 1) - 0.5 : 0;
          const ang = coveAngle + frac * midArc + (hash01(idx, 260 + c) - 0.5) * 0.24;
          const outX = Math.cos(ang);
          const outZ = Math.sin(ang);
          // Staggered across mid-to-upper limestone ledges (28% to 70% of cliff height)
          const drapeWave = 0.5 + 0.5 * Math.cos(ang * 3.0 - idx * 1.3);
          const hFrac = 0.28 + drapeWave * 0.14 + hash01(idx, 280 + c) * 0.30;
          const insideRockWindow = inRockWindow(ang, hFrac);
          // Keep steep rock windows mostly bare, with only occasional small horizontal-crack tufts
          if (insideRockWindow && !(c % 3 === 1 && hFrac > 0.44)) continue;

          rayOrigin.set(cx + outX * rx * 1.58, baseY + ry * (hFrac + 0.04), cz + outZ * rz * 1.58);
          rayTarget.set(cx, baseY + ry * hFrac, cz);
          rayDir.copy(rayTarget).sub(rayOrigin).normalize();
          raycaster.set(rayOrigin, rayDir);

          const hits = raycaster.intersectObject(cliffMesh, false);
          if (hits.length > 0 && isSafeCliffPoint(hits[0].point, 0.25)) {
            const hit = hits[0];
            if (hit.face) {
              worldNormal.copy(hit.face.normal).applyMatrix3(normalMat).normalize();
            } else {
              worldNormal.set(outX, 0.15, outZ).normalize();
            }
            // Blend fuller ledge shrubs on upper-mid slopes with clinging crevice leaf mats below
            const useLedgeShrub = !insideRockWindow && c % 2 === 0 && hFrac > 0.38;
            const foliage = this.cloneTemplate(
              useLedgeShrub ? 'assets/models/cliff_shrub.glb' : 'assets/models/cliff_crevice_patch.glb'
            );
            if (useLedgeShrub) {
              const sc = 0.88 + hash01(idx, 300 + c) * 0.58;
              foliage.scale.set(sc * 1.18, sc * 0.82, sc * 0.80);
              foliage.position.copy(hit.point).addScaledVector(worldNormal, -0.68);
              foliage.position.y -= 0.40;
              foliage.rotation.y = Math.atan2(worldNormal.x, worldNormal.z) + (hash01(idx, 360 + c) - 0.5) * 0.55;
            } else {
              const winScale = insideRockWindow ? 0.72 : 1.0;
              const scX = (0.98 + hash01(idx, 300 + c) * 0.78) * winScale;
              const scY = (0.82 + hash01(idx, 320 + c) * 0.58) * winScale;
              const scZ = (0.78 + hash01(idx, 340 + c) * 0.44) * winScale;
              foliage.scale.set(scX, scY, scZ);
              // Embed firmly into the limestone crevice so it clings flush with zero floating gap
              foliage.position.copy(hit.point).addScaledVector(worldNormal, -0.52);
              foliage.position.y -= 0.42;
              foliage.rotation.y = Math.atan2(worldNormal.x, worldNormal.z);
              foliage.rotation.z = (hash01(idx, 360 + c) - 0.5) * 0.30;
            }
            disableShadows(foliage);
            this.group.add(foliage);
          }
        }
      });
    }

    // 4. Lush sea fan corals across the turquoise reef
    const fanSpots: Array<[number, number, number, number, string]> = [
      [-16, 14, 1.1, 0.4, '#ff6b78'],
      [-9, 19, 1.3, 1.6, '#ff8e53'],
      [-2, 15, 1.0, 2.5, '#ff5d9e'],
      [5, 22, 1.35, 0.9, '#32d9c8'],
      [12, 16, 1.2, 3.1, '#ff6b78'],
      [18, 24, 1.25, 1.2, '#b07cff'],
      [-19, 25, 1.4, 2.2, '#ff9f43'],
      [-5, 27, 1.2, 0.1, '#ff5d9e'],
      [8, 29, 1.3, 4.0, '#ff6b78'],
      [0, 21, 1.15, 1.9, '#48dbfb'],
      [-13, 29, 1.1, 0.7, '#ff7f50'],
      [15, 19, 1.05, 2.8, '#2ed573'],
    ];
    for (const [x, z, sc, rot, hex] of fanSpots) {
      const fan = this.cloneTemplate('assets/models/sea_fan.glb');
      fan.scale.setScalar(sc);
      fan.rotation.y = rot;
      fan.position.set(x, getTerrainHeight(x, z) - 0.08, z);
      fan.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const mat = ((c as THREE.Mesh).material as THREE.MeshStandardMaterial).clone();
          mat.color.set(hex);
          (c as THREE.Mesh).material = mat;
        }
      });
      this.group.add(fan);
    }

    // 5. Tropical jungle ferns & flowering ground cover
    const fernSpots: Array<[number, number, number]> = [
      [-20, -13, 1.2],
      [-11, -16, 1.0],
      [-3, -19, 1.3],
      [6, -18, 1.15],
      [14, -19, 1.25],
      [-24, -26, 1.35],
      [-12, -30, 1.2],
      [3, -31, 1.4],
      [21, -28, 1.25],
      [-6, -24, 1.1],
    ];
    for (const [x, z, sc] of fernSpots) {
      const fern = this.cloneTemplate('assets/models/tropical_fern.glb');
      fern.scale.setScalar(sc);
      fern.rotation.y = x * 0.7;
      fern.position.set(x, getTerrainHeight(x, z) - 0.06, z);
      this.group.add(fern);
    }
  }

  private populateSpecimens(): void {
    SPECIMEN_DEFS.forEach((def, idx) => {
      const [x, z] = SPECIMEN_PLACEMENTS[def.id];
      const y = getTerrainHeight(x, z);
      const root = new THREE.Group();
      root.position.set(x, y, z);

      const disguiseGroup = new THREE.Group();
      const specimenMesh = new THREE.Group();

      if (def.kind === 'mycoral') {
        // Surrounded by decoy sea fans + distinct mycoral morphology mesh
        const model = this.cloneTemplate(def.modelFile || 'assets/models/mycoral_true.glb');
        model.scale.setScalar(1.25);
        specimenMesh.add(model);

        const fanA = this.cloneTemplate('assets/models/sea_fan.glb');
        fanA.scale.setScalar(0.95);
        fanA.position.set(-0.55, -0.05, 0.25);
        fanA.rotation.y = 0.7;
        const fanB = this.cloneTemplate('assets/models/sea_fan.glb');
        fanB.scale.setScalar(0.85);
        fanB.position.set(0.5, -0.05, -0.2);
        fanB.rotation.y = -0.9;
        disguiseGroup.add(fanA, fanB);
      } else {
        // Land spore disguised in fern / flower / magic mushroom
        const hostPath =
          def.habitat === 'mushroom'
            ? 'assets/models/magic_mushroom.glb'
            : 'assets/models/tropical_fern.glb';
        const host = this.cloneTemplate(hostPath);
        host.scale.setScalar(def.habitat === 'mushroom' ? 1.35 : 1.25);
        disguiseGroup.add(host);

        // Glowing spore cluster orb/cap atop or nestled inside host
        const sporeOrb = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.28, 1),
          new THREE.MeshStandardMaterial({
            color: def.tintHex,
            emissive: def.tintHex,
            emissiveIntensity: 0.65,
            roughness: 0.25,
          })
        );
        sporeOrb.position.set(0, def.habitat === 'mushroom' ? 1.15 : 0.72, 0);
        specimenMesh.add(sporeOrb);
      }

      const ringGeo = new THREE.RingGeometry(0.55, 0.74, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: def.tintHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      });
      const beaconRing = new THREE.Mesh(ringGeo, ringMat);
      beaconRing.position.y = 0.08;

      const beaconLight = new THREE.PointLight(new THREE.Color(def.tintHex), 1.4, 7.5, 1.8);
      beaconLight.position.set(0, 1.0, 0);

      root.add(disguiseGroup, specimenMesh, beaconRing, beaconLight);
      this.group.add(root);

      this.specimens.push({
        uid: def.id,
        def,
        questionIndex: idx % def.questions.length,
        collected: false,
        stolenByCrabCount: 0,
        x,
        y,
        z,
        baseX: x,
        baseZ: z,
        group: root,
        beaconRing,
        beaconLight,
        disguiseGroup,
        specimenMesh,
      });
    });
  }

  public triggerCrabSteal(spec: SpecimenVisual): void {
    // Crab scurries in from offset, grabs & relocates specimen nearby!
    const angle = (spec.stolenByCrabCount + 1) * 1.9;
    const newX = spec.baseX + Math.cos(angle) * 4.2;
    const newZ = spec.baseZ + Math.sin(angle) * 4.2;
    const newY = getTerrainHeight(newX, newZ);

    this.activeStealCrab.startPos.set(spec.x + 3.2, spec.y, spec.z + 2.4);
    this.activeStealCrab.targetPos.set(newX, newY, newZ);
    this.activeStealCrab.timer = 0;
    this.activeStealCrab.active = true;
    this.crabGroup.position.copy(this.activeStealCrab.startPos);
    this.crabGroup.visible = true;

    spec.x = newX;
    spec.y = newY;
    spec.z = newZ;
    spec.group.position.set(newX, newY, newZ);
    spec.stolenByCrabCount += 1;
    // Rotate to a new question prompt if this spore has multiple prompts!
    spec.questionIndex = (spec.questionIndex + 1) % spec.def.questions.length;
  }

  public resetAllSpecimens(): void {
    this.specimens.forEach((s, idx) => {
      s.collected = false;
      s.stolenByCrabCount = 0;
      s.questionIndex = idx % s.def.questions.length;
      s.x = s.baseX;
      s.z = s.baseZ;
      s.y = getTerrainHeight(s.x, s.z);
      s.group.position.set(s.x, s.y, s.z);
      s.beaconRing.visible = true;
      s.beaconLight.intensity = 1.4;
      s.specimenMesh.visible = true;
    });
    this.balloonGroup.position.set(BALLOON_PAD.x, BALLOON_PAD.y + 0.05, BALLOON_PAD.z);
    this.balloonGroup.rotation.set(0, 0, 0);
  }

  public update(
    time: number,
    dt: number,
    rainFactor: number,
    lensActive: boolean,
    phase: 1 | 2 | 3,
    balloonLiftoffT: number
  ): void {
    // Lens viewmodel smooth holster/equip animation in lower bottom-right corner
    this.lensEquipT = THREE.MathUtils.lerp(
      this.lensEquipT,
      lensActive ? 1 : 0,
      Math.min(1, dt * 12)
    );
    if (!lensActive && this.lensEquipT < 0.01) {
      this.lensEquipT = 0;
    }
    const targetX = 0.27;
    const targetY = THREE.MathUtils.lerp(-0.46, -0.27, this.lensEquipT);
    const targetZ = -0.54;
    this.lensViewModel.position.set(
      targetX + Math.sin(time * 2.2) * 0.003 * this.lensEquipT,
      targetY + Math.cos(time * 3.1) * 0.004 * this.lensEquipT,
      targetZ
    );

    // Rain drum bob
    const drumRing = this.rainDrumGroup.children[2];
    if (drumRing) {
      drumRing.rotation.z = time * 1.4;
    }

    // Specimen animations & rain-sprouting visibility
    for (const spec of this.specimens) {
      if (spec.collected) {
        spec.beaconRing.visible = false;
        spec.beaconLight.intensity = 0;
        spec.specimenMesh.scale.lerp(new THREE.Vector3(0.01, 0.01, 0.01), Math.min(1, dt * 8));
        continue;
      }

      const rainReady = !spec.def.requiresRain || rainFactor > 0.45;
      const targetScale = rainReady ? (lensActive ? 1.18 : 1.0) : 0.25;
      spec.specimenMesh.scale.lerp(
        new THREE.Vector3(targetScale, targetScale, targetScale),
        Math.min(1, dt * 6)
      );
      spec.specimenMesh.rotation.y = Math.sin(time * 1.2 + spec.x) * 0.25;

      // Pulse highlight ring brighter when lens is active or phase matches
      const phaseMatch =
        (phase === 1 && spec.def.kind === 'mycoral') ||
        (phase >= 2 && spec.def.kind === 'spore');
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.8 + spec.x);
      spec.beaconRing.scale.setScalar(0.92 + pulse * 0.16 + (lensActive ? 0.15 : 0));
      const ringMat = spec.beaconRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = rainReady ? (lensActive ? 0.92 : phaseMatch ? 0.65 : 0.3) : 0.18;
      spec.beaconLight.intensity = rainReady ? (lensActive ? 2.6 : 1.3 + pulse * 0.5) : 0.25;
    }

    // Playful crab theft scurry animation
    if (this.activeStealCrab.active) {
      this.activeStealCrab.timer += dt;
      const t = Math.min(1, this.activeStealCrab.timer / this.activeStealCrab.duration);
      this.crabGroup.position.lerpVectors(
        this.activeStealCrab.startPos,
        this.activeStealCrab.targetPos,
        t
      );
      this.crabGroup.position.y += Math.abs(Math.sin(t * Math.PI * 6)) * 0.22;
      this.crabGroup.rotation.y = Math.sin(t * 28) * 0.28;
      if (t >= 1) {
        this.activeStealCrab.active = false;
        this.crabGroup.visible = false;
      }
    }

    // Ambient shoreline crabs scuttling sideways
    for (const c of this.ambientCrabs) {
      const sx = c.cx + Math.sin(time * 0.9 + c.phase) * 2.2;
      const sz = c.cz + Math.cos(time * 0.45 + c.phase) * 0.6;
      c.mesh.position.set(sx, getTerrainHeight(sx, sz), sz);
      c.mesh.rotation.y = Math.cos(time * 0.9 + c.phase) > 0 ? 0.2 : -0.2;
    }

    // Giant Mushroom Hot-Air Balloon gentle hover (when balloonLiftoffT < 0, Game.ts drives cinematic flight directly)
    if (balloonLiftoffT >= 0) {
      if (balloonLiftoffT > 0) {
        const lift = Math.sin(Math.min(1, balloonLiftoffT * 1.15) * Math.PI * 0.65) * 24;
        const windDriftX = -Math.pow(balloonLiftoffT, 1.4) * 34 + Math.sin(time * 4.5) * 1.6;
        const windDriftZ = balloonLiftoffT * 26;
        this.balloonGroup.position.set(
          BALLOON_PAD.x + windDriftX,
          BALLOON_PAD.y + 0.05 + lift,
          BALLOON_PAD.z + windDriftZ
        );
        this.balloonGroup.rotation.y = balloonLiftoffT * 1.4;
        this.balloonGroup.rotation.z = Math.sin(time * 4.2) * 0.22 + balloonLiftoffT * 0.18;
        this.balloonGroup.rotation.x = Math.cos(time * 3.4) * 0.12;
      } else {
        const readyBob = phase === 3 ? 0.26 : 0.12;
        this.balloonGroup.position.set(
          BALLOON_PAD.x,
          BALLOON_PAD.y + 0.05 + Math.sin(time * (phase === 3 ? 2.1 : 1.3)) * readyBob,
          BALLOON_PAD.z
        );
        this.balloonGroup.rotation.set(0, Math.sin(time * 0.4) * 0.08, 0);
      }
    }
  }
}
