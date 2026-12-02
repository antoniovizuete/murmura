# Advanced options

They open in the right-hand panel of **Generate** (**Show advanced options**). Each has a help tooltip (?) in the app. Defaults are the Qwen3-TTS ones.

| Option | Default | What it does |
| --- | --- | --- |
| Temperature | 0.9 | Randomness. Lower: steadier and flatter; higher: more expressive, but may stutter or invent sounds. |
| Top P | 1.0 | Only picks from the tokens that add up to this probability. Lowering it makes the voice more conservative. |
| Top K | 50 | Only picks from the K most likely tokens. Fewer = more predictable. |
| Repetition penalty | 1.05 | Prevents loops and repeats. When cloning with a transcript, the server uses at least 1.5. |
| Max tokens | 8192 | Maximum length: 12 tokens ≈ 1 s, so 8192 ≈ 11 min. If the audio is cut short, raise it. |
| Seed | random | Same seed and options = same audio. Left empty, a random one is used and saved in the history. |

## Streaming

With **Streaming** on, audio starts playing while it is generated. **Interval (s)** sets how often a new chunk arrives.

## Generate with an alternative

In the dropdown next to **Generate**, **Generate with alternative** creates two takes (A and B) with different seeds. Listen to both and choose the one saved to the history.

It takes about twice as long as a normal generation.

## Clear

**Clear** removes the text and the audio, but keeps the voice and the options.
