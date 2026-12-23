import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, Focus, Maximize2, Minimize2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type HotelRoom, type PriceChange, type RoomCategory } from "@/lib/pricing";
import {
  buildPricingRegions,
  buildRuleColors,
  formatCombinedAdjustment,
  roomMatchesRule,
} from "@/lib/pricing-grid";
import { cn } from "@/lib/utils";

export interface ClickedRegionPayload {
  rules: PriceChange[];
  category: RoomCategory;
  startDate: string;
  endDate: string;
}

interface Props {
  rules: PriceChange[];
  highlightedRuleId: string | null;
  categories: RoomCategory[];
  rooms: HotelRoom[];
  onSelectRule?: (id: string) => void;
  onRegionClick?: (payload: ClickedRegionPayload) => void;
}

export function PricingRulesGrid({
  rules,
  highlightedRuleId,
  categories,
  rooms,
  onSelectRule,
  onRegionClick,
}: Props) {
  const selected = rules.find((rule) => rule.id === highlightedRuleId);
  const initialStart =
    selected?.startDate ??
    [...rules]
      .filter((rule) => !rule.paused)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0]?.startDate ??
    format(new Date(), "yyyy-MM-dd");
  const [start, setStart] = useState(initialStart);
  const [cellWidth, setCellWidth] = useState(64);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDraggingHeader, setIsDraggingHeader] = useState(false);
  const [pulseRuleId, setPulseRuleId] = useState<string | null>(highlightedRuleId);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLButtonElement | null>(null);
  const widthRef = useRef(cellWidth);
  const dragRef = useRef<{ active: boolean; startX: number; startScrollLeft: number }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
  });

  widthRef.current = cellWidth;

  useEffect(() => {
    if (selected) {
      setStart(format(addDays(parseISO(selected.startDate), -2), "yyyy-MM-dd"));
      setPulseRuleId(selected.id);
      const timer = window.setTimeout(() => {
        setPulseRuleId((cur) => (cur === selected.id ? null : cur));
      }, 3000);
      return () => window.clearTimeout(timer);
    }
  }, [selected?.id, selected?.startDate]);

  const dates = useMemo(
    () =>
      Array.from({ length: 45 }, (_, index) =>
        format(addDays(parseISO(start), index), "yyyy-MM-dd"),
      ),
    [start],
  );
  const colors = useMemo(() => buildRuleColors(rules), [rules]);

  const focusSelected = () =>
    targetRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "center",
      inline: "center",
    });

  useEffect(() => {
    if (selected)
      targetRef.current?.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
  }, [start, selected?.id]);

  // Listen for native fullscreen exit (Esc)
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        if (el?.requestFullscreen) await el.requestFullscreen();
      } catch {
        // CSS fixed-inset fallback keeps fullscreen active
      }
    } else {
      setIsFullscreen(false);
      try {
        if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
  };

  // Drag date header horizontally to pan the grid
  const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scrollRef.current) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: scrollRef.current.scrollLeft,
    };
    setIsDraggingHeader(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || !scrollRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    scrollRef.current.scrollLeft = dragRef.current.startScrollLeft - dx;
  };

  const onHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setIsDraggingHeader(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Ctrl/Cmd + scroll & pinch zoom
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const zoom = (next: number, clientX: number) => {
      const previous = widthRef.current;
      const width = Math.min(112, Math.max(40, next));
      const x = Math.max(0, clientX - el.getBoundingClientRect().left - 160);
      const offset = ((el.scrollLeft + x) * width) / previous - x;
      widthRef.current = width;
      setCellWidth(width);
      requestAnimationFrame(() => {
        el.scrollLeft = offset;
      });
    };
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const dy = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1);
      zoom(widthRef.current * Math.exp(-dy * 0.0015), event.clientX);
    };
    const pointers = new Map<number, number>();
    let distance = 0;
    const down = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      pointers.set(event.pointerId, event.clientX);
      if (pointers.size === 2)
        distance = Math.abs([...pointers.values()][0]! - [...pointers.values()][1]!);
    };
    const move = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, event.clientX);
      if (pointers.size !== 2) return;
      const values = [...pointers.values()];
      const next = Math.abs((values[0] ?? 0) - (values[1] ?? 0));
      if (distance > 0 && next > 0)
        zoom((widthRef.current * next) / distance, ((values[0] ?? 0) + (values[1] ?? 0)) / 2);
      distance = next;
    };
    const up = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      distance = 0;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, []);

  let targetAssigned = false;

  return (
    <div
      ref={wrapperRef}
      className={cn(
        "surface-card overflow-hidden rounded-2xl flex flex-col",
        isFullscreen && "pricing-grid-fullscreen bg-background",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-card p-4 shrink-0">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous 30 days"
            onClick={() => setStart(format(addDays(parseISO(start), -30), "yyyy-MM-dd"))}
          >
            <ChevronLeft />
          </Button>
          <span className="min-w-36 text-center text-xs font-bold">
            {format(parseISO(start), "d MMM")} —{" "}
            {format(addDays(parseISO(start), 44), "d MMM yyyy")}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next 30 days"
            onClick={() => setStart(format(addDays(parseISO(start), 30), "yyyy-MM-dd"))}
          >
            <ChevronRight />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          {selected && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setStart(format(addDays(parseISO(selected.startDate), -2), "yyyy-MM-dd"));
                focusSelected();
              }}
            >
              <Focus className="h-4 w-4" />
              Focus rule
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Zoom out"
            disabled={cellWidth <= 40}
            onClick={() => setCellWidth((width) => Math.max(40, width - 8))}
          >
            <Minus className="h-4 w-4" />
          </Button>
          <span className="text-[10px] font-semibold tabular-nums text-muted-foreground">
            {Math.round((cellWidth / 64) * 100)}%
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Zoom in"
            disabled={cellWidth >= 112}
            onClick={() => setCellWidth((width) => Math.min(112, width + 8))}
          >
            <Plus className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? "Exit full screen" : "Full screen"}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span className="hidden sm:inline">{isFullscreen ? "Exit" : "Full screen"}</span>
          </Button>
        </div>
      </div>
      <div
        ref={scrollRef}
        tabIndex={0}
        aria-label="Room pricing schedule"
        className={cn(
          "pricing-grid-scroll relative overflow-auto outline-offset-[-2px]",
          isFullscreen && "max-h-none flex-1 min-h-0",
        )}
        data-testid="pricing-rules-grid"
        style={{ touchAction: "pan-x pan-y" }}
      >
        <div style={{ width: 160 + dates.length * cellWidth }}>
          <div className="sticky top-0 z-30 flex border-b bg-muted">
            <div className="sticky left-0 z-40 flex w-40 shrink-0 items-center border-r bg-muted px-4 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Category / Room
            </div>
            <div
              onPointerDown={onHeaderPointerDown}
              onPointerMove={onHeaderPointerMove}
              onPointerUp={onHeaderPointerUp}
              onPointerCancel={onHeaderPointerUp}
              className={cn(
                "flex select-none touch-none",
                isDraggingHeader ? "cursor-grabbing" : "cursor-grab",
              )}
              title="Drag dates left or right to pan"
            >
              {dates.map((date) => (
                <div
                  key={date}
                  style={{ width: cellWidth }}
                  className={cn(
                    "flex h-16 shrink-0 flex-col items-center justify-center border-r text-[9px] font-semibold text-muted-foreground",
                    date === format(new Date(), "yyyy-MM-dd") && "bg-accent text-accent-foreground",
                  )}
                >
                  <span>{format(parseISO(date), "MMM · EEE")}</span>
                  <span className="mt-1 font-display text-base font-bold text-foreground">
                    {format(parseISO(date), "d")}
                  </span>
                </div>
              ))}
            </div>
          </div>
          {categories.map((category) => {
            const categoryRooms = rooms.filter((room) => room.categoryId === category.id);
            const regions = buildPricingRegions(categoryRooms, dates, rules);
            return (
              <section key={category.id} aria-label={category.name}>
                <div className="flex h-10 border-b bg-muted/70">
                  <div
                    className="sticky left-0 z-20 flex w-40 shrink-0 items-center border-r bg-muted px-4 text-[11px] font-bold"
                    data-testid={`category-label-${category.id}`}
                  >
                    {category.name}
                  </div>
                  <div className="flex items-center px-4 text-[10px] text-muted-foreground">
                    {categoryRooms.length} rooms · {category.basePrice.toLocaleString("en-US")} UZS
                    base / night
                  </div>
                </div>
                <div className="relative">
                  {categoryRooms.map((room) => (
                    <div
                      key={room.number}
                      className="flex h-12 border-b"
                      data-room-number={room.number}
                    >
                      <div
                        className={cn(
                          "sticky left-0 z-20 flex w-40 shrink-0 items-center gap-2 border-r bg-card px-6 text-xs font-bold tabular-nums",
                          selected &&
                            roomMatchesRule(room, selected) &&
                            "bg-accent text-accent-foreground",
                        )}
                      >
                        <span className="text-[9px] font-normal text-muted-foreground">Room</span>
                        {room.number}
                      </div>
                      {dates.map((date) => (
                        <div
                          key={date}
                          className="shrink-0 border-r border-border/60"
                          style={{ width: cellWidth }}
                        />
                      ))}
                    </div>
                  ))}
                  <div
                    className="pointer-events-none absolute inset-y-0 left-40 grid"
                    style={{
                      width: dates.length * cellWidth,
                      gridTemplateColumns: `repeat(${dates.length}, ${cellWidth}px)`,
                      gridTemplateRows: `repeat(${categoryRooms.length}, 48px)`,
                    }}
                  >
                    {regions.map((region) => {
                      const highlighted = region.rules.some(
                        (rule) => rule.id === highlightedRuleId,
                      );
                      const pulsing = region.rules.some((rule) => rule.id === pulseRuleId);
                      const target = highlighted && !targetAssigned;
                      if (target) targetAssigned = true;
                      const regionColors = region.rules.map(
                        (rule) => colors.get(rule.id)?.bg ?? "var(--accent)",
                      );
                      const background =
                        regionColors.length === 1
                          ? regionColors[0]
                          : `linear-gradient(to bottom, ${regionColors
                              .flatMap((color, index) => [
                                `${color} ${(index / regionColors.length) * 100}%`,
                                `${color} ${((index + 1) / regionColors.length) * 100}%`,
                              ])
                              .join(", ")})`;
                      const names = region.rules.map(
                        (rule) => `${rule.name}${rule.paused ? " (paused)" : ""}`,
                      );
                      const adjustment = formatCombinedAdjustment(category.basePrice, region.rules);
                      const label = `${names.join(" + ")} · ${region.rules.length > 1 ? "Intersected · " : ""}${adjustment}`;
                      const regionStart = dates[region.start] ?? "";
                      const regionEnd = dates[region.end - 1] ?? regionStart;
                      return (
                        <button
                          key={`${region.firstRoom}-${region.start}-${region.end}`}
                          ref={target ? targetRef : undefined}
                          data-highlighted={highlighted ? "true" : undefined}
                          data-testid="pricing-region"
                          data-rule-ids={region.rules.map((rule) => rule.id).join(",")}
                          aria-label={label}
                          title={`${label}\n${regionStart} — ${regionEnd}`}
                          onClick={() => {
                            const primary =
                              region.rules.find((rule) => !rule.paused)?.id ??
                              region.rules[0]?.id ??
                              "";
                            if (primary) onSelectRule?.(primary);
                            onRegionClick?.({
                              rules: region.rules,
                              category,
                              startDate: regionStart,
                              endDate: regionEnd,
                            });
                          }}
                          className={cn(
                            "pricing-region pointer-events-auto relative m-px flex min-w-0 flex-col items-center justify-center overflow-hidden rounded-md border px-2 text-center focus-visible:outline-2 focus-visible:outline-ring",
                            highlighted && "pricing-region-selected",
                            pulsing && "pricing-rule-cell-highlight",
                            region.rules.every((rule) => rule.paused) && "opacity-50",
                          )}
                          style={{
                            gridColumn: `${region.start + 1} / ${region.end + 1}`,
                            gridRow: `${region.firstRoom + 1} / span ${region.roomCount}`,
                            background,
                            borderColor: colors.get(region.rules[0]?.id ?? "")?.border,
                            color: "var(--pricing-region-text)",
                          }}
                        >
                          <span className="pricing-region-label max-w-full rounded-md px-2 py-1">
                            <span className="line-clamp-2 text-[11px] font-extrabold leading-snug">
                              {names.join(" + ")}
                            </span>
                            <span className="mt-0.5 block truncate text-[10px] font-bold">
                              {region.rules.length > 1
                                ? `${region.rules.length} rules intersected · `
                                : ""}
                              {adjustment}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      </div>
      <p className="border-t px-4 py-3 text-[10px] text-muted-foreground shrink-0">
        Drag the top date bar to pan left/right · Ctrl / ⌘ + scroll or pinch to zoom · Click any
        rule block for details · Paused rules are faded and excluded from totals.
      </p>
    </div>
  );
}
