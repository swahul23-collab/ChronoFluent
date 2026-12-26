"""
Ultra-light local voice service for Chrono-Fluent (8 GB RAM, CPU-only).
Provides:
  - GET  /health   : service status
  - POST /stt      : 16 kHz WAV -> transcript via Faster-Whisper (int8)
  - POST /tts      : JSON {text, voice, speed} -> 24 kHz mono PCM16 WAV via Kokoro-82M ONNX
  - POST /tts-pcm  : JSON {text, voice, speed} -> raw 24 kHz mono PCM16 bytes (for live WebSocket)

Environment variables:
  WHISPER_MODEL   default: "base" (use "tiny" if RAM is tight, "small" if you have 16 GB+)
  WHISPER_THREADS default: "2"
  KOKORO_MODEL    default: "models/kokoro-v1.0.onnx"
  KOKORO_VOICES   default: "models/voices-v1.0.bin"
"""

import io
import os
import tempfile
import threading
from typing import Optional

import numpy as np
import soundfile as sf
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel

app = FastAPI(title="Chrono-Fluent Local Voice")

WHISPER_MODEL = os.getenv("WHISPER_MODEL", "base")
WHISPER_THREADS = int(os.getenv("WHISPER_THREADS", "2"))
KOKORO_MODEL = os.getenv("KOKORO_MODEL", "models/kokoro-v1.0.onnx")
KOKORO_VOICES = os.getenv("KOKORO_VOICES", "models/voices-v1.0.bin")

_stt_model = None
_stt_lock = threading.Lock()
_tts_model = None
_tts_lock = threading.Lock()

# Map Chrono-Fluent partner/Gemini voice names -> Kokoro voice IDs
# Kokoro ships natural American/British voices; swap to Indic-Parler-TTS if you later add a GPU.
VOICE_MAP = {
    "puck": "am_adam",       # Rahul
    "aoede": "af_heart",     # Ananya
    "kore": "af_bella",      # Maya
    "charon": "bm_george",   # Oliver (British)
    "zephyr": "af_sarah",
}


class TtsRequest(BaseModel):
    text: str
    voice: Optional[str] = "af_heart"
    speed: Optional[float] = 1.0
    lang: Optional[str] = "en-us"


def get_stt():
    global _stt_model
    if _stt_model is None:
        with _stt_lock:
            if _stt_model is None:
                from faster_whisper import WhisperModel
                _stt_model = WhisperModel(
                    WHISPER_MODEL,
                    device="cpu",
                    compute_type="int8",
                    cpu_threads=WHISPER_THREADS,
                )
    return _stt_model


def get_tts():
    global _tts_model
    if _tts_model is None:
        with _tts_lock:
            if _tts_model is None:
                if not os.path.exists(KOKORO_MODEL) or not os.path.exists(KOKORO_VOICES):
                    raise FileNotFoundError(
                        f"Kokoro model files not found ({KOKORO_MODEL}, {KOKORO_VOICES}). "
                        "See self-host/README.md for the 2 download commands."
                    )
                from kokoro_onnx import Kokoro
                _tts_model = Kokoro(KOKORO_MODEL, KOKORO_VOICES)
    return _tts_model


def resolve_voice(voice: Optional[str], lang: Optional[str]) -> tuple[str, str]:
    key = (voice or "").strip().lower()
    mapped = VOICE_MAP.get(key, key if "_" in key else "af_heart")
    kokoro_lang = "en-gb" if (lang and "gb" in lang.lower()) or mapped.startswith("b") else "en-us"
    return mapped, kokoro_lang


def synthesize_audio(req: TtsRequest) -> tuple[np.ndarray, int]:
    text = (req.text or "").strip()[:360]
    if not text:
        raise HTTPException(status_code=400, detail="Empty text")
    voice_id, kokoro_lang = resolve_voice(req.voice, req.lang)
    speed = max(0.7, min(1.25, float(req.speed or 1.0)))

    try:
        tts = get_tts()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    with _tts_lock:
        samples, sample_rate = tts.create(text, voice=voice_id, speed=speed, lang=kokoro_lang)

    # Ensure 24 kHz mono float32 -> int16 PCM
    arr = np.asarray(samples, dtype=np.float32)
    if arr.ndim > 1:
        arr = arr.mean(axis=1)
    pcm16 = np.clip(arr * 32767.0, -32768, 32767).astype(np.int16)
    return pcm16, int(sample_rate)


@app.get("/health")
def health():
    return {
        "ok": True,
        "whisperModel": WHISPER_MODEL,
        "ttsFilesPresent": os.path.exists(KOKORO_MODEL) and os.path.exists(KOKORO_VOICES),
    }


@app.post("/stt")
async def stt(file: UploadFile = File(...)):
    raw = await file.read()
    if len(raw) < 200:
        return {"text": ""}

    suffix = ".wav"
    if file.filename and "." in file.filename:
        suffix = "." + file.filename.rsplit(".", 1)[1].lower()[:8]

    with tempfile.NamedTemporaryFile(suffix=suffix, delete=True) as tmp:
        tmp.write(raw)
        tmp.flush()
        model = get_stt()
        with _stt_lock:
            segments, _ = model.transcribe(
                tmp.name,
                language="en",
                beam_size=1,
                vad_filter=True,
            )
            text = " ".join(seg.text.strip() for seg in segments).strip()

    return {"text": text}


@app.post("/tts")
def tts_wav(req: TtsRequest):
    pcm16, sr = synthesize_audio(req)
    buf = io.BytesIO()
    sf.write(buf, pcm16, sr, format="WAV", subtype="PCM_16")
    return Response(content=buf.getvalue(), media_type="audio/wav")


@app.post("/tts-pcm")
def tts_pcm(req: TtsRequest):
    pcm16, sr = synthesize_audio(req)
    return Response(
        content=pcm16.tobytes(),
        media_type="application/octet-stream",
        headers={"X-Sample-Rate": str(sr)},
    )
