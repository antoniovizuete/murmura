import { useCallback, useEffect, useState } from "react";
import { AudioLines, Cpu, FolderOpen, History, Library, Loader2, Settings2, type LucideIcon } from "lucide-react";
import { GeneratePanel } from "@/components/GeneratePanel";
import { HistoryPanel } from "@/components/HistoryPanel";
import { ProjectsPanel } from "@/components/ProjectsPanel";
import { ReferencesPanel } from "@/components/ReferencesPanel";
import { RuntimePanel } from "@/components/RuntimePanel";
import { SettingsPanel } from "@/components/SettingsPanel";
import { UpdateBanner } from "@/components/UpdateBanner";
import { useRuntime } from "@/hooks/useRuntime";
import { useUpdater } from "@/hooks/useUpdater";
import { FavoritesContext, listFavoriteSeeds, type FavoriteSeed } from "@/lib/favorites";
import { DEFAULT_FORM, parseParams, type GenerateForm } from "@/lib/generateForm";
import { listGenerations, type Generation } from "@/lib/generations";
import { resolveLocale, setLocale, t } from "@/lib/i18n";
import { MODELS } from "@/lib/qwen";
import { listReferences, type Reference } from "@/lib/references";
import { loadSettings, saveSettings, type Settings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import logo from "@/assets/logo.png";

export type Page = "generate" | "projects" | "history" | "voices" | "runtime" | "settings";

const PAGES: { id: Page; icon: LucideIcon }[] = [
  { id: "generate", icon: AudioLines },
  { id: "projects", icon: FolderOpen },
  { id: "history", icon: History },
  { id: "voices", icon: Library },
  { id: "runtime", icon: Cpu },
  { id: "settings", icon: Settings2 },
];

function initialSettings() {
  const s = loadSettings();
  setLocale(resolveLocale(s.language));
  return s;
}

export default function App() {
  const [page, setPage] = useState<Page>("generate");
  const [settings, setSettings] = useState<Settings>(initialSettings);
  const [references, setReferences] = useState<Reference[]>([]);
  const [generations, setGenerations] = useState<Generation[]>([]);
  const [loadError, setLoadError] = useState("");
  // Lives here so the form survives navigation and "Restaurar" can fill it.
  const [form, setForm] = useState<GenerateForm>(DEFAULT_FORM);
  const [generating, setGenerating] = useState(false);
  const [queueRunning, setQueueRunning] = useState(false);
  const [restored, setRestored] = useState<{ generation: Generation } | null>(null);
  const runtime = useRuntime(settings.serverUrl);
  const updater = useUpdater();

  const [favorites, setFavorites] = useState<FavoriteSeed[]>([]);
  const refreshFavorites = useCallback(async () => setFavorites(await listFavoriteSeeds()), []);
  // Deleting a voice deletes its favourites; deleting a take drops their sample.
  const refresh = useCallback(async () => {
    setReferences(await listReferences());
    await refreshFavorites();
  }, [refreshFavorites]);
  const refreshGenerations = useCallback(async () => {
    setGenerations(await listGenerations());
    await refreshFavorites();
  }, [refreshFavorites]);

  useEffect(() => {
    Promise.all([refresh(), refreshGenerations()]).catch((e: unknown) => setLoadError(String(e)));
  }, [refresh, refreshGenerations]);

  function updateSettings(next: Settings) {
    setLocale(resolveLocale(next.language));
    setSettings(next);
    saveSettings(next);
  }

  function restore(g: Generation) {
    const params = parseParams(g.params);
    if (!params) return;
    setForm(params);
    setRestored({ generation: g });
    if (MODELS[params.variant].includes(g.model)) {
      updateSettings({ ...settings, models: { ...settings.models, [params.variant]: g.model } });
    }
    setPage("generate");
  }

  const s = t();
  const current = s.app.pages[page];

  return (
    <FavoritesContext value={{ favorites, reload: refreshFavorites }}>
    <div className="flex h-screen overflow-hidden bg-background text-foreground select-none">
      <aside className="flex w-56 shrink-0 flex-col border-r bg-muted/40">
        {/* Overlay title bar: leave room for the traffic lights and let the strip drag the window. */}
        <div data-tauri-drag-region className="h-12 shrink-0" />
        <div className="flex items-center gap-2 px-4 pb-4">
          <img src={logo} alt="" className="size-8" />
          <div className="leading-tight">
            <p className="text-sm font-semibold">Murmura</p>
            <p className="text-xs text-muted-foreground">Qwen3-TTS · MLX</p>
          </div>
        </div>

        <nav className="grid gap-0.5 px-2">
          {PAGES.map(({ id, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setPage(id)}
              aria-current={page === id ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors",
                page === id
                  ? "bg-background font-medium text-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {s.app.pages[id].label}
              {((id === "generate" && generating) || (id === "projects" && queueRunning)) && (
                <Loader2 className="ml-auto size-3.5 animate-spin text-muted-foreground" aria-label={s.app.generating} />
              )}
              {(id === "voices" || id === "history") && (
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                  {(id === "voices" ? references : generations).length || ""}
                </span>
              )}
            </button>
          ))}
        </nav>

        <button
          type="button"
          onClick={() => setPage("runtime")}
          className="mt-auto flex items-center gap-2 border-t px-4 py-3 text-left text-xs text-muted-foreground hover:text-foreground"
        >
          <span className={cn("size-2 rounded-full", runtime.serverUp ? "bg-emerald-500" : "bg-red-500")} aria-hidden />
          {runtime.serverUp ? s.app.serverUp : s.app.serverDown}
        </button>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <UpdateBanner updater={updater} busy={generating || queueRunning} />
        <header data-tauri-drag-region className="shrink-0 border-b px-8 pt-10 pb-4">
          <h1 className="text-xl font-semibold tracking-tight">{current.title}</h1>
          <p className="text-sm text-muted-foreground">{current.description}</p>
        </header>

        {loadError && (
          <p role="alert" className="shrink-0 px-8 pt-4 text-sm text-destructive">
            {s.app.loadError(loadError)}
          </p>
        )}
        {/* Hidden, not unmounted: an in-flight generation and its result survive navigation. */}
        <div className={page === "generate" ? "flex min-h-0 flex-1" : "hidden"}>
          <GeneratePanel
            settings={settings}
            references={references}
            serverUp={runtime.serverUp}
            form={form}
            onFormChange={setForm}
            onNavigate={setPage}
            onGenerated={() => void refreshGenerations()}
            onBusyChange={setGenerating}
            restored={restored}
            visible={page === "generate"}
            blocked={queueRunning}
          />
        </div>
        <div className={page === "projects" ? "flex min-h-0 flex-1" : "hidden"}>
          <ProjectsPanel
            settings={settings}
            references={references}
            serverUp={runtime.serverUp}
            blocked={generating}
            onBusyChange={setQueueRunning}
            onNavigate={setPage}
            visible={page === "projects"}
          />
        </div>
        <div className={page === "generate" || page === "projects" ? "hidden" : "flex-1 overflow-y-auto select-text"}>
          <div className="mx-auto grid max-w-3xl grid-cols-1 gap-6 px-8 py-6">
            {page === "history" && (
              <HistoryPanel generations={generations} onChange={refreshGenerations} onRestore={restore} />
            )}
            {page === "voices" && <ReferencesPanel references={references} onReferencesChange={refresh} />}
            {page === "runtime" && <RuntimePanel runtime={runtime} />}
            {page === "settings" && <SettingsPanel settings={settings} onSettingsChange={updateSettings} updater={updater} busy={generating || queueRunning} />}
          </div>
        </div>
      </main>
    </div>
    </FavoritesContext>
  );
}
