# MLX Voice Clone (Tauri)

Desktop UI to clone a voice with Qwen3-TTS Base (`mlx-community/Qwen3-TTS-12Hz-{0.6B,1.7B}-Base-bf16`).

Tauri's native file dialog returns an absolute path, which is sent as `ref_audio` to
`POST /v1/audio/speech` (the server reads it from disk, so app and server must run on the same machine).

## Run

```bash
# 1. Server (repo root)
python -m mlx_audio.server --port 8000

# 2. App
pnpm install
pnpm tauri dev
```

Pick a reference clip (5-15 s works well), type its **exact** transcript, type the text to speak, and generate.

## Scripts

- `pnpm test`: Vitest
- `pnpm typecheck`: TypeScript 7.1 (`tsc`, native)
- `pnpm tauri build`: bundle the app (`.app` + `.dmg`, ad-hoc signed, arm64)

## Sharing with another Mac

The build is ad-hoc signed (no Apple Developer ID), so Gatekeeper blocks it on first launch.
On the receiving Mac, after copying the app to `/Applications`:

```bash
xattr -dr com.apple.quarantine "/Applications/MLX Voice Clone.app"
```

or System Settings → Privacy & Security → "Open Anyway". The receiving Mac must be Apple Silicon.

## Runtime (Settings → Entorno)

The app installs and runs mlx-audio itself, all under `~/Library/Application Support/com.mlxaudio.voiceclone/`:
uv (official installer, `UV_UNMANAGED_INSTALL`, only if no uv is found), a uv-managed Python 3.12 in `python/`,
a `venv/` with `mlx-audio[tts,server]`. On launch, if mlx-audio is installed and nothing answers on the
configured localhost URL, it starts `mlx_audio.server` and stops it on exit. Deleting that folder resets everything.

If the `.dmg` step fails with `AppleEvent timed out` (the terminal is not allowed to script Finder), build a plain DMG:

```bash
cd src-tauri/target/release/bundle
STAGE=$(mktemp -d); cp -R "macos/MLX Voice Clone.app" "$STAGE/"; ln -s /Applications "$STAGE/Applications"
hdiutil create -volname "MLX Voice Clone" -srcfolder "$STAGE" -format UDZO -ov "dmg/MLX Voice Clone_0.1.0_aarch64.dmg"
```
