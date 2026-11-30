/** Gapless playback of int16 PCM chunks as they arrive. */
export function createPcmPlayer(sampleRate: number) {
  const ctx = new AudioContext({ sampleRate });
  let nextStart = 0;
  return {
    push(samples: Int16Array) {
      const buffer = ctx.createBuffer(1, samples.length, sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      // Small lead time so the first chunk (or one after a stall) doesn't start mid-callback.
      nextStart = Math.max(nextStart, ctx.currentTime + 0.05);
      source.start(nextStart);
      nextStart += buffer.duration;
    },
    close: () => void ctx.close(),
  };
}
