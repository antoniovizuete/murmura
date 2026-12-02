import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";

export type { Update };

/** The newer release, or null if up to date. Dev builds are 0.0.0 and not an .app bundle: never update them. */
export const findUpdate = (): Promise<Update | null> => (import.meta.env.DEV ? Promise.resolve(null) : check());

/** Downloads, verifies the signature, replaces the app and restarts it. `onProgress` gets 0…1, or null if the size is unknown. */
export async function installUpdate(update: Update, onProgress: (fraction: number | null) => void): Promise<void> {
  let total = 0;
  let done = 0;
  await update.downloadAndInstall((e) => {
    if (e.event === "Started") total = e.data.contentLength ?? 0;
    if (e.event === "Progress") {
      done += e.data.chunkLength;
      onProgress(total ? done / total : null);
    }
  });
  await relaunch();
}
