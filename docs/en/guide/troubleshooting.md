# Troubleshooting

## macOS won't open the app

See [First launch](./install#first-launch-macos-warning).

## "The server is not responding"

1. Go to **Environment** and check every component is green. If one is missing, click **Install**.
2. Click **Start** and check the server logs below.
3. Check in **Settings** that the URL is `http://localhost:8000` (or another free port on `localhost`).

If another program already uses that port, change the port in the URL.

## The first generation takes very long

The model is being downloaded (1–4 GB). It only happens the first time for each model.

## Cloned audio starts with bits of the reference

The reference clip ends abruptly or the transcript doesn't match. See [Tips for a good reference clip](./clone-voice#tips-for-a-good-reference-clip).

## Audio stops before the text ends

Raise **Max tokens** in [Advanced options](./advanced).

## The voice stutters, repeats or invents sounds

Lower **Temperature** (e.g. to 0.7) or raise **Repetition penalty** slightly.

## Start from scratch

Quit the app and delete `~/Library/Application Support/io.github.antoniovizuete.murmura/`. Voices and history are lost.
