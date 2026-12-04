import { Box, ChevronRight, SlidersHorizontal } from "lucide-react";
import type { Page } from "@/App";
import { FavoriteSeedPicker } from "@/components/FavoriteSeedPicker";
import { Field, SimpleSelect } from "@/components/formFields";
import { Section } from "@/components/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useFavorites, seedForVoice } from "@/lib/favorites";
import type { GenerateForm } from "@/lib/generateForm";
import { t } from "@/lib/i18n";
import { languagesFor, SPEAKERS, VARIANTS, type Variant } from "@/lib/qwen";
import type { Reference } from "@/lib/references";

type Props = {
  form: GenerateForm;
  onFormChange: (update: (f: GenerateForm) => GenerateForm) => void;
  references: Reference[];
  model: string;
  onNavigate: (p: Page) => void;
  /** Opens the advanced options drawer. */
  onOpenAdvanced: () => void;
};

/** Mode tabs plus the voice for that mode (reference, preset speaker + style, or design description). */
export function VoiceFields({ form, onFormChange, references, model, onNavigate, onOpenAdvanced }: Props) {
  const s = t();
  const g = s.generate;
  const { variant } = form;
  const set = (patch: Partial<GenerateForm>) => onFormChange((f) => ({ ...f, ...patch }));
  const { favorites } = useFavorites();
  const selectedRef = references.find((r) => String(r.id) === form.refId);

  function changeVariant(v: Variant) {
    // Dialects only exist for CustomVoice.
    onFormChange((f) => ({
      ...f,
      variant: v,
      language: languagesFor(v).some(([id]) => id === f.language) ? f.language : "auto",
    }));
  }

  return (
    <Section
      title={g.voice}
      description={s.variants[variant].description}
      action={
        <Button variant="outline" size="sm" onClick={onOpenAdvanced}>
          <SlidersHorizontal className="size-4" />
          {g.advanced}
        </Button>
      }
    >
      <Tabs value={variant} onValueChange={(v) => changeVariant(v as Variant)}>
        <TabsList className="w-full">
          {VARIANTS.map((v) => (
            <TabsTrigger key={v} value={v}>
              {s.variants[v].label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {/* Full model id under the mode tabs; it's too long for the header. */}
      <button
        type="button"
        onClick={() => onNavigate("settings")}
        title={g.changeModel}
        className="-mt-2 flex min-w-0 items-center gap-1.5 justify-self-start text-xs text-muted-foreground hover:text-foreground"
      >
        <Box className="size-3.5 shrink-0" />
        <span className="truncate font-mono">{model}</span>
      </button>

      {variant === "base" &&
        (references.length === 0 ? (
          <button
            type="button"
            onClick={() => onNavigate("voices")}
            className="flex items-center justify-between rounded-lg border border-dashed px-4 py-3 text-left text-sm hover:bg-muted/50"
          >
            <span>
              <span className="font-medium">{g.noVoices}</span>{" "}
              <span className="text-muted-foreground">{g.addOne}</span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </button>
        ) : (
          <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-4">
              <Field label={g.referenceVoice}>
                <SimpleSelect
                  value={form.refId}
                  onChange={(refId) => onFormChange((f) => seedForVoice(f, { ...f, refId }, favorites))}
                  placeholder={form.refId ? g.voiceGone : g.pickVoice}
                  options={references.map((r) => [String(r.id), r.name] as const)}
                />
              </Field>
              <Field label={s.favorites.picker}>
                <FavoriteSeedPicker form={form} onFormChange={onFormChange} />
              </Field>
            </div>
            {selectedRef && (
              <p className="line-clamp-2 text-xs text-muted-foreground italic">«{selectedRef.refText}»</p>
            )}
          </div>
        ))}

      {variant === "custom_voice" && (
        <div className="grid grid-cols-2 gap-4">
          <Field label={g.voice}>
            <SimpleSelect
              value={form.speaker}
              onChange={(speaker) => onFormChange((f) => seedForVoice(f, { ...f, speaker }, favorites))}
              placeholder={g.pickVoice}
              options={SPEAKERS.map((sp) => [sp.id, `${sp.id.replace("_", " ")} · ${s.languages[sp.lang]}`] as const)}
            />
          </Field>
          <Field label={s.favorites.picker}>
            <FavoriteSeedPicker form={form} onFormChange={onFormChange} />
          </Field>
          <div className="col-span-2">
          <Field label={g.style} htmlFor="style">
            <Input
              id="style"
              placeholder={g.stylePlaceholder}
              value={form.styleInstruct}
              onChange={(e) => set({ styleInstruct: e.target.value })}
            />
          </Field>
          </div>
        </div>
      )}

      {variant === "voice_design" && (
        <Field label={g.description} htmlFor="design">
          <Textarea
            id="design"
            rows={3}
            placeholder={g.descriptionPlaceholder}
            value={form.voiceDescription}
            onChange={(e) => set({ voiceDescription: e.target.value })}
          />
        </Field>
      )}
    </Section>
  );
}
