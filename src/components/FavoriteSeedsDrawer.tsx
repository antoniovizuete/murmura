import { useEffect } from "react";
import { Star, Trash2, X } from "lucide-react";
import { MiniPlayer } from "@/components/MiniPlayer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  deleteFavoriteSeed,
  favoritesOf,
  renameFavoriteSeed,
  setDefaultFavoriteSeed,
  useFavorites,
} from "@/lib/favorites";
import { generationAudio } from "@/lib/generations";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Props = { voice: string; name: string; onClose: () => void };

/** Right-hand drawer with one voice's favourite seeds: listen, rename, set the default, delete. */
export function FavoriteSeedsDrawer({ voice, name, onClose }: Props) {
  const f = t().favorites;
  const { favorites, reload } = useFavorites();
  const favs = favoritesOf(favorites, voice);
  const act = (action: Promise<void>) => void action.then(reload);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside
      aria-label={f.titleFor(name)}
      className="fixed inset-y-0 right-0 z-40 flex w-80 flex-col border-l bg-background shadow-xl"
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-2">
        <Button variant="ghost" size="icon" className="size-8" aria-label={t().common.close} title={t().common.close} onClick={onClose}>
          <X className="size-4" />
        </Button>
        <span className="truncate text-sm font-medium">{f.titleFor(name)}</span>
      </div>
      <div className="grid flex-1 content-start gap-3 overflow-y-auto p-4 select-text">
        <p className="text-xs text-muted-foreground">{f.description}</p>
        {favs.length === 0 ? (
          <p className="text-sm text-muted-foreground">{f.empty}</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {favs.map((fav) => (
              <li key={fav.id} className="grid gap-1.5 p-2">
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    aria-pressed={fav.isDefault}
                    title={fav.isDefault ? f.unsetDefault : f.setDefault}
                    aria-label={fav.isDefault ? f.unsetDefault : f.setDefault}
                    onClick={() => act(setDefaultFavoriteSeed(fav.id, !fav.isDefault))}
                  >
                    <Star className={cn("size-4", fav.isDefault && "fill-amber-400 text-amber-500")} />
                  </Button>
                  <Input
                    // Remount when renamed elsewhere so the uncontrolled value follows.
                    key={fav.label}
                    className="h-8"
                    aria-label={f.label(fav.seed)}
                    placeholder={f.labelPlaceholder}
                    defaultValue={fav.label}
                    onBlur={(e) => e.target.value.trim() !== fav.label && act(renameFavoriteSeed(fav.id, e.target.value))}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    aria-label={f.remove(fav.seed)}
                    title={f.remove(fav.seed)}
                    onClick={() => act(deleteFavoriteSeed(fav.id))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <div className="flex items-center gap-2 pl-9">
                  {fav.generationId !== null ? (
                    <MiniPlayer
                      load={() => generationAudio(fav.generationId!)}
                      label={f.play(fav.seed)}
                      className="flex-1"
                      barClassName="w-auto flex-1"
                    />
                  ) : (
                    <span className="flex-1 text-xs text-muted-foreground" title={f.noSampleHint}>
                      {f.noSample}
                    </span>
                  )}
                  <span className="text-xs text-muted-foreground tabular-nums">seed {fav.seed}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
