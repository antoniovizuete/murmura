import { useCallback, useEffect, useState } from "react";
import { AudioLines, Download, FolderOpen, History, Library, Loader2, PanelLeftClose, PanelLeftOpen, RefreshCw, Settings2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GeneratePanel } from "@/components/GeneratePanel";
import { HistoryPanel } from "@/components/HistoryPanel";
import { ProjectsPanel } from "@/components/ProjectsPanel";
import { ReferencesPanel } from "@/components/ReferencesPanel";
import { SettingsPanel, type SettingsTab } from "@/components/SettingsPanel";
import { UpdateBanner } from "@/components/UpdateBanner";
import { useRuntime } from "@/hooks/useRuntime";
import { useUpdater } from "@/hooks/useUpdater";
import { FavoritesContext, listFavoriteSeeds, type FavoriteSeed } from "@/lib/favorites";
import { DEFAULT_FORM, parseParams, type GenerateForm } from "@/lib/generateForm";
import { listGenerations, type Generation } from "@/lib/generations";
import { resolveLocale, setLocale, t } from "@/lib/i18n";
import { IS_WINDOWS } from "@/lib/platform";
import { MODELS } from "@/lib/qwen";
import { listReferences, type Reference } from "@/lib/references";
import { loadSettings, saveSettings, type Settings } from "@/lib/settings";
import { setTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import logo from "@/assets/logo.png";

const MENU_KEY = "murmura.menu";

export type Page = "generate" | "projects" | "history" | "voices" | "settings";

const PAGES: { id: Page; icon: LucideIcon }[] = [
  { id: "generate", icon: AudioLines },
  { id: "projects", icon: FolderOpen },
  { id: "history", icon: History },
  { id: "voices", icon: Library },
  { id: "settings", icon: Settings2 },
];

function initialSettings() {
  const s = loadSettings();
  setLocale(resolveLocale(s.language));
  return s;
}

export default function App() {
  const [page, setPage] = useState<Page>("generate");
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(MENU_KEY) === "collapsed");
  const toggleCollapsed = () =>
    setCollapsed((c) => {
      localStorage.setItem(MENU_KEY, c ? "expanded" : "collapsed");
      return !c;
    });
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("engine");
  const openSettings = (tab: SettingsTab) => {
    setSettingsTab(tab);
    setPage("settings");
  };
  // Pages link to Settings when the server is down, so land on the engine tab.
  const navigate = (p: Page) => (p === "settings" ? openSettings("engine") : setPage(p));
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
  // An update found, or one whose install failed (so it can be retried).
  const updatePending =
    updater.state.kind === "available" || updater.state.kind === "installing" || updater.state.kind === "error"
      ? updater.state.update
      : undefined;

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
    setTheme(next.theme);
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
  const busy = generating || queueRunning;

  return (
    <FavoritesContext value={{ favorites, reload: refreshFavorites }}>
    <div className="flex h-screen overflow-hidden bg-background text-foreground select-none">
      <aside className={cn("flex shrink-0 flex-col border-r bg-muted/40 transition-[width]", collapsed ? "w-20" : "w-56")}>
        {/* Overlay title bar: leave room for the traffic lights and let the strip drag the window. Collapsed, w-20 still fits the three of them. */}
        <div data-tauri-drag-region className={cn("shrink-0", IS_WINDOWS ? "h-4" : "h-12")} />
        <div className={cn("flex items-center gap-2 pb-4", collapsed ? "justify-center" : "px-4")}>
          <img src={logo} alt="" className="size-8" title={collapsed && updater.version ? `Murmura v${updater.version}` : undefined} />
          {!collapsed && (
            <div className="leading-tight">
              <p className="text-sm font-semibold">Murmura</p>
              {updater.version && <p className="text-xs text-muted-foreground tabular-nums">v{updater.version}</p>}
            </div>
          )}
        </div>

        <nav className="grid gap-0.5 px-2">
          {PAGES.map(({ id, icon: Icon }) => {
            const spinning = (id === "generate" && generating) || (id === "projects" && queueRunning);
            const dot = id === "settings" && (!runtime.serverUp || updatePending);
            const count = id === "voices" ? references.length : id === "history" ? generations.length : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setPage(id)}
                aria-current={page === id ? "page" : undefined}
                aria-label={collapsed ? s.app.pages[id].label : undefined}
                title={collapsed ? s.app.pages[id].label : undefined}
                className={cn(
                  "relative flex items-center gap-2.5 rounded-md py-1.5 text-sm transition-colors",
                  collapsed ? "justify-center px-0" : "px-2.5",
                  page === id
                    ? "bg-background font-medium text-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
                )}
              >
                {collapsed && spinning ? <Loader2 className="size-4 animate-spin" aria-label={s.app.generating} /> : <Icon className="size-4" />}
                {!collapsed && s.app.pages[id].label}
                {!collapsed && spinning && (
                  <Loader2 className="ml-auto size-3.5 animate-spin text-muted-foreground" aria-label={s.app.generating} />
                )}
                {dot && (
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      collapsed ? "absolute top-1 right-2" : "ml-auto",
                      runtime.serverUp ? "bg-primary" : "bg-red-500",
                    )}
                    aria-label={runtime.serverUp ? s.updates.available(updatePending!.version) : s.app.serverDown}
                  />
                )}
                {!collapsed && count > 0 && <span className="ml-auto text-xs text-muted-foreground tabular-nums">{count}</span>}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto grid gap-1 px-2 pb-2">
          {updatePending ? (
            <Button
              size={collapsed ? "icon" : "sm"}
              className={cn(!collapsed && "justify-start")}
              disabled={busy || updater.state.kind === "installing"}
              aria-label={s.updates.updateTo(updatePending.version)}
              title={busy ? s.updates.busy : s.updates.updateTo(updatePending.version)}
              onClick={() => void updater.install(updatePending)}
            >
              {updater.state.kind === "installing" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              {!collapsed && s.updates.updateTo(updatePending.version)}
            </Button>
          ) : (
            <button
              type="button"
              aria-label={s.updates.check}
              title={s.updates.check}
              className={cn(
                "flex items-center gap-2 rounded-md py-1.5 text-left text-xs text-muted-foreground hover:text-foreground",
                collapsed ? "justify-center" : "px-2.5",
              )}
              onClick={() => {
                openSettings("app");
                void updater.checkNow();
              }}
            >
              <RefreshCw className={cn("size-3.5", updater.state.kind === "checking" && "animate-spin")} />
              {!collapsed && s.updates.check}
            </button>
          )}
        </div>
        {/* Collapsed, h-18 matches the Generate action bar so both top borders line up. */}
        <div className={cn("flex shrink-0 items-center border-t", collapsed ? "h-18 flex-col justify-center gap-1" : "pr-2")}>
          <button
            type="button"
            onClick={() => openSettings("engine")}
            title={collapsed ? (runtime.serverUp ? s.app.serverUp : s.app.serverDown) : undefined}
            aria-label={runtime.serverUp ? s.app.serverUp : s.app.serverDown}
            className={cn(
              "flex flex-1 items-center gap-2 text-left text-xs text-muted-foreground hover:text-foreground",
              collapsed ? "justify-center p-2" : "px-4 py-3",
            )}
          >
            <span className={cn("size-2 rounded-full", runtime.serverUp ? "bg-emerald-500" : "bg-red-500")} aria-hidden />
            {!collapsed && (runtime.serverUp ? s.app.serverUp : s.app.serverDown)}
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground"
            aria-label={collapsed ? s.app.expandMenu : s.app.collapseMenu}
            title={collapsed ? s.app.expandMenu : s.app.collapseMenu}
            aria-expanded={!collapsed}
            onClick={toggleCollapsed}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </Button>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <UpdateBanner updater={updater} busy={busy} />
        <header data-tauri-drag-region className={cn("shrink-0 border-b px-8 pb-4", IS_WINDOWS ? "pt-6" : "pt-10")}>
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
            onNavigate={navigate}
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
            onNavigate={navigate}
            visible={page === "projects"}
          />
        </div>
        <div className={page === "generate" || page === "projects" ? "hidden" : "flex-1 overflow-y-auto select-text"}>
          <div className="mx-auto grid max-w-3xl grid-cols-1 gap-6 px-8 py-6">
            {page === "history" && (
              <HistoryPanel generations={generations} onChange={refreshGenerations} onRestore={restore} />
            )}
            {page === "voices" && <ReferencesPanel references={references} onReferencesChange={refresh} />}
            {page === "settings" && <SettingsPanel
                settings={settings}
                onSettingsChange={updateSettings}
                runtime={runtime}
                updater={updater}
                busy={busy}
                tab={settingsTab}
                onTabChange={setSettingsTab}
              />}
          </div>
        </div>
      </main>
    </div>
    </FavoritesContext>
  );
}
