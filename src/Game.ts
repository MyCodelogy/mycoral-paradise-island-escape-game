import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SoundManager } from './audio/SoundManager';
import { loadProfile, saveProfile, SavedProfile, setTouchControls } from './platform';
import { GameHandle, GameScreen, GameStateSnapshot, MorphologyId, WorldArea } from './types';
import { OverlayUI } from './ui/OverlayUI';
import { BALLOON_PAD, COVE2_ORIGIN, CoveEnvironment, getTerrainHeight, RAIN_DRUM_POS, WATER_LEVEL } from './world/Terrain';
import {
  BOAT_MOOR_POS,
  getPhase2TerrainHeight,
  LANDED_BALLOON_POS,
  LOCKBOX_POS,
  PHASE2_SPAWN,
  TreehouseArea,
  TREEHOUSE_ROOMS,
} from './world/TreehouseArea';
import { SpecimenVisual, WorldEntities } from './world/WorldEntities';

const SPORES_REQUIRED_TO_ESCAPE = 8;
const DRY_DURATION = 34;
const RAIN_DURATION = 20;
const STORM_DURATION = 12.5;
const BOAT_ESCAPE_DURATION = 4.2;
const MASTER_BOAT_CODE = '482619';

export class MycoralGame {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private timer = new THREE.Timer();
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;

  private env: CoveEnvironment;
  private entities: WorldEntities;
  private treehouse: TreehouseArea;
  private sound = new SoundManager();
  private ui: OverlayUI;

  private underwaterEl = document.getElementById('underwater-vignette');
  private rainEl = document.getElementById('rain-vignette');
  private lensEl = document.getElementById('lens-vignette');
  private stormFadeEl = document.getElementById('storm-fade');
  private lightningFlashEl = document.getElementById('lightning-flash');

  private screen: GameScreen = 'title';
  private area: WorldArea = 'cove';
  private paused = false;
  private score = 0;
  private crabSteals = 0;
  private elapsedSeconds = 0;
  private animTime = 0;

  private rainActive = false;
  private rainCountdown = 26;
  private rainFactor = 0;

  // Phase 2 Storm & Boat Escape state
  private stormTimer = -1;
  private stormSwitchedToTreehouse = false;
  private stormCaptionTag = '';
  private stormBanner = '';
  private lightningFlashAlpha = 0;
  private stormRainStarted = false;
  private stormThunder1Played = false;
  private stormWind1Played = false;
  private stormThunder2Played = false;
  private stormWind2Played = false;
  private stormLandingPlayed = false;
  private currentRoom: string | null = null;
  private keypadOpen = false;
  private boatUnlocked = false;
  private boatEscapeTimer = -1;

  private lensActive = false;
  private lensWasActiveBeforeInspect = false;
  private journalOpen = false;
  private inspectingSpec: SpecimenVisual | null = null;
  private unlockedIds = new Set<MorphologyId>();
  private profile: SavedProfile = { bestTimeSeconds: null, bestScore: 0, unlockedStickers: [] };

  // Player state
  private playerPos = new THREE.Vector3(-11, 2.2, -4.5);
  private playerVel = new THREE.Vector3();
  private yaw = -2.32;
  private pitch = -0.02;
  private underwater = false;
  private onGround = true;

  // Input state
  private keys = new Set<string>();
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchJumpHeld = false;
  private lookPointerId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;
  private lastTouchTime = 0;

  private nearestTarget:
    | { type: 'specimen'; spec: SpecimenVisual; dist: number }
    | { type: 'drum'; dist: number }
    | { type: 'balloon'; dist: number }
    | { type: 'lockbox'; dist: number }
    | null = null;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0x3fa0e8, 0.0016);
    this.scene.fog = this.fog;

    const w = this.canvas.parentElement?.clientWidth || window.innerWidth;
    const h = this.canvas.parentElement?.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(70, w / h, 0.1, 320);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Physical lighting: sunny archipelagic hemisphere + warm tropical directional sun
    this.hemiLight = new THREE.HemisphereLight(0xd2f7ff, 0x22542a, 1.18);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffebb8, 3.15);
    this.sunLight.position.set(28, 38, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.camera.left = -38;
    this.sunLight.shadow.camera.right = 38;
    this.sunLight.shadow.camera.top = 38;
    this.sunLight.shadow.camera.bottom = -38;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Post-processing pipeline
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.18, 0.45, 0.92);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.env = new CoveEnvironment(this.scene);
    this.entities = new WorldEntities();
    this.scene.add(this.entities.group);
    this.treehouse = new TreehouseArea(this.scene);

    this.ui = new OverlayUI(uiRoot, {
      onStart: () => this.startGame(),
      onRestart: () => this.startGame(),
      onToggleLens: () => this.toggleLens(),
      onToggleJournal: () => this.toggleJournal(),
      onToggleMute: () => this.sound.toggleMute(),
      onInteract: () => this.handleInteract(),
      onAnswerInspection: (ans) => this.answerInspection(ans),
      onCloseInspection: () => this.closeInspection(),
      onCloseJournal: () => this.closeJournal(),
      onSkipStorm: () => this.finishStormAndEnterTreehouse(),
      onSkipToPhase2: () => this.skipToPhase2(),
      onLaunchBalloon: () => this.triggerStormTransition(),
      onSubmitMasterCode: (code) => this.submitMasterCode(code),
      onCloseKeypad: () => this.closeKeypad(),
      onTouchMove: (x, z) => {
        this.touchMoveX = x;
        this.touchMoveZ = z;
      },
      onTouchJump: (held) => {
        this.touchJumpHeld = held;
      },
    });

    this.initTouchDeviceDetection();
    this.bindEvents();
    this.handleResize();
    this.registerWindowHandle();
  }

  private initTouchDeviceDetection(): void {
    const isTouch =
      Boolean(window.matchMedia?.('(pointer: coarse)').matches) ||
      navigator.maxTouchPoints > 0 ||
      'ontouchstart' in window;
    if (isTouch) {
      document.body.classList.add('touch-ui');
    }
    window.addEventListener(
      'touchstart',
      () => {
        document.body.classList.add('touch-ui');
      },
      { passive: true, once: true }
    );
  }

  public async init(): Promise<void> {
    this.resetPlayerToSpawn();
    this.updateCameraTransform();
    this.stepSimulation(0.016);
    this.composer.render();
    requestAnimationFrame((t) => this.loop(t));

    this.profile = await loadProfile();
    await this.entities.loadAll(this.camera, this.env.cliffMeshes);
    this.treehouse.attachLoadedModels((p) => this.entities.cloneTemplate(p));
  }

  private resetPlayerToSpawn(): void {
    const sx = -11;
    const sz = -4.5;
    this.playerPos.set(sx, getTerrainHeight(sx, sz) + 1.65, sz);
    this.playerVel.set(0, 0, 0);
    this.yaw = -2.32;
    this.pitch = -0.02;
    this.underwater = false;
    this.onGround = true;
  }

  private resetPlayerToTreehouseSpawn(): void {
    const sx = PHASE2_SPAWN.x;
    const sz = PHASE2_SPAWN.z;
    this.playerPos.set(sx, getPhase2TerrainHeight(sx, sz) + 1.65, sz);
    this.playerVel.set(0, 0, 0);
    this.yaw = PHASE2_SPAWN.yaw;
    this.pitch = 0.06;
    this.underwater = false;
    this.onGround = true;
    this.currentRoom = null;
  }

  public startGame(): void {
    this.sound.unlockAndStart();
    this.screen = 'playing';
    this.area = 'cove';
    this.score = 0;
    this.crabSteals = 0;
    this.elapsedSeconds = 0;
    this.rainActive = false;
    this.rainCountdown = 24;
    this.rainFactor = 0;
    this.stormTimer = -1;
    this.stormSwitchedToTreehouse = false;
    this.stormCaptionTag = '';
    this.stormBanner = '';
    this.lightningFlashAlpha = 0;
    this.stormRainStarted = false;
    this.stormThunder1Played = false;
    this.stormWind1Played = false;
    this.stormThunder2Played = false;
    this.stormWind2Played = false;
    this.stormLandingPlayed = false;
    this.currentRoom = null;
    this.keypadOpen = false;
    this.boatUnlocked = false;
    this.boatEscapeTimer = -1;
    this.lensActive = false;
    this.entities.resetLensHolster();
    this.journalOpen = false;
    this.inspectingSpec = null;
    this.unlockedIds.clear();

    this.env.setCoveVisible(true);
    this.entities.group.visible = true;
    this.entities.balloonGroup.visible = true;
    this.treehouse.group.visible = true;
    this.treehouse.setLandedBalloonVisible(false);
    this.treehouse.setBoatUnlockedVisual(false);
    if (this.stormFadeEl) this.stormFadeEl.style.opacity = '0';
    if (this.lightningFlashEl) this.lightningFlashEl.style.opacity = '0';

    this.entities.resetAllSpecimens();
    this.resetPlayerToSpawn();
    this.sound.setZone('sunny');
    this.ui.showToast('Welcome to the cove! Walk into the turquoise lagoon to snorkel for 4 Mycoral.', 'info', 4.5);
    this.syncTouchControls();
  }

  public skipToPhase2(): void {
    this.sound.unlockAndStart();
    if (this.screen !== 'playing') {
      this.screen = 'playing';
    }
    this.finishStormAndEnterTreehouse();
  }

  public triggerStormTransition(): void {
    if (this.area === 'storm' || this.area === 'treehouse') return;
    this.sound.unlockAndStart();
    if (this.screen !== 'playing') {
      this.screen = 'playing';
    }
    this.area = 'storm';
    this.stormTimer = 0;
    this.stormSwitchedToTreehouse = false;
    this.stormCaptionTag = 'Balloon Launch';
    this.stormBanner = 'Rising high above the turquoise lagoon...';
    this.lightningFlashAlpha = 0;
    this.stormRainStarted = false;
    this.stormThunder1Played = false;
    this.stormWind1Played = false;
    this.stormThunder2Played = false;
    this.stormWind2Played = false;
    this.stormLandingPlayed = false;
    this.lensActive = false;
    this.entities.resetLensHolster();
    this.journalOpen = false;
    this.inspectingSpec = null;
    this.keypadOpen = false;
    this.rainActive = false;
    this.rainFactor = 0;
    this.env.setCoveVisible(true);
    this.entities.group.visible = true;
    this.entities.balloonGroup.visible = true;
    this.entities.balloonGroup.position.set(BALLOON_PAD.x, BALLOON_PAD.y + 0.05, BALLOON_PAD.z);
    this.entities.balloonGroup.rotation.set(0, 0, 0);
    this.treehouse.group.visible = true;
    this.treehouse.setLandedBalloonVisible(false);
    if (this.stormFadeEl) this.stormFadeEl.style.opacity = '0';
    if (this.lightningFlashEl) this.lightningFlashEl.style.opacity = '0';
    this.underwaterEl?.classList.remove('active');
    this.lensEl?.classList.remove('active');
    this.rainEl?.classList.remove('active');
    this.sound.setZone('sunny');
    this.sound.playSfx('balloon');
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.syncTouchControls();
  }

  public finishStormAndEnterTreehouse(): void {
    this.area = 'treehouse';
    this.stormTimer = -1;
    this.stormSwitchedToTreehouse = true;
    this.stormCaptionTag = '';
    this.stormBanner = '';
    this.lightningFlashAlpha = 0;
    this.rainActive = false;
    this.rainFactor = 0;
    this.lensActive = false;
    this.entities.resetLensHolster();
    this.journalOpen = false;
    this.inspectingSpec = null;
    this.keypadOpen = false;
    this.env.setCoveVisible(true);
    this.entities.group.visible = true;
    this.entities.balloonGroup.visible = false;
    this.treehouse.group.visible = true;
    this.treehouse.setLandedBalloonVisible(true);
    if (this.stormFadeEl) this.stormFadeEl.style.opacity = '0';
    if (this.lightningFlashEl) this.lightningFlashEl.style.opacity = '0';
    this.rainEl?.classList.remove('active');

    this.resetPlayerToTreehouseSpawn();
    this.sound.setZone('sunny');
    this.ui.showToast(
      'Safe landing on the eastern cove! Explore the 6-room banyan treehouse and check the locked escape boat at the pier.',
      'success',
      5.0
    );
    this.syncTouchControls();
  }

  public toggleLens(): void {
    if (this.screen !== 'playing' || this.area === 'storm' || this.inspectingSpec || this.journalOpen || this.keypadOpen) {
      return;
    }
    this.lensActive = !this.lensActive;
    this.sound.playSfx('lens');
  }

  public toggleJournal(): void {
    if (this.screen !== 'playing' || this.area === 'storm' || this.inspectingSpec || this.keypadOpen) return;
    this.journalOpen = !this.journalOpen;
    if (this.journalOpen && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.syncTouchControls();
  }

  private closeJournal(): void {
    this.journalOpen = false;
    this.syncTouchControls();
  }

  private closeInspection(): void {
    this.inspectingSpec = null;
    this.lensActive = this.lensWasActiveBeforeInspect;
    this.syncTouchControls();
  }

  public openLockbox(): void {
    if (this.boatUnlocked || this.boatEscapeTimer >= 0) return;
    this.keypadOpen = true;
    this.lensActive = false;
    this.entities.resetLensHolster();
    this.ui.resetKeypad();
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.syncTouchControls();
  }

  private closeKeypad(): void {
    this.keypadOpen = false;
    this.syncTouchControls();
  }

  public submitMasterCode(code: string): boolean {
    if (code.trim() !== MASTER_BOAT_CODE) {
      this.sound.playSfx('crab');
      return false;
    }
    this.area = 'treehouse';
    this.boatUnlocked = true;
    this.keypadOpen = false;
    this.boatEscapeTimer = 0;
    this.score += 500;
    this.treehouse.setBoatUnlockedVisual(true);
    this.sound.playSfx('chime');
    setTimeout(() => this.sound.playSfx('balloon'), 250);
    this.ui.showToast('Master Code accepted! Chain unlocked — starting the purple escape boat!', 'success', 4.5);
    this.syncTouchControls();
    return true;
  }

  private handleInteract(): void {
    if (
      this.screen !== 'playing' ||
      this.area === 'storm' ||
      this.journalOpen ||
      this.inspectingSpec ||
      this.keypadOpen ||
      this.boatEscapeTimer >= 0
    ) {
      return;
    }
    if (!this.nearestTarget) return;

    if (this.nearestTarget.type === 'lockbox') {
      this.openLockbox();
      return;
    }

    if (this.nearestTarget.type === 'drum') {
      this.toggleRain(true);
      this.sound.playSfx('chime');
      this.ui.showToast('Rain Drum struck! Tropical rain clouds gather over the jungle!', 'info', 3.5);
      return;
    }

    if (this.nearestTarget.type === 'balloon') {
      if (this.isBalloonUnlocked()) {
        this.triggerStormTransition();
      } else {
        this.ui.showToast(
          `Balloon locked! Collect ${this.getMycoralCount()}/4 Mycoral & ${this.getSporeCount()}/${SPORES_REQUIRED_TO_ESCAPE} Spores first.`,
          'info',
          3.2
        );
      }
      return;
    }

    if (this.nearestTarget.type === 'specimen') {
      const spec = this.nearestTarget.spec;
      if (spec.def.requiresRain && !this.rainActive) {
        this.ui.showToast(
          'This spore is dormant in dry sun! Wait for a tropical rain shower or strike the Beach Rain Drum.',
          'info',
          3.8
        );
        return;
      }
      this.openInspection(spec);
    }
  }

  private openInspection(spec: SpecimenVisual): void {
    this.inspectingSpec = spec;
    this.lensWasActiveBeforeInspect = this.lensActive;
    this.lensActive = true;
    this.sound.playSfx('lens');
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.syncTouchControls();
  }

  public answerInspection(answer: string): boolean {
    if (!this.inspectingSpec) return false;
    const spec = this.inspectingSpec;
    const isCorrect = answer === spec.def.name;
    this.inspectingSpec = null;
    this.lensActive = this.lensWasActiveBeforeInspect;

    if (isCorrect) {
      spec.collected = true;
      this.unlockedIds.add(spec.def.id);
      this.score += spec.def.kind === 'mycoral' ? 150 : 120;
      this.sound.playSfx('chime');
      setTimeout(() => this.sound.playSfx('sticker'), 240);
      this.ui.markNewSticker(spec.def.id);

      const mCount = this.getMycoralCount();
      const sCount = this.getSporeCount();

      // Persist unlocked sticker set
      const merged = Array.from(new Set([...this.profile.unlockedStickers, ...this.unlockedIds]));
      this.profile.unlockedStickers = merged;
      this.profile.bestScore = Math.max(this.profile.bestScore, this.score);
      void saveProfile(this.profile);

      if (this.isBalloonUnlocked()) {
        // Phase 1 complete (4/4 Mycoral and 8/8 Spores) -> Prompt player to board & launch the purple mushroom balloon!
        this.ui.showToast(
          'Phase 1 Complete! (4/4 Mycoral & 8/8 Spores) — Board and launch the purple mushroom balloon with lime-green spots!',
          'success',
          6.0
        );
      } else if (spec.def.kind === 'mycoral' && mCount === 4 && sCount < SPORES_REQUIRED_TO_ESCAPE) {
        this.ui.showToast(
          `Logged ${spec.def.name}! All 4 Mycoral found — trek up the beach into the jungle for 8 Fungal Spores!`,
          'success',
          4.8
        );
      } else {
        this.ui.showToast(
          `Correct! ${spec.def.name} sticker added to your Field Journal (+${spec.def.kind === 'mycoral' ? 150 : 120} pts).`,
          'success',
          3.4
        );
      }
    } else {
      this.crabSteals += 1;
      this.score = Math.max(0, this.score - 20);
      this.sound.playSfx('crab');
      this.entities.triggerCrabSteal(spec);
      this.ui.showToast(
        `Snip-snap! Not quite "${answer}" — a playful reef crab swiped that specimen to a nearby spot!`,
        'crab',
        4.2
      );
    }

    this.syncTouchControls();
    return isCorrect;
  }

  public toggleRain(forceOn?: boolean): void {
    const next = forceOn !== undefined ? forceOn : !this.rainActive;
    this.rainActive = next;
    this.rainCountdown = next ? RAIN_DURATION : DRY_DURATION;
    if (!this.underwater && this.area === 'cove') {
      this.sound.setZone(this.rainActive ? 'rain' : 'sunny');
    }
  }

  private getMycoralCount(): number {
    return this.entities.specimens.filter((s) => s.def.kind === 'mycoral' && s.collected).length;
  }

  private getSporeCount(): number {
    return this.entities.specimens.filter((s) => s.def.kind === 'spore' && s.collected).length;
  }

  private isBalloonUnlocked(): boolean {
    return this.getMycoralCount() >= 4 && this.getSporeCount() >= SPORES_REQUIRED_TO_ESCAPE;
  }

  private getPhase(): 1 | 2 | 3 {
    if (this.area === 'treehouse') return 3;
    if (this.getMycoralCount() < 4) return 1;
    if (!this.isBalloonUnlocked()) return 2;
    return 3;
  }

  private syncTouchControls(): void {
    const active =
      this.screen === 'playing' &&
      this.area !== 'storm' &&
      !this.journalOpen &&
      !this.inspectingSpec &&
      !this.keypadOpen &&
      this.boatEscapeTimer < 0;

    if (!active) {
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.touchJumpHeld = false;
      this.lookPointerId = null;
    }
    setTouchControls(null);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.handleResize());
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    window.addEventListener('keydown', (e) => {
      if (this.screen !== 'playing') return;

      if (this.keypadOpen) {
        if (e.code === 'Escape') {
          this.closeKeypad();
        } else {
          this.ui.handleKeypadKey(e.key);
        }
        return;
      }

      this.keys.add(e.code);

      if (e.code === 'KeyF' && !e.repeat) {
        this.toggleLens();
      } else if ((e.code === 'KeyJ' || e.code === 'Tab') && !e.repeat) {
        e.preventDefault();
        this.toggleJournal();
      } else if (e.code === 'KeyE' && !e.repeat) {
        this.handleInteract();
      } else if (e.code === 'Escape') {
        if (this.inspectingSpec) this.closeInspection();
        else if (this.journalOpen) this.closeJournal();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    // Multi-touch open-screen camera look (any touch drag on canvas outside buttons/joystick)
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      this.lastTouchTime = Date.now();
      this.sound.unlockAndStart();
      if (
        this.screen !== 'playing' ||
        this.area === 'storm' ||
        this.journalOpen ||
        this.inspectingSpec ||
        this.keypadOpen ||
        this.boatEscapeTimer >= 0
      ) {
        return;
      }
      if (this.lookPointerId === null) {
        this.lookPointerId = e.pointerId;
        this.lookLastX = e.clientX;
        this.lookLastY = e.clientY;
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore capture errors in synthetic test environments
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch' || this.lookPointerId === null || e.pointerId !== this.lookPointerId) {
        return;
      }
      if (
        this.screen !== 'playing' ||
        this.area === 'storm' ||
        this.journalOpen ||
        this.inspectingSpec ||
        this.keypadOpen ||
        this.boatEscapeTimer >= 0
      ) {
        this.lookPointerId = null;
        return;
      }
      const dx = e.clientX - this.lookLastX;
      const dy = e.clientY - this.lookLastY;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
      this.yaw -= dx * 0.0054;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0044, -1.35, 1.35);
    });

    const endTouchLook = (e: PointerEvent) => {
      if (this.lookPointerId !== null && e.pointerId === this.lookPointerId) {
        this.lookPointerId = null;
      }
    };
    window.addEventListener('pointerup', endTouchLook);
    window.addEventListener('pointercancel', endTouchLook);

    this.canvas.addEventListener('mousedown', (e) => {
      if (Date.now() - this.lastTouchTime < 500) return;
      this.sound.unlockAndStart();
      if (
        this.screen !== 'playing' ||
        this.area === 'storm' ||
        this.journalOpen ||
        this.inspectingSpec ||
        this.keypadOpen
      ) {
        return;
      }

      if (e.button === 2) {
        this.toggleLens();
        return;
      }

      if (e.button === 0) {
        if (this.nearestTarget && this.pointerLocked) {
          this.handleInteract();
          return;
        }
        this.isDraggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        if (!this.pointerLocked && this.canvas.requestPointerLock) {
          try {
            const lockPromise = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
            if (lockPromise && typeof lockPromise.catch === 'function') {
              lockPromise.catch(() => {
                // Drag look fallback remains active
              });
            }
          } catch {
            // Drag look fallback remains active
          }
        }
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mouseup', () => {
      this.isDraggingLook = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (Date.now() - this.lastTouchTime < 500) return;
      if (
        this.screen !== 'playing' ||
        this.area === 'storm' ||
        this.journalOpen ||
        this.inspectingSpec ||
        this.keypadOpen
      ) {
        return;
      }
      if (this.pointerLocked) {
        this.yaw -= e.movementX * 0.0024;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0024, -1.35, 1.35);
      } else if (this.isDraggingLook) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.yaw -= dx * 0.0042;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0042, -1.35, 1.35);
      }
    });
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const w = Math.max(320, parent?.clientWidth || window.innerWidth);
    const h = Math.max(240, parent?.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  private pollGamepad(dt: number): { moveX: number; moveZ: number; vertical: number } {
    let moveX = 0;
    let moveZ = 0;
    let vertical = 0;
    try {
      const pads = navigator.getGamepads?.() || [];
      const pad = pads[0];
      if (!pad) return { moveX, moveZ, vertical };
      const dead = 0.16;
      if (Math.abs(pad.axes[0] || 0) > dead) moveX = pad.axes[0];
      if (Math.abs(pad.axes[1] || 0) > dead) moveZ = -pad.axes[1];
      if (Math.abs(pad.axes[2] || 0) > dead) this.yaw -= pad.axes[2] * dt * 2.2;
      if (Math.abs(pad.axes[3] || 0) > dead) {
        this.pitch = THREE.MathUtils.clamp(this.pitch - pad.axes[3] * dt * 1.8, -1.35, 1.35);
      }
      if (pad.buttons[0]?.pressed) vertical += 1;
      if (pad.buttons[1]?.pressed) vertical -= 1;
    } catch {
      // Ignore gamepad permissions in headless contexts
    }
    return { moveX, moveZ, vertical };
  }

  public stepSimulation(dt: number): void {
    this.animTime += dt;
    const canShowLens =
      this.screen === 'playing' && this.area !== 'storm' && this.boatEscapeTimer < 0;
    this.entities.lensViewModel.visible =
      canShowLens && (this.lensActive || this.entities.isLensVisible());

    if (this.screen === 'title') {
      const orbitA = Math.sin(this.animTime * 0.22) * 1.6;
      this.camera.position.set(-10 + Math.sin(this.animTime * 0.18) * 1.2, 5.2, 5.5);
      this.camera.lookAt(22 + orbitA, 3.6, 26);
      this.env.update(this.animTime, dt, this.camera.position.x, this.camera.position.z, 0, 0);
      this.entities.update(this.animTime, dt, 0, false, 1, 0);
      this.treehouse.update(this.animTime, 0);
      this.ui.sync(this.getSnapshot(), this.unlockedIds, null, null, '', this.sound.isMuted(), dt, this.animTime);
      return;
    }

    if (this.screen === 'gameover' || this.paused) {
      this.env.update(this.animTime, dt, this.playerPos.x, this.playerPos.z, 0, 0);
      this.treehouse.update(this.animTime, this.screen === 'gameover' ? 1 : 0);
      if (this.screen === 'gameover') {
        const bp = this.treehouse.getBoatWorldPosition();
        this.camera.position.set(bp.x - 10, bp.y + 5.5, bp.z - 12);
        this.camera.lookAt(bp.x, bp.y + 1.2, bp.z + 2);
      }
      this.ui.sync(this.getSnapshot(), this.unlockedIds, null, null, '', this.sound.isMuted(), dt, this.animTime);
      return;
    }

    this.elapsedSeconds += dt;

    // ── PHASE 1 -> PHASE 2 TROPICAL STORM & BALLOON OFF-COURSE TRANSITION ──
    if (this.area === 'storm') {
      this.stepStormTransition(dt);
      return;
    }

    // ── PHASE 2 BOAT ESCAPE SEQUENCE ──
    if (this.area === 'treehouse' && this.boatEscapeTimer >= 0) {
      this.boatEscapeTimer += dt;
      const escT = Math.min(1, this.boatEscapeTimer / BOAT_ESCAPE_DURATION);
      this.env.update(this.animTime, dt, this.playerPos.x, this.playerPos.z, 0, 0);
      this.treehouse.update(this.animTime, escT);
      const bp = this.treehouse.getBoatWorldPosition();
      this.camera.position.set(bp.x - 8.5, bp.y + 4.8, bp.z - 10.5);
      this.camera.lookAt(bp.x, bp.y + 1.2, bp.z + 2.5);
      if (escT >= 1) {
        this.screen = 'gameover';
        this.profile.bestScore = Math.max(this.profile.bestScore, this.score);
        if (this.profile.bestTimeSeconds === null || this.elapsedSeconds < this.profile.bestTimeSeconds) {
          this.profile.bestTimeSeconds = Math.round(this.elapsedSeconds);
        }
        void saveProfile(this.profile);
      }
      this.ui.sync(this.getSnapshot(), this.unlockedIds, null, null, '', this.sound.isMuted(), dt, this.animTime);
      return;
    }

    // Weather cycle (active in Phase 1 cove; Phase 2 cove is sunny & clear)
    if (this.area === 'cove') {
      this.rainCountdown -= dt;
      if (this.rainCountdown <= 0) {
        this.toggleRain(!this.rainActive);
      }
      const targetRain = this.rainActive ? 1 : 0;
      this.rainFactor = THREE.MathUtils.lerp(this.rainFactor, targetRain, Math.min(1, dt * 1.8));
    } else {
      this.rainActive = false;
      this.rainFactor = THREE.MathUtils.lerp(this.rainFactor, 0, Math.min(1, dt * 3));
    }

    // Player movement (only when modals are closed)
    if (!this.journalOpen && !this.inspectingSpec && !this.keypadOpen) {
      this.updatePlayerMovement(dt);
    }

    // Underwater ambiance
    const wasUnderwater = this.underwater;
    this.underwater = this.playerPos.y < WATER_LEVEL - 0.05;
    if (this.underwater !== wasUnderwater) {
      this.sound.playSfx('splash');
      this.sound.setZone(this.underwater ? 'underwater' : this.rainActive ? 'rain' : 'sunny');
    }

    // Smooth camera FOV zoom when Magnifying Lens is raised
    const targetFov = this.lensActive ? 54 : 70;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 10));
      this.camera.updateProjectionMatrix();
    }

    // Dynamic lighting & fog
    const sunnyFog = new THREE.Color(0x3fa0e8);
    const rainFog = new THREE.Color(0x5f8594);
    const uwFog = new THREE.Color(0x0b7387);
    if (this.underwater) {
      this.fog.color.lerp(uwFog, Math.min(1, dt * 8));
      this.fog.density = THREE.MathUtils.lerp(this.fog.density, 0.042, Math.min(1, dt * 6));
    } else {
      const airFog = sunnyFog.clone().lerp(rainFog, this.rainFactor);
      this.fog.color.lerp(airFog, Math.min(1, dt * 4));
      this.fog.density = THREE.MathUtils.lerp(this.fog.density, 0.0016 + this.rainFactor * 0.0146, Math.min(1, dt * 4));
    }
    this.sunLight.intensity = 3.15 - this.rainFactor * 1.35;

    this.underwaterEl?.classList.toggle('active', this.underwater);
    this.rainEl?.classList.toggle('active', this.rainActive && !this.underwater);
    this.lensEl?.classList.toggle('active', this.lensActive);

    // Move shadow target near player
    this.sunLight.position.set(this.playerPos.x + 24, 38, this.playerPos.z + 18);
    this.sunLight.target.position.set(this.playerPos.x, 0, this.playerPos.z);

    this.updateCameraTransform();
    this.env.update(this.animTime, dt, this.playerPos.x, this.playerPos.z, this.rainFactor, 0);
    this.entities.update(this.animTime, dt, this.rainFactor, this.lensActive, this.getPhase(), 0);
    this.treehouse.update(this.animTime, 0);
    this.findNearestInteractable();

    const promptInfo = this.getPromptInfo();
    const compass = this.getCompassText();

    this.ui.sync(
      this.getSnapshot(),
      this.unlockedIds,
      this.inspectingSpec,
      promptInfo,
      compass,
      this.sound.isMuted(),
      dt,
      this.animTime
    );
  }

  private stepStormTransition(dt: number): void {
    this.stormTimer += dt;
    const st = this.stormTimer;
    const totalT = Math.min(1, st / STORM_DURATION);

    // Decay visual lightning flash smoothly
    this.lightningFlashAlpha = Math.max(0, this.lightningFlashAlpha - dt * 2.8);

    const p0 = new THREE.Vector3(BALLOON_PAD.x, BALLOON_PAD.y + 0.05, BALLOON_PAD.z);
    const p1 = new THREE.Vector3(11.5, 22.5, 13.5);
    const p2 = new THREE.Vector3(18.5, 25.0, 22.5);
    const p3 = new THREE.Vector3(33.5, 14.5, 25.5);
    const landY = getPhase2TerrainHeight(LANDED_BALLOON_POS.x, LANDED_BALLOON_POS.z) - 0.08;
    const p4 = new THREE.Vector3(LANDED_BALLOON_POS.x, landY, LANDED_BALLOON_POS.z);

    let stormIntensity = 0;
    let rainAmount = 0;
    const bp = this.entities.balloonGroup.position;
    const camPos = new THREE.Vector3();
    const lookPos = new THREE.Vector3();

    if (st < 3.2) {
      // Act 1 (0..3.2s): Sunny ascent high above the turquoise lagoon
      const u = THREE.MathUtils.smoothstep(st, 0, 3.2);
      this.stormCaptionTag = 'Balloon Launch';
      this.stormBanner = 'Rising high above the turquoise lagoon...';
      stormIntensity = 0;
      rainAmount = 0;

      bp.lerpVectors(p0, p1, u);
      bp.y += Math.sin(u * Math.PI) * 2.6 + Math.sin(this.animTime * 2.1) * 0.22;
      this.entities.balloonGroup.rotation.set(
        Math.cos(this.animTime * 1.4) * 0.04,
        u * 0.45,
        Math.sin(this.animTime * 1.7) * 0.05
      );

      camPos.set(
        bp.x - THREE.MathUtils.lerp(11.5, 14.0, u),
        bp.y + THREE.MathUtils.lerp(3.2, 4.4, u),
        bp.z + THREE.MathUtils.lerp(12.5, 15.5, u)
      );
      lookPos.set(bp.x, bp.y + 4.4, bp.z);
    } else if (st < 6.2) {
      // Act 2 (3.2..6.2s): Dark storm clouds roll in, rain starts, first lightning & thunder
      const u = THREE.MathUtils.smoothstep(st, 3.2, 6.2);
      this.stormCaptionTag = 'Storm Approaching';
      this.stormBanner = 'Dark clouds gather on the horizon...';
      stormIntensity = THREE.MathUtils.lerp(0.05, 0.85, u);
      rainAmount = THREE.MathUtils.lerp(0.05, 0.88, u);

      if (!this.stormRainStarted) {
        this.stormRainStarted = true;
        this.rainActive = true;
        this.sound.setZone('rain');
      }
      if (st >= 4.4 && !this.stormThunder1Played) {
        this.stormThunder1Played = true;
        this.lightningFlashAlpha = 0.82;
        this.sound.playSfx('thunder');
      }

      bp.lerpVectors(p1, p2, u);
      bp.y += Math.sin(this.animTime * 2.8) * 0.45;
      this.entities.balloonGroup.rotation.set(
        Math.cos(this.animTime * 2.6) * (0.05 + u * 0.08),
        0.45 + u * 0.55,
        Math.sin(this.animTime * 3.1) * (0.06 + u * 0.14)
      );

      camPos.set(bp.x - 14.5, bp.y + 4.2, bp.z + 15.8);
      lookPos.set(bp.x, bp.y + 4.5, bp.z);
    } else if (st < 9.6) {
      // Act 3 (6.2..9.6s): Rain, thunder, lightning & strong wind gusts blow balloon off course
      const u = THREE.MathUtils.smoothstep(st, 6.2, 9.6);
      this.stormCaptionTag = 'Tropical Squall';
      this.stormBanner = 'A sudden squall blows us off course!';
      stormIntensity = 1.0;
      rainAmount = 1.0;

      if (st >= 6.4 && !this.stormWind1Played) {
        this.stormWind1Played = true;
        this.sound.playSfx('wind_gust');
      }
      if (st >= 7.5 && !this.stormThunder2Played) {
        this.stormThunder2Played = true;
        this.lightningFlashAlpha = 0.94;
        this.sound.playSfx('thunder');
      }
      if (st >= 8.4 && !this.stormWind2Played) {
        this.stormWind2Played = true;
        this.sound.playSfx('wind_gust');
      }

      bp.lerpVectors(p2, p3, u);
      bp.y += Math.sin(u * Math.PI * 1.5) * 1.4 + Math.sin(this.animTime * 4.8) * 0.55;
      this.entities.balloonGroup.rotation.set(
        Math.cos(this.animTime * 4.1) * 0.16,
        1.0 + u * 0.75,
        Math.sin(this.animTime * 5.2) * 0.24 - 0.14
      );

      const shakeX = Math.sin(this.animTime * 19.0) * 0.22;
      const shakeY = Math.cos(this.animTime * 15.0) * 0.16;
      camPos.set(bp.x - 13.0 + shakeX, bp.y + 3.8 + shakeY, bp.z + 15.5);
      lookPos.set(bp.x + 1.0, bp.y + 4.2, bp.z);
    } else {
      // Act 4 (9.6..12.5s): Storm eases & balloon crash-lands gently on the sandy beach beside the treehouse
      const landU = THREE.MathUtils.clamp((st - 9.6) / 1.75, 0, 1);
      const settleU = THREE.MathUtils.smoothstep(st, 10.9, STORM_DURATION);
      const clearU = THREE.MathUtils.smoothstep(st, 9.6, STORM_DURATION);

      this.stormCaptionTag = 'Eastern Cove';
      this.stormBanner = 'Hold on — landing gently beside the banyan treehouse!';
      stormIntensity = THREE.MathUtils.lerp(0.95, 0.08, clearU);
      rainAmount = THREE.MathUtils.lerp(0.92, 0.05, clearU);

      if (!this.stormSwitchedToTreehouse) {
        this.stormSwitchedToTreehouse = true;
        this.sound.setZone('sunny');
      }
      if (landU >= 0.96 && !this.stormLandingPlayed) {
        this.stormLandingPlayed = true;
        this.sound.playSfx('landing');
      }

      const easeLand = THREE.MathUtils.smoothstep(landU, 0, 1);
      bp.lerpVectors(p3, p4, easeLand);
      // Soft cushioned touchdown bounce as basket meets the sand
      if (landU < 1) {
        bp.y += Math.sin(landU * Math.PI) * 1.4;
      } else {
        const bounceT = Math.min(1, (st - 11.35) / 0.55);
        bp.y = p4.y + Math.sin(bounceT * Math.PI) * 0.28 * (1 - bounceT);
      }

      this.entities.balloonGroup.rotation.set(
        THREE.MathUtils.lerp(0.08, 0.14, easeLand),
        THREE.MathUtils.lerp(1.75, 0.5, easeLand),
        THREE.MathUtils.lerp(-0.22, -0.18, easeLand)
      );

      // Sweep camera to frame landed balloon + 6-room banyan treehouse, then glide into Phase 2 spawn
      const approachCam = new THREE.Vector3(
        LANDED_BALLOON_POS.x + 8.5,
        10.5,
        LANDED_BALLOON_POS.z + 16.5
      );
      const endCam = new THREE.Vector3(
        PHASE2_SPAWN.x,
        getPhase2TerrainHeight(PHASE2_SPAWN.x, PHASE2_SPAWN.z) + 1.65,
        PHASE2_SPAWN.z
      );
      camPos.lerpVectors(approachCam, endCam, settleU);

      const treehouseLook = new THREE.Vector3(COVE2_ORIGIN.x - 4.5, 5.2, COVE2_ORIGIN.z - 5.5);
      const balloonLook = new THREE.Vector3(
        THREE.MathUtils.lerp(bp.x + 4.5, treehouseLook.x, settleU),
        THREE.MathUtils.lerp(bp.y + 4.0, treehouseLook.y, settleU),
        THREE.MathUtils.lerp(bp.z - 2.0, treehouseLook.z, settleU)
      );
      lookPos.copy(balloonLook);
    }

    // Dynamic storm sky, fog, directional lightning spike & rain vignette
    const sunnyFogCol = new THREE.Color(0x3fa0e8);
    const stormFogCol = new THREE.Color(0x23384a);
    const targetFogCol = sunnyFogCol.clone().lerp(stormFogCol, stormIntensity);
    this.fog.color.lerp(targetFogCol, Math.min(1, dt * 5));
    this.fog.density = THREE.MathUtils.lerp(
      this.fog.density,
      0.0016 + stormIntensity * 0.0115,
      Math.min(1, dt * 5)
    );
    this.sunLight.intensity = THREE.MathUtils.lerp(3.15, 1.1, stormIntensity) + this.lightningFlashAlpha * 3.4;
    this.sunLight.position.set(bp.x + 24, 38, bp.z + 18);
    this.sunLight.target.position.set(bp.x, 0, bp.z);

    if (this.lightningFlashEl) {
      this.lightningFlashEl.style.opacity = String(Math.min(0.78, this.lightningFlashAlpha * 0.78));
    }
    this.rainEl?.classList.toggle('active', rainAmount > 0.25);
    this.rainFactor = rainAmount;

    this.camera.position.copy(camPos);
    this.camera.lookAt(lookPos);

    this.env.update(this.animTime, dt, bp.x, bp.z, rainAmount, stormIntensity, bp.y);
    this.entities.update(this.animTime, dt, rainAmount, false, 3, -1);
    this.treehouse.update(this.animTime, 0);

    if (totalT >= 1) {
      this.finishStormAndEnterTreehouse();
      return;
    }

    this.ui.sync(this.getSnapshot(), this.unlockedIds, null, null, '', this.sound.isMuted(), dt, this.animTime);
  }

  private updatePlayerMovement(dt: number): void {
    const gp = this.pollGamepad(dt);
    let fwdInput = gp.moveZ + this.touchMoveZ;
    let strafeInput = gp.moveX + this.touchMoveX;
    let vertInput = gp.vertical + (this.touchJumpHeld ? 1 : 0);

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwdInput += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwdInput -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafeInput += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafeInput -= 1;
    if (this.keys.has('Space')) vertInput += 1;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyC')) vertInput -= 1;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const moveDir = new THREE.Vector3()
      .addScaledVector(forward, fwdInput)
      .addScaledVector(right, strafeInput);
    if (moveDir.lengthSq() > 1) moveDir.normalize();

    const eyeH = 1.65;
    const currentFeetY = this.playerPos.y - eyeH;

    // Always sample both unified terrain and walkable treehouse/stairs/bridges/pier/boat surfaces
    const sample = this.treehouse.sampleWalkableHeight(this.playerPos.x, this.playerPos.z, currentFeetY);
    const floorY = sample.y;
    let detectedRoom: string | null = sample.roomName;

    const inWaterZone = floorY < WATER_LEVEL - 0.15;

    if (inWaterZone && this.playerPos.y < WATER_LEVEL + 0.85) {
      const swimSpeed = 7.4;
      this.playerVel.x = THREE.MathUtils.lerp(this.playerVel.x, moveDir.x * swimSpeed, Math.min(1, dt * 8));
      this.playerVel.z = THREE.MathUtils.lerp(this.playerVel.z, moveDir.z * swimSpeed, Math.min(1, dt * 8));

      const lookSwimY = Math.sin(this.pitch) * fwdInput * 4.5;
      const targetVy = vertInput * 4.8 + lookSwimY;
      this.playerVel.y = THREE.MathUtils.lerp(this.playerVel.y, targetVy, Math.min(1, dt * 6));
      this.playerPos.addScaledVector(this.playerVel, dt);
      this.playerPos.y = THREE.MathUtils.clamp(this.playerPos.y, floorY + 0.65, WATER_LEVEL + 0.6);
      this.currentRoom = null;
    } else {
      const walkSpeed = 8.4;
      this.playerVel.x = THREE.MathUtils.lerp(this.playerVel.x, moveDir.x * walkSpeed, Math.min(1, dt * 12));
      this.playerVel.z = THREE.MathUtils.lerp(this.playerVel.z, moveDir.z * walkSpeed, Math.min(1, dt * 12));
      if (this.onGround && vertInput > 0) {
        this.playerVel.y = 6.2;
        this.onGround = false;
      }

      if (!this.onGround) {
        this.playerVel.y -= 17.5 * dt;
        this.playerPos.y += this.playerVel.y * dt;
      }
      this.playerPos.x += this.playerVel.x * dt;
      this.playerPos.z += this.playerVel.z * dt;

      // Always resolve horizontal collisions for treehouse walls, railings, stair/bridge handrails, trunks, and lockbox
      this.treehouse.resolveHorizontalCollisions(this.playerPos, this.playerPos.y - eyeH, 0.36);
      const newSample = this.treehouse.sampleWalkableHeight(
        this.playerPos.x,
        this.playerPos.z,
        this.playerPos.y - eyeH
      );
      const newFloor = newSample.y;
      const targetY = newFloor + eyeH;
      detectedRoom = newSample.roomName;

      if (this.onGround) {
        if (targetY >= this.playerPos.y) {
          // Climbing stairs/ramps or stepping onto decks: track immediately with zero lag
          this.playerPos.y = Math.min(targetY, this.playerPos.y + 14 * dt);
          this.playerVel.y = 0;
        } else if (this.playerPos.y - targetY <= 0.75) {
          // Walking down stairs/ramps: stay smoothly glued to treads
          this.playerPos.y = THREE.MathUtils.lerp(this.playerPos.y, targetY, Math.min(1, dt * 32));
          if (Math.abs(this.playerPos.y - targetY) < 0.02) {
            this.playerPos.y = targetY;
          }
          this.playerVel.y = 0;
        } else {
          // Stepped off a real elevated ledge
          this.onGround = false;
        }
      } else if (this.playerPos.y <= targetY && this.playerVel.y <= 0.2) {
        this.playerPos.y = targetY;
        this.playerVel.y = 0;
        this.onGround = true;
      }
      this.currentRoom = detectedRoom;
    }

    // Clamp inside unified island arena bounds (covering both Phase 1 cove & Phase 2 treehouse cove)
    this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x, -36, COVE2_ORIGIN.x + 28);
    this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z, -35, COVE2_ORIGIN.z + 30);
  }

  private updateCameraTransform(): void {
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  private findNearestInteractable(): void {
    const lockDist = Math.hypot(LOCKBOX_POS.x - this.playerPos.x, LOCKBOX_POS.z - this.playerPos.z);
    const boatDist = Math.hypot(BOAT_MOOR_POS.x - this.playerPos.x, BOAT_MOOR_POS.z - this.playerPos.z);
    const dockDist = Math.min(lockDist, boatDist);
    if (dockDist <= 4.6 && !this.boatUnlocked) {
      this.nearestTarget = { type: 'lockbox', dist: dockDist };
      return;
    }

    if (this.area === 'treehouse') {
      this.nearestTarget = null;
      return;
    }

    const range = this.lensActive ? 5.6 : 4.4;
    let bestSpec: { spec: SpecimenVisual; dist: number } | null = null;

    for (const s of this.entities.specimens) {
      if (s.collected) continue;
      const d = Math.hypot(s.x - this.playerPos.x, s.z - this.playerPos.z);
      if (d <= range && (!bestSpec || d < bestSpec.dist)) {
        bestSpec = { spec: s, dist: d };
      }
    }

    const drumDist = Math.hypot(RAIN_DRUM_POS.x - this.playerPos.x, RAIN_DRUM_POS.z - this.playerPos.z);
    const balloonDist = Math.hypot(BALLOON_PAD.x - this.playerPos.x, BALLOON_PAD.z - this.playerPos.z);

    if (balloonDist <= 6.2 && this.isBalloonUnlocked()) {
      this.nearestTarget = { type: 'balloon', dist: balloonDist };
    } else if (bestSpec) {
      this.nearestTarget = { type: 'specimen', spec: bestSpec.spec, dist: bestSpec.dist };
    } else if (drumDist <= 4.2) {
      this.nearestTarget = { type: 'drum', dist: drumDist };
    } else if (balloonDist <= 6.2) {
      this.nearestTarget = { type: 'balloon', dist: balloonDist };
    } else {
      this.nearestTarget = null;
    }
  }

  private getPromptInfo(): { text: string; lockedRain: boolean; targetReady: boolean } | null {
    if (!this.nearestTarget) return null;
    if (this.nearestTarget.type === 'lockbox') {
      return {
        text: '[E / Click] Open Locked Chain Box (Enter 6-Digit Master Code)',
        lockedRain: false,
        targetReady: true,
      };
    }
    if (this.nearestTarget.type === 'drum') {
      return {
        text: '[E / Click] Strike Rain Drum to summon tropical rain',
        lockedRain: false,
        targetReady: true,
      };
    }
    if (this.nearestTarget.type === 'balloon') {
      return this.isBalloonUnlocked()
        ? { text: '[E / Click] Board & Launch Purple Mushroom Balloon!', lockedRain: false, targetReady: true }
        : {
            text: `Purple Mushroom Balloon (Collect ${this.getMycoralCount()}/4 Mycoral & ${this.getSporeCount()}/${SPORES_REQUIRED_TO_ESCAPE} Spores)`,
            lockedRain: false,
            targetReady: false,
          };
    }
    const spec = this.nearestTarget.spec;
    if (spec.def.requiresRain && !this.rainActive) {
      return {
        text: 'Dormant Spore — Sprouts during Tropical Rain (or strike Beach Rain Drum)',
        lockedRain: true,
        targetReady: false,
      };
    }
    return {
      text:
        spec.def.kind === 'mycoral'
          ? '[E / Click] Magnify & Identify Mycoral Specimen'
          : '[E / Click] Magnify & Identify Fungal Spore',
      lockedRain: false,
      targetReady: true,
    };
  }

  private getCompassText(): string {
    if (this.area === 'treehouse') {
      const dist = Math.round(Math.hypot(LOCKBOX_POS.x - this.playerPos.x, LOCKBOX_POS.z - this.playerPos.z));
      const loc = this.currentRoom ? `${this.currentRoom} • ` : 'Sandy Beach Cove • ';
      return `${loc}Escape Boat Dock: ${dist}m`;
    }

    const phase = this.getPhase();
    if (phase === 3) {
      const dist = Math.round(Math.hypot(BALLOON_PAD.x - this.playerPos.x, BALLOON_PAD.z - this.playerPos.z));
      return `Purple Mushroom Balloon Pad (${dist}m) — Press E or click to launch`;
    }
    const wantedKind = phase === 1 ? 'mycoral' : 'spore';
    let best: SpecimenVisual | null = null;
    let bestDist = Infinity;
    for (const s of this.entities.specimens) {
      if (s.collected || s.def.kind !== wantedKind) continue;
      if (s.def.requiresRain && !this.rainActive) continue;
      const d = Math.hypot(s.x - this.playerPos.x, s.z - this.playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    if (!best) {
      return 'Rain-sprouting spores ahead! Wait for rain or strike the Beach Rain Drum.';
    }
    const dx = best.x - this.playerPos.x;
    const dz = best.z - this.playerPos.z;
    const dir = `${dz > 2 ? 'Lagoon ' : dz < -2 ? 'Jungle ' : ''}${dx > 3 ? 'East' : dx < -3 ? 'West' : ''}`.trim() || 'Ahead';
    return `Nearest ${wantedKind === 'mycoral' ? 'Mycoral' : 'Spore'}: ${Math.round(bestDist)}m (${dir})`;
  }

  private getSnapshot(): GameStateSnapshot {
    return {
      screen: this.screen,
      area: this.area,
      score: this.score,
      lives: 3,
      phase: this.getPhase(),
      mycoralFound: this.getMycoralCount(),
      mycoralTotal: 4,
      sporesFound: this.getSporeCount(),
      sporesRequired: SPORES_REQUIRED_TO_ESCAPE,
      sporesTotal: 10,
      balloonUnlocked: this.isBalloonUnlocked(),
      rainActive: this.rainActive,
      rainCountdown: Math.max(0, this.rainCountdown),
      lensActive: this.lensActive,
      journalOpen: this.journalOpen,
      keypadOpen: this.keypadOpen,
      boatUnlocked: this.boatUnlocked,
      boatEscaping: this.boatEscapeTimer >= 0,
      stormProgress: this.stormTimer >= 0 ? Math.min(1, Math.round((this.stormTimer / STORM_DURATION) * 100) / 100) : 0,
      stormCaptionTag: this.stormCaptionTag,
      stormBanner: this.stormBanner,
      currentRoom: this.currentRoom,
      inspectingId: this.inspectingSpec ? this.inspectingSpec.uid : null,
      underwater: this.underwater,
      pointerLocked: this.pointerLocked,
      elapsedSeconds: Math.round(this.elapsedSeconds * 10) / 10,
      crabSteals: this.crabSteals,
      player: {
        x: Math.round(this.playerPos.x * 100) / 100,
        y: Math.round(this.playerPos.y * 100) / 100,
        z: Math.round(this.playerPos.z * 100) / 100,
        yaw: Math.round(this.yaw * 100) / 100,
        pitch: Math.round(this.pitch * 100) / 100,
      },
    };
  }

  private loop(now: number): void {
    requestAnimationFrame((t) => this.loop(t));
    this.timer.update(now);
    const dt = Math.min(0.05, Math.max(0.001, this.timer.getDelta()));
    this.stepSimulation(dt);
    this.composer.render();
  }

  private registerWindowHandle(): void {
    const self = this;
    const handle: GameHandle = {
      masterCode: MASTER_BOAT_CODE,
      get state() {
        return self.getSnapshot();
      },
      sim(seconds: number) {
        const steps = Math.max(1, Math.round(seconds / (1 / 60)));
        const stepDt = seconds / steps;
        for (let i = 0; i < steps; i++) {
          self.stepSimulation(Math.min(0.05, stepDt));
        }
        self.composer.render();
      },
      pause() {
        self.paused = true;
      },
      resume() {
        self.paused = false;
      },
      startGame() {
        self.startGame();
      },
      toggleLens() {
        self.toggleLens();
      },
      toggleJournal() {
        self.toggleJournal();
      },
      toggleRain() {
        self.toggleRain();
      },
      completePhase1() {
        if (self.screen !== 'playing') self.startGame();
        let sporesMarked = 0;
        for (const s of self.entities.specimens) {
          if (s.def.kind === 'mycoral') {
            s.collected = true;
            self.unlockedIds.add(s.def.id);
          } else if (s.def.kind === 'spore' && sporesMarked < SPORES_REQUIRED_TO_ESCAPE) {
            s.collected = true;
            self.unlockedIds.add(s.def.id);
            sporesMarked += 1;
          }
        }
        self.playerPos.set(BALLOON_PAD.x - 10.5, getTerrainHeight(BALLOON_PAD.x - 10.5, BALLOON_PAD.z + 7.5) + 1.65, BALLOON_PAD.z + 7.5);
        self.yaw = -0.95;
        self.pitch = 0.12;
        self.findNearestInteractable();
        self.ui.showToast(
          'Phase 1 Complete! (4/4 Mycoral & 8/8 Spores) — Board and launch the purple mushroom balloon with lime-green spots!',
          'success',
          6.0
        );
      },
      triggerStormTransition() {
        self.triggerStormTransition();
      },
      enterTreehouseCove() {
        if (self.screen !== 'playing') self.startGame();
        self.finishStormAndEnterTreehouse();
      },
      teleportToRoom(roomIndex: number) {
        if (self.area !== 'treehouse') {
          if (self.screen !== 'playing') self.startGame();
          self.finishStormAndEnterTreehouse();
        }
        if (roomIndex === 6) {
          self.playerPos.set(COVE2_ORIGIN.x + 0.8, 1.42 + 1.65, COVE2_ORIGIN.z + 13.0);
          self.yaw = Math.PI + 0.58;
          self.pitch = -0.14;
          self.playerVel.set(0, 0, 0);
          self.currentRoom = 'Escape Boat Pier';
          self.findNearestInteractable();
          return 'Escape Boat Pier';
        }
        const room = TREEHOUSE_ROOMS[roomIndex];
        if (!room) return null;
        self.playerPos.set(room.centerX, room.floorY + 1.65, room.centerZ);
        self.yaw = Math.PI;
        self.pitch = -0.08;
        self.playerVel.set(0, 0, 0);
        self.currentRoom = room.name;
        self.findNearestInteractable();
        return room.name;
      },
      setTreehousePose(lx: number, y: number, lz: number, yaw: number, pitch = -0.15) {
        if (self.area !== 'treehouse') {
          if (self.screen !== 'playing') self.startGame();
          self.finishStormAndEnterTreehouse();
        }
        self.playerPos.set(COVE2_ORIGIN.x + lx, y, COVE2_ORIGIN.z + lz);
        self.yaw = yaw;
        self.pitch = pitch;
        self.playerVel.set(0, 0, 0);
        self.updateCameraTransform();
      },
      openLockbox() {
        self.openLockbox();
      },
      submitMasterCode(code: string) {
        return self.submitMasterCode(code);
      },
      moveToNearestObjective() {
        if (self.area === 'treehouse') {
          self.playerPos.set(COVE2_ORIGIN.x + 1.2, 1.42 + 1.65, COVE2_ORIGIN.z + 13.8);
          self.yaw = Math.PI - 0.35;
          self.findNearestInteractable();
          return 'lockbox';
        }
        const phase = self.getPhase();
        if (phase === 3) {
          self.playerPos.set(BALLOON_PAD.x - 2, BALLOON_PAD.y + 1.65, BALLOON_PAD.z + 2);
          self.yaw = -0.6;
          self.findNearestInteractable();
          return 'balloon';
        }
        const wanted = phase === 1 ? 'mycoral' : 'spore';
        const target = self.entities.specimens.find(
          (s) => !s.collected && s.def.kind === wanted && (!s.def.requiresRain || self.rainActive)
        );
        if (!target) return null;
        const y = getTerrainHeight(target.x, target.z);
        self.playerPos.set(target.x, target.def.kind === 'mycoral' ? Math.min(-0.4, y + 1.0) : y + 1.65, target.z - 2.0);
        self.yaw = Math.PI;
        self.findNearestInteractable();
        return target.uid;
      },
      inspectNearest() {
        self.findNearestInteractable();
        self.handleInteract();
        return self.inspectingSpec !== null || self.keypadOpen;
      },
      answerInspection(answer: string) {
        return self.answerInspection(answer);
      },
    };
    window.game = handle;
  }
}
