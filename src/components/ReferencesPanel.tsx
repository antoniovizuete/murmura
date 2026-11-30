import { useRef, useState } from "react";
import { ask, open } from "@tauri-apps/plugin-dialog";
import { FileAudio, FolderOpen, Mic, Pencil, Plus, Save, Scissors, Trash2 } from "lucide-react";
import { AudioTrimmer } from "@/components/AudioTrimmer";
import { Section } from "@/components/Section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  addReference,
  deleteReference,
  referenceAudio,
  replaceReferenceAudio,
  updateReference,
  type Reference,
} from "@/lib/references";
import { cn } from "@/lib/utils";

type Props = { references: Reference[]; onReferencesChange: () => Promise<void> };

const fileName = (path: string) => path.split("/").pop() ?? path;

export function ReferencesPanel({ references, onReferencesChange }: Props) {
  const [name, setName] = useState("");
  const [refText, setRefText] = useState("");
  const [audioPath, setAudioPath] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Reference | null>(null);
  const [trimming, setTrimming] = useState<Reference | null>(null);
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
      if (await ask(`¿Borrar la voz «${r.name}»? No se puede deshacer.`, { kind: "warning" })) {
        await deleteReference(r.id);
        if (editing?.id === r.id) resetForm();
        if (trimming?.id === r.id) setTrimming(null);
      }
    });

  return (
    <>
      <Section title="Biblioteca" description="Se guardan en una base de datos local, con el audio incluido.">
        {references.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-10 text-center">
            <Mic className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Aún no hay voces</p>
            <p className="text-sm text-muted-foreground">Añade un audio de 5 a 15 segundos con su transcripción.</p>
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
                <Button variant="ghost" size="icon" aria-label={`Recortar ${r.name}`} title="Recortar audio" onClick={() => setTrimming(r)}>
                  <Scissors className="size-4" />
                </Button>
                <Button variant="ghost" size="icon" aria-label={`Editar ${r.name}`} title="Editar" onClick={() => edit(r)}>
                  <Pencil className="size-4" />
                </Button>
                <Button variant="ghost" size="icon" aria-label={`Borrar ${r.name}`} title="Borrar" onClick={() => remove(r)}>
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
          title={`Recortar «${trimming.name}»`}
          note="Si quitas palabras, edita después la transcripción para que coincida con lo que queda."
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
          title={editing ? `Editar «${editing.name}»` : "Nueva voz"}
          description="La transcripción debe coincidir exactamente con lo que se oye."
        >
          <div className="grid grid-cols-1 gap-2">
            <Label htmlFor="ref-name">Nombre</Label>
            <Input id="ref-name" placeholder="p. ej. Marta" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-2">
            <Label>{editing ? "Sustituir audio (opcional)" : "Audio (wav o mp3)"}</Label>
            <div className="flex gap-2">
              <Input readOnly value={audioPath ? fileName(audioPath) : ""} 
                placeholder={
                  editing ? `Se mantiene el audio actual (${editing.format.toUpperCase()})` : "Ningún fichero seleccionado"
                }
              />
              <Button variant="outline" onClick={pickAudio}>
                <FolderOpen className="size-4" />
                Elegir…
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2">
            <Label htmlFor="ref-text">Transcripción</Label>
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
                Cancelar
              </Button>
            )}
            <Button onClick={save} disabled={!name.trim() || !refText.trim() || (!editing && !audioPath)}>
              {editing ? <Save className="size-4" /> : <Plus className="size-4" />}
              {editing ? "Guardar cambios" : "Guardar voz"}
            </Button>
          </div>
        </Section>
      </div>
    </>
  );
}
