"""Original 120 BPM stereo cue. All voices generated from oscillators and noise."""

import numpy as np
import wave


def soundtrack(path):
    rate = 48000
    rng = np.random.default_rng(92)
    audio = np.zeros((24 * rate, 2))

    def clock(duration):
        return np.arange(round(rate * duration)) / rate

    def add(start, voice, pan=0):
        i = round(start * rate)
        dest = audio[i : i + len(voice)]
        dest += voice[: len(dest), None] * np.sqrt([1 - pan, 1 + pan])

    def note(start, key, level, duration, pan, kind):
        t = clock(duration)
        angle = 2 * np.pi * 440 * 2 ** ((key - 69) / 12) * t
        env = np.minimum(1, (duration - t) / 0.047)
        if kind == "bell":
            y = np.sin(
                angle + 0.9 * np.exp(-t * 14) * np.sin(angle * 2.005)
            ) + 0.2 * np.sin(2.002 * angle)
            y *= np.exp(-4.3 * t) * np.minimum(1, t / 0.004)
            add(start + 0.375, y * env * level * 0.21, -pan)
            add(start + 0.75, y * env * level * 0.1, pan)
        elif kind == "bass":
            y = (
                np.tanh(
                    1.45 * np.sin(angle)
                    + 0.38 * np.sin(2 * angle)
                    + 0.13 * np.sin(3 * angle)
                )
                * np.minimum(1, t / 0.012)
                * np.exp(-1.7 * t)
            )
        else:
            y = (
                (
                    np.sin(angle)
                    + 0.48 * np.sin(1.005 * angle)
                    + 0.25 * np.sin(angle * 2)
                )
                * np.minimum(1, t / 0.105)
                * np.exp(-1.38 * t)
            )
        add(start, y * env * level, pan)

    chords = [
        (38, [54, 57, 61, 64]),
        (33, [52, 56, 59, 61]),
        (35, [54, 57, 61, 62]),
        (31, [50, 54, 57, 59]),
        (33, [52, 56, 59, 61]),
    ]
    for bar in range(11):
        base = 2 * bar
        root, keys = chords[bar % 5]
        for n, k in enumerate(keys):
            note(base + 0.022 * n, k, 0.061, 1.95, (n - 1.5) * 0.45, "pad")
        for n, off in enumerate([0, 0.75, 1.25, 1.75]):
            if bar == 0 and n > 0 or base + off >= 20.55:
                continue
            note(
                base + off + 0.035,
                root + (12 if n == 3 else 0),
                0.26,
                [0.62, 0.41, 0.32, 0.18][n],
                0,
                "bass",
            )
        for n, off in enumerate([0, 0.375, 0.75, 1.25, 1.5, 1.75]):
            if bar in (0, 3, 4, 7, 8) and n in (3, 5):
                continue
            if base + off >= 20.45:
                continue
            note(
                base + off,
                keys[[1, 2, 3, 2, 0, 1][n]] + 12,
                0.142 if n < 3 else 0.097,
                1.25,
                0.39 * (-1) ** n,
                "bell",
            )
    for beat in range(41):
        pos = beat / 2
        if beat in [1, 2, 3, 9, 22, 23, 31]:
            continue
        t = clock(0.38)
        add(
            pos,
            0.49
            * np.sin(2 * np.pi * (50 * t + 2.6 * (1 - np.exp(-42 * t))))
            * np.exp(-11 * t)
            * np.minimum(1, t / 0.002),
        )
        if beat % 2:
            t = clock(0.22)
            noise = rng.normal(size=len(t))
            add(
                pos,
                0.105
                * (noise - np.roll(noise, 1))
                * (np.exp(-26 * t) + 0.6 * np.exp(-60 * abs(t - 0.019)))
                + 0.1 * np.sin(1160 * t) * np.exp(-30 * t),
            )
        t = clock(0.115)
        add(
            pos + 0.25,
            0.034 * np.diff(rng.normal(size=len(t) + 1)) * np.exp(-36 * t),
            0.43 * (-1) ** beat,
        )
    for end in [2, 4.75, 6.42, 8.9, 12, 15.94, 18.8, 21]:
        t = clock(0.79)
        noise = np.convolve(rng.normal(size=len(t)), np.ones(16) / 4, mode="same")
        add(end - 0.53, 0.088 * noise * np.exp(-(((t - 0.51) / 0.145) ** 2)), -0.32)
    for i, k in enumerate([38, 57, 61, 66, 76]):
        note(21.17 + 0.09 * i, k, 0.19, 2.25, 0.17 * (i - 2), "bell" if i else "bass")
        note(21.26 + 0.09 * i, k, 0.08, 2.25, 0.14 * (2 - i), "pad")
    for lag, amp in [(0.059, 0.086), (0.093, 0.073), (0.172, 0.064), (0.25, 0.052)]:
        n = round(lag * rate)
        audio[n:] += amp * audio[:-n, ::-1]
    audio = np.tanh(audio * 1.36) * 0.73
    audio[-rate:] *= np.linspace(1, 0, rate)[:, None]
    with wave.open(str(path), "wb") as wav:
        wav.setparams((2, 2, rate, 0, "NONE", "NONE"))
        wav.writeframes((audio * 32767).astype("<i2").tobytes())
