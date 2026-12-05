"""Corpus lookup for the phoneme page: anchor-read words containing a syllable whose toneless
pinyin matches a pattern, with the word's time span in the segment audio."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from . import config

_MARKS = {"a": "āáǎà", "e": "ēéěè", "i": "īíǐì", "o": "ōóǒò", "u": "ūúǔù", "ü": "ǖǘǚǜ"}
_TONED = {m: (base, t) for base, marks in _MARKS.items() for t, m in enumerate(marks, 1)}


def split_tone(py: str) -> tuple[str, int]:
    """'xué' -> ('xüe', 2). ü is spelled out after j/q/x/y so one pattern catches every ü."""
    tone, out = 5, []
    for ch in py.lower():
        base, t = _TONED.get(ch, (ch, None))
        out.append(base)
        if t:
            tone = t
    s = "".join(out).replace("v", "ü")
    if s[:1] in ("j", "q", "x", "y") and s[1:2] == "u":
        s = s[0] + "ü" + s[2:]
    return s, tone


# guid -> (mtime, word occurrences); segment JSONs are rewritten in place by edits and ingest
_cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}


def _words(path: Path) -> list[dict[str, Any]]:
    mtime = path.stat().st_mtime
    hit = _cache.get(path.stem)
    if hit and hit[0] == mtime:
        return hit[1]
    doc = json.loads(path.read_text(encoding="utf-8"))
    chars = doc["chars"]
    out = []
    for w in doc["words"]:
        cs = chars[w["s"]:w["e"]]
        if not 1 <= len(cs) <= 4:
            continue
        # every syllable needs pinyin and a plausible aligned duration, or the clip is unreliable
        if not all(c.get("py") and c.get("start") is not None and c.get("end") is not None
                   and config.SYLLABLE_MIN_S <= c["end"] - c["start"] <= config.SYLLABLE_MAX_S
                   for c in cs):
            continue
        out.append({
            "guid": doc["guid"], "headline": doc.get("headline", ""), "word": w["w"],
            "chars": [{"ch": c["ch"], "py": c["py"], "syl": split_tone(c["py"])[0]} for c in cs],
            "start": cs[0]["start"], "end": cs[-1]["end"],
        })
    _cache[path.stem] = (mtime, out)
    return out


def find(pattern: str, limit: int = 12) -> list[dict[str, Any]]:
    """Distinct words, most frequent first; each keeps its newest occurrence. Raises re.error."""
    rx = re.compile(pattern)
    found: dict[str, dict[str, Any]] = {}
    paths = sorted(config.SEGMENT_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
    for path in paths:
        for w in _words(path):
            hits = [bool(rx.search(c["syl"])) for c in w["chars"]]
            if not any(hits):
                continue
            if w["word"] in found:
                found[w["word"]]["count"] += 1
                continue
            found[w["word"]] = {
                **w, "count": 1,
                "chars": [{"ch": c["ch"], "py": c["py"], "hit": h} for c, h in zip(w["chars"], hits)],
            }
    return sorted(found.values(), key=lambda w: -w["count"])[:limit]
