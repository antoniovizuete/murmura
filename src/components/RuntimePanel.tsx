import { CheckCircle2, Download, Eraser, Loader2, Play, RefreshCw, Square, XCircle } from "lucide-react";
import { LogView } from "@/components/LogView";
import { Section } from "@/components/Section";
import { Button } from "@/components/ui/button";
import type { Runtime } from "@/hooks/useRuntime";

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
  const { status, installLogs, serverLogs, installing, serverUp, managed, error, canManage } = runtime;

  const ready = Boolean(status?.mlxAudio);

  return (
    <>
      <Section
        title="Componentes"
        description="Todo se instala dentro de la app, sin tocar el Python del sistema."
        action={
          <Button variant="ghost" size="sm" onClick={() => void runtime.refresh()} disabled={installing}>
            <RefreshCw className="size-4" />
            Comprobar
          </Button>
        }
      >
        {status ? (
          <ul className="divide-y rounded-lg border">
            <Row label="Mac con Apple Silicon" value={status.appleSilicon ? "sí" : "no compatible"} ok={status.appleSilicon} />
            <Row label="uv" value={status.uv ?? "no instalado"} ok={Boolean(status.uv)} />
            <Row label="Python" value={status.python ?? "no instalado"} ok={Boolean(status.python)} />
            <Row label="mlx-audio" value={status.mlxAudio ?? "no instalado"} ok={ready} />
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Comprobando entorno…
          </p>
        )}
        {installLogs.length > 0 && <LogView lines={installLogs} empty="" className="h-48" />}
        <div className="flex justify-end">
          <Button onClick={runtime.install} disabled={installing || !status?.appleSilicon}>
            {installing ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            {installing ? "Instalando…" : ready ? "Actualizar mlx-audio" : "Instalar"}
          </Button>
        </div>
      </Section>

      <Section
        title="Servidor"
        description={serverUp ? "Respondiendo en la URL configurada." : "No responde en la URL configurada."}
        action={
          ready &&
          canManage &&
          (managed ? (
            <Button variant="outline" size="sm" onClick={runtime.stop}>
              <Square className="size-4" />
              Parar
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={runtime.start} disabled={serverUp}>
              <Play className="size-4" />
              Arrancar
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
          empty={managed ? "Sin actividad." : "Solo se ven los logs del servidor que arranca la app."}
        />
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={runtime.clearServerLogs} disabled={serverLogs.length === 0}>
            <Eraser className="size-4" />
            Limpiar
          </Button>
        </div>
      </Section>
    </>
  );
}
