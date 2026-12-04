# Advanced options

The **Advanced options** button in the **Voice** card (in Generate and in Projects) opens them in a side panel. Each has a help tooltip (?) in the app. Defaults are the Qwen3-TTS ones.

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

## Favourite seeds

With the same voice, each seed gives a different intonation. When you like one, press **★** next to the result (or in the **History**), give it a name ("warm", "narration"…) and save it as a favourite of the voice.

- In **Voice**, next to the voice, **Favourite seed** starts on **Random** (a new seed each time) and lists the voice's favourites by name, with a search box: pick one to use its seed. Switching to a voice with a default favourite selects it.
- Under **Seed**, the favourites of the selected voice show as buttons: press one to use it.
- In **Voices**, the yellow **★** next to a voice opens a side panel with its favourite seeds (preset voices with favourites are listed below the library). There you can listen to the sample each one was saved with, rename it, delete it, or mark it with ★ as the **default**: it fills the seed whenever you pick that voice, in Generate and in Projects.

Deleting from the **History** an audio whose seed is a favourite asks first, and also removes the favourite.

Favourites work with cloned and preset voices. A seed doesn't carry a style from one text to another: with a different text it usually keeps a similar character, but not always.

## Clear

**Clear** removes the text and the audio, but keeps the voice and the options.
