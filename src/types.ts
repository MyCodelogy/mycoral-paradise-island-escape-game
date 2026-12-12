export type GameScreen = 'title' | 'playing' | 'gameover';

export type WorldArea = 'cove' | 'storm' | 'treehouse';

export type SpecimenKind = 'mycoral' | 'spore';

export type MorphologyId =
  | 'true_hyphae'
  | 'pseudohyphae'
  | 'septated_hyphae'
  | 'aseptate_hyphae'
  | 'arthroconidia'
  | 'phialoconidia'
  | 'ascospores'
  | 'basidiospores'
  | 'sporangiospores'
  | 'blastoconidia'
  | 'chlamydoconidia'
  | 'zygospore'
  | 'tuberculate_macroconidia'
  | 'spherule';

export interface SpecimenQuestion {
  prompt: string;
  answer: string;
}

export interface SpecimenDefinition {
  id: MorphologyId;
  name: string;
  kind: SpecimenKind;
  habitat: 'reef' | 'jungle' | 'bluff' | 'mushroom' | 'flower';
  requiresRain?: boolean;
  summary: string;
  microHint: string;
  modelFile?: string;
  tintHex: string;
  questions: SpecimenQuestion[];
}

export interface WorldSpecimenState {
  uid: string;
  def: SpecimenDefinition;
  questionIndex: number;
  collected: boolean;
  stolenByCrabCount: number;
  x: number;
  y: number;
  z: number;
  baseX: number;
  baseZ: number;
}

export interface GameStateSnapshot {
  screen: GameScreen;
  area: WorldArea;
  score: number;
  lives: number;
  phase: 1 | 2 | 3;
  mycoralFound: number;
  mycoralTotal: number;
  sporesFound: number;
  sporesRequired: number;
  sporesTotal: number;
  balloonUnlocked: boolean;
  rainActive: boolean;
  rainCountdown: number;
  lensActive: boolean;
  journalOpen: boolean;
  keypadOpen: boolean;
  boatUnlocked: boolean;
  boatEscaping: boolean;
  stormProgress: number;
  stormCaptionTag: string;
  stormBanner: string;
  currentRoom: string | null;
  inspectingId: string | null;
  underwater: boolean;
  pointerLocked: boolean;
  elapsedSeconds: number;
  crabSteals: number;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
  };
}

export interface GameHandle {
  state: GameStateSnapshot;
  masterCode: string;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startGame(): void;
  toggleLens(): void;
  toggleJournal(): void;
  toggleRain(): void;
  completePhase1(): void;
  moveToNearestObjective(): string | null;
  inspectNearest(): boolean;
  answerInspection(answer: string): boolean;
  triggerStormTransition(): void;
  enterTreehouseCove(): void;
  teleportToRoom(roomIndex: number): string | null;
  setTreehousePose(lx: number, y: number, lz: number, yaw: number, pitch?: number): void;
  openLockbox(): void;
  submitMasterCode(code: string): boolean;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        delete(key: string): Promise<void>;
        onAutoSave?(cb: (reason: string) => Record<string, unknown> | void, opts?: { intervalMs?: number }): () => void;
      };
      gamepad?: {
        setControls(controls: Record<string, unknown> | null): void;
      };
      multiplayer?: unknown;
    };
  }
}
