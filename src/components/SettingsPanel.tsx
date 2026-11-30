import { Section } from "@/components/Section";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { modelLabel, MODELS, VARIANTS } from "@/lib/qwen";
import type { Settings } from "@/lib/settings";

type Props = { settings: Settings; onSettingsChange: (s: Settings) => void };

export function SettingsPanel({ settings, onSettingsChange }: Props) {
  return (
    <>
      <Section title="Servidor" description="Dirección de mlx-audio. La app solo gestiona servidores en localhost.">
        <div className="grid grid-cols-1 gap-2">
          <Label htmlFor="server">URL</Label>
          <Input
            id="server"
            className="font-mono"
            value={settings.serverUrl}
            onChange={(e) => onSettingsChange({ ...settings, serverUrl: e.target.value })}
          />
        </div>
      </Section>

      <Section title="Modelos" description="Cada modelo se descarga la primera vez que se usa (de 1 a 4 GB).">
        {VARIANTS.map((v) => (
          <div key={v.id} className="grid grid-cols-[10rem_minmax(0,1fr)] items-center gap-4">
            <Label>{v.label}</Label>
            <Select
              value={settings.models[v.id]}
              onValueChange={(m) => onSettingsChange({ ...settings, models: { ...settings.models, [v.id]: m } })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODELS[v.id].map((m) => (
                  <SelectItem key={m} value={m}>
                    {modelLabel(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
      </Section>
    </>
  );
}
