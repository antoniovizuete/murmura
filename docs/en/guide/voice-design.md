# Design a voice

Uses the Qwen3-TTS **VoiceDesign** model (1.7B only): describe the voice and it creates it from scratch.

## How to describe it

In **Voice description**, write age, gender, timbre, pace, accent and emotion. For example:

- `A cheerful young female voice with high pitch and energetic tone.`
- `Older man, deep raspy voice, speaks slowly and calmly.`
- `Documentary narrator, warm voice, British accent.`

The more specific, the more predictable.

## Reuse a designed voice

Each generation produces a slightly different voice, even with the same description. To repeat one exactly:

- Set the **Seed** in [Advanced options](./advanced): same seed, same description and same text = same audio.
- Or save a clip of the result as a voice in **Voices** and use it to [clone it](./clone-voice) with other texts.
