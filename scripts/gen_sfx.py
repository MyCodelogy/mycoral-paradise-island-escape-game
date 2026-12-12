import math
import os
import wave
import numpy as np

OUT_DIR = "/workspace/assets/audio"
os.makedirs(OUT_DIR, exist_ok=True)
SR = 44100


def save_wav(filename, samples):
    samples = np.clip(samples, -1.0, 1.0)
    pcm = (samples * 32767).astype(np.int16)
    path = os.path.join(OUT_DIR, filename)
    with wave.open(path, "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    print(f"Wrote {path} ({len(samples)/SR:.2f}s)")


def make_chime():
    # Sparkling ascending marimba/crystal chime for correct ID
    dur = 1.15
    t = np.linspace(0, dur, int(SR * dur), False)
    sig = np.zeros_like(t)
    notes = [(523.25, 0.0), (659.25, 0.08), (783.99, 0.16), (1046.5, 0.25)]
    for freq, start in notes:
        mask = t >= start
        lt = t[mask] - start
        env = np.exp(-lt * 5.2) * (1 - np.exp(-lt * 160))
        tone = 0.65 * np.sin(2 * np.pi * freq * lt) + 0.25 * np.sin(2 * np.pi * freq * 2.0 * lt) + 0.1 * np.sin(2 * np.pi * freq * 3.0 * lt)
        sig[mask] += tone * env * 0.45
    save_wav("sfx_chime.wav", sig)


def make_crab():
    # Playful crab scurry clicks + cheeky descending pinch
    dur = 0.65
    t = np.linspace(0, dur, int(SR * dur), False)
    sig = np.zeros_like(t)
    rng = np.random.default_rng(42)
    for step in np.linspace(0.02, 0.44, 9):
        mask = (t >= step) & (t < step + 0.035)
        lt = t[mask] - step
        env = np.exp(-lt * 120)
        click = np.sin(2 * np.pi * (950 + rng.integers(-120, 220)) * lt) + 0.4 * rng.normal(0, 0.3, len(lt))
        sig[mask] += click * env * 0.4
    # Cheeky pinch chirp at end
    mask = t >= 0.46
    lt = t[mask] - 0.46
    freq = 640 - 320 * (lt / 0.19)
    sig[mask] += np.sin(2 * np.pi * freq * lt) * np.exp(-lt * 14) * 0.5
    save_wav("sfx_crab.wav", sig)


def make_splash():
    # Filtered water splash
    dur = 0.75
    t = np.linspace(0, dur, int(SR * dur), False)
    rng = np.random.default_rng(7)
    noise = rng.normal(0, 1, len(t))
    # Simple moving-average lowpass + resonant plop
    kernel = np.ones(18) / 18.0
    filtered = np.convolve(noise, kernel, mode="same")
    env = np.exp(-t * 5.5) * (1 - np.exp(-t * 80))
    plop = np.sin(2 * np.pi * (240 + 280 * np.exp(-t * 14)) * t) * np.exp(-t * 11) * 0.45
    save_wav("sfx_splash.wav", filtered * env * 0.9 + plop)


def make_lens():
    # Crisp mechanical/optical focus click + gentle bioluminescent shimmer
    dur = 0.28
    t = np.linspace(0, dur, int(SR * dur), False)
    click = np.sin(2 * np.pi * 1200 * t) * np.exp(-t * 85) * 0.4
    shimmer = np.sin(2 * np.pi * (580 + 260 * t / dur) * t) * np.exp(-t * 12) * 0.3
    save_wav("sfx_lens.wav", click + shimmer)


def make_sticker():
    # Crisp paper sticker stamp pop
    dur = 0.24
    t = np.linspace(0, dur, int(SR * dur), False)
    pop = np.sin(2 * np.pi * (320 + 480 * np.exp(-t * 35)) * t) * np.exp(-t * 24) * 0.55
    rustle = np.random.default_rng(11).normal(0, 0.12, len(t)) * np.exp(-t * 30)
    save_wav("sfx_sticker.wav", pop + rustle)


def make_balloon_liftoff():
    # Warm resonant whoosh + celebratory harmonic chord
    dur = 2.2
    t = np.linspace(0, dur, int(SR * dur), False)
    rng = np.random.default_rng(99)
    noise = np.convolve(rng.normal(0, 1, len(t)), np.ones(30) / 30.0, mode="same")
    whoosh_env = np.sin(np.pi * np.clip(t / 1.4, 0, 1)) * np.exp(-t * 0.6)
    chord = (
        np.sin(2 * np.pi * 261.63 * t)
        + 0.8 * np.sin(2 * np.pi * 329.63 * t)
        + 0.7 * np.sin(2 * np.pi * 392.00 * t)
        + 0.6 * np.sin(2 * np.pi * 523.25 * t)
    ) * np.exp(-t * 0.9) * (1 - np.exp(-t * 8)) * 0.16
    save_wav("sfx_balloon.wav", noise * whoosh_env * 0.65 + chord)


if __name__ == "__main__":
    make_chime()
    make_crab()
    make_splash()
    make_lens()
    make_sticker()
    make_balloon_liftoff()
