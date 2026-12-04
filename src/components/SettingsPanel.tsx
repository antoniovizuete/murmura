import { AppWindow, Cpu, Download, Loader2, RefreshCw } from "lucide-react";
import logo from "@/assets/logo.png";
import { ComponentsSection, ServerSection } from "@/components/RuntimeSections";
import { Section } from "@/components/Section";
import { Button } from "@/components/ui/button";
import type { Updater } from "@/hooks/useUpdater";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Runtime } from "@/hooks/useRuntime";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LOCALES, t, type LanguagePref } from "@/lib/i18n";
import { MODELS, VARIANTS } from "@/lib/qwen";
import type { Settings } from "@/lib/settings";
import { THEMES, type ThemePref } from "@/lib/theme";
import { Field, SimpleSelect } from "@/components/formFields";

export type SettingsTab = "engine" | "app";

type Props = {
  settings: Settings;
  onSettingsChange: (s: Settings) => void;
  runtime: Runtime;
  updater: Updater;
  busy: boolean;
  tab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
};

/** Two tabs: the engine (server, models, components) and the app itself (updates, language, theme). */
export function SettingsPanel({ settings, onSettingsChange, runtime, updater, busy, tab, onTabChange }: Props) {
  const s = t();
  const u = s.updates;
  const { state } = updater;
  // An update found, or one whose install failed (so it can be retried).
  const pending = state.kind === "available" || state.kind === "error" ? state.update : undefined;

  return (
    <Tabs value={tab} onValueChange={(v) => onTabChange(v as SettingsTab)} className="gap-6">
      <TabsList className="w-full">
        <TabsTrigger value="engine">
          <Cpu className="size-4" />
          {s.settings.engineTab}
        </TabsTrigger>
        <TabsTrigger value="app">
          <AppWindow className="size-4" />
          {s.settings.appTab}
          {pending && <span className="size-2 rounded-full bg-primary" aria-label={u.available(pending.version)} />}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="engine" className="grid gap-6">
        <ServerSection
          runtime={runtime}
          serverUrl={settings.serverUrl}
          onServerUrlChange={(serverUrl) => onSettingsChange({ ...settings, serverUrl })}
        />

        <Section title={s.settings.models} description={s.settings.modelsDescription}>
          {VARIANTS.map((v) => (
            <div key={v} className="grid grid-cols-[10rem_minmax(0,1fr)] items-center gap-4">
              <Label>{s.variants[v].label}</Label>
              <Select
                value={settings.models[v]}
                onValueChange={(m) => onSettingsChange({ ...settings, models: { ...settings.models, [v]: m } })}
              >
                <SelectTrigger className="w-full" aria-label={s.variants[v].label}>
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

        <ComponentsSection runtime={runtime} />
      </TabsContent>

      <TabsContent value="app" className="grid gap-6">
        <Section
          title={u.title}
          description={u.description}
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void updater.checkNow()}
              disabled={state.kind === "checking" || state.kind === "installing"}
            >
              {state.kind === "checking" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              {state.kind === "checking" ? u.checking : u.check}
            </Button>
          }
        >
          <div className="flex items-center gap-3">
            <img src={logo} alt="" className="size-10" />
            <div>
              <p className="font-semibold">Murmura {updater.version && `v${updater.version}`}</p>
              <p className="text-sm text-muted-foreground">
                {state.kind === "upToDate" ? u.upToDate : pending ? u.available(pending.version) : u.installedVersion}
              </p>
            </div>
            {pending && (
              <Button
                className="ml-auto"
                disabled={busy}
                title={busy ? u.busy : undefined}
                onClick={() => void updater.install(pending)}
              >
                <Download className="size-4" />
                {u.install}
              </Button>
            )}
          </div>
          {state.kind === "installing" && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              {u.installing(state.progress === null ? null : Math.round(state.progress * 100))}
            </p>
          )}
          {state.kind === "error" && (
            <p role="alert" className="text-sm text-destructive">
              {u.failed(state.message)}
            </p>
          )}
        </Section>

        <Section title={s.settings.interface}>
          <Field label={s.settings.language}>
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
          </Field>
          <Field label={s.settings.theme}>
            <SimpleSelect
              value={settings.theme}
              onChange={(theme) => onSettingsChange({ ...settings, theme: theme as ThemePref })}
              options={THEMES.map((th) => [th, s.settings.themeNames[th]] as const)}
            />
          </Field>
        </Section>
      </TabsContent>
    </Tabs>
  );
}
