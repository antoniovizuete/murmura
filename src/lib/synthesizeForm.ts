import { randomSeed, type GenerateForm } from "./generateForm";
import type { NewGeneration } from "./generations";
import { t } from "./i18n";
import { buildSpeechRequest } from "./qwen";
import { referenceAudioPath, type Reference } from "./references";
import { synthesize } from "./speech";

export type SynthContext = { model: string; reference?: Reference };

/** Server request body for a form; `refAudioPath` is the cached reference file (base only). */
export function speechBody(form: GenerateForm, ctx: SynthContext, refAudioPath?: string): Record<string, unknown> {
  return buildSpeechRequest({
    variant: form.variant,
    model: ctx.model,
    text: form.text,
    language: form.language,
    refAudioPath,
    refText: form.useTranscript ? ctx.reference?.refText : undefined,
    speaker: form.speaker,
    instruct: form.variant === "voice_design" ? form.voiceDescription : form.styleInstruct,
    sampling: form.sampling,
    stream: form.stream,
    streamingInterval: Number(form.streamingInterval),
  });
}

/** History/take metadata; `params` stores the exact form so it can be restored. */
export function generationMeta(form: GenerateForm, ctx: SynthContext): NewGeneration {
  const g = t().generate;
  const voice =
    form.variant === "base"
      ? (ctx.reference?.name ?? g.cloneVoiceName)
      : form.variant === "custom_voice"
        ? form.speaker
        : g.designedVoiceName;
  return { text: form.text.trim(), variant: form.variant, voice, model: ctx.model, params: JSON.stringify(form) };
}

/** Non-streaming synthesis of one form; an empty seed is replaced by a random one (stored in the meta). */
export async function synthesizeForm(
  form: GenerateForm,
  ctx: SynthContext & { serverUrl: string },
  signal?: AbortSignal,
): Promise<{ blob: Blob; meta: NewGeneration }> {
  if (form.variant === "base" && !ctx.reference) throw new Error(t().errors.noReference);
  const used: GenerateForm = {
    ...form,
    stream: false,
    sampling: { ...form.sampling, seed: form.sampling.seed?.trim() || String(randomSeed()) },
  };
  const refAudioPath = ctx.reference ? await referenceAudioPath(ctx.reference.id) : undefined;
  const blob = await synthesize(ctx.serverUrl, speechBody(used, ctx, refAudioPath), signal);
  return { blob, meta: generationMeta(used, ctx) };
}
