"""Local web app: FastAPI serving the segment API, audio, and the static UI."""

from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path
from typing import Optional

from fastapi import Body, FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import config, db, examples, pipeline, tts

APP_DIR = Path(__file__).resolve().parent.parent.parent / "app"

app = FastAPI(title="chinese-accent-trainer")
db.init_db()
config.ensure_dirs()


@app.middleware("http")
async def no_cache(request, call_next):
    # segments are re-processed in place; the browser must never serve a stale copy
    resp = await call_next(request)
    if request.url.path.startswith("/api/") and not request.url.path.endswith("/audio"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


@app.get("/api/segments")
def api_segments(date_from: Optional[str] = None, date_to: Optional[str] = None):
    segs = db.list_segments(
        date.fromisoformat(date_from) if date_from else None,
        date.fromisoformat(date_to) if date_to else None,
    )
    return [
        {
            "guid": s.guid, "date": s.broadcast_date, "headline": s.headline,
            "duration_s": s.duration_s, "status": s.status, "tags": s.cctv_tags,
            "qc_flags": json.loads(s.qc_flags) if s.qc_flags else [],
            "error": s.error,
        }
        for s in segs
    ]


@app.get("/api/segments/{guid}")
def api_segment(guid: str):
    doc = pipeline.load_segment_json(guid)
    if doc is None:
        raise HTTPException(404, "segment not processed")
    return doc


@app.put("/api/segments/{guid}/chars/{i}/pinyin")
def api_set_pinyin(guid: str, i: int, py: Optional[str] = Body(None, embed=True)):
    """Hand-correct one character's pinyin. py=null reverts to the automatic reading."""
    try:
        return pipeline.set_pinyin(guid, i, py)
    except FileNotFoundError:
        raise HTTPException(404, "segment not processed")
    except IndexError:
        raise HTTPException(404, "no such character")
    except ValueError as e:
        raise HTTPException(422, str(e))


@app.get("/api/examples")
def api_examples(q: str, limit: int = 12):
    """Corpus words with a syllable whose toneless pinyin (ü spelled ü) matches regex q."""
    if len(q) > 80:
        raise HTTPException(422, "pattern too long")
    try:
        return examples.find(q, max(1, min(limit, 50)))
    except re.error as e:
        raise HTTPException(422, f"bad pattern: {e}")


@app.get("/api/tts")
def api_tts(text: str):
    """The example word spoken by the macOS voice (cached WAV)."""
    try:
        return FileResponse(tts.render(text), media_type="audio/wav")
    except ValueError as e:
        raise HTTPException(422, str(e))


@app.get("/api/segments/{guid}/audio")
def api_audio(guid: str):
    wav = config.AUDIO_DIR / f"{guid}.wav"
    if not wav.exists():
        raise HTTPException(404, "no audio")
    return FileResponse(wav, media_type="audio/wav")


app.mount("/", StaticFiles(directory=APP_DIR, html=True), name="app")
