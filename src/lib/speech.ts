import { t } from "./i18n";

async function postSpeech(serverUrl: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
  const res = await fetch(`${serverUrl.replace(/\/+$/, "")}/v1/audio/speech`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(t().errors.server(res.status, detail || res.statusText));
  }
  return res;
}

export async function synthesize(serverUrl: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<Blob> {
  return (await postSpeech(serverUrl, body, signal)).blob();
}

/**
 * Streams raw PCM (int16 LE mono) and hands each chunk to `onPcm` as it arrives.
 * Resolves with the full audio as a WAV blob.
 */
export async function synthesizeStream(
  serverUrl: string,
  body: Record<string, unknown>,
  sampleRate: number,
  onPcm: (samples: Int16Array) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const res = await postSpeech(serverUrl, body, signal);
  if (!res.body) throw new Error(t().errors.noStream);
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let carry = new Uint8Array(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const bytes = new Uint8Array(carry.length + value.length);
    bytes.set(carry);
    bytes.set(value, carry.length);
    // Network chunks can split a 2-byte sample; keep the odd byte for the next read.
    const even = bytes.length - (bytes.length % 2);
    carry = bytes.slice(even);
    if (even === 0) continue;
    const chunk = bytes.slice(0, even);
    parts.push(chunk);
    onPcm(new Int16Array(chunk.buffer));
  }
  return pcmToWav(parts, sampleRate);
}

export function pcmToWav(parts: Uint8Array[], sampleRate: number): Blob {
  const dataLength = parts.reduce((n, p) => n + p.length, 0);
  const header = new DataView(new ArrayBuffer(44));
  const ascii = (offset: number, s: string) => [...s].forEach((c, i) => header.setUint8(offset + i, c.charCodeAt(0)));
  ascii(0, "RIFF");
  header.setUint32(4, 36 + dataLength, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  header.setUint32(16, 16, true); // fmt chunk size
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, 1, true); // mono
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * 2, true); // byte rate
  header.setUint16(32, 2, true); // block align
  header.setUint16(34, 16, true); // bits per sample
  ascii(36, "data");
  header.setUint32(40, dataLength, true);
  return new Blob([header.buffer, ...parts.map((p) => p.slice().buffer)], { type: "audio/wav" });
}
