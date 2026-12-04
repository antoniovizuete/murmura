import { useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { addFavoriteSeed, deleteFavoriteSeed, favoriteTarget, useFavorites } from "@/lib/favorites";
import type { Generation } from "@/lib/generations";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Star for a take: asks a name to save its seed as a favourite of its voice, or removes it. */
export function FavoriteSeedButton({ generation, className }: { generation: Generation; className?: string }) {
  const f = t().favorites;
  const { favorites, reload } = useFavorites();
  const [naming, setNaming] = useState(false);
  const [label, setLabel] = useState("");
  const target = favoriteTarget(generation);
  if (!target) return null;
  const existing = favorites.find((x) => x.voice === target.voice && x.seed === target.seed);
  const title = existing ? f.unmark(existing.label || target.seed) : f.mark(target.seed);

  async function save() {
    if (!label.trim()) return;
    await addFavoriteSeed(target!.voice, target!.seed, label, generation.id);
    setNaming(false);
    await reload();
  }

  const star = (
    <Button
      variant="ghost"
      size="icon"
      className={cn("size-8", className)}
      aria-label={title}
      aria-pressed={!!existing}
      title={title}
      onClick={existing ? () => void deleteFavoriteSeed(existing.id).then(reload) : undefined}
    >
      <Star className={cn("size-4", existing && "fill-amber-400 text-amber-500")} />
    </Button>
  );
  if (existing) return star;

  return (
    <Popover
      open={naming}
      onOpenChange={(o) => {
        setNaming(o);
        setLabel("");
      }}
    >
      <PopoverTrigger asChild>{star}</PopoverTrigger>
      <PopoverContent align="end" side="top">
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label htmlFor={`fav-${generation.id}`} className="text-sm font-medium">
            {f.nameIt(target.seed)}
          </label>
          <Input
            id={`fav-${generation.id}`}
            autoFocus
            placeholder={f.labelPlaceholder}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <Button type="submit" size="sm" disabled={!label.trim()}>
            <Star className="size-4" />
            {f.save}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
