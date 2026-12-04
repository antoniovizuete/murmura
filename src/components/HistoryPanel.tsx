import { useState } from "react";
import { ask } from "@tauri-apps/plugin-dialog";
import { Download, History, RotateCcw, Scissors, Trash2 } from "lucide-react";
import { AudioTrimmer } from "@/components/AudioTrimmer";
import { FavoriteSeedButton } from "@/components/FavoriteSeedButton";
import { deleteFavoriteSeed, favoritesFor, useFavorites } from "@/lib/favorites";
import { MiniPlayer } from "@/components/MiniPlayer";
import { Section } from "@/components/Section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  deleteGenerations,
  durationSeconds,
  formatDuration,
  generationAudio,
  replaceGenerationAudio,
  saveGeneration,
  saveGenerationsToFolder,
  type Generation,
} from "@/lib/generations";
import { t } from "@/lib/i18n";
import type { Variant } from "@/lib/qwen";

type Props = { generations: Generation[]; onChange: () => Promise<void>; onRestore: (g: Generation) => void };

const variantLabel = (v: string) => t().variants[v as Variant]?.label ?? v;

export function HistoryPanel({ generations, onChange, onRestore }: Props) {
  const s = t();
  const h = s.history;
  const { favorites } = useFavorites();
  const dateFormat = new Intl.DateTimeFormat(s.dateLocale, { dateStyle: "short", timeStyle: "short" });
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [status, setStatus] = useState("");
  const [trimming, setTrimming] = useState<Generation | null>(null);

  // Ignore selections of rows that no longer exist.
  const chosen = generations.filter((g) => selected.has(g.id));
  const allSelected = generations.length > 0 && chosen.length === generations.length;

  function toggle(id: number, on: boolean) {
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function run(action: () => Promise<string | null | void>) {
    setStatus("");
    try {
      const message = await action();
      if (message) setStatus(message);
    } catch (e) {
      setStatus(s.common.error(e instanceof Error ? e.message : String(e)));
    }
  }

  const downloadOne = (g: Generation) =>
    run(async () => {
      const path = await saveGeneration(g);
      return path && s.common.savedAt(path);
    });

  const downloadChosen = () =>
    run(async () => {
      const dir = await saveGenerationsToFolder(chosen);
      return dir && h.savedMany(chosen.length, dir);
    });

  const remove = (gs: Generation[]) =>
    run(async () => {
      const favs = favoritesFor(gs, favorites);
      const question = favs.length ? h.confirmDeleteFavorites(gs.length, favs.map((f) => f.label || f.seed)) : h.confirmDelete(gs.length);
      if (!(await ask(question, { kind: "warning" }))) return;
      await deleteGenerations(gs.map((g) => g.id));
      for (const f of favs) await deleteFavoriteSeed(f.id);
      setSelected((s) => new Set([...s].filter((id) => !gs.some((g) => g.id === id))));
      if (trimming && gs.some((g) => g.id === trimming.id)) setTrimming(null);
      await onChange();
    });

  if (generations.length === 0) {
    return (
      <Section title={h.title}>
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-10 text-center">
          <History className="size-6 text-muted-foreground" />
          <p className="text-sm font-medium">{h.empty}</p>
          <p className="text-sm text-muted-foreground">{h.emptyHint}</p>
        </div>
      </Section>
    );
  }

  return (
    <>
      {trimming && (
        <AudioTrimmer
          key={trimming.id}
          title={h.trimTitle}
          note={`«${trimming.text}»`}
          load={() => generationAudio(trimming.id).then((b) => b.arrayBuffer())}
          onSave={async (wav) => {
            await replaceGenerationAudio(trimming.id, wav);
            await onChange();
          }}
          onClose={() => setTrimming(null)}
        />
      )}
      <Section
        title={h.title}
        description={h.total(generations.length)}
        action={
          chosen.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground tabular-nums">{h.selected(chosen.length)}</span>
              <Button variant="outline" size="sm" onClick={downloadChosen}>
                <Download className="size-4" />
                {s.common.download}
              </Button>
              <Button variant="outline" size="sm" className="text-destructive" onClick={() => remove(chosen)}>
                <Trash2 className="size-4" />
                {s.common.delete}
              </Button>
            </div>
          )
        }
      >
        {status && <p className="truncate text-xs text-muted-foreground">{status}</p>}
        <div className="rounded-lg border">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    aria-label={h.selectAll}
                    checked={allSelected ? true : chosen.length > 0 ? "indeterminate" : false}
                    onCheckedChange={(c) => setSelected(c === true ? new Set(generations.map((g) => g.id)) : new Set())}
                  />
                </TableHead>
                <TableHead className="w-32">{h.date}</TableHead>
                <TableHead>{h.text}</TableHead>
                <TableHead className="w-14 text-right">{h.duration}</TableHead>
                <TableHead className="w-28">{h.listen}</TableHead>
                <TableHead className="w-36 text-right">
                  <span className="sr-only">{h.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {generations.map((g) => (
                <TableRow key={g.id} data-state={selected.has(g.id) ? "selected" : undefined}>
                  <TableCell>
                    <Checkbox
                      aria-label={h.select(g.id)}
                      checked={selected.has(g.id)}
                      onCheckedChange={(c) => toggle(g.id, c === true)}
                    />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums">
                    {dateFormat.format(new Date(g.createdAt))}
                  </TableCell>
                  <TableCell>
                    <p className="truncate" title={g.text}>
                      {g.text}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                        {variantLabel(g.variant)}
                      </Badge>
                      <span className="truncate">{g.voice}</span>
                    </p>
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                    {formatDuration(durationSeconds(g.bytes))}
                  </TableCell>
                  <TableCell>
                    {/* Keyed by size so a trimmed audio is reloaded. */}
                    <MiniPlayer
                      key={`${g.id}-${g.bytes}`}
                      load={() => generationAudio(g.id)}
                      label={h.play(g.id)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <FavoriteSeedButton generation={g} />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={h.restore}
                        title={g.params ? h.restore : h.noParams}
                        disabled={!g.params}
                        onClick={() => onRestore(g)}
                      >
                        <RotateCcw className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={s.common.trim}
                        title={s.common.trim}
                        onClick={() => setTrimming(g)}
                      >
                        <Scissors className="size-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="size-8" aria-label={s.common.download} onClick={() => downloadOne(g)}>
                        <Download className="size-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="size-8" aria-label={s.common.delete} onClick={() => remove([g])}>
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Section>
    </>
  );
}
