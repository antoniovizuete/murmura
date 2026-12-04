import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

type Props = { title: string; onClose: () => void; children: ReactNode };

/** Non-modal right-hand panel over the page; Esc or the X closes it. */
export function Drawer({ title, onClose, children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside aria-label={title} className="fixed inset-y-0 right-0 z-40 flex w-80 flex-col border-l bg-background shadow-xl">
      <div data-tauri-drag-region className="flex h-12 shrink-0 items-center gap-2 border-b px-2">
        <Button variant="ghost" size="icon" className="size-8" aria-label={t().common.close} title={t().common.close} onClick={onClose}>
          <X className="size-4" />
        </Button>
        <span className="truncate text-sm font-medium">{title}</span>
      </div>
      <div className="grid flex-1 content-start gap-5 overflow-y-auto p-4 select-text">{children}</div>
    </aside>
  );
}
