# Install

## Requirements

- A Mac with **Apple Silicon** (M1 or later). MLX does not run on Intel.
- macOS 13 or later.
- About 10 GB free: the Python environment takes ~1 GB and each model 1–4 GB.

## Download

1. Download the `.dmg` from the [latest release](https://github.com/antoniovizuete/murmura/releases/latest).
2. Open it and drag **Murmura** into **Applications**.

## First launch: macOS warning

If the release is not signed with an Apple certificate, macOS blocks it the first time ("cannot be opened because Apple cannot check it…"). To open it:

- **System Settings → Privacy & Security →** "Open Anyway", or
- in Terminal:

```bash
xattr -dr com.apple.quarantine /Applications/Murmura.app
```

You only need to do this once.

## Updates

Since version 0.6, Murmura looks for new versions at launch. If there is one, a notice shows at the top: **Update and restart** downloads it, checks its signature and restarts the app. You can also check by hand in **Settings → Updates**.

If you have 0.5 or earlier, download the new version by hand once.

## Where data is stored

Everything lives in `~/Library/Application Support/io.github.antoniovizuete.murmura/`:

| Content | Path |
| --- | --- |
| Voices and history | `references.db` (SQLite, audio included) |
| Python and mlx-audio | `python/`, `venv/` |

Models are downloaded to the Hugging Face cache (`~/.cache/huggingface`).

To take your voices to another Mac, use **Export** and **Import** in **Voices** (see [Move voices to another Mac](./clone-voice#move-voices-to-another-mac)).

## Uninstall

Delete `Murmura.app` and the data folder above. To reclaim the model space, also delete the `mlx-community/Qwen3-TTS-*` entries from the Hugging Face cache.
