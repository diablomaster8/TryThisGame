"""
Local Zero-Dependency Original Digital-Pet SFX Synthesizer (30 .wav clips).
Uses Python standard library (wave + struct) + NumPy (bundled with Blender 5.3).
100% original synthesized audio (no external samples or network calls).
"""
import json
import math
import os
import sys
import wave
import numpy as np

SR = 22050
REPO_DIR = sys.argv[1] if len(sys.argv) > 1 else 'C:/Users/Port-o-screen/Projects/TryThisGame'
SFX_DIR = os.path.join(REPO_DIR, 'public', 'audio', 'digi-sfx')
os.makedirs(SFX_DIR, exist_ok=True)


def env(n, attack=0.01, release=0.15):
    t = np.linspace(0, 1, n, endpoint=False)
    a = np.clip(t / max(1e-4, attack), 0.0, 1.0)
    r = np.clip((1.0 - t) / max(1e-4, release), 0.0, 1.0)
    return a * r


def tone(freq_a, freq_b, dur, kind='square', vol=0.35, attack=0.01, release=0.25):
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    freqs = np.linspace(freq_a, freq_b, n)
    phase = 2.0 * math.pi * np.cumsum(freqs) / SR
    if kind == 'square':
        sig = np.sign(np.sin(phase)) * 0.6 + np.sin(phase) * 0.4
    elif kind == 'tri':
        sig = 2.0 * np.abs(2.0 * ((phase / (2 * math.pi)) % 1.0) - 1.0) - 1.0
    elif kind == 'saw':
        sig = 2.0 * ((phase / (2 * math.pi)) % 1.0) - 1.0
    elif kind == 'noise':
        rng = np.random.default_rng(int(freq_a + freq_b * 10))
        raw = rng.uniform(-1.0, 1.0, n)
        # Simple low-pass smoothing scaled by freq_a
        k = max(1, min(20, int(SR / max(300, freq_a * 4))))
        sig = np.convolve(raw, np.ones(k) / k, mode='same')
    else:
        sig = np.sin(phase)
    return sig * env(n, attack, release) * vol


def seq(notes, kind='square', vol=0.32):
    return np.concatenate([tone(f1, f2, d, kind, vol) for (f1, f2, d) in notes])


def save_wav(name, samples):
    clipped = np.clip(samples, -0.95, 0.95)
    pcm = (clipped * 32767.0).astype('<i2')
    out_path = os.path.join(SFX_DIR, f'{name}.wav')
    with wave.open(out_path, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    return {'id': name, 'file': f'{name}.wav', 'duration_s': round(len(pcm) / SR, 3)}


CLIPS = [
    # Care & Lifecycle (10)
    ('egg_wobble',   lambda: seq([(260, 320, 0.08), (320, 240, 0.08), (280, 350, 0.09)], 'tri', 0.35)),
    ('egg_hatch',    lambda: np.concatenate([tone(900, 300, 0.08, 'noise', 0.4), seq([(523, 523, 0.09), (659, 659, 0.09), (784, 784, 0.10), (1046, 1080, 0.28)], 'square', 0.30)])),
    ('care_call',    lambda: seq([(1320, 1320, 0.08), (0, 0, 0.05), (1320, 1320, 0.08), (0, 0, 0.05), (1760, 1760, 0.14)], 'square', 0.28)),
    ('feed_crunch',  lambda: np.concatenate([tone(1400, 600, 0.06, 'noise', 0.35), tone(320, 480, 0.06, 'tri', 0.3), tone(1200, 500, 0.07, 'noise', 0.35)])),
    ('feed_full',    lambda: seq([(440, 440, 0.07), (554, 554, 0.07), (659, 659, 0.14)], 'tri', 0.35)),
    ('sleep_chime',  lambda: seq([(659, 659, 0.14), (523, 523, 0.16), (392, 370, 0.28)], 'sine', 0.35)),
    ('wake_chirp',   lambda: seq([(523, 659, 0.08), (659, 880, 0.10), (880, 1046, 0.14)], 'tri', 0.35)),
    ('clean_sparkle',lambda: seq([(880, 1174, 0.07), (1174, 1568, 0.08), (1568, 2093, 0.16)], 'sine', 0.30)),
    ('heal_chime',   lambda: seq([(523, 523, 0.10), (659, 659, 0.10), (784, 784, 0.12), (1046, 1046, 0.22)], 'sine', 0.34)),
    ('happy_trill',  lambda: seq([(659, 784, 0.06), (784, 988, 0.06), (880, 1174, 0.08), (1046, 1318, 0.16)], 'square', 0.28)),
    # Training & Evolution (8)
    ('train_swing',  lambda: tone(720, 190, 0.16, 'noise', 0.38) + tone(480, 180, 0.16, 'tri', 0.25)),
    ('train_hit',    lambda: tone(220, 65, 0.14, 'saw', 0.42) + tone(1100, 300, 0.14, 'noise', 0.30)),
    ('train_perfect',lambda: seq([(587, 587, 0.07), (740, 740, 0.07), (880, 880, 0.08), (1174, 1190, 0.24)], 'square', 0.32)),
    ('digivolve_charge',   lambda: tone(180, 980, 0.65, 'saw', 0.26) + tone(360, 1480, 0.65, 'tri', 0.24)),
    ('digivolve_rookie',   lambda: seq([(392, 392, 0.09), (523, 523, 0.09), (659, 659, 0.11), (784, 790, 0.30)], 'square', 0.32)),
    ('digivolve_champion', lambda: seq([(392, 392, 0.08), (494, 494, 0.08), (587, 587, 0.09), (784, 784, 0.11), (988, 1010, 0.36)], 'square', 0.34)),
    ('digivolve_ultimate', lambda: seq([(262, 262, 0.08), (330, 330, 0.08), (392, 392, 0.08), (523, 523, 0.10), (659, 659, 0.10), (784, 784, 0.12), (1046, 1080, 0.44)], 'saw', 0.30)),
    ('level_up',     lambda: seq([(440, 440, 0.07), (554, 554, 0.07), (659, 659, 0.08), (880, 890, 0.22)], 'tri', 0.36)),
    # Battle & Elemental Skills (12)
    ('atk_claw',     lambda: tone(1600, 420, 0.15, 'noise', 0.42) + tone(540, 180, 0.15, 'saw', 0.26)),
    ('atk_fire',     lambda: tone(420, 95, 0.36, 'noise', 0.45) + tone(260, 110, 0.36, 'saw', 0.24)),
    ('atk_ice',      lambda: seq([(1760, 1320, 0.07), (2093, 1568, 0.09), (2637, 1975, 0.16)], 'sine', 0.32)),
    ('atk_thunder',  lambda: tone(1900, 180, 0.28, 'saw', 0.34) + tone(2200, 600, 0.28, 'noise', 0.32)),
    ('atk_water',    lambda: np.concatenate([tone(320, 880, 0.14, 'sine', 0.30), tone(880, 260, 0.18, 'noise', 0.28)])),
    ('atk_wind',     lambda: np.concatenate([tone(520, 1380, 0.20, 'noise', 0.34), tone(1380, 420, 0.20, 'noise', 0.30)])),
    ('atk_dark',     lambda: tone(170, 58, 0.36, 'saw', 0.36) + tone(120, 48, 0.36, 'square', 0.22)),
    ('atk_holy',     lambda: seq([(659, 659, 0.09), (988, 988, 0.10), (1318, 1318, 0.14), (1976, 1990, 0.26)], 'sine', 0.32)),
    ('atk_metal',    lambda: tone(1240, 1180, 0.22, 'square', 0.26) + tone(1860, 1790, 0.22, 'tri', 0.28)),
    ('atk_poison',   lambda: seq([(260, 380, 0.08), (220, 340, 0.08), (190, 310, 0.12)], 'sine', 0.35)),
    ('battle_victory', lambda: seq([(523, 523, 0.09), (659, 659, 0.09), (784, 784, 0.09), (659, 659, 0.07), (784, 784, 0.10), (1046, 1060, 0.34)], 'square', 0.32)),
    ('portal_warp',  lambda: tone(240, 1440, 0.42, 'sine', 0.30) + tone(480, 720, 0.42, 'tri', 0.22)),
]

manifest = []
for name, fn in CLIPS:
    manifest.append(save_wav(name, fn()))

with open(os.path.join(SFX_DIR, 'manifest.json'), 'w', encoding='utf-8') as f:
    json.dump({'sfx': manifest}, f, indent=2)
    f.write('\n')
print(f"Synthesized {len(manifest)} original Digimon SFX WAVs -> {SFX_DIR}")
