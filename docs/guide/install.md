# Install

## Requirements

**macOS**

- A Mac with **Apple Silicon** (M1 or later). MLX does not run on Intel.
- macOS 13 or later.
- About 10 GB free: the Python environment takes ~1 GB and each model 1–4 GB.

**Windows**

- Windows 10 or 11, 64-bit.
- An **NVIDIA GPU** with 6 GB of memory or more (8 GB for the 1.7B models) and an up-to-date driver. Without one, Murmura runs on the CPU: it works, but generating takes several times the length of the audio, so stick to the 0.6B models.
- About 15 GB free: the Python environment with PyTorch takes 3–5 GB and each model 1–4 GB.

On Windows the engine is the official [qwen-tts](https://pypi.org/project/qwen-tts/) package (PyTorch) instead of mlx-audio. Everything works the same, except that **streaming** plays the audio when it's complete rather than as it's generated.

## Download

**macOS:** download the `.dmg` from the [latest release](https://github.com/antoniovizuete/murmura/releases/latest), open it and drag **Murmura** into **Applications**.

**Windows:** download `Murmura_*_x64-setup.exe` from the [latest release](https://github.com/antoniovizuete/murmura/releases/latest) and run it. The installer isn't signed, so SmartScreen warns the first time: click **More info → Run anyway**.

## First launch: macOS warning

If the release is not signed with an Apple certificate, macOS blocks it the first time ("cannot be opened because Apple cannot check it…"). To open it:

- **System Settings → Privacy & Security →** "Open Anyway", or
- in Terminal:

```bash
xattr -dr com.apple.quarantine /Applications/Murmura.app
```

You only need to do this once.

## Updates

Since version 0.6, Murmura looks for new versions at launch. If there is one, a notice shows at the top: **Update and restart** downloads it, checks its signature and restarts the app. You can also check by hand in **Settings → App**.

If you have 0.5 or earlier, download the new version by hand once.

## Where data is stored

Everything lives in `~/Library/Application Support/io.github.antoniovizuete.murmura/` (macOS) or `%APPDATA%\io.github.antoniovizuete.murmura\` (Windows):

| Content | Path |
| --- | --- |
| Voices and history | `references.db` (SQLite, audio included) |
| Python and the engine | `python/`, `venv/` |

Models are downloaded to the Hugging Face cache (`~/.cache/huggingface`; on Windows `%USERPROFILE%\.cache\huggingface`).

To take your voices to another computer, use **Export** and **Import** in **Voices** (see [Move voices to another computer](./clone-voice#move-voices-to-another-computer)).

## Uninstall

Delete `Murmura.app` (on Windows, uninstall it from **Settings → Apps**) and the data folder above. To reclaim the model space, also delete the `Qwen3-TTS` entries from the Hugging Face cache.
