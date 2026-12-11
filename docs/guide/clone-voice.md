# Clone a voice

Uses the Qwen3-TTS **Base** model: give it a recording of someone and it speaks any text with that voice.

## Save a voice

In **Voices → New voice**:

1. Pick an audio file (WAV or MP3) of **5 to 15 seconds**.
2. Trim it if needed: drag the handles to cut what's left over at the start or end.
3. Type the **exact transcript** of what is said.
4. **Save voice**.

Voices are stored in the local database with the audio included, so you can delete the original file.

## Move voices to another computer

In **Voices → Library**, **Export** saves all your voices, audio included, to a single `.murmura-voices` file. On the other computer, Mac or Windows, **Import** adds the voices from that file. The favourite seeds of each voice travel with it (without their samples). A voice with the same name and the same audio is skipped, so importing the same file twice doesn't duplicate anything.

Between a Mac and Windows, favourite seeds don't sound the same there: MLX and PyTorch produce different audio from the same seed.

## Generate with the voice

In **Generate**, mode **Clone voice**, pick the voice and type the text.

**Use the transcript** (on by default) passes the reference transcript to the model. It usually copies the voice better, but the transcript must match what is heard. Turn it off and the model clones from the timbre only.

## Tips for a good reference clip

- One speaker, no music or background noise.
- Natural, clear speech, in the tone you want to get.
- **Don't let it end abruptly.** If the clip is cut mid-word, the model tends to leak bits of the reference into the start of the output. Trim to a pause and leave a few tenths of a second of silence at the end.
- If you remove words while trimming, **edit the transcript** to match what's left.

::: warning If the output starts with bits of the reference
It is almost always an abrupt ending or a transcript that doesn't match. Trim the end of the voice or turn off **Use the transcript**.
:::

## Language

Pick the language of the text or leave it on **Auto**. The voice can speak a different language from the reference clip.
