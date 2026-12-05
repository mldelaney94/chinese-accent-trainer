"""Example-word audio for the phoneme page, rendered with macOS `say` and cached as WAV.

Rendered server-side rather than with the browser's speechSynthesis: in Chromium on macOS
that API truncates the zh-CN voices to a ~150 ms click.
"""

from __future__ import annotations

import hashlib
import re
import subprocess
from pathlib import Path

from . import config

HAN_RE = re.compile(r"^[\u3400-\u9fff]{1,8}$")


def render(text: str) -> Path:
    """WAV of `text` (1–8 Han characters) in config.TTS_VOICE. Raises ValueError on bad text."""
    if not HAN_RE.match(text):
        raise ValueError("text must be 1-8 Han characters")
    key = hashlib.sha1(f"{config.TTS_VOICE}\0{text}".encode()).hexdigest()
    wav = config.TTS_DIR / f"{key}.wav"
    if wav.exists():
        return wav
    aiff = wav.with_suffix(".aiff")
    subprocess.run(["say", "-v", config.TTS_VOICE, "-o", str(aiff), text], check=True)
    subprocess.run([
        "ffmpeg", "-y", "-loglevel", "error", "-i", str(aiff),
        "-ac", "1", "-ar", str(config.SAMPLE_RATE), "-c:a", "pcm_s16le", str(wav),
    ], check=True)
    aiff.unlink(missing_ok=True)
    return wav
