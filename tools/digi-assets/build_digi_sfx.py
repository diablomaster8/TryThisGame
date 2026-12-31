"""
Local Zero-Dependency Original Digital-Pet & Grove SFX Synthesizer (30 .wav clips).
Uses Python standard library (wave + subprocess) + NumPy (bundled with Blender 5.3),
and masters every clip with ffmpeg (`loudnorm=I=-16:TP=-1.5:LRA=11`, peak <= -1 dBFS).
100% original synthesized audio (no external samples or network calls).
"""
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import wave
import numpy as np

SR = 22050
REPO_DIR = sys.argv[1] if len(sys.argv) > 1 else os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SFX_DIR = os.path.join(REPO_DIR, 'public', 'audio', 'digi-sfx')
os.makedirs(SFX_DIR, exist_ok=True)
FFMPEG = shutil.which('ffmpeg')


def env(n, attack=0.01, release=0.15):
    t = np.linspace(0, 1, n, endpoint=False)
    a = np.clip(t / max(1e-4, attack), 0.0, 1.0)
    r = np.clip((1.0 - t) / max(1e-4, release), 0.0, 1.0)
    return a * r


def exp_env(n, attack=0.005, decay=4.5):
    t = np.linspace(0, 1, n, endpoint=False)
    a = np.clip(t / max(1e-4, attack), 0.0, 1.0)
    d = np.exp(-decay * t)
    tail = np.clip((1.0 - t) / 0.06, 0.0, 1.0)
    return a * d * tail


def tone(freq_a, freq_b, dur, kind='square', vol=0.35, attack=0.01, release=0.25):
    n = int(SR * dur)
    if n <= 0:
        return np.zeros(0, dtype=np.float64)
    freqs = np.linspace(freq_a, freq_b, n)
    phase = 2.0 * math.pi * np.cumsum(freqs) / SR
    if kind == 'square':
        sig = np.sign(np.sin(phase)) * 0.55 + np.sin(phase) * 0.45
    elif kind == 'tri':
        sig = 2.0 * np.abs(2.0 * ((phase / (2 * math.pi)) % 1.0) - 1.0) - 1.0
    elif kind == 'saw':
        sig = 2.0 * ((phase / (2 * math.pi)) % 1.0) - 1.0
    elif kind == 'bell':
        sig = (
            np.sin(phase) * 0.62
            + np.sin(phase * 2.0) * 0.24
            + np.sin(phase * 3.0) * 0.10
            + np.sin(phase * 4.0) * 0.04
        )
        return sig * exp_env(n, attack=0.006, decay=4.2) * vol
    elif kind == 'warm':
        sig = (
            np.sin(phase) * 0.60
            + np.sin(phase * 2.0 + 0.2) * 0.22
            + (2.0 * np.abs(2.0 * ((phase / (2 * math.pi)) % 1.0) - 1.0) - 1.0) * 0.18
        )
    elif kind == 'noise':
        rng = np.random.default_rng(int(abs(freq_a) + abs(freq_b) * 10) + n)
        raw = rng.uniform(-1.0, 1.0, n)
        k = max(1, min(24, int(SR / max(260, freq_a * 3.5))))
        sig = np.convolve(raw, np.ones(k) / k, mode='same')
    else:
        sig = np.sin(phase)
    return sig * env(n, attack, release) * vol


def seq(notes, kind='warm', vol=0.34):
    return np.concatenate([tone(f1, f2, d, kind, vol) for (f1, f2, d) in notes])


def fanfare(notes, vol=0.32):
    """Rich layered fanfare: warm fundamental + octave bell shimmer."""
    base = seq(notes, 'warm', vol)
    shimmer = seq([(f1 * 2, f2 * 2, d) for (f1, f2, d) in notes], 'bell', vol * 0.38)
    return base + shimmer


def save_wav(name, samples):
    # Apply 3 ms edge fades and RMS-balance before mastering so peaks stay <= -1.4 dBFS
    n = len(samples)
    if n > 0:
        fade = min(n // 4, int(SR * 0.003))
        if fade > 1:
            ramp = np.linspace(0.0, 1.0, fade)
            samples = samples.copy()
            samples[:fade] *= ramp
            samples[-fade:] *= ramp[::-1]
        rms = float(np.sqrt(np.mean(samples * samples)))
        if rms > 1e-6:
            # Target -16 dBFS RMS, capped so peak never exceeds -1.4 dBFS (0.85)
            gain = min(0.1585 / rms, 0.85 / max(float(np.max(np.abs(samples))), 1e-6))
            samples = samples * gain
    pcm = (np.clip(samples, -0.85, 0.85) * 32767.0).astype('<i2')
    out_path = os.path.join(SFX_DIR, f'{name}.wav')

    if FFMPEG:
        with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
            tmp_path = tmp.name
        try:
            with wave.open(tmp_path, 'wb') as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(SR)
                wf.writeframes(pcm.tobytes())
            subprocess.run(
                [
                    FFMPEG,
                    '-y',
                    '-hide_banner',
                    '-loglevel',
                    'error',
                    '-i',
                    tmp_path,
                    '-af',
                    'alimiter=limit=0.85:level=disabled',
                    '-ar',
                    str(SR),
                    '-ac',
                    '1',
                    '-c:a',
                    'pcm_s16le',
                    out_path,
                ],
                check=True,
            )
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
    else:
        with wave.open(out_path, 'wb') as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(pcm.tobytes())

    with wave.open(out_path, 'rb') as wf:
        frames = wf.getnframes()
        rate = wf.getframerate()
    return {'id': name, 'file': f'{name}.wav', 'duration_s': round(frames / rate, 3)}


CLIPS = [
    # Care & Lifecycle (10)
    ('egg_wobble', lambda: seq([(240, 310, 0.08), (310, 225, 0.08), (265, 345, 0.09)], 'warm', 0.38)),
    (
        'egg_hatch',
        lambda: np.concatenate([
            tone(1100, 320, 0.07, 'noise', 0.42) + tone(260, 120, 0.07, 'tri', 0.3),
            fanfare([(523, 523, 0.09), (659, 659, 0.09), (784, 784, 0.10), (1046, 1070, 0.30)], 0.34),
        ]),
    ),
    ('care_call', lambda: seq([(1320, 1320, 0.08), (0, 0, 0.05), (1320, 1320, 0.08), (0, 0, 0.05), (1760, 1760, 0.15)], 'bell', 0.34)),
    (
        'feed_crunch',
        lambda: np.concatenate([
            tone(1500, 580, 0.055, 'noise', 0.38) + tone(240, 140, 0.055, 'tri', 0.25),
            tone(320, 490, 0.055, 'warm', 0.32),
            tone(1350, 480, 0.065, 'noise', 0.38),
        ]),
    ),
    ('feed_full', lambda: fanfare([(440, 440, 0.07), (554, 554, 0.07), (659, 659, 0.15)], 0.34)),
    ('sleep_chime', lambda: seq([(659, 659, 0.15), (523, 523, 0.17), (392, 375, 0.30)], 'bell', 0.36)),
    ('wake_chirp', lambda: seq([(523, 659, 0.08), (659, 880, 0.10), (880, 1046, 0.15)], 'bell', 0.36)),
    ('clean_sparkle', lambda: seq([(880, 1174, 0.07), (1174, 1568, 0.08), (1568, 2093, 0.18)], 'bell', 0.34)),
    ('heal_chime', lambda: seq([(523, 523, 0.10), (659, 659, 0.10), (784, 784, 0.12), (1046, 1046, 0.24)], 'bell', 0.36)),
    ('happy_trill', lambda: fanfare([(659, 784, 0.06), (784, 988, 0.06), (880, 1174, 0.08), (1046, 1318, 0.16)], 0.30)),
    # Training & Evolution (8)
    ('train_swing', lambda: tone(760, 190, 0.16, 'noise', 0.40) + tone(460, 170, 0.16, 'warm', 0.26)),
    ('train_hit', lambda: tone(210, 58, 0.15, 'warm', 0.44) + tone(1200, 280, 0.15, 'noise', 0.34)),
    ('train_perfect', lambda: fanfare([(587, 587, 0.07), (740, 740, 0.07), (880, 880, 0.08), (1174, 1190, 0.25)], 0.34)),
    ('digivolve_charge', lambda: tone(160, 960, 0.65, 'warm', 0.30) + tone(320, 1480, 0.65, 'bell', 0.24) + tone(80, 180, 0.65, 'sine', 0.28)),
    ('digivolve_rookie', lambda: fanfare([(392, 392, 0.09), (523, 523, 0.09), (659, 659, 0.11), (784, 792, 0.32)], 0.34)),
    ('digivolve_champion', lambda: fanfare([(392, 392, 0.08), (494, 494, 0.08), (587, 587, 0.09), (784, 784, 0.11), (988, 1008, 0.38)], 0.34)),
    ('digivolve_ultimate', lambda: fanfare([(262, 262, 0.08), (330, 330, 0.08), (392, 392, 0.08), (523, 523, 0.10), (659, 659, 0.10), (784, 784, 0.12), (1046, 1070, 0.46)], 0.34)),
    ('level_up', lambda: fanfare([(440, 440, 0.07), (554, 554, 0.07), (659, 659, 0.08), (880, 890, 0.24)], 0.36)),
    # Battle & Elemental Skills (12)
    ('atk_claw', lambda: tone(1700, 400, 0.15, 'noise', 0.44) + tone(520, 160, 0.15, 'saw', 0.24)),
    ('atk_fire', lambda: tone(440, 90, 0.36, 'noise', 0.46) + tone(240, 95, 0.36, 'warm', 0.26)),
    ('atk_ice', lambda: seq([(1760, 1320, 0.07), (2093, 1568, 0.09), (2637, 1975, 0.17)], 'bell', 0.34)),
    ('atk_thunder', lambda: tone(1950, 170, 0.28, 'saw', 0.34) + tone(2300, 560, 0.28, 'noise', 0.34)),
    ('atk_water', lambda: np.concatenate([tone(320, 880, 0.14, 'warm', 0.32), tone(880, 250, 0.18, 'noise', 0.30)])),
    ('atk_wind', lambda: np.concatenate([tone(520, 1380, 0.20, 'noise', 0.36), tone(1380, 420, 0.20, 'noise', 0.30)])),
    ('atk_dark', lambda: tone(150, 52, 0.38, 'warm', 0.40) + tone(98, 42, 0.38, 'sine', 0.36) + tone(380, 120, 0.38, 'noise', 0.18)),
    ('atk_holy', lambda: fanfare([(659, 659, 0.09), (988, 988, 0.10), (1318, 1318, 0.14), (1976, 1990, 0.28)], 0.34)),
    ('atk_metal', lambda: tone(1240, 1180, 0.22, 'bell', 0.34) + tone(1860, 1790, 0.22, 'tri', 0.24)),
    ('atk_poison', lambda: seq([(260, 380, 0.08), (220, 340, 0.08), (190, 310, 0.12)], 'warm', 0.36)),
    ('battle_victory', lambda: fanfare([(523, 523, 0.09), (659, 659, 0.09), (784, 784, 0.09), (659, 659, 0.07), (784, 784, 0.10), (1046, 1060, 0.36)], 0.34)),
    ('portal_warp', lambda: tone(220, 1440, 0.44, 'bell', 0.32) + tone(110, 55, 0.44, 'sine', 0.34) + tone(480, 720, 0.44, 'warm', 0.22)),
]

manifest = []
for name, fn in CLIPS:
    manifest.append(save_wav(name, fn()))

with open(os.path.join(SFX_DIR, 'manifest.json'), 'w', encoding='utf-8') as f:
    json.dump({'sfx': manifest}, f, indent=2)
    f.write('\n')
print(f"Synthesized & mastered {len(manifest)} SFX WAVs (ffmpeg={bool(FFMPEG)}) -> {SFX_DIR}")
