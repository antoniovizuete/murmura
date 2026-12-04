import { useState } from "react";
import { ask, open, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { Download, FileAudio, Search, Star, FolderOpen, Mic, Pencil, Plus, Save, Scissors, Trash2, Upload } from "lucide-react";
import { AudioTrimmer } from "@/components/AudioTrimmer";
import { FavoriteSeedsDrawer } from "@/components/FavoriteSeedsDrawer";
import { Section } from "@/components/Section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/lib/i18n";
import {
  addReference,
  deleteReference,
  exportReferences,
  importReferences,
  referenceAudio,
  replaceReferenceAudio,
  updateReference,
  VOICES_EXT,
  type Reference,
} from "@/lib/references";
import { favoritesOf, matchesQuery, useFavorites } from "@/lib/favorites";
import { cn } from "@/lib/utils";

type Props = { references: Reference[]; onReferencesChange: () => Promise<void> };

const fileName = (path: string) => path.split("/").pop() ?? path;

export function ReferencesPanel({ references, onReferencesChange }: Props) {
  const s = t();
  const v = s.voices;
  const [name, setName] = useState("");
  const [refText, setRefText] = useState("");
  const [audioPath, setAudioPath] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Reference | null>(null);
  const [trimming, setTrimming] = useState<Reference | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const { favorites } = useFavorites();
  const [favOpen, setFavOpen] = useState<{ voice: string; name: string } | null>(null);
  const [query, setQuery] = useState("");
  const speakerVoices = [...new Set(favorites.map((f) => f.voice).filter((v) => v.startsWith("speaker:")))].filter((v) =>
    matchesQuery(v.slice("speaker:".length).replace("_", " "), query),
  );
  const shownRefs = references.filter((r) => matchesQuery(r.name, query) || matchesQuery(r.refText, query));

  /** Yellow star that opens the drawer; only for voices with favourites. */
  const favButton = (voice: string, name: string) => {
    const n = favoritesOf(favorites, voice).length;
    return (
      n > 0 && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`${s.favorites.titleFor(name)}: ${s.favorites.open(n)}`}
          title={s.favorites.open(n)}
          aria-expanded={favOpen?.voice === voice}
          onClick={() => setFavOpen(favOpen?.voice === voice ? null : { voice, name })}
        >
          <Star className="size-4 fill-amber-400 text-amber-500" />
        </Button>
      )
    );
  };

  async function run(action: () => Promise<void>) {
    setError("");
    try {
      await action();
      await onReferencesChange();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function pickAudio() {
    const path = await open({ multiple: false, filters: [{ name: "Audio", extensions: ["wav", "mp3"] }] });
    if (path) setAudioPath(path);
  }

  function resetForm() {
    setFormOpen(false);
    setEditing(null);
    setName("");
    setRefText("");
    setAudioPath("");
    setError("");
  }

  function edit(r: Reference) {
    setEditing(r);
    setName(r.name);
    setRefText(r.refText);
    setAudioPath("");
    setError("");
    setFormOpen(true);
  }

  function create() {
    resetForm();
    setFormOpen(true);
  }

  const save = () =>
    run(async () => {
      if (editing) await updateReference(editing.id, name, refText, audioPath || null);
      else await addReference(name, refText, audioPath);
      resetForm();
    });

  const remove = (r: Reference) =>
    transfer(async () => {
      if (await ask(v.confirmDelete(r.name), { kind: "warning" })) {
        await deleteReference(r.id);
        await onReferencesChange();
        if (favOpen?.voice === `ref:${r.id}`) setFavOpen(null);
        if (trimming?.id === r.id) setTrimming(null);
      }
      return null;
    });

  /** Runs a library action; its message or error shows under the library header. */
  async function transfer(action: () => Promise<string | null>) {
    setNotice(null);
    try {
      const text = await action();
      if (text) setNotice({ text });
    } catch (e) {
      setNotice({ text: e instanceof Error ? e.message : String(e), error: true });
    }
  }

  const filters = [{ name: v.voicesFile, extensions: [VOICES_EXT] }];

  const exportAll = () =>
    transfer(async () => {
      const path = await saveDialog({ defaultPath: `murmura-voices.${VOICES_EXT}`, filters });
      return path ? v.exported(await exportReferences(path), path) : null;
    });

  const importFile = () =>
    transfer(async () => {
      const path = await open({ multiple: false, filters });
      if (!path) return null;
      const { imported, skipped } = await importReferences(path);
      await onReferencesChange();
      return v.imported(imported, skipped);
    });

  return (
    <>
      <Section
        title={v.library}
        description={v.libraryDescription}
        action={
          <div className="flex gap-2">
            <Button size="sm" onClick={create}>
              <Plus className="size-4" />
              {v.newVoice}
            </Button>
            <Button variant="outline" size="sm" onClick={importFile}>
              <Upload className="size-4" />
              {v.import}
            </Button>
            <Button variant="outline" size="sm" onClick={exportAll} disabled={references.length === 0}>
              <Download className="size-4" />
              {v.export}
            </Button>
          </div>
        }
      >
        {references.length > 0 && (
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              className="pl-8"
              placeholder={v.search}
              aria-label={v.search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}
        {notice && (
          <p role={notice.error ? "alert" : "status"} className={cn("text-sm", notice.error ? "text-destructive" : "text-muted-foreground")}>
            {notice.text}
          </p>
        )}
        {references.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-10 text-center">
            <Mic className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium">{v.empty}</p>
            <p className="text-sm text-muted-foreground">{v.emptyHint}</p>
          </div>
        ) : (
          <ul className="divide-y rounded-lg border">
            {shownRefs.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">{v.noMatches}</li>}
            {shownRefs.map((r) => (
              <li key={r.id} className={cn("flex items-center gap-3 px-4 py-3", editing?.id === r.id && "bg-muted/50")}>
                <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
                  <FileAudio className="size-4 text-muted-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {r.name}
                    <Badge variant="secondary" className="uppercase">
                      {r.format}
                    </Badge>
                  </p>
                  <p className="truncate text-sm text-muted-foreground">{r.refText}</p>
                </div>
                {favButton(`ref:${r.id}`, r.name)}
                <Button variant="ghost" size="icon" aria-label={v.trimNamed(r.name)} title={v.trimAudio} onClick={() => setTrimming(r)}>
                  <Scissors className="size-4" />
                </Button>
                <Button variant="ghost" size="icon" aria-label={v.editNamed(r.name)} title={v.edit} onClick={() => edit(r)}>
                  <Pencil className="size-4" />
                </Button>
                <Button variant="ghost" size="icon" aria-label={v.deleteNamed(r.name)} title={v.delete} onClick={() => remove(r)}>
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {speakerVoices.length > 0 && (
          <div className="grid gap-1.5">
            <p className="text-sm font-medium">{s.favorites.presetVoices}</p>
            <ul className="divide-y rounded-lg border">
              {speakerVoices.map((voice) => {
                const name = voice.slice("speaker:".length).replace("_", " ");
                return (
                  <li key={voice} className="flex items-center gap-3 px-4 py-2">
                    <span className="flex-1 text-sm">{name}</span>
                    {favButton(voice, name)}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Section>

      {favOpen && <FavoriteSeedsDrawer key={favOpen.voice} {...favOpen} onClose={() => setFavOpen(null)} />}

      {trimming && (
        <AudioTrimmer
          key={trimming.id}
          title={v.trimNamed(trimming.name)}
          note={v.trimNote}
          load={() => referenceAudio(trimming.id)}
          onSave={async (wav) => {
            await replaceReferenceAudio(trimming.id, wav);
            await onReferencesChange();
          }}
          onClose={() => setTrimming(null)}
        />
      )}

      <Dialog open={formOpen} onOpenChange={(o) => !o && resetForm()}>
        <DialogContent closeLabel={s.common.close}>
          <DialogHeader>
            <DialogTitle>{editing ? v.editNamed(editing.name) : v.newVoice}</DialogTitle>
            <DialogDescription>{v.transcriptMustMatch}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-2">
            <Label htmlFor="ref-name">{v.name}</Label>
            <Input id="ref-name" placeholder={v.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-2">
            <Label>{editing ? v.replaceAudio : v.audio}</Label>
            <div className="flex gap-2">
              <Input readOnly value={audioPath ? fileName(audioPath) : ""} 
                placeholder={
                  editing ? v.keepAudio(editing.format.toUpperCase()) : v.noFile
                }
              />
              <Button variant="outline" onClick={pickAudio}>
                <FolderOpen className="size-4" />
                {v.pick}
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2">
            <Label htmlFor="ref-text">{v.transcript}</Label>
            <Textarea id="ref-text" rows={3} value={refText} onChange={(e) => setRefText(e.target.value)} />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={resetForm}>
              {s.common.cancel}
            </Button>
            <Button onClick={save} disabled={!name.trim() || !refText.trim() || (!editing && !audioPath)}>
              {editing ? <Save className="size-4" /> : <Plus className="size-4" />}
              {editing ? v.saveChanges : v.saveVoice}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
