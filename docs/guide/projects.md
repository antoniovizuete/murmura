# Projects

For long texts or a series of related audios (an audiobook, a course, a video's voice-over). The text is split into **segments**; each one is generated separately and, if one comes out wrong, you only regenerate that one.

## Create a project

1. Go to **Projects**, type a name and click **Create**.
2. Pick the mode and voice just like in **Generate**: [cloned](./clone-voice), [preset](./preset-voices) or [designed](./voice-design). The [advanced options](./advanced) apply to every segment.
3. Settings are saved automatically.

::: tip
Set a **Seed** in the advanced options so all segments sound equally consistent.
:::

## Add text

Paste the text into **Add text** and click **Split and add**:

- Each paragraph (separated by a blank line) becomes a segment.
- Paragraphs over 500 characters are split by sentences: Qwen3-TTS loses quality on long texts.

Afterwards you can edit each segment, **split it at the cursor**, **merge it with the next one**, move or delete it.

## Generate

**Generate pending** processes, one after another, the segments without audio or **outdated** (edited after being generated). You can switch pages meanwhile; when it finishes you get a notification if you're not looking.

If a segment fails, it's marked **Error** and the queue goes on. While a project is generating, the **Generate** button is disabled (and vice versa): there's only one GPU.

## Review takes

Every time you regenerate a segment a new **take** is saved and becomes the chosen one. If the previous one was better, switch back with the takes selector.

Project takes don't show up in **History**.

## Export

Click **Export**, choose what you want and the folder:

- **One WAV per segment**: `name-01.wav`, `name-02.wav`…
- **A single WAV**: `name.wav`, with the silence you set between segments (300 ms by default).

Every segment needs audio before exporting.
