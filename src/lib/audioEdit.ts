import { pcmToWav } from "./speech";

/** Averages all channels into one (the TTS server uses mono references anyway). */
export function mixToMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const out = new Float32Array(channels[0].length);
  for (const ch of channels) for (let i = 0; i < out.length; i++) out[i] += ch[i] / channels.length;
  return out;
}

/** Samples between `start` and `end` seconds, clamped to the track. */
export function sliceSeconds(samples: Float32Array, sampleRate: number, start: number, end: number): Float32Array {
  const a = Math.max(0, Math.round(start * sampleRate));
  const b = Math.min(samples.length, Math.round(end * sampleRate));
  return samples.subarray(a, Math.max(a, b));
}

/** Float [-1, 1] → 16-bit PCM WAV. */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const pcm = new DataView(new ArrayBuffer(samples.length * 2));
  samples.forEach((s, i) => {
    const c = Math.max(-1, Math.min(1, s));
    pcm.setInt16(i * 2, c < 0 ? c * 0x8000 : c * 0x7fff, true);
  });
  return pcmToWav([new Uint8Array(pcm.buffer)], sampleRate);
}

/** Peak amplitude per bucket, for drawing the waveform. */
export function peaks(samples: Float32Array, buckets: number): number[] {
  const size = Math.max(1, Math.floor(samples.length / buckets));
  return Array.from({ length: buckets }, (_, b) => {
    let max = 0;
    for (let i = b * size; i < Math.min(samples.length, (b + 1) * size); i++) max = Math.max(max, Math.abs(samples[i]));
    return max;
  });
}
