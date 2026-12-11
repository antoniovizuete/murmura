# Troubleshooting

## macOS won't open the app

See [First launch](./install#first-launch-macos-warning).

## Windows: SmartScreen blocks the installer

The installer isn't signed. Click **More info → Run anyway**. You only need to do this once; updates install without the warning.

## Windows: generating is very slow

Check **Settings → Engine**: if the **GPU** row says *no NVIDIA GPU*, the model runs on the CPU. Use the 0.6B models. If you do have an NVIDIA GPU, update its driver and click **Update qwen-tts** so the CUDA build of PyTorch gets installed.

## Windows: "CUDA out of memory" or "CUDA error: unknown error"

The GPU ran out of memory. Switch to the 0.6B model in **Settings → Engine** and close other programs that use the GPU.

## "The server is not responding"

1. Go to **Settings → Engine** and check every component is green. If one is missing, click **Install**.
2. Click **Start** and check the server logs below.
3. Check in **Settings** that the URL is `http://localhost:8000` (or another free port on `localhost`).

If another program already uses that port, change the port in the URL.

### See logs from a server you started by hand

The app shows everything written to `logs/server.log` in its data folder. If you start the server from a terminal, send its output to that file.

macOS (Terminal):

```bash
~/Library/Application\ Support/io.github.antoniovizuete.murmura/venv/bin/python -m mlx_audio.server --port 8000 2>&1 \
  | tee -a ~/Library/Application\ Support/io.github.antoniovizuete.murmura/logs/server.log
```

Windows (Command Prompt; `murmura_server.py` exists once the app has started the server):

```bat
cd /d "%APPDATA%\io.github.antoniovizuete.murmura"
venv\Scripts\python.exe murmura_server.py --port 8000 >> logs\server.log 2>&1
```

## The first generation takes very long

The model is being downloaded (1–4 GB). It only happens the first time for each model.

## Cloned audio starts with bits of the reference

The reference clip ends abruptly or the transcript doesn't match. See [Tips for a good reference clip](./clone-voice#tips-for-a-good-reference-clip).

## Audio stops before the text ends

Raise **Max tokens** in [Advanced options](./advanced).

## The voice stutters, repeats or invents sounds

Lower **Temperature** (e.g. to 0.7) or raise **Repetition penalty** slightly.

## Start from scratch

Quit the app and delete `~/Library/Application Support/io.github.antoniovizuete.murmura/` (macOS) or `%APPDATA%\io.github.antoniovizuete.murmura\` (Windows). Voices and history are lost.
