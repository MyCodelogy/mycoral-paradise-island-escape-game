import { Howl, Howler } from 'howler';

export type BgmZone = 'sunny' | 'rain' | 'underwater';

export class SoundManager {
  private bgm: Record<BgmZone, Howl> | null = null;
  private sfx: Record<string, Howl> = {};
  private currentZone: BgmZone = 'sunny';
  private started = false;
  private muted = false;

  public unlockAndStart(): void {
    if (this.started) return;
    this.started = true;

    try {
      this.bgm = {
        sunny: new Howl({ src: ['assets/audio/bgm_sunny.mp3'], loop: true, volume: 0.34 }),
        rain: new Howl({ src: ['assets/audio/bgm_rain.mp3'], loop: true, volume: 0.0 }),
        underwater: new Howl({ src: ['assets/audio/bgm_underwater.mp3'], loop: true, volume: 0.0 }),
      };

      const sfxNames = ['chime', 'crab', 'splash', 'lens', 'sticker', 'balloon', 'thunder', 'wind_gust', 'landing'];
      for (const name of sfxNames) {
        this.sfx[name] = new Howl({
          src: [`assets/audio/sfx_${name}.wav`],
          volume:
            name === 'thunder'
              ? 0.78
              : name === 'wind_gust'
                ? 0.62
                : name === 'balloon' || name === 'landing'
                  ? 0.65
                  : 0.55,
        });
      }

      this.bgm.sunny.play();
      this.bgm.rain.play();
      this.bgm.underwater.play();
      this.applyZoneVolumes(true);
    } catch {
      // Safe fallback in headless/audio-restricted environments
    }
  }

  public setZone(zone: BgmZone): void {
    if (this.currentZone === zone) return;
    this.currentZone = zone;
    this.applyZoneVolumes(false);
  }

  private applyZoneVolumes(immediate: boolean): void {
    if (!this.bgm) return;
    const target: Record<BgmZone, number> = {
      sunny: this.currentZone === 'sunny' ? 0.34 : 0.0,
      rain: this.currentZone === 'rain' ? 0.36 : 0.0,
      underwater: this.currentZone === 'underwater' ? 0.38 : 0.0,
    };
    const ms = immediate ? 50 : 750;
    (Object.keys(this.bgm) as BgmZone[]).forEach((z) => {
      const track = this.bgm![z];
      track.fade(track.volume(), target[z], ms);
    });
  }

  public playSfx(
    name: 'chime' | 'crab' | 'splash' | 'lens' | 'sticker' | 'balloon' | 'thunder' | 'wind_gust' | 'landing'
  ): void {
    if (!this.started || this.muted) return;
    try {
      this.sfx[name]?.play();
    } catch {
      // Ignore audio errors
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      Howler.mute(this.muted);
    } catch {
      // Ignore
    }
    return this.muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }
}
