import { Download, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Updater } from "@/hooks/useUpdater";
import { t } from "@/lib/i18n";

/** Shown at the top of every page when a newer release exists. */
export function UpdateBanner({ updater, busy }: { updater: Updater; busy: boolean }) {
  const u = t().updates;
  const { state } = updater;
  if (updater.dismissed || (state.kind !== "available" && state.kind !== "installing")) return null;
  const installing = state.kind === "installing";
  return (
    <div role="status" className="flex shrink-0 items-center gap-3 border-b bg-primary/5 px-8 py-2 text-sm">
      <Download className="size-4 shrink-0 text-primary" />
      <span className="flex-1">
        {installing
          ? u.installing(state.progress === null ? null : Math.round(state.progress * 100))
          : u.available(state.update.version)}
        {busy && !installing && <span className="text-muted-foreground"> · {u.busy}</span>}
      </span>
      <Button size="sm" onClick={() => void updater.install(state.update)} disabled={installing || busy}>
        {installing && <Loader2 className="size-4 animate-spin" />}
        {u.install}
      </Button>
      {!installing && (
        <Button variant="ghost" size="icon" className="size-8" aria-label={u.later} title={u.later} onClick={updater.dismiss}>
          <X className="size-4" />
        </Button>
      )}
    </div>
  );
}
