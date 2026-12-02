import { CheckCircle2, Download, Eraser, Loader2, Play, RefreshCw, RotateCcw, Square, XCircle } from "lucide-react";
import { LogView } from "@/components/LogView";
import { Section } from "@/components/Section";
import { Button } from "@/components/ui/button";
import type { Runtime } from "@/hooks/useRuntime";
import { t } from "@/lib/i18n";

function Row({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <li className="flex items-center gap-3 px-4 py-2.5 text-sm">
      <Icon className={ok ? "size-4 shrink-0 text-emerald-500" : "size-4 shrink-0 text-muted-foreground"} />
      <span className="shrink-0">{label}</span>
      <span className="ml-auto min-w-0 truncate font-mono text-xs text-muted-foreground">{value}</span>
    </li>
  );
}

export function RuntimePanel({ runtime }: { runtime: Runtime }) {
  const { status, installLogs, serverLogs, installing, serverUp, managed, error, canManage, restarting } = runtime;

  const ready = Boolean(status?.mlxAudio);
  const s = t();
  const r = s.runtime;

  return (
    <>
      <Section
        title={r.components}
        description={r.componentsDescription}
        action={
          <Button variant="ghost" size="sm" onClick={() => void runtime.refresh()} disabled={installing}>
            <RefreshCw className="size-4" />
            {r.check}
          </Button>
        }
      >
        {status ? (
          <ul className="divide-y rounded-lg border">
            <Row label={r.appleSilicon} value={status.appleSilicon ? r.yes : r.unsupported} ok={status.appleSilicon} />
            <Row label="uv" value={status.uv ?? r.notInstalled} ok={Boolean(status.uv)} />
            <Row label="Python" value={status.python ?? r.notInstalled} ok={Boolean(status.python)} />
            <Row label="mlx-audio" value={status.mlxAudio ?? r.notInstalled} ok={ready} />
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> {r.checking}
          </p>
        )}
        {installLogs.length > 0 && <LogView lines={installLogs} empty="" className="h-48" />}
        <div className="flex justify-end">
          <Button onClick={runtime.install} disabled={installing || !status?.appleSilicon}>
            {installing ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            {installing ? r.installing : ready ? r.update : r.install}
          </Button>
        </div>
      </Section>

      <Section
        title={r.server}
        description={serverUp ? r.responding : r.notResponding}
        action={
          ready &&
          canManage &&
          (serverUp || managed || restarting ? (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={runtime.restart} disabled={restarting} title={r.restartHint}>
                {restarting ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}
                {r.restart}
              </Button>
              <Button variant="outline" size="sm" onClick={runtime.stop} disabled={restarting} title={managed ? undefined : r.stopExternalHint}>
                <Square className="size-4" />
                {r.stop}
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={runtime.start}>
              <Play className="size-4" />
              {r.start}
            </Button>
          ))
        }
      >
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <LogView
          lines={serverLogs}
          empty={managed ? r.noActivity : r.onlyManaged}
        />
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={runtime.clearServerLogs} disabled={serverLogs.length === 0}>
            <Eraser className="size-4" />
            {s.common.clear}
          </Button>
        </div>
      </Section>
    </>
  );
}
