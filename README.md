<img src="docs/public/logo.png" alt="" width="96" align="left">

# Murmura

Desktop app for Qwen3-TTS on Apple Silicon Macs and Windows PCs: clone a voice, use a preset voice or design a new one, powered by a local server that the app installs and manages ([mlx-audio](https://github.com/Blaizzy/mlx-audio) on macOS, the official [qwen-tts](https://pypi.org/project/qwen-tts/) package on Windows).

**[Documentation](https://antoniovizuete.github.io/murmura/)** · **[Download](https://github.com/antoniovizuete/murmura/releases/latest)**

- **Clone voice**: Qwen3-TTS Base, from a 5–15 s reference clip and its transcript.
- **Preset voice**: Qwen3-TTS CustomVoice, 9 voices with emotion/style instructions.
- **Design voice**: Qwen3-TTS VoiceDesign, a voice from a text description.
- **Import/export voices**: move your saved voices to another computer (Mac or Windows) in a single `.murmura-voices` file.
- **Favourite seeds**: save the seeds whose intonation you like per voice, with a default one per voice.
- **Projects**: split a long text into segments, generate them in a queue, regenerate only the ones that fail, and export numbered or joined WAVs.
- History with every option and seed, A/B takes, streaming, audio trimming.
- In-app updates: checks GitHub Releases at launch and installs signed updates.

Requires an Apple Silicon Mac with macOS 13 or later, or Windows 10/11 x64 (an NVIDIA GPU is strongly recommended; on the CPU it is several times slower than real time). The UI is available in English and Spanish.

## Install

Download the `.dmg` (macOS) or the `-setup.exe` (Windows) from [Releases](https://github.com/antoniovizuete/murmura/releases/latest) and see the [install guide](https://antoniovizuete.github.io/murmura/guide/install) (unsigned builds need a one-off Gatekeeper or SmartScreen bypass).

## Development

```bash
pnpm install
pnpm tauri dev
```

| Script | |
| --- | --- |
| `pnpm test` | Vitest |
| `pnpm typecheck` | TypeScript 7.1 (`tsc`, native) |
| `pnpm tauri build` | Bundle `.app` + `.dmg` (arm64); on Windows, the NSIS installer |
| `pnpm docs:dev` | Docs site (VitePress) on localhost |
| `pnpm docs:build` | Build the docs; GitHub Actions deploys them to Pages on push to `main` |

Stack: Tauri 2 (Rust) + React 19 + Vite + shadcn/ui (Tailwind v4).

### How the runtime works

Everything lives in `~/Library/Application Support/io.github.antoniovizuete.murmura/`: uv (official installer, only if none is found), a uv-managed Python 3.12 in `python/`, a `venv/` with `mlx-audio[tts,server]`, and `references.db` (SQLite with voices and history). On launch, if mlx-audio is installed and nothing answers on the configured localhost URL, the app starts `mlx_audio.server` and stops it on exit. Deleting that folder resets everything.

On Windows the data folder is `%APPDATA%\io.github.antoniovizuete.murmura\` and the venv gets `qwen-tts` with PyTorch (`uv pip install --torch-backend auto`: CUDA if there's an NVIDIA driver, CPU otherwise). MLX doesn't exist there, so the app runs [`src-tauri/server/murmura_server.py`](src-tauri/server/murmura_server.py), a small FastAPI server with the same `/v1/audio/speech` API as `mlx_audio.server`; the frontend doesn't know the difference beyond the model ids (`Qwen/…` instead of `mlx-community/…`).

### Building the DMG without Finder access

If the `.dmg` step fails with `AppleEvent timed out` (the terminal is not allowed to script Finder), build a plain DMG:

```bash
cd src-tauri/target/release/bundle
STAGE=$(mktemp -d); cp -R macos/Murmura.app "$STAGE/"; ln -s /Applications "$STAGE/Applications"
hdiutil create -volname Murmura -srcfolder "$STAGE" -format UDZO -ov dmg/Murmura_aarch64.dmg
```

## Releasing

Merging a pull request into `main` releases automatically when the commits since the last `v*` tag call for it (conventional commits; with squash merges, the PR title counts):

| Commits | Bump |
|---|---|
| `feat` | minor |
| `fix`, `perf` | patch |
| `type!:` or `BREAKING CHANGE` | major (minor while 0.x) |
| anything else (`docs`, `ci`, `chore`…) | no release |

The version lives only in git tags: the manifests say `0.0.0`, and the Release workflow stamps the version inside the runner, runs the tests, builds the `.dmg` and the Windows installer and publishes `vX.Y.Z` (tagging the merged commit). To force a specific version, push a tag on a commit of `main`: `git tag v1.0.0 && git push origin v1.0.0`.
