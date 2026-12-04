# First steps

::: info
The interface follows your system language (English or Spanish). You can change it in **Settings → Language**.
:::

## 1. Install the environment

On first launch, go to **Environment** and click **Install**. Murmura installs, inside its data folder and without touching the system Python:

1. [uv](https://docs.astral.sh/uv/) (only if you don't have it already),
2. Python 3.12,
3. `mlx-audio[tts,server]` from PyPI.

When it finishes it starts the mlx-audio server. The dot in the bottom-left corner turns green: **Server running**.

From then on, the app starts the server when it opens and stops it when it quits. To update mlx-audio, go back to **Environment → Update mlx-audio**.

## 2. Generate your first audio

1. Go to **Generate** and pick a mode: [Clone a voice](./clone-voice), [Preset voice](./preset-voices) or [Design a voice](./voice-design).
2. Type the text in the box at the bottom.
3. Click **Generate**.

::: tip The first time is slow
Each model is downloaded the first time you use it (1–4 GB). After that, generation starts right away.
:::

## 3. History

Every generated audio is saved in **History** with its text and all its options (including the seed). From there you can:

- play, download or delete it (also several at once),
- trim it,
- **Restore in Generate**: reload the exact text and options to repeat or tweak it.

## Settings

In **Settings** you choose the interface language and the theme (light, dark or the system one, by default), the model for each mode (0.6B is faster; 1.7B sounds better) and the server URL. The app only manages servers on `localhost`; if you point it elsewhere, you start that server yourself.
