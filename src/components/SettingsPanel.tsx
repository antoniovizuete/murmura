import { Section } from "@/components/Section";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LOCALES, t, type LanguagePref } from "@/lib/i18n";
import { modelLabel, MODELS, VARIANTS } from "@/lib/qwen";
import type { Settings } from "@/lib/settings";

type Props = { settings: Settings; onSettingsChange: (s: Settings) => void };

export function SettingsPanel({ settings, onSettingsChange }: Props) {
  const s = t();
  return (
    <>
      <Section title={s.settings.language} description={s.settings.languageDescription}>
        <Select
          value={settings.language}
          onValueChange={(language) => onSettingsChange({ ...settings, language: language as LanguagePref })}
        >
          <SelectTrigger className="w-full" aria-label={s.settings.language}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">{s.settings.languageAuto}</SelectItem>
            {LOCALES.map((l) => (
              <SelectItem key={l} value={l}>
                {s.settings.localeNames[l]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Section>

      <Section title={s.settings.server} description={s.settings.serverDescription}>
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

      <Section title={s.settings.models} description={s.settings.modelsDescription}>
        {VARIANTS.map((v) => (
          <div key={v} className="grid grid-cols-[10rem_minmax(0,1fr)] items-center gap-4">
            <Label>{s.variants[v].label}</Label>
            <Select
              value={settings.models[v]}
              onValueChange={(m) => onSettingsChange({ ...settings, models: { ...settings.models, [v]: m } })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODELS[v].map((m) => (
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
