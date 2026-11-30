import { afterEach, describe, expect, it, vi } from "vitest";
import { isNoiseLogLine, localServerPort, serverReachable } from "./runtime";

describe("localServerPort", () => {
  it.each([
    ["http://localhost:8000", 8000],
    ["http://127.0.0.1:9001/", 9001],
    ["http://localhost", 80],
    ["http://studio.lan:8000", null],
    ["not a url", null],
  ])("%s → %s", (url, port) => {
    expect(localServerPort(url)).toBe(port);
  });
});

describe("serverReachable", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is false when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    expect(await serverReachable("http://localhost:8000")).toBe(false);
  });

  it("pings /v1/models", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await serverReachable("http://localhost:8000/")).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:8000/v1/models");
  });
});

describe("isNoiseLogLine", () => {
  it.each([
    'INFO:     127.0.0.1:53756 - "GET /api/tags HTTP/1.1" 404 Not Found',
    'INFO:     127.0.0.1:53766 - "GET /system_stats HTTP/1.1" 404 Not Found',
    'INFO:     127.0.0.1:50000 - "GET /v1/models HTTP/1.1" 200 OK',
  ])("hides %s", (line) => {
    expect(isNoiseLogLine(line)).toBe(true);
  });

  it.each([
    'INFO:     127.0.0.1:50001 - "POST /v1/audio/speech HTTP/1.1" 200 OK',
    'INFO:     127.0.0.1:50002 - "POST /v1/audio/speech HTTP/1.1" 400 Bad Request',
    "ValueError: CustomVoice model requires 'voice' (speaker name)",
    "Model not found: 404 Not Found from huggingface.co",
  ])("keeps %s", (line) => {
    expect(isNoiseLogLine(line)).toBe(false);
  });
});
