import { getChoicesForSpecimen, SPECIMEN_DEFS } from '../data/mycology';
import { GameStateSnapshot, MorphologyId, WorldSpecimenState } from '../types';
import { drawMorphologyFrame } from './MicroscopeCanvas';

export interface OverlayCallbacks {
  onStart(): void;
  onRestart(): void;
  onToggleLens(): void;
  onToggleJournal(): void;
  onToggleMute(): boolean;
  onInteract(): void;
  onAnswerInspection(answer: string): void;
  onCloseInspection(): void;
  onCloseJournal(): void;
  onSkipStorm(): void;
  onSkipToPhase2(): void;
  onLaunchBalloon(): void;
  onSubmitMasterCode(code: string): boolean;
  onCloseKeypad(): void;
}

export class OverlayUI {
  private root: HTMLElement;
  private cb: OverlayCallbacks;
  private journalTab: 'mycoral' | 'spore' = 'mycoral';
  private activeScopeCanvas: HTMLCanvasElement | null = null;
  private activeScopeMorph: MorphologyId | null = null;
  private stickerCanvases: Array<{ canvas: HTMLCanvasElement; id: MorphologyId }> = [];
  private toastMsg = '';
  private toastType: 'info' | 'crab' | 'success' = 'info';
  private toastTimer = 0;
  private lastScreen = '';
  private lastModalKey = '';
  private newlyUnlockedId: MorphologyId | null = null;

  // 6-Digit Master Code keypad state
  private keypadCode = '';
  private keypadFeedback = '';
  private keypadOk = false;

  // Dynamic HUD element refs so we don't thrash DOM every frame
  private hudPhaseEl: HTMLElement | null = null;
  private hudMycoralEl: HTMLElement | null = null;
  private hudSporeEl: HTMLElement | null = null;
  private hudObjectiveEl: HTMLElement | null = null;
  private hudWeatherEl: HTMLElement | null = null;
  private hudLensBtn: HTMLElement | null = null;
  private hudBalloonLaunchEl: HTMLElement | null = null;
  private hudPromptEl: HTMLElement | null = null;
  private hudCompassEl: HTMLElement | null = null;
  private hudCrosshairEl: HTMLElement | null = null;
  private hudToastEl: HTMLElement | null = null;
  private stormTagEl: HTMLElement | null = null;
  private stormTextEl: HTMLElement | null = null;
  private stormProgressEl: HTMLElement | null = null;

  constructor(root: HTMLElement, callbacks: OverlayCallbacks) {
    this.root = root;
    this.cb = callbacks;
  }

  public showToast(msg: string, type: 'info' | 'crab' | 'success' = 'info', duration = 3.6): void {
    this.toastMsg = msg;
    this.toastType = type;
    this.toastTimer = duration;
  }

  public markNewSticker(id: MorphologyId): void {
    this.newlyUnlockedId = id;
  }

  public resetKeypad(): void {
    this.keypadCode = '';
    this.keypadFeedback = '';
    this.keypadOk = false;
  }

  public handleKeypadKey(key: string): void {
    if (key >= '0' && key <= '9') {
      if (this.keypadCode.length < 6) {
        this.keypadCode += key;
        this.keypadFeedback = '';
        this.updateKeypadDisplay();
      }
    } else if (key === 'Backspace') {
      this.keypadCode = this.keypadCode.slice(0, -1);
      this.keypadFeedback = '';
      this.updateKeypadDisplay();
    } else if (key === 'Enter') {
      this.trySubmitKeypad();
    }
  }

  private trySubmitKeypad(): void {
    if (this.keypadCode.length < 6) {
      this.keypadFeedback = 'Enter all 6 digits of the Master Code.';
      this.keypadOk = false;
      this.updateKeypadDisplay();
      return;
    }
    const ok = this.cb.onSubmitMasterCode(this.keypadCode);
    if (ok) {
      this.keypadFeedback = 'Master Code Accepted! Unlocking chain...';
      this.keypadOk = true;
    } else {
      this.keypadFeedback = 'Incorrect 6-digit code. Explore the 6 treehouse rooms!';
      this.keypadOk = false;
      this.keypadCode = '';
    }
    this.updateKeypadDisplay();
  }

  private updateKeypadDisplay(): void {
    const slots = this.root.querySelectorAll('.keypad-slot');
    slots.forEach((el, idx) => {
      const ch = this.keypadCode[idx] || '';
      el.textContent = ch || '•';
      el.classList.toggle('filled', Boolean(ch));
    });
    const fb = this.root.querySelector('#keypad-feedback');
    if (fb) {
      fb.textContent = this.keypadFeedback;
      fb.className = `keypad-feedback ${this.keypadOk ? 'ok' : ''}`;
    }
  }

  public sync(
    state: GameStateSnapshot,
    unlockedIds: Set<MorphologyId>,
    inspectingSpec: WorldSpecimenState | null,
    promptInfo: { text: string; lockedRain: boolean; targetReady: boolean } | null,
    compassText: string,
    isMuted: boolean,
    dt: number,
    animTime: number
  ): void {
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
    }

    const modalKey = `${state.screen}|${state.area}|${state.keypadOpen ? 'kp' : ''}|${state.journalOpen ? this.journalTab : ''}|${inspectingSpec ? inspectingSpec.uid + ':' + inspectingSpec.questionIndex : ''}`;

    if (modalKey !== this.lastModalKey || state.screen !== this.lastScreen) {
      this.lastModalKey = modalKey;
      this.lastScreen = state.screen;
      this.renderStructure(state, unlockedIds, inspectingSpec, isMuted);
    }

    // Update live HUD values without rebuilding DOM
    if (state.screen === 'playing') {
      if (state.area === 'storm') {
        if (this.stormTagEl) {
          this.stormTagEl.textContent = state.stormCaptionTag || 'Balloon Launch';
        }
        if (this.stormTextEl) {
          this.stormTextEl.textContent = state.stormBanner || 'Rising high above the turquoise lagoon...';
        }
        if (this.stormProgressEl) {
          this.stormProgressEl.style.width = `${Math.round(state.stormProgress * 100)}%`;
        }
        return;
      }

      if (this.hudPhaseEl) {
        if (state.area === 'treehouse') {
          this.hudPhaseEl.textContent = 'Phase 2: Coastal Treehouse';
        } else {
          this.hudPhaseEl.textContent =
            state.phase === 1
              ? 'Phase 1: Snorkel Reef'
              : state.phase === 2
                ? 'Phase 1: Jungle Spores'
                : 'Phase 1 Complete!';
        }
      }

      if (this.hudMycoralEl) {
        if (state.area === 'treehouse') {
          this.hudMycoralEl.textContent = state.currentRoom || 'Sandy Beach Cove';
          this.hudMycoralEl.classList.toggle('done', Boolean(state.currentRoom));
        } else {
          this.hudMycoralEl.textContent = `Mycoral ${state.mycoralFound}/${state.mycoralTotal}`;
          this.hudMycoralEl.classList.toggle('done', state.mycoralFound >= state.mycoralTotal);
        }
      }

      if (this.hudSporeEl) {
        if (state.area === 'treehouse') {
          this.hudSporeEl.textContent = state.boatUnlocked ? 'Boat Unlocked' : 'Boat Locked (6-Digit Code)';
          this.hudSporeEl.classList.toggle('done', state.boatUnlocked);
        } else {
          this.hudSporeEl.textContent = `Spores ${state.sporesFound}/${state.sporesRequired}`;
          this.hudSporeEl.classList.toggle('done', state.sporesFound >= state.sporesRequired);
        }
      }

      if (this.hudObjectiveEl) {
        if (state.area === 'treehouse') {
          this.hudObjectiveEl.innerHTML = state.boatUnlocked
            ? '<strong>Chain Unlocked!</strong> Sailing away in the purple escape boat!'
            : 'Explore the <strong>6-Room Banyan Treehouse</strong> &amp; unlock the <strong>Escape Boat</strong> at the pier';
        } else if (state.phase === 1) {
          this.hudObjectiveEl.innerHTML =
            'Swim into the <strong>turquoise lagoon</strong> &amp; inspect <strong>4 Mycoral</strong> with your lens';
        } else if (state.phase === 2) {
          this.hudObjectiveEl.innerHTML =
            'Explore the <strong>jungle &amp; bluffs</strong> to identify <strong>8 fungal spores</strong> (Rain reveals hidden ones!)';
        } else {
          this.hudObjectiveEl.innerHTML =
            '<strong>Phase 1 Complete!</strong> Board &amp; launch the <strong>purple mushroom balloon</strong> with lime-green spots!';
        }
      }

      if (this.hudWeatherEl) {
        if (state.area === 'treehouse') {
          this.hudWeatherEl.classList.remove('rain');
          this.hudWeatherEl.textContent = 'Clear Coastal Lagoon — Walkable 6-Room Treehouse';
        } else {
          this.hudWeatherEl.classList.toggle('rain', state.rainActive);
          this.hudWeatherEl.textContent = state.rainActive
            ? `Tropical Rain Shower (${Math.ceil(state.rainCountdown)}s) — Hidden spores sprouted!`
            : `Sunny Cove (Next rain in ${Math.ceil(state.rainCountdown)}s)`;
        }
      }

      if (this.hudLensBtn) {
        this.hudLensBtn.classList.toggle('active', state.lensActive);
      }
      if (this.hudCrosshairEl) {
        this.hudCrosshairEl.classList.toggle('locked', Boolean(promptInfo?.targetReady));
      }

      const showBalloonLaunch =
        state.area === 'cove' &&
        state.balloonUnlocked &&
        !inspectingSpec &&
        !state.journalOpen &&
        !state.keypadOpen;

      if (this.hudBalloonLaunchEl) {
        this.hudBalloonLaunchEl.style.display = showBalloonLaunch ? 'flex' : 'none';
      }

      if (this.hudPromptEl) {
        if (promptInfo && !showBalloonLaunch && !inspectingSpec && !state.journalOpen && !state.keypadOpen) {
          this.hudPromptEl.style.display = 'block';
          this.hudPromptEl.textContent = promptInfo.text;
          this.hudPromptEl.classList.toggle('locked-rain', promptInfo.lockedRain);
        } else {
          this.hudPromptEl.style.display = 'none';
        }
      }
      if (this.hudCompassEl) {
        this.hudCompassEl.textContent = compassText;
      }
      if (this.hudToastEl) {
        if (this.toastTimer > 0 && this.toastMsg && !showBalloonLaunch) {
          this.hudToastEl.style.display = 'block';
          this.hudToastEl.textContent = this.toastMsg;
          this.hudToastEl.className = `toast-banner ${this.toastType}`;
        } else {
          this.hudToastEl.style.display = 'none';
        }
      }
    }

    // Animate Microscope canvas & Sticker Book canvases
    if (this.activeScopeCanvas && this.activeScopeMorph) {
      const ctx = this.activeScopeCanvas.getContext('2d');
      if (ctx) {
        drawMorphologyFrame(
          ctx,
          this.activeScopeMorph,
          this.activeScopeCanvas.width,
          this.activeScopeCanvas.height,
          animTime
        );
      }
    }
    for (const item of this.stickerCanvases) {
      const ctx = item.canvas.getContext('2d');
      if (ctx) {
        drawMorphologyFrame(ctx, item.id, item.canvas.width, item.canvas.height, animTime);
      }
    }
  }

  private renderStructure(
    state: GameStateSnapshot,
    unlockedIds: Set<MorphologyId>,
    inspectingSpec: WorldSpecimenState | null,
    isMuted: boolean
  ): void {
    this.root.innerHTML = '';
    this.activeScopeCanvas = null;
    this.activeScopeMorph = null;
    this.stickerCanvases = [];
    this.hudPhaseEl = null;
    this.hudMycoralEl = null;
    this.hudSporeEl = null;
    this.hudObjectiveEl = null;
    this.hudWeatherEl = null;
    this.hudLensBtn = null;
    this.hudBalloonLaunchEl = null;
    this.hudPromptEl = null;
    this.hudCompassEl = null;
    this.hudCrosshairEl = null;
    this.hudToastEl = null;
    this.stormTagEl = null;
    this.stormTextEl = null;
    this.stormProgressEl = null;

    if (state.screen === 'title') {
      const wrap = document.createElement('div');
      wrap.className = 'title-overlay';
      wrap.innerHTML = `
        <div class="title-panel">
          <div class="title-badge">3D Medical Mycology Adventure</div>
          <h1 class="title-heading">Mycoral <span>Paradise</span></h1>
          <p class="title-sub">
            Snorkel the turquoise reef and trek the jungle to classify disguised fungal morphologies, weather a tropical storm in your mushroom balloon, and explore the 6-room coastal banyan treehouse!
          </p>
          <div class="title-steps">
            <div class="step-pill"><strong>1. Snorkel Reef</strong>Spot 4 Mycoral hyphae disguised among sea fans</div>
            <div class="step-pill"><strong>2. Jungle Spores</strong>Hunt 8 spores in foliage &amp; tropical rain showers</div>
            <div class="step-pill"><strong>3. Banyan Cove</strong>Explore the 6-room treehouse &amp; unlock the dock boat</div>
          </div>
          <button id="start-btn" class="btn-primary">Play Game</button>
          <div class="title-controls-note">
            WASD Move &bull; Space/Shift Jump or Swim &bull; Mouse Look &bull; E / Click Interact &bull; F Lens &bull; J Journal
          </div>
        </div>
      `;
      this.root.appendChild(wrap);
      wrap.querySelector('#start-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onStart();
      });
      return;
    }

    if (state.screen === 'gameover') {
      const mins = Math.floor(state.elapsedSeconds / 60);
      const secs = Math.floor(state.elapsedSeconds % 60);
      const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;
      const wrap = document.createElement('div');
      wrap.className = 'modal-backdrop';
      wrap.innerHTML = `
        <div class="victory-panel">
          <div class="title-badge">Island Escape Complete!</div>
          <h2 class="title-heading" style="font-size:38px">Coastal <span>Voyager!</span></h2>
          <p class="title-sub" style="margin-bottom:10px">
            You unlocked the chain box at the treehouse dock and set sail across the turquoise lagoon aboard the purple spotted escape boat!
          </p>
          <div class="victory-stats">
            <div class="stat-box"><div class="val">${state.score}</div><div class="lbl">Field Score</div></div>
            <div class="stat-box"><div class="val">${unlockedIds.size}/${SPECIMEN_DEFS.length}</div><div class="lbl">Stickers Logged</div></div>
            <div class="stat-box"><div class="val">${timeStr}</div><div class="lbl">Escape Time</div></div>
          </div>
          <button id="restart-btn" class="btn-primary">Play Again</button>
        </div>
      `;
      this.root.appendChild(wrap);
      wrap.querySelector('#restart-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onRestart();
      });
      return;
    }

    // Animated Phase 1 -> Phase 2 Story Sequence Captions
    if (state.area === 'storm') {
      const wrap = document.createElement('div');
      wrap.className = 'storm-banner-wrap';
      wrap.innerHTML = `
        <div class="storm-banner-card">
          <div class="storm-banner-tag" id="storm-banner-tag">${state.stormCaptionTag || 'Balloon Launch'}</div>
          <div class="storm-banner-text" id="storm-banner-text">${state.stormBanner || 'Rising high above the turquoise lagoon...'}</div>
          <div class="storm-progress-bar">
            <div class="storm-progress-fill" id="storm-progress-fill" style="width:${Math.round(state.stormProgress * 100)}%"></div>
          </div>
        </div>
        <button class="btn-secondary" id="skip-storm-btn">Skip Transition</button>
      `;
      this.root.appendChild(wrap);
      this.stormTagEl = wrap.querySelector('#storm-banner-tag');
      this.stormTextEl = wrap.querySelector('#storm-banner-text');
      this.stormProgressEl = wrap.querySelector('#storm-progress-fill');
      wrap.querySelector('#skip-storm-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onSkipStorm();
      });
      return;
    }

    // Playing HUD
    const top = document.createElement('div');
    top.className = 'hud-top';
    top.innerHTML = `
      <div class="hud-left-col">
        <div class="hud-card hud-progress">
          <div class="hud-phase-title" id="hud-phase">Phase 1: Snorkel Reef</div>
          <div class="hud-counters">
            <span class="hud-counter-badge" id="hud-mycoral">Mycoral 0/4</span>
            <span class="hud-counter-badge" id="hud-spores">Spores 0/8</span>
          </div>
        </div>
        <button class="hud-skip-btn" id="btn-skip-phase2">Skip to Phase 2 (Treehouse)</button>
      </div>
      <div class="hud-center-banner">
        <div class="objective-pill" id="hud-obj">Swim into the lagoon &amp; inspect Mycoral</div>
        <div><span class="weather-chip" id="hud-weather">Sunny Cove</span></div>
      </div>
      <div class="hud-actions">
        <button class="hud-btn" id="btn-lens">Lens (F)</button>
        <button class="hud-btn" id="btn-journal">Journal (J)</button>
        <button class="hud-btn" id="btn-mute">${isMuted ? 'Sound Off' : 'Sound On'}</button>
      </div>
    `;
    this.root.appendChild(top);

    this.hudPhaseEl = top.querySelector('#hud-phase');
    this.hudMycoralEl = top.querySelector('#hud-mycoral');
    this.hudSporeEl = top.querySelector('#hud-spores');
    this.hudObjectiveEl = top.querySelector('#hud-obj');
    this.hudWeatherEl = top.querySelector('#hud-weather');
    this.hudLensBtn = top.querySelector('#btn-lens');

    top.querySelector('#btn-skip-phase2')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onSkipToPhase2();
    });
    top.querySelector('#btn-lens')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onToggleLens();
    });
    top.querySelector('#btn-journal')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onToggleJournal();
    });
    const muteBtn = top.querySelector('#btn-mute');
    muteBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const m = this.cb.onToggleMute();
      if (muteBtn) muteBtn.textContent = m ? 'Sound Off' : 'Sound On';
    });

    const toast = document.createElement('div');
    toast.className = 'toast-banner';
    toast.style.display = 'none';
    this.root.appendChild(toast);
    this.hudToastEl = toast;

    const crosshair = document.createElement('div');
    crosshair.className = 'crosshair';
    this.root.appendChild(crosshair);
    this.hudCrosshairEl = crosshair;

    const bottom = document.createElement('div');
    bottom.className = 'hud-bottom';
    bottom.innerHTML = `
      <div class="balloon-launch-banner" id="hud-balloon-launch" style="display:none">
        <div class="balloon-launch-title"><strong>Phase 1 Complete!</strong> 4/4 Mycoral &amp; 8/8 Spores collected — ready for liftoff!</div>
        <button class="balloon-launch-btn" id="btn-launch-balloon">Board &amp; Launch Purple Mushroom Balloon</button>
      </div>
      <div class="interact-prompt" id="hud-prompt" style="display:none"></div>
      <div class="compass-strip" id="hud-compass">Scanning cove...</div>
    `;
    this.root.appendChild(bottom);
    this.hudBalloonLaunchEl = bottom.querySelector('#hud-balloon-launch');
    this.hudPromptEl = bottom.querySelector('#hud-prompt');
    this.hudCompassEl = bottom.querySelector('#hud-compass');
    bottom.querySelector('#btn-launch-balloon')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onLaunchBalloon();
    });
    this.hudPromptEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onInteract();
    });

    // 6-Digit Master Code Keypad Modal (Phase 2 Dock Chain Box)
    if (state.keypadOpen) {
      const modal = document.createElement('div');
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="keypad-panel">
          <div class="title-badge">Escape Boat Chain Box</div>
          <h2 class="keypad-title">6-Digit Master Code</h2>
          <p class="keypad-sub">Enter the 6-digit Master Code to release the mooring chain and start the purple escape boat.</p>
          <div class="keypad-slots">
            ${[0, 1, 2, 3, 4, 5]
              .map(
                (i) =>
                  `<div class="keypad-slot ${this.keypadCode[i] ? 'filled' : ''}">${this.keypadCode[i] || '•'}</div>`
              )
              .join('')}
          </div>
          <div class="keypad-feedback ${this.keypadOk ? 'ok' : ''}" id="keypad-feedback">${this.keypadFeedback}</div>
          <div class="keypad-grid">
            ${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'DEL']
              .map(
                (k) =>
                  `<button class="keypad-btn ${k === 'CLR' || k === 'DEL' ? 'action' : ''}" data-key="${k}">${k}</button>`
              )
              .join('')}
          </div>
          <div class="keypad-footer">
            <button class="btn-secondary" id="keypad-close">Close (Esc)</button>
            <button class="keypad-unlock-btn" id="keypad-submit">Unlock Boat</button>
          </div>
        </div>
      `;
      this.root.appendChild(modal);

      modal.querySelectorAll('.keypad-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const k = (btn as HTMLElement).dataset.key || '';
          if (k === 'CLR') {
            this.keypadCode = '';
            this.keypadFeedback = '';
            this.updateKeypadDisplay();
          } else if (k === 'DEL') {
            this.handleKeypadKey('Backspace');
          } else {
            this.handleKeypadKey(k);
          }
        });
      });

      modal.querySelector('#keypad-submit')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.trySubmitKeypad();
      });

      modal.querySelector('#keypad-close')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onCloseKeypad();
      });
      return;
    }

    // Inspection Microscope Modal
    if (inspectingSpec) {
      const def = inspectingSpec.def;
      const q = def.questions[inspectingSpec.questionIndex % def.questions.length];
      const choices = getChoicesForSpecimen(def, inspectingSpec.stolenByCrabCount + inspectingSpec.questionIndex * 7);

      const modal = document.createElement('div');
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="inspect-panel">
          <div class="scope-frame">
            <div class="scope-ring"><canvas id="scope-canvas" width="210" height="210"></canvas></div>
            <div class="scope-caption">400x Bioluminescent Lens View</div>
          </div>
          <div class="quiz-col">
            <span class="quiz-tag">${def.kind === 'mycoral' ? 'Reef Mycoral Morphology' : 'Jungle Spore Morphology'}</span>
            <h2 class="quiz-question">${q.prompt}</h2>
            <p class="quiz-hint"><strong>Lens Clue:</strong> ${def.microHint}</p>
            <div class="quiz-options">
              ${choices.map((c) => `<button class="quiz-option-btn" data-ans="${c}">${c}</button>`).join('')}
            </div>
            <div class="quiz-close-row">
              <button class="btn-secondary" id="close-inspect">Step Back (Esc)</button>
            </div>
          </div>
        </div>
      `;
      this.root.appendChild(modal);

      this.activeScopeCanvas = modal.querySelector('#scope-canvas');
      this.activeScopeMorph = def.id;

      modal.querySelectorAll('.quiz-option-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const ans = (btn as HTMLElement).dataset.ans || '';
          this.cb.onAnswerInspection(ans);
        });
      });
      modal.querySelector('#close-inspect')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onCloseInspection();
      });
      return;
    }

    // Field Journal Sticker Book Modal
    if (state.journalOpen) {
      const filtered = SPECIMEN_DEFS.filter((d) => d.kind === this.journalTab);
      const modal = document.createElement('div');
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="journal-book">
          <div class="journal-header">
            <h2 class="journal-title">Field Journal Sticker Book (${unlockedIds.size}/${SPECIMEN_DEFS.length})</h2>
            <div class="journal-tabs">
              <button class="journal-tab ${this.journalTab === 'mycoral' ? 'active' : ''}" data-tab="mycoral">Reef Mycoral (4)</button>
              <button class="journal-tab ${this.journalTab === 'spore' ? 'active' : ''}" data-tab="spore">Jungle Spores (10)</button>
            </div>
            <button class="btn-secondary" id="close-journal">Close (J)</button>
          </div>
          <div class="journal-grid" id="journal-grid"></div>
        </div>
      `;
      this.root.appendChild(modal);

      const grid = modal.querySelector('#journal-grid')!;
      for (const def of filtered) {
        const isUnlocked = unlockedIds.has(def.id);
        const card = document.createElement('div');
        card.className = `sticker-card ${isUnlocked ? 'unlocked' : ''} ${this.newlyUnlockedId === def.id ? 'new-pop' : ''}`;
        card.innerHTML = `
          <div class="sticker-thumb ${isUnlocked ? '' : 'locked'}">
            <canvas width="78" height="78"></canvas>
          </div>
          <div class="sticker-name">${isUnlocked ? def.name : '??? Undiscovered'}</div>
          <div class="sticker-note">${isUnlocked ? def.summary : def.requiresRain ? 'Sprouts during tropical rain showers.' : 'Inspect with your Magnifying Lens.'}</div>
        `;
        const canvas = card.querySelector('canvas') as HTMLCanvasElement;
        this.stickerCanvases.push({ canvas, id: def.id });
        grid.appendChild(card);
      }

      modal.querySelectorAll('.journal-tab').forEach((tabBtn) => {
        tabBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.journalTab = (tabBtn as HTMLElement).dataset.tab === 'spore' ? 'spore' : 'mycoral';
          this.lastModalKey = '';
          this.renderStructure(state, unlockedIds, inspectingSpec, isMuted);
        });
      });
      modal.querySelector('#close-journal')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onCloseJournal();
      });
    }
  }
}
