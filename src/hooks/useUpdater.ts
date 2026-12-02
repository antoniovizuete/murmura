import { useCallback, useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { findUpdate, installUpdate, type Update } from "@/lib/updater";

export type UpdateState =
  | { kind: "idle" | "checking" | "upToDate" }
  | { kind: "available"; update: Update }
  | { kind: "installing"; update: Update; progress: number | null }
  | { kind: "error"; message: string; update?: Update };

export type Updater = ReturnType<typeof useUpdater>;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function useUpdater() {
  const [state, setState] = useState<UpdateState>({ kind: "idle" });
  const [version, setVersion] = useState("");
  const [dismissed, setDismissed] = useState(false);

  const checkNow = useCallback(async (quiet = false) => {
    setState({ kind: "checking" });
    try {
      const update = await findUpdate();
      setState(update ? { kind: "available", update } : { kind: "upToDate" });
    } catch (e) {
      // At launch a failed check (offline, no release yet) shouldn't bother anyone.
      setState(quiet ? { kind: "idle" } : { kind: "error", message: message(e) });
    }
  }, []);

  const install = useCallback(async (update: Update) => {
    setState({ kind: "installing", update, progress: null });
    try {
      await installUpdate(update, (progress) => setState({ kind: "installing", update, progress }));
    } catch (e) {
      setState({ kind: "error", message: message(e), update });
    }
  }, []);

  useEffect(() => {
    void getVersion().then(setVersion);
    void checkNow(true);
  }, [checkNow]);

  return { state, version, checkNow: () => checkNow(), install, dismissed, dismiss: () => setDismissed(true) };
}
