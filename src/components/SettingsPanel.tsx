import { Loader2, RefreshCw } from "lucide-react";
import { Section } from "@/components/Section";
import { Button } from "@/components/ui/button";
import type { Updater } from "@/hooks/useUpdater";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LOCALES, t, type LanguagePref } from "@/lib/i18n";
import { MODELS, VARIANTS } from "@/lib/qwen";
import type { Settings } from "@/lib/settings";
import { THEMES, type ThemePref } from "@/lib/theme";
import { SimpleSelect } from "@/components/formFields";

type Props = { settings: Settings; onSettingsChange: (s: Settings) => void; updater: Updater; busy: boolean };

export function SettingsPanel({ settings, onSettingsChange, updater, busy }: Props) {
  const s = t();
  const u = s.updates;
  const { state } = updater;
  // An update found, or one whose install failed (so it can be retried).
  const pending = state.kind === "available" || state.kind === "error" ? state.update : undefined;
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

      <Section title={s.settings.theme} description={s.settings.themeDescription}>
        <SimpleSelect
          value={settings.theme}
          onChange={(theme) => onSettingsChange({ ...settings, theme: theme as ThemePref })}
          options={THEMES.map((th) => [th, s.settings.themeNames[th]] as const)}
        />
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
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
      </Section>

      <Section
        title={u.title}
        description={u.description}
        action={
          <Button variant="outline" size="sm" onClick={updater.checkNow} disabled={state.kind === "checking" || state.kind === "installing"}>
            {state.kind === "checking" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            {state.kind === "checking" ? u.checking : u.check}
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">{u.current(updater.version)}</p>
        {state.kind === "upToDate" && <p className="text-sm">{u.upToDate}</p>}
        {state.kind === "error" && (
          <p role="alert" className="text-sm text-destructive">
            {u.failed(state.message)}
          </p>
        )}
        {pending && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm">{u.available(pending.version)}</span>
            <Button size="sm" disabled={busy} title={busy ? u.busy : undefined} onClick={() => void updater.install(pending)}>
              {u.install}
            </Button>
          </div>
        )}
      </Section>
    </>
  );
}
