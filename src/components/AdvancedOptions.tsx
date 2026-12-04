import { Dices, Star } from "lucide-react";
import { Drawer } from "@/components/Drawer";
import { Help } from "@/components/formFields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { favoriteName, favoritesOf, useFavorites, voiceKey } from "@/lib/favorites";
import { randomSeed, type GenerateForm } from "@/lib/generateForm";
import { t } from "@/lib/i18n";
import { SAMPLING_FIELDS } from "@/lib/qwen";
import { cn } from "@/lib/utils";

type Props = {
  form: GenerateForm;
  onFormChange: (update: (f: GenerateForm) => GenerateForm) => void;
  /** Projects generate in a queue, where live streaming makes no sense. */
  streaming?: boolean;
  onClose: () => void;
};

/** Drawer with transcript, sampling and streaming options; opened from the Voice card. */
export function AdvancedOptions({ form, onFormChange, streaming = true, onClose }: Props) {
  const s = t();
  const g = s.generate;
  const { variant, sampling } = form;
  const set = (patch: Partial<GenerateForm>) => onFormChange((f) => ({ ...f, ...patch }));
  const favorites = favoritesOf(useFavorites().favorites, voiceKey(form));
  const setSeed = (seed: string) => onFormChange((s) => ({ ...s, sampling: { ...s.sampling, seed } }));

  return (
    <Drawer title={g.advanced} onClose={onClose}>
          {variant === "base" && (
            <div className="flex items-start gap-2">
              <Checkbox
                id="useTranscript"
                className="mt-0.5"
                checked={form.useTranscript}
                onCheckedChange={(c) => set({ useTranscript: c === true })}
              />
              <Label htmlFor="useTranscript" className="font-normal">
                {g.useTranscript}
              </Label>
              <Help label={g.useTranscript}>{g.useTranscriptHelp}</Help>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            {SAMPLING_FIELDS.map((f) => (
              <div key={f.key} className={cn("grid gap-2", f.key === "seed" && "col-span-2")}>
                <div className="flex items-center gap-1">
                  <Label htmlFor={f.key}>{f.label}</Label>
                  <Help label={f.label}>
                    {s.sampling[f.key].help}
                    {f.default && g.defaultValue(f.default)}
                  </Help>
                </div>
                <div className="flex gap-1.5">
                  <Input
                    id={f.key}
                    inputMode="decimal"
                    placeholder={f.key === "seed" ? g.random : f.default}
                    value={sampling[f.key] ?? ""}
                    onChange={(e) => onFormChange((s) => ({ ...s, sampling: { ...s.sampling, [f.key]: e.target.value } }))}
                  />
                  {f.key === "seed" && (
                    <Button
                      variant="outline"
                      size="icon"
                      className="shrink-0"
                      aria-label={g.randomSeed}
                      title={g.randomSeed}
                      onClick={() => setSeed(String(randomSeed()))}
                    >
                      <Dices className="size-4" />
                    </Button>
                  )}
                </div>
                {f.key === "seed" && favorites.length > 0 && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={s.favorites.title}>
                    {favorites.map((fav) => (
                      <Button
                        key={fav.id}
                        variant={sampling.seed?.trim() === fav.seed ? "secondary" : "outline"}
                        size="sm"
                        className="h-7 gap-1 px-2 text-xs"
                        title={s.favorites.use(fav.seed)}
                        aria-pressed={sampling.seed?.trim() === fav.seed}
                        onClick={() => setSeed(fav.seed)}
                      >
                        <Star className={cn("size-3", fav.isDefault && "fill-amber-400 text-amber-500")} />
                        {favoriteName(fav)}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className={cn("grid gap-3 border-t pt-4", !streaming && "hidden")}>
            <div className="flex items-center gap-2">
              <Checkbox id="stream" checked={form.stream} onCheckedChange={(c) => set({ stream: c === true })} />
              <Label htmlFor="stream" className="font-normal">
                Streaming
              </Label>
              <Help label="Streaming">{g.streamingHelp}</Help>
            </div>
            {form.stream && (
              <div className="grid gap-2">
                <div className="flex items-center gap-1">
                  <Label htmlFor="interval">{g.interval}</Label>
                  <Help label={g.intervalShort}>{g.intervalHelp}</Help>
                </div>
                <Input
                  id="interval"
                  inputMode="decimal"
                  value={form.streamingInterval}
                  onChange={(e) => set({ streamingInterval: e.target.value })}
                />
              </div>
            )}
          </div>
    </Drawer>
  );
}
