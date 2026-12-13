import * as THREE from 'three';

export const BALLOON_PAD = { x: 20, z: -2, y: 3.2, radius: 5.2 };
export const RAIN_DRUM_POS = { x: -16.5, z: -6.0 };
export const WATER_LEVEL = 0.0;
export const COVE2_ORIGIN = { x: 48, z: 18 };

// Karst monoliths & coastal bluffs framing both the Phase 1 cove & the Phase 2 treehouse cove: [x, z, rx, ry, rz]
export const KARST_FORMATIONS: Array<[number, number, number, number, number]> = [
  [-26, 42, 7.5, 19, 6.5],
  [27, 45, 8.2, 22, 7.2],
  [-42, 16, 8.5, 21, 10],
  [-44, -14, 10.5, 25, 12],
  [-24, -45, 12, 26, 9],
  [0, -48, 14, 28, 10],
  [26, -44, 12, 25, 9],
  // Cliffside headland dividing Phase 1 jungle from Phase 2 coastal cove
  [37, -18, 8.5, 22, 9.0],
  // Dramatic karst limestone cliffs framing the back & eastern headland of the Phase 2 banyan treehouse cove
  [54, -22, 12.5, 27, 10.0],
  [78, -10, 11.5, 26, 11.0],
  [84, 16, 10.5, 28, 11.5],
  [78, 42, 9.2, 24, 9.0],
];

export function getShorelineZ(x: number): number {
  const baseShore = 6.0 + 0.0075 * x * x;
  const lx = x - COVE2_ORIGIN.x;
  const cove2Shore = COVE2_ORIGIN.z + 7.6 + 0.0072 * lx * lx;
  const blend = 1.0 - THREE.MathUtils.smoothstep(Math.abs(lx), 16, 30);
  return THREE.MathUtils.lerp(baseShore, cove2Shore, blend);
}

function getCove2LocalHeight(lx: number, lz: number): number {
  const shoreZ = 7.6 + 0.0072 * lx * lx;
  const distFromShore = lz - shoreZ;

  let h = 0;
  if (distFromShore >= 0) {
    const t = Math.min(1, distFromShore / 26);
    h = -3.8 * Math.sin(t * Math.PI * 0.5);
  } else {
    const inland = -distFromShore;
    const beach = 2.3 * (1.0 - Math.exp(-inland / 10.0));
    const jungleRamp = THREE.MathUtils.smoothstep(inland, 16, 44);
    const jungleLift = 2.0 * jungleRamp;
    h = beach + jungleLift;
  }

  const seaNoise = Math.sin(lx * 0.1 + lz * 0.09) * 0.2;
  const landNoise = Math.sin(lx * 0.08) * Math.cos(lz * 0.08) * 0.26;
  const seaBlend = THREE.MathUtils.smoothstep(distFromShore, -4.5, 4.5);
  h += THREE.MathUtils.lerp(landNoise, seaNoise, seaBlend);

  // Smooth flat sandy terrace beneath the 6-room banyan treehouse & landing beach
  const tx = THREE.MathUtils.clamp((Math.abs(lx) - 18) / 7, 0, 1);
  const tzLow = THREE.MathUtils.clamp((-18 - lz) / 7, 0, 1);
  const tzHigh = THREE.MathUtils.clamp((lz - 5.2) / 3.2, 0, 1);
  const outsideTerrace = Math.max(tx, tzLow, tzHigh);
  if (outsideTerrace < 1) {
    const flatBlend = 1.0 - THREE.MathUtils.smoothstep(outsideTerrace, 0, 1);
    h = THREE.MathUtils.lerp(h, 1.38, flatBlend);
  }

  return h;
}

export function getTerrainHeight(x: number, z: number): number {
  const shoreZ = getShorelineZ(x);
  const distFromShore = z - shoreZ; // + is toward sea, - is inland

  let h = 0;
  if (distFromShore >= 0) {
    // Underwater lagoon seabed sloping smoothly to ~ -4.1m
    const t = Math.min(1, distFromShore / 26);
    h = -4.1 * Math.sin(t * Math.PI * 0.5);
  } else {
    // Beach rising smoothly into lush jungle (matched slope at shoreline)
    const inland = -distFromShore;
    const beach = 2.6 * (1.0 - Math.exp(-inland / 10.6));
    const jungleRamp = THREE.MathUtils.smoothstep(inland, 12, 42);
    const jungleLift = 1.8 * jungleRamp * (0.35 + 0.65 * Math.min(1.4, Math.max(0, (inland - 12) / 28)));
    h = beach + jungleLift;
  }

  // Smoothly blend seabed and land micro-undulation across the shoreline
  const seaNoise = Math.sin(x * 0.11 + z * 0.08) * 0.24;
  const landNoise = Math.sin(x * 0.09) * Math.cos(z * 0.09) * 0.40;
  const seaBlend = THREE.MathUtils.smoothstep(distFromShore, -4.5, 4.5);
  h += THREE.MathUtils.lerp(landNoise, seaNoise, seaBlend);

  // Flanking coastal headlands & back cove rim shaped into low, rounded karst hills
  // West rim starts at x < -32; East rim shifted past Phase 2 treehouse cove (x > 78)
  let sideNorm = 0;
  const westDist = -32 - x;
  const eastDist = x - 78;
  const sideDist = Math.max(westDist, eastDist);
  if (sideDist > 0) {
    const zFade = 1.0 - THREE.MathUtils.smoothstep(z, 18, 48);
    const st = THREE.MathUtils.clamp(sideDist / 32, 0, 1);
    const rise = THREE.MathUtils.smoothstep(st, 0.0, 0.55);
    const backSlope = 1.0 - 0.78 * THREE.MathUtils.smoothstep(st, 0.50, 1.0);
    sideNorm = rise * backSlope * zFade;
  }

  let backNorm = 0;
  if (z < -35) {
    const backDist = -35 - z;
    const bt = THREE.MathUtils.clamp(backDist / 29, 0, 1);
    const rise = THREE.MathUtils.smoothstep(bt, 0.0, 0.55);
    const backSlope = 1.0 - 0.78 * THREE.MathUtils.smoothstep(bt, 0.50, 1.0);
    backNorm = rise * backSlope;
  }

  if (sideNorm > 0 || backNorm > 0) {
    // Screen-blend side and back hills so the outer corners stay low and smoothly rounded
    const rimNorm = 1.0 - (1.0 - sideNorm) * (1.0 - backNorm);
    const hillUndulation = 1.0 + 0.12 * Math.sin(x * 0.085 + 0.6) * Math.cos(z * 0.085 - 0.4);
    h += rimNorm * 7.2 * hillUndulation;
  }

  // Smoothly blend in the Phase 2 coastal sandy cove & treehouse beach terrace
  const lx = x - COVE2_ORIGIN.x;
  const lz = z - COVE2_ORIGIN.z;
  const cove2Rx = Math.abs(lx) / 28;
  const cove2Rz = (lz < 0 ? -lz / 30 : lz / 30);
  const cove2R = Math.hypot(cove2Rx, cove2Rz);
  if (cove2R < 1.25) {
    const cove2Blend = 1.0 - THREE.MathUtils.smoothstep(cove2R, 0.72, 1.25);
    h = THREE.MathUtils.lerp(h, getCove2LocalHeight(lx, lz), cove2Blend);
  }

  // Subtle organic ground mounding around inland/coastal karst bases so cliffs seat cleanly
  for (let i = 0; i < KARST_FORMATIONS.length; i++) {
    const [cx, cz, rx, , rz] = KARST_FORMATIONS[i];
    if (cz > 34) continue; // Keep offshore sea-stack seabed flat
    const nx = (x - cx) / rx;
    const nz = (z - cz) / rz;
    const rNorm = Math.hypot(nx, nz);
    if (rNorm < 1.65) {
      const skirt = 1.0 - THREE.MathUtils.smoothstep(rNorm, 0.85, 1.65);
      h += skirt * 1.45;
    }
  }

  // Smooth terrace for the cliffside mushroom balloon launch pad
  const dx = x - BALLOON_PAD.x;
  const dz = z - BALLOON_PAD.z;
  const padDist = Math.hypot(dx, dz);
  if (padDist < BALLOON_PAD.radius + 7.5) {
    const blend = 1.0 - THREE.MathUtils.smoothstep(padDist, BALLOON_PAD.radius + 0.1, BALLOON_PAD.radius + 7.5);
    h = THREE.MathUtils.lerp(h, BALLOON_PAD.y, blend);
  }

  return h;
}

function loadRepeatTexture(loader: THREE.TextureLoader, path: string, repeat: number, isColor: boolean): THREE.Texture {
  const tex = loader.load(path);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

export class CoveEnvironment {
  public readonly group = new THREE.Group();
  public readonly sharedGroup = new THREE.Group();
  public readonly cliffMeshes: THREE.Mesh[] = [];
  public terrainMesh!: THREE.Mesh;
  public waterMesh!: THREE.Mesh;
  public skyUniforms: {
    uRain: { value: number };
    uTime: { value: number };
  };
  private waterGeo!: THREE.PlaneGeometry;
  private waterBaseY!: Float32Array;
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private windLines!: THREE.LineSegments;
  private windPositions!: Float32Array;
  private bioMotes!: THREE.Points;
  private bioPositions!: Float32Array;
  private bubblePoints!: THREE.Points;
  private bubblePositions!: Float32Array;
  private stormCloudsGroup = new THREE.Group();
  private stormCloudMats: THREE.MeshStandardMaterial[] = [];

  constructor(scene: THREE.Scene) {
    this.skyUniforms = {
      uRain: { value: 0 },
      uTime: { value: 0 },
    };

    const texLoader = new THREE.TextureLoader();
    this.buildSkyDome();
    this.buildStormClouds();
    this.buildTerrain(texLoader);
    this.buildKarstCliffs(texLoader);
    this.buildWater(texLoader);
    this.buildParticles();

    scene.add(this.sharedGroup);
    scene.add(this.group);
  }

  public setCoveVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  private buildSkyDome(): void {
    const skyGeo = new THREE.SphereGeometry(230, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uRain;
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          // Linear-space colors tuned for ACESFilmicToneMapping + sRGB output
          vec3 sunnyZenith = vec3(0.012, 0.145, 0.58);
          vec3 sunnyHorizon = vec3(0.042, 0.285, 0.72);
          vec3 rainZenith = vec3(0.04, 0.09, 0.16);
          vec3 rainHorizon = vec3(0.12, 0.20, 0.28);
          vec3 zenith = mix(sunnyZenith, rainZenith, uRain);
          vec3 horizon = mix(sunnyHorizon, rainHorizon, uRain);
          vec3 col = mix(horizon, zenith, pow(h, 0.55));

          // Subtle, tightly contained sun disc with minimal glare
          vec3 sunDir = normalize(vec3(0.42, 0.56, 0.55));
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += vec3(0.85, 0.82, 0.68) * pow(sunDot, 220.0) * 0.12 * (1.0 - uRain * 0.9);
          col += vec3(0.88, 0.85, 0.74) * smoothstep(0.9988, 0.9997, sunDot) * 0.32 * (1.0 - uRain * 0.92);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.sharedGroup.add(sky);
  }

  private buildStormClouds(): void {
    const cloudConfigs: Array<[number, number, number, number, number]> = [
      [-34, 48, -24, 18, 0.34],
      [8, 52, -32, 22, 0.32],
      [38, 47, -10, 19, 0.35],
      [-20, 50, 22, 20, 0.34],
      [26, 51, 28, 18, 0.35],
      [0, 55, 2, 24, 0.30],
      [-40, 46, 6, 17, 0.36],
    ];
    for (const [cx, cy, cz, rad, sy] of cloudConfigs) {
      const mat = new THREE.MeshStandardMaterial({
        color: '#253445',
        emissive: '#111d29',
        emissiveIntensity: 0.28,
        roughness: 0.96,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.stormCloudMats.push(mat);
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 2), mat);
      puff.scale.set(1.45, sy, 1.25);
      puff.position.set(cx, cy, cz);
      this.stormCloudsGroup.add(puff);
    }
    this.stormCloudsGroup.visible = false;
    this.sharedGroup.add(this.stormCloudsGroup);
  }

  private buildTerrain(loader: THREE.TextureLoader): void {
    const sizeX = 210;
    const sizeZ = 170;
    const segsX = 210;
    const segsZ = 170;
    const geo = new THREE.PlaneGeometry(sizeX, sizeZ, segsX, segsZ);
    geo.rotateX(-Math.PI / 2);
    geo.translate(38, 0, 18);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const splats = new Float32Array(pos.count * 4);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);
    }
    geo.computeVertexNormals();

    const norm = geo.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ny = norm.getY(i);

      const shoreZ = getShorelineZ(x);
      const distSea = z - shoreZ;

      // Wider sandy beach inside the Phase 2 coastal banyan treehouse cove
      const lx = x - COVE2_ORIGIN.x;
      const lz = z - COVE2_ORIGIN.z;
      const inCove2 = 1.0 - THREE.MathUtils.smoothstep(Math.hypot(lx / 26, lz / 26), 0.7, 1.15);
      const jungleStart = THREE.MathUtils.lerp(8.0, 16.5, inCove2);
      const jungleEnd = THREE.MathUtils.lerp(17.0, 26.0, inCove2);

      let wSeabed = THREE.MathUtils.smoothstep(distSea, -1.5, 4.5);
      let wJungle = THREE.MathUtils.smoothstep(-distSea, jungleStart, jungleEnd);
      let wCliff = THREE.MathUtils.smoothstep(0.78 - ny, 0.0, 0.28);
      if (y > 5.5) wCliff = Math.max(wCliff, THREE.MathUtils.smoothstep(y, 5.5, 9.5));

      let wSand = Math.max(0, 1.0 - Math.max(wSeabed, wJungle));
      const baseSum = wSeabed + wSand + wJungle + 1e-4;
      wSeabed /= baseSum;
      wSand /= baseSum;
      wJungle /= baseSum;

      // Blend cliff over top
      wSeabed *= 1 - wCliff;
      wSand *= 1 - wCliff;
      wJungle *= 1 - wCliff;

      splats[i * 4 + 0] = wSeabed;
      splats[i * 4 + 1] = wSand;
      splats[i * 4 + 2] = wJungle;
      splats[i * 4 + 3] = wCliff;
    }
    geo.setAttribute('aSplat', new THREE.BufferAttribute(splats, 4));

    const texSeabed = loadRepeatTexture(loader, 'assets/textures/seabed.png', 18, true);
    const texSand = loadRepeatTexture(loader, 'assets/textures/sand.png', 18, true);
    const texJungle = loadRepeatTexture(loader, 'assets/textures/jungle_floor.png', 18, true);
    const texLimestone = loadRepeatTexture(loader, 'assets/textures/limestone.png', 14, true);

    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.88,
      metalness: 0.02,
      map: texSand,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTexSeabed = { value: texSeabed };
      shader.uniforms.uTexSand = { value: texSand };
      shader.uniforms.uTexJungle = { value: texJungle };
      shader.uniforms.uTexLimestone = { value: texLimestone };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute vec4 aSplat;
           varying vec4 vSplat;
           varying vec2 vTerrainUv;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vSplat = aSplat;
           vTerrainUv = uv * vec2(29.5, 24.0);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uTexSeabed;
           uniform sampler2D uTexSand;
           uniform sampler2D uTexJungle;
           uniform sampler2D uTexLimestone;
           varying vec4 vSplat;
           varying vec2 vTerrainUv;`
        )
        .replace(
          '#include <map_fragment>',
          `vec4 cSea = texture2D(uTexSeabed, vTerrainUv);
           vec4 cSand = texture2D(uTexSand, vTerrainUv);
           vec4 cJng = texture2D(uTexJungle, vTerrainUv);
           vec4 cLim = texture2D(uTexLimestone, vTerrainUv * 0.8);
           vec4 blended = cSea * vSplat.x + cSand * vSplat.y + cJng * vSplat.z + cLim * vSplat.w;
           diffuseColor *= blended;`
        );
    };

    this.terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh.receiveShadow = true;
    this.group.add(this.terrainMesh);
  }

  private buildKarstCliffs(loader: THREE.TextureLoader): void {
    const texAlbedo = loadRepeatTexture(loader, 'assets/textures/limestone.png', 1, true);
    const texNormal = loadRepeatTexture(loader, 'assets/textures/limestone_normal.png', 1, false);
    const texRough = loadRepeatTexture(loader, 'assets/textures/limestone_roughness.png', 1, false);
    texAlbedo.repeat.set(5, 2);
    texNormal.repeat.set(5, 2);
    texRough.repeat.set(5, 2);

    const cliffMat = new THREE.MeshStandardMaterial({
      map: texAlbedo,
      normalMap: texNormal,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: texRough,
      roughness: 0.92,
    });

    KARST_FORMATIONS.forEach(([cx, cz, rx, ry, rz], idx) => {
      const g = new THREE.SphereGeometry(1, 36, 24);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const ux = p.getX(i);
        const uy = p.getY(i);
        const uz = p.getZ(i);
        const horizLen = Math.hypot(ux, uz);
        const dirX = horizLen > 1e-5 ? ux / horizLen : 0;
        const dirZ = horizLen > 1e-5 ? uz / horizLen : 0;

        // C1-continuous vertical profile: rounded karst crown above, broad flared base below
        let baseR: number;
        if (uy >= 0) {
          baseR = Math.sqrt(Math.max(0, 1 - uy * uy)) * (1.0 - 0.16 * THREE.MathUtils.smoothstep(uy, 0.0, 0.85));
        } else {
          const flare = 1.0 + 0.30 * THREE.MathUtils.smoothstep(-uy, 0.0, 0.85);
          const capClose = 1.0 - THREE.MathUtils.smoothstep(-uy, 0.92, 1.0);
          baseR = flare * capClose;
        }

        // Organic limestone strata & karst surface undulations (smooth near poles)
        const poleFade = Math.min(1, horizLen * 3.0);
        const strata =
          (Math.sin(uy * 8.5 + idx * 1.3) * 0.04 +
            Math.sin(dirX * 3.8 + idx) * Math.cos(dirZ * 3.5 - idx) * 0.11 +
            Math.sin(dirX * 6.8 - dirZ * 6.2 + uy * 3.6) * 0.035) *
          poleFade;
        const r = Math.max(0, baseR * (1.0 + strata));

        const vx = dirX * r * rx;
        const vz = dirZ * r * rz;
        const vy = (0.46 + uy * 0.54 - Math.pow(Math.max(0, -uy), 2) * 0.24) * ry;
        p.setXYZ(i, vx, vy, vz);
      }
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, cliffMat);
      const baseY = getTerrainHeight(cx, cz) - 2.0;
      mesh.position.set(cx, baseY, cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.cliffMeshes.push(mesh);
    });
  }

  private buildWater(loader: THREE.TextureLoader): void {
    this.waterGeo = new THREE.PlaneGeometry(260, 180, 72, 52);
    this.waterGeo.rotateX(-Math.PI / 2);
    const pos = this.waterGeo.attributes.position as THREE.BufferAttribute;
    this.waterBaseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.waterBaseY[i] = pos.getY(i);
    }

    const normalTex = loadRepeatTexture(loader, 'assets/textures/seabed_normal.png', 22, false);
    const waterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#22e3d8'),
      emissive: new THREE.Color('#094d5c'),
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.12,
      normalMap: normalTex,
      normalScale: new THREE.Vector2(0.35, 0.35),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });

    this.waterMesh = new THREE.Mesh(this.waterGeo, waterMat);
    this.waterMesh.position.set(36, WATER_LEVEL, 54);
    this.group.add(this.waterMesh);
  }

  private buildParticles(): void {
    // 1. Rain streaks
    const rainCount = 850;
    this.rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const x = (Math.random() - 0.5) * 44;
      const y = Math.random() * 22;
      const z = (Math.random() - 0.5) * 44;
      this.rainPositions[i * 6 + 0] = x;
      this.rainPositions[i * 6 + 1] = y;
      this.rainPositions[i * 6 + 2] = z;
      this.rainPositions[i * 6 + 3] = x - 0.15;
      this.rainPositions[i * 6 + 4] = y - 0.85;
      this.rainPositions[i * 6 + 5] = z;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xbef2ff,
      transparent: true,
      opacity: 0,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.frustumCulled = false;
    this.sharedGroup.add(this.rainLines);

    // 1b. Sweeping wind gust streaks (visible during storm gusts)
    const windCount = 110;
    this.windPositions = new Float32Array(windCount * 6);
    for (let i = 0; i < windCount; i++) {
      const x = (Math.random() - 0.5) * 44;
      const y = (Math.random() - 0.5) * 20;
      const z = (Math.random() - 0.5) * 44;
      const len = 3.2 + Math.random() * 4.5;
      this.windPositions[i * 6 + 0] = x;
      this.windPositions[i * 6 + 1] = y;
      this.windPositions[i * 6 + 2] = z;
      this.windPositions[i * 6 + 3] = x + len;
      this.windPositions[i * 6 + 4] = y - 0.35;
      this.windPositions[i * 6 + 5] = z + len * 0.25;
    }
    const windGeo = new THREE.BufferGeometry();
    windGeo.setAttribute('position', new THREE.BufferAttribute(this.windPositions, 3));
    const windMat = new THREE.LineBasicMaterial({
      color: 0xdff7ff,
      transparent: true,
      opacity: 0,
    });
    this.windLines = new THREE.LineSegments(windGeo, windMat);
    this.windLines.frustumCulled = false;
    this.sharedGroup.add(this.windLines);

    // 2. Bioluminescent reef motes
    const bioCount = 180;
    this.bioPositions = new Float32Array(bioCount * 3);
    for (let i = 0; i < bioCount; i++) {
      const x = (Math.random() - 0.5) * 46;
      const z = 10 + Math.random() * 26;
      const y = getTerrainHeight(x, z) + 0.4 + Math.random() * 2.2;
      this.bioPositions[i * 3 + 0] = x;
      this.bioPositions[i * 3 + 1] = Math.min(-0.25, y);
      this.bioPositions[i * 3 + 2] = z;
    }
    const bioGeo = new THREE.BufferGeometry();
    bioGeo.setAttribute('position', new THREE.BufferAttribute(this.bioPositions, 3));
    const bioMat = new THREE.PointsMaterial({
      color: 0x58ffd9,
      size: 0.18,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.bioMotes = new THREE.Points(bioGeo, bioMat);
    this.group.add(this.bioMotes);

    // 3. Underwater bubbles
    const bCount = 110;
    this.bubblePositions = new Float32Array(bCount * 3);
    for (let i = 0; i < bCount; i++) {
      const x = (Math.random() - 0.5) * 40;
      const z = 11 + Math.random() * 22;
      const floor = getTerrainHeight(x, z);
      this.bubblePositions[i * 3 + 0] = x;
      this.bubblePositions[i * 3 + 1] = floor + Math.random() * Math.max(0.5, -floor);
      this.bubblePositions[i * 3 + 2] = z;
    }
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(this.bubblePositions, 3));
    const bMat = new THREE.PointsMaterial({
      color: 0xe6ffff,
      size: 0.12,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    this.bubblePoints = new THREE.Points(bGeo, bMat);
    this.group.add(this.bubblePoints);
  }

  public update(
    time: number,
    dt: number,
    playerX: number,
    playerZ: number,
    rainFactor: number,
    stormFactor = 0,
    focusY = 0
  ): void {
    this.skyUniforms.uTime.value = time;
    this.skyUniforms.uRain.value = Math.min(1, Math.max(rainFactor, stormFactor));

    // Rolling dark storm clouds overhead
    const cloudAlpha = Math.max(stormFactor * 0.94, rainFactor * 0.42);
    this.stormCloudsGroup.visible = cloudAlpha > 0.02;
    if (this.stormCloudsGroup.visible) {
      this.stormCloudsGroup.position.set(
        playerX + Math.sin(time * 0.42) * 6 - stormFactor * 8,
        Math.max(0, focusY * 0.42) - stormFactor * 6.5,
        playerZ + Math.cos(time * 0.31) * 4
      );
      for (const m of this.stormCloudMats) {
        m.opacity = cloudAlpha;
      }
    }

    // Gentle wave motion on water surface (only when cove visible)
    if (this.group.visible) {
      const wPos = this.waterGeo.attributes.position as THREE.BufferAttribute;
      const amp = 0.08 + rainFactor * 0.07 + stormFactor * 0.18;
      for (let i = 0; i < wPos.count; i++) {
        const wx = wPos.getX(i);
        const wz = wPos.getZ(i);
        const wave = Math.sin(wx * 0.25 + time * 1.9) * Math.cos(wz * 0.22 + time * 1.5) * amp;
        wPos.setY(i, this.waterBaseY[i] + wave);
      }
      wPos.needsUpdate = true;
    }

    // Rain streak animation centered around player/balloon altitude
    const effRain = Math.max(rainFactor, stormFactor);
    const rMat = this.rainLines.material as THREE.LineBasicMaterial;
    rMat.opacity = effRain * (0.58 + stormFactor * 0.30);
    this.rainLines.visible = effRain > 0.02;
    if (this.rainLines.visible) {
      this.rainLines.position.set(playerX, Math.max(0, focusY - 8), playerZ);
      const rPos = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      const fallSpeed = 24 + stormFactor * 18;
      const windTilt = stormFactor * 0.85;
      for (let i = 0; i < this.rainPositions.length; i += 6) {
        this.rainPositions[i + 1] -= dt * fallSpeed;
        this.rainPositions[i + 4] -= dt * fallSpeed;
        this.rainPositions[i + 3] = this.rainPositions[i + 0] + 0.18 + windTilt;
        if (this.rainPositions[i + 1] < -1) {
          const ny = 20 + Math.random() * 4;
          this.rainPositions[i + 1] = ny;
          this.rainPositions[i + 4] = ny - 0.85;
        }
      }
      rPos.needsUpdate = true;
    }

    // Sweeping wind gust streaks whipping eastward during storm squall
    const gustAlpha = THREE.MathUtils.smoothstep(stormFactor, 0.25, 0.95) * 0.52;
    const wMat = this.windLines.material as THREE.LineBasicMaterial;
    wMat.opacity = gustAlpha;
    this.windLines.visible = gustAlpha > 0.02;
    if (this.windLines.visible) {
      this.windLines.position.set(playerX, Math.max(4, focusY), playerZ);
      const wPos = this.windLines.geometry.attributes.position as THREE.BufferAttribute;
      const gustSpeed = 34 + stormFactor * 26;
      for (let i = 0; i < this.windPositions.length; i += 6) {
        const dx = dt * gustSpeed;
        const dz = dt * gustSpeed * 0.25;
        this.windPositions[i + 0] += dx;
        this.windPositions[i + 3] += dx;
        this.windPositions[i + 2] += dz;
        this.windPositions[i + 5] += dz;
        if (this.windPositions[i + 0] > 24) {
          const nx = -24 - Math.random() * 8;
          const ny = (Math.random() - 0.5) * 18;
          const nz = (Math.random() - 0.5) * 38;
          const len = 3.5 + Math.random() * 4.5;
          this.windPositions[i + 0] = nx;
          this.windPositions[i + 1] = ny;
          this.windPositions[i + 2] = nz;
          this.windPositions[i + 3] = nx + len;
          this.windPositions[i + 4] = ny - 0.35;
          this.windPositions[i + 5] = nz + len * 0.25;
        }
      }
      wPos.needsUpdate = true;
    }

    if (this.group.visible) {
      // Bioluminescent motes drift
      const mPos = this.bioMotes.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.bioPositions.length; i += 3) {
        this.bioPositions[i + 1] += Math.sin(time * 1.6 + i) * dt * 0.14;
      }
      mPos.needsUpdate = true;

      // Rising bubbles
      const bPos = this.bubblePoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.bubblePositions.length; i += 3) {
        this.bubblePositions[i + 1] += dt * 1.25;
        if (this.bubblePositions[i + 1] > -0.1) {
          const floor = getTerrainHeight(this.bubblePositions[i], this.bubblePositions[i + 2]);
          this.bubblePositions[i + 1] = Math.min(-0.4, floor + 0.1);
        }
      }
      bPos.needsUpdate = true;
    }
  }
}
