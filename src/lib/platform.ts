/** Windows runs qwen-tts (PyTorch) instead of mlx-audio, with its own model ids and no overlay title bar. */
export const IS_WINDOWS = /Windows/.test(globalThis.navigator?.userAgent ?? "");
