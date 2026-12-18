"""Checks the HTTP contract of murmura_server.py with fake torch and qwen-tts modules (no model, no GPU).
Run: uv run --no-project --python 3.12 --with fastapi --with httpx --with uvicorn --with soundfile --with numpy \
     python src-tauri/server/test_murmura_server.py"""

import sys
import types
from pathlib import Path

import numpy as np

seeds: list[int] = []
calls: list[tuple] = []

torch = types.ModuleType("torch")
torch.bfloat16 = torch.float32 = object()
torch.manual_seed = seeds.append
torch.cuda = types.SimpleNamespace(is_available=lambda: False, empty_cache=lambda: None)


class FakeModel:
    @classmethod
    def from_pretrained(cls, name, **kw):
        calls.append(("load", name))
        return cls()

    def _out(self, kind, kw):
        calls.append((kind, kw))
        return [np.full(2400, 0.5, dtype=np.float32)], 24000

    def generate_voice_clone(self, **kw):
        return self._out("clone", kw)

    def generate_custom_voice(self, **kw):
        return self._out("custom", kw)

    def generate_voice_design(self, **kw):
        return self._out("design", kw)


sys.modules["torch"] = torch
sys.modules["qwen_tts"] = types.SimpleNamespace(Qwen3TTSModel=FakeModel)
sys.path.insert(0, str(Path(__file__).parent))

from fastapi.testclient import TestClient  # noqa: E402

import murmura_server  # noqa: E402

c = TestClient(murmura_server.app)
speech = "/v1/audio/speech"

# Clone without a transcript: speaker embedding only; only the sampling fields sent reach qwen-tts.
r = c.post(speech, json={"model": "Qwen/A", "input": "hola", "lang_code": "spanish", "ref_audio": "x.wav", "seed": 7, "temperature": 0.7})
assert r.status_code == 200 and r.content[:4] == b"RIFF", r.text
kind, kw = calls[-1]
assert kind == "clone" and kw["x_vector_only_mode"] and kw["temperature"] == 0.7 and "top_p" not in kw, kw
assert seeds == [7]

# Preset voice as int16 PCM (what streaming asks for).
r = c.post(speech, json={"model": "Qwen/A", "input": "hi", "voice": "Ryan", "instruct": "sad", "stream": True, "response_format": "pcm", "max_tokens": 99})
assert r.status_code == 200 and len(r.content) == 4800 and r.content[:2] == (16383).to_bytes(2, "little")
assert calls[-1][0] == "custom" and calls[-1][1]["max_new_tokens"] == 99

# Voice design with another model: the previous one is unloaded.
assert c.post(speech, json={"model": "Qwen/B", "input": "hi", "instruct": "deep voice"}).status_code == 200
assert calls[-1][0] == "design"
assert [x[1] for x in calls if x[0] == "load"] == ["Qwen/A", "Qwen/B"]
assert c.get("/v1/models").json()["data"] == [{"id": "Qwen/B", "object": "model"}]

assert c.post(speech, json={"model": "Qwen/B", "input": "hi"}).status_code == 400
print("murmura_server ok")
