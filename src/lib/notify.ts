import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";

/** System notification; asks for permission the first time. Best-effort: never throws. */
export async function notify(title: string, body?: string) {
  try {
    const granted = (await isPermissionGranted()) || (await requestPermission()) === "granted";
    if (granted) sendNotification({ title, body });
  } catch {
    // A missing notification must never break generation.
  }
}
