import { useState } from "react";
import { ChevronsUpDown, Dices, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { favoriteName, favoritesOf, matchesQuery, useFavorites, voiceKey } from "@/lib/favorites";
import type { GenerateForm } from "@/lib/generateForm";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const optionClass = (selected: boolean) =>
  cn(
    "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none",
    selected && "font-medium",
  );

type Props = { form: GenerateForm; onFormChange: (update: (f: GenerateForm) => GenerateForm) => void };

/** "Random" plus a searchable list of the voice's favourite seeds, by name; picking one fills the seed. */
export function FavoriteSeedPicker({ form, onFormChange }: Props) {
  const f = t().favorites;
  const favs = favoritesOf(useFavorites().favorites, voiceKey(form));
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const seed = form.sampling.seed?.trim() ?? "";
  const current = favs.find((x) => x.seed === seed);
  // Empty seed = a random one per generation; a typed seed that isn't a favourite shows as-is.
  const shownValue = !seed ? f.random : current ? favoriteName(current) : `seed ${seed}`;
  const shown = favs.filter((x) => matchesQuery(favoriteName(x), query));

  function pick(seed: string) {
    onFormChange((s) => ({ ...s, sampling: { ...s.sampling, seed } }));
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={f.picker}
          className="w-full justify-between font-normal"
        >
          <span className="truncate">{shownValue}</span>
          <ChevronsUpDown className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid w-(--radix-popover-trigger-width) gap-2 p-2">
        {favs.length > 0 && <Input autoFocus placeholder={f.search} aria-label={f.search} value={query} onChange={(e) => setQuery(e.target.value)} />}
        <ul role="listbox" aria-label={f.picker} className="grid max-h-60 overflow-y-auto">
          <li role="option" aria-selected={!seed}>
            <button type="button" className={optionClass(!seed)} onClick={() => pick("")}>
              <Dices className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{f.random}</span>
            </button>
          </li>
          {shown.map((x) => (
            <li key={x.id} role="option" aria-selected={x === current}>
              <button type="button" className={optionClass(x === current)} onClick={() => pick(x.seed)}>
                <Star className={cn("size-3.5 shrink-0", x.isDefault ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} />
                <span className="truncate">{favoriteName(x)}</span>
              </button>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="px-2 py-1.5 text-sm text-muted-foreground">{favs.length === 0 ? f.none : f.noMatches}</li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
