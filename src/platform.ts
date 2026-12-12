const memFallback = new Map<string, unknown>();

export interface SavedProfile {
  bestTimeSeconds: number | null;
  bestScore: number;
  unlockedStickers: string[];
}

const DEFAULT_PROFILE: SavedProfile = {
  bestTimeSeconds: null,
  bestScore: 0,
  unlockedStickers: [],
};

export async function loadProfile(): Promise<SavedProfile> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const raw = await Promise.race([
        storage.get<Partial<SavedProfile> | null>('mycoral_profile', null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      if (raw && typeof raw === 'object') {
        return {
          bestTimeSeconds:
            typeof raw.bestTimeSeconds === 'number' && Number.isFinite(raw.bestTimeSeconds)
              ? raw.bestTimeSeconds
              : null,
          bestScore:
            typeof raw.bestScore === 'number' && Number.isFinite(raw.bestScore)
              ? raw.bestScore
              : 0,
          unlockedStickers: Array.isArray(raw.unlockedStickers)
            ? raw.unlockedStickers.filter((x): x is string => typeof x === 'string')
            : [],
        };
      }
    } catch {
      // Fall back cleanly if platform storage unavailable
    }
  }
  const mem = memFallback.get('mycoral_profile') as SavedProfile | undefined;
  return mem ? { ...DEFAULT_PROFILE, ...mem } : { ...DEFAULT_PROFILE };
}

export async function saveProfile(profile: SavedProfile): Promise<void> {
  memFallback.set('mycoral_profile', profile);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set('mycoral_profile', profile);
    } catch {
      // Ignore transient host storage errors
    }
  }
}

export function setTouchControls(controls: Record<string, unknown> | null): void {
  try {
    window.pillowfort?.gamepad?.setControls(controls);
  } catch {
    // Safe no-op outside platform iframe
  }
}
