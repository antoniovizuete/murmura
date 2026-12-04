import { createContext, useContext } from "react";
import { invoke } from "@tauri-apps/api/core";
import { parseParams, type GenerateForm } from "./generateForm";
import type { Generation } from "./generations";

export type FavoriteSeed = {
  id: number;
  /** `ref:<reference id>` or `speaker:<name>` */
  voice: string;
  seed: string;
  label: string;
  isDefault: boolean;
  /** Sample take, to listen to it again; null once deleted. */
  generationId: number | null;
};

/** Favourites belong to a cloned or preset voice; designed voices (and no voice) have none. */
export function voiceKey(form: Pick<GenerateForm, "variant" | "refId" | "speaker">): string | null {
  if (form.variant === "base") return form.refId ? `ref:${form.refId}` : null;
  if (form.variant === "custom_voice") return form.speaker ? `speaker:${form.speaker}` : null;
  return null;
}

export const favoritesOf = (favorites: FavoriteSeed[], key: string | null) =>
  key ? favorites.filter((f) => f.voice === key) : [];

/**
 * Seed after switching from `prev`'s voice to `next`'s: the new voice's default favourite;
 * otherwise Random (empty) if the old seed was a favourite of the old voice; otherwise unchanged.
 */
export function seedForVoice(prev: GenerateForm, next: GenerateForm, favorites: FavoriteSeed[]): GenerateForm {
  const def = favoritesOf(favorites, voiceKey(next)).find((f) => f.isDefault);
  const seed = prev.sampling.seed?.trim();
  const wasFavorite = favoritesOf(favorites, voiceKey(prev)).some((f) => f.seed === seed);
  if (!def && !wasFavorite) return next;
  return { ...next, sampling: { ...next.sampling, seed: def?.seed ?? "" } };
}

/** Voice and seed a history entry was made with, if it can be a favourite. */
export function favoriteTarget(g: Generation): { voice: string; seed: string } | null {
  const form = parseParams(g.params);
  const voice = form && voiceKey(form);
  const seed = form?.sampling.seed?.trim();
  return voice && seed ? { voice, seed } : null;
}

/** Favourites whose voice and seed match any of these takes (deleting them should ask). */
export function favoritesFor(gs: Generation[], favorites: FavoriteSeed[]): FavoriteSeed[] {
  const targets = gs.map(favoriteTarget).filter((x) => x !== null);
  return favorites.filter((f) => targets.some((x) => x.voice === f.voice && x.seed === f.seed));
}

/** Older or imported favourites may have no name yet. */
export const favoriteName = (f: FavoriteSeed) => f.label || `seed ${f.seed}`;

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Case- and accent-insensitive substring match. */
export const matchesQuery = (text: string, query: string) => fold(text).includes(fold(query.trim()));

export const listFavoriteSeeds = () => invoke<FavoriteSeed[]>("list_favorite_seeds");
export const addFavoriteSeed = (voice: string, seed: string, label: string, generationId: number | null) =>
  invoke<void>("add_favorite_seed", { voice, seed, label, generationId });
export const renameFavoriteSeed = (id: number, label: string) => invoke<void>("rename_favorite_seed", { id, label });
export const setDefaultFavoriteSeed = (id: number, on: boolean) => invoke<void>("set_default_favorite_seed", { id, on });
export const deleteFavoriteSeed = (id: number) => invoke<void>("delete_favorite_seed", { id });

export const FavoritesContext = createContext<{ favorites: FavoriteSeed[]; reload: () => Promise<void> }>({
  favorites: [],
  reload: async () => {},
});
export const useFavorites = () => useContext(FavoritesContext);
