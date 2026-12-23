import { useState } from "react";
import { ChevronDown, Check } from "lucide-react";
import { useI18n, type Lang } from "@/hooks/useI18n";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type LangDef = { code: Lang; cc: "ru" | "uz" | "gb"; name: string; short: string };

const LANGS: LangDef[] = [
  { code: "ru", cc: "ru", name: "Русский", short: "RU" },
  { code: "uz", cc: "uz", name: "O'zbek", short: "UZ" },
  { code: "en", cc: "gb", name: "English", short: "EN" },
];

/**
 * Renders a crisp inline SVG country flag (no external CDN dependency).
 */
function Flag({ cc, className }: { cc: "ru" | "uz" | "gb"; className?: string }) {
  const baseClass = `inline-block shrink-0 rounded-[2px] shadow-sm ring-1 ring-black/10 ${className ?? ""}`;
  const style = { width: "1.25rem", height: "0.9rem" };

  if (cc === "ru") {
    return (
      <svg viewBox="0 0 24 18" className={baseClass} style={style} aria-hidden="true">
        <rect width="24" height="6" y="0" fill="#FFFFFF" />
        <rect width="24" height="6" y="6" fill="#0039A6" />
        <rect width="24" height="6" y="12" fill="#D52B1E" />
      </svg>
    );
  }

  if (cc === "uz") {
    return (
      <svg viewBox="0 0 24 18" className={baseClass} style={style} aria-hidden="true">
        <rect width="24" height="5.5" y="0" fill="#0099B5" />
        <rect width="24" height="0.8" y="5.5" fill="#CE1126" />
        <rect width="24" height="5.4" y="6.3" fill="#FFFFFF" />
        <rect width="24" height="0.8" y="11.7" fill="#CE1126" />
        <rect width="24" height="5.5" y="12.5" fill="#1EB53A" />
        <circle cx="4.2" cy="2.75" r="1.5" fill="#FFFFFF" />
        <circle cx="4.8" cy="2.75" r="1.25" fill="#0099B5" />
        <circle cx="7.4" cy="2.0" r="0.35" fill="#FFFFFF" />
        <circle cx="8.8" cy="2.0" r="0.35" fill="#FFFFFF" />
        <circle cx="7.4" cy="3.5" r="0.35" fill="#FFFFFF" />
        <circle cx="8.8" cy="3.5" r="0.35" fill="#FFFFFF" />
        <circle cx="10.2" cy="3.5" r="0.35" fill="#FFFFFF" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 18" className={baseClass} style={style} aria-hidden="true">
      <rect width="24" height="18" fill="#012169" />
      <path d="M0,0 L24,18 M24,0 L0,18" stroke="#FFFFFF" strokeWidth="3.2" />
      <path d="M0,0 L24,18 M24,0 L0,18" stroke="#C8102E" strokeWidth="1.6" />
      <path d="M12,0 V18 M0,9 H24" stroke="#FFFFFF" strokeWidth="5" />
      <path d="M12,0 V18 M0,9 H24" stroke="#C8102E" strokeWidth="3" />
    </svg>
  );
}

/**
 * Language switcher for the hotel navbar.
 *
 * Uses a Radix Popover (via shadcn) so the menu is rendered through a portal
 * directly under <body> with z-index 50+.
 */
export function HotelLanguageDropdown() {
  const { lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const current = LANGS.find((l) => l.code === lang)!;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className="flex items-center gap-1.5 rounded-xl bg-white/10 backdrop-blur-sm px-2.5 py-2 text-sm font-semibold text-white border border-white/15 hover:bg-white/20 hover:border-white/25 transition-colors duration-150 group whitespace-nowrap"
          aria-label={current.name}
          title={current.name}
        >
          <Flag cc={current.cc} />
          <span className="font-bold tracking-wide">{current.short}</span>
          <ChevronDown
            className="h-3.5 w-3.5 transition-transform duration-150"
            style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="z-[100] min-w-[220px] rounded-xl bg-card border border-border shadow-2xl overflow-hidden p-0"
        style={{ willChange: "transform, opacity" }}
      >
        <div>
          {LANGS.map((l) => {
            const active = lang === l.code;
            return (
              <button
                key={l.code}
                onClick={() => {
                  setLang(l.code);
                  setOpen(false);
                }}
                className={`relative flex w-full items-center gap-3 px-4 py-3 text-sm font-medium transition-colors duration-100
                  ${active ? "bg-primary/10 text-primary font-bold" : "text-foreground hover:bg-muted/70"}`}
              >
                <Flag cc={l.cc} className="!w-7 !h-5" />
                <span>{l.name}</span>
                {active && <Check className="ml-auto h-4 w-4 text-primary" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
