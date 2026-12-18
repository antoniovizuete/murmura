"""Murmura's TTS server where MLX isn't available (Windows): the same /v1/audio/speech API as
mlx_audio.server, on top of the official qwen-tts package (PyTorch; CUDA when there's an NVIDIA GPU).
The app writes this file next to its venv and runs it; it is not meant to be edited there."""

import argparse
import io
import threading

import numpy as np
import soundfile as sf
import torch
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
from qwen_tts import Qwen3TTSModel

DEVICE = "cuda:0" if torch.cuda.is_available() else "cpu"
DTYPE = torch.bfloat16 if DEVICE != "cpu" else torch.float32


class SpeechRequest(BaseModel):
    model: str
    input: str
    lang_code: str = "auto"
    voice: str | None = None  # custom_voice speaker
    instruct: str | None = None  # custom_voice style / voice_design description
    ref_audio: str | None = None  # base: path to the reference clip
    ref_text: str | None = None
    temperature: float | None = None
    top_p: float | None = None
    top_k: int | None = None
    repetition_penalty: float | None = None
    max_tokens: int | None = None
    seed: int | None = None
    stream: bool = False  # qwen-tts can't stream: the whole clip is sent at the end
    response_format: str = "wav"
    streaming_interval: float | None = None


app = FastAPI()
lock = threading.Lock()  # one GPU: one model load or generation at a time
loaded: dict[str, Qwen3TTSModel] = {}


def model_for(name: str) -> Qwen3TTSModel:
    if name not in loaded:
        loaded.clear()  # keep a single model in memory; consumer GPUs don't fit two 1.7B ones
        if DEVICE != "cpu":
            torch.cuda.empty_cache()
        print(f"Loading {name} on {DEVICE}…", flush=True)
        loaded[name] = Qwen3TTSModel.from_pretrained(name, device_map=DEVICE, dtype=DTYPE, attn_implementation="sdpa")
    return loaded[name]


def generate(req: SpeechRequest) -> tuple[np.ndarray, int]:
    sampling = {
        "temperature": req.temperature,
        "top_p": req.top_p,
        "top_k": req.top_k,
        "repetition_penalty": req.repetition_penalty,
        "max_new_tokens": req.max_tokens,
    }
    kwargs = {k: v for k, v in sampling.items() if v is not None}
    model = model_for(req.model)
    if req.seed is not None:
        torch.manual_seed(req.seed)  # seeds CUDA too
    if req.ref_audio:
        # Without a transcript, clone from the speaker embedding only (same as mlx-audio).
        wavs, sr = model.generate_voice_clone(
            text=req.input,
            language=req.lang_code,
            ref_audio=req.ref_audio,
            ref_text=req.ref_text,
            x_vector_only_mode=not req.ref_text,
            **kwargs,
        )
    elif req.voice:
        wavs, sr = model.generate_custom_voice(
            text=req.input, speaker=req.voice, language=req.lang_code, instruct=req.instruct, **kwargs
        )
    elif req.instruct:
        wavs, sr = model.generate_voice_design(text=req.input, instruct=req.instruct, language=req.lang_code, **kwargs)
    else:
        raise ValueError("Missing ref_audio, voice or instruct")
    return wavs[0], sr


@app.get("/v1/models")
def models():
    return {"object": "list", "data": [{"id": name, "object": "model"} for name in loaded]}


@app.post("/v1/audio/speech")
def speech(req: SpeechRequest):  # sync: FastAPI runs it in a worker thread
    with lock:
        try:
            wav, sr = generate(req)
        except ValueError as e:
            raise HTTPException(400, str(e)) from e
        except Exception as e:
            raise HTTPException(500, f"{type(e).__name__}: {e}") from e
    if req.response_format == "pcm":
        pcm = (np.clip(wav, -1, 1) * 32767).astype("<i2").tobytes()
        return Response(pcm, media_type="audio/pcm")
    buf = io.BytesIO()
    sf.write(buf, wav, sr, format="WAV", subtype="PCM_16")
    return Response(buf.getvalue(), media_type="audio/wav")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    print(f"Device: {DEVICE}" + (f" ({torch.cuda.get_device_name(0)})" if DEVICE != "cpu" else ""), flush=True)
    uvicorn.run(app, host=args.host, port=args.port)
