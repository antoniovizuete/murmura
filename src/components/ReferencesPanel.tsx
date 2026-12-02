import { useRef, useState } from "react";
import { ask, open, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { Download, FileAudio, FolderOpen, Mic, Pencil, Plus, Save, Scissors, Trash2, Upload } from "lucide-react";
import { AudioTrimmer } from "@/components/AudioTrimmer";
import { Section } from "@/components/Section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  const formRef = useRef<HTMLDivElement>(null);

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
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const save = () =>
    run(async () => {
      if (editing) await updateReference(editing.id, name, refText, audioPath || null);
      else await addReference(name, refText, audioPath);
      resetForm();
    });

  const remove = (r: Reference) =>
    run(async () => {
      if (await ask(v.confirmDelete(r.name), { kind: "warning" })) {
        await deleteReference(r.id);
        if (editing?.id === r.id) resetForm();
        if (trimming?.id === r.id) setTrimming(null);
      }
    });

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
            {references.map((r) => (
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
      </Section>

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

      <div ref={formRef} className="scroll-mt-6">
        <Section
          title={editing ? v.editNamed(editing.name) : v.newVoice}
          description={v.transcriptMustMatch}
        >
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
            {editing && (
              <Button variant="outline" onClick={resetForm}>
                {s.common.cancel}
              </Button>
            )}
            <Button onClick={save} disabled={!name.trim() || !refText.trim() || (!editing && !audioPath)}>
              {editing ? <Save className="size-4" /> : <Plus className="size-4" />}
              {editing ? v.saveChanges : v.saveVoice}
            </Button>
          </div>
        </Section>
      </div>
    </>
  );
}
