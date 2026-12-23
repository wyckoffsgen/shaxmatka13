import { useEffect, useMemo, useState, type ReactNode } from "react";
import { addDays, format } from "date-fns";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Banknote,
  CalendarRange,
  Check,
  DoorOpen,
  Layers3,
  Percent,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/pricing/DatePicker";
import {
  type HotelRoom,
  type RoomCategory,
  type RuleOverlapInfo,
  calculateAdjustedPrice,
  findOverlappingRules,
  formatAdjustment,
  formatMoney,
  inclusiveDays,
  validatePriceChange,
  type AdjustmentDirection,
  type AdjustmentMode,
  type CategoryMode,
  type PriceChange,
  type PriceChangeInput,
  type RoomMode,
} from "@/lib/pricing";
import { cn } from "@/lib/utils";

interface PriceChangeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: PriceChange | null;
  existingRules?: PriceChange[];
  onSave: (input: PriceChangeInput) => void;
  categories: RoomCategory[];
  rooms: HotelRoom[];
}

export function PriceChangeDialog({
  open,
  onOpenChange,
  initial,
  existingRules = [],
  onSave,
  categories,
  rooms,
}: PriceChangeDialogProps) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [categoryMode, setCategoryMode] = useState<CategoryMode>("all");
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [roomMode, setRoomMode] = useState<RoomMode>("all");
  const [roomNumbers, setRoomNumbers] = useState<number[]>([]);
  const [direction, setDirection] = useState<AdjustmentDirection>("increase");
  const [mode, setMode] = useState<AdjustmentMode>("percent");
  const [value, setValue] = useState("20");
  const [expandedCategories, setExpandedCategories] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pendingInput, setPendingInput] = useState<PriceChangeInput | null>(null);
  const [overlaps, setOverlaps] = useState<RuleOverlapInfo[]>([]);

  useEffect(() => {
    if (!open) return;
    const defaultStart = addDays(new Date(), 7);
    const defaultEnd = addDays(defaultStart, 3);
    setName(initial?.name ?? "");
    setNote(initial?.note ?? "");
    setStartDate(initial?.startDate ?? format(defaultStart, "yyyy-MM-dd"));
    setEndDate(initial?.endDate ?? format(defaultEnd, "yyyy-MM-dd"));
    setCategoryMode(initial?.categoryMode ?? "all");
    setCategoryIds(initial?.categoryIds ?? []);
    setRoomMode(initial?.roomMode ?? "all");
    setRoomNumbers(initial?.roomNumbers ?? []);
    setDirection(initial?.direction ?? "increase");
    setMode(initial?.mode ?? "percent");
    setValue(initial ? String(initial.value) : "20");
    setError("");
    setExpandedCategories([]);
    setPendingInput(null);
    setOverlaps([]);
  }, [open, initial]);

  const scopedCategoryIds =
    categoryMode === "all" ? categories.map((category) => category.id) : categoryIds;

  const eligibleRooms = useMemo(
    () => rooms.filter((room) => scopedCategoryIds.includes(room.categoryId)),
    [rooms, scopedCategoryIds],
  );

  const scopedRooms = useMemo(
    () => eligibleRooms.filter((room) => roomMode === "all" || roomNumbers.includes(room.number)),
    [eligibleRooms, roomMode, roomNumbers],
  );

  const previewCategories = categories.filter((category) =>
    scopedRooms.some((room) => room.categoryId === category.id),
  );
  const numericValue = Number(value) || 0;
  const adjustment = { direction, mode, value: numericValue };
  const days = inclusiveDays(startDate, endDate);

  const toggleCategory = (categoryId: string) => {
    if (categoryMode === "all") return;
    const next = categoryIds.includes(categoryId)
      ? categoryIds.filter((id) => id !== categoryId)
      : [...categoryIds, categoryId];
    setCategoryIds(next);
    setRoomNumbers((current) =>
      current.filter((number) =>
        rooms.some((room) => room.number === number && next.includes(room.categoryId)),
      ),
    );
    setError("");
  };

  const toggleRoom = (roomNumber: number) => {
    setRoomNumbers((current) =>
      current.includes(roomNumber)
        ? current.filter((number) => number !== roomNumber)
        : [...current, roomNumber],
    );
    setError("");
  };

  const toggleCategoryRooms = (categoryId: string) => {
    const numbers = eligibleRooms
      .filter((room) => room.categoryId === categoryId)
      .map((room) => room.number);
    const allSelected = numbers.every((number) => roomNumbers.includes(number));
    setRoomNumbers((current) =>
      allSelected
        ? current.filter((number) => !numbers.includes(number))
        : Array.from(new Set([...current, ...numbers])),
    );
  };

  const setQuickDates = (numberOfDays: number) => {
    const start = new Date();
    setStartDate(format(start, "yyyy-MM-dd"));
    setEndDate(format(addDays(start, numberOfDays - 1), "yyyy-MM-dd"));
    setError("");
  };

  const handleSave = () => {
    const input: PriceChangeInput = {
      name: name.trim(),
      note: note.trim(),
      startDate,
      endDate,
      categoryMode,
      categoryIds: categoryMode === "all" ? [] : categoryIds,
      roomMode,
      roomNumbers: roomMode === "all" ? [] : roomNumbers,
      direction,
      mode,
      value: numericValue,
    };
    const validation = validatePriceChange({ ...input, name, note }, categories, rooms);
    if (validation) return setError(validation);

    const foundOverlaps = findOverlappingRules(
      initial ? { ...input, id: initial.id } : input,
      existingRules,
      categories,
      rooms,
    );
    if (foundOverlaps.length > 0) {
      setOverlaps(foundOverlaps);
      setPendingInput(input);
      return;
    }

    onSave(input);
    onOpenChange(false);
  };

  const confirmProceedSave = () => {
    if (!pendingInput) return;
    onSave(pendingInput);
    setPendingInput(null);
    setOverlaps([]);
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex h-[94dvh] w-[calc(100vw-1rem)] max-w-6xl gap-0 flex-col overflow-hidden rounded-3xl p-0 shadow-elegant sm:h-[90dvh] sm:w-[calc(100vw-2rem)]">
          <DialogHeader className="shrink-0 border-b bg-card px-5 py-5 pr-12 sm:px-7">
            <div className="flex items-center gap-3">
              <span className="primary-gradient grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-elegant">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <DialogTitle className="font-display text-xl font-extrabold sm:text-2xl">
                  {initial ? "Edit price change" : "Create a price change"}
                </DialogTitle>
                <DialogDescription className="mt-1 text-xs sm:text-sm">
                  Set the scope and dates. Your original fixed prices stay untouched.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_340px] lg:overflow-hidden">
            <div className="space-y-6 p-5 sm:p-7 lg:overflow-y-auto">
              <Section
                number="01"
                title="Name and dates"
                description="Give your team a clear reason and time frame."
              >
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="price-change-name">
                      Price change name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="price-change-name"
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value);
                        setError("");
                      }}
                      placeholder="E.g. New Year high season"
                      maxLength={60}
                      className="h-11 rounded-xl"
                      autoFocus
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <DatePicker
                      id="price-change-start"
                      label="From"
                      value={startDate}
                      onChange={(date) => {
                        setStartDate(date);
                        if (endDate < date) setEndDate(date);
                      }}
                    />
                    <DatePicker
                      id="price-change-end"
                      label="To (included)"
                      value={endDate}
                      minDate={startDate}
                      onChange={setEndDate}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">Quick select:</span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="rounded-lg"
                      onClick={() => setQuickDates(7)}
                    >
                      Next 7 days
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="rounded-lg"
                      onClick={() => setQuickDates(30)}
                    >
                      Next 30 days
                    </Button>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="price-change-note">
                      Internal note{" "}
                      <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Textarea
                      id="price-change-note"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="Add context for directors and other superusers…"
                      maxLength={160}
                      className="min-h-20 resize-none rounded-xl"
                    />
                  </div>
                </div>
              </Section>

              <Section
                number="02"
                title="Categories and room numbers"
                description="Choose your categories, then include all rooms or select rooms inside each category."
              >
                <div className="mb-4 flex flex-wrap gap-x-6 gap-y-3 rounded-xl bg-muted/60 p-3.5">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                    <Checkbox
                      aria-label="All categories"
                      checked={categoryMode === "all"}
                      onCheckedChange={(checked) => {
                        setCategoryMode(checked ? "all" : "specific");
                        if (!checked) setCategoryIds(categories.map((category) => category.id));
                        setError("");
                      }}
                    />{" "}
                    All categories
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                    <Checkbox
                      aria-label="All room numbers"
                      checked={roomMode === "all"}
                      onCheckedChange={(checked) => {
                        setRoomMode(checked ? "all" : "specific");
                        setError("");
                      }}
                    />{" "}
                    All room numbers
                  </label>
                </div>
                <div className="mb-4 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    {scopedCategoryIds.length} categories · {scopedRooms.length} rooms included
                  </span>
                  {roomMode === "specific" && (
                    <button
                      type="button"
                      className="font-semibold text-primary"
                      onClick={() => setRoomNumbers([])}
                    >
                      Clear room selections
                    </button>
                  )}
                </div>
                <div className="grid items-start gap-3 sm:grid-cols-2">
                  {categories.map((category) => {
                    const checked = categoryMode === "all" || categoryIds.includes(category.id);
                    const categoryRooms = rooms.filter((room) => room.categoryId === category.id);
                    const selectedCount = checked
                      ? categoryRooms.filter(
                          (room) => roomMode === "all" || roomNumbers.includes(room.number),
                        ).length
                      : 0;
                    const expanded = expandedCategories.includes(category.id);
                    return (
                      <div key={category.id} className="overflow-hidden rounded-xl border bg-card">
                        <label className="flex items-start gap-3 p-3.5">
                          <Checkbox
                            checked={checked}
                            disabled={categoryMode === "all"}
                            onCheckedChange={() => toggleCategory(category.id)}
                            aria-label={`Select ${category.name}`}
                            className="mt-0.5"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-bold">{category.name}</span>
                            <span className="mt-1 block text-[10px] text-muted-foreground">
                              {formatMoney(category.basePrice)} / night
                            </span>
                          </span>
                        </label>
                        <div className="px-3.5 pb-3.5">
                          {roomMode === "all" ? (
                            <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                              <DoorOpen className="h-3.5 w-3.5" />
                              {checked
                                ? `All ${categoryRooms.length} rooms included`
                                : "Category not included"}
                            </p>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!checked}
                              aria-expanded={expanded}
                              aria-controls={`rooms-${category.id}`}
                              aria-label={`Choose rooms for ${category.name}`}
                              className="w-full justify-between rounded-lg bg-card text-[11px]"
                              onClick={() =>
                                setExpandedCategories((current) =>
                                  expanded
                                    ? current.filter((id) => id !== category.id)
                                    : [...current, category.id],
                                )
                              }
                            >
                              <span className="flex items-center gap-1.5">
                                <DoorOpen className="h-3.5 w-3.5" />
                                Choose room numbers
                              </span>
                              <span className="text-primary">
                                {selectedCount} / {categoryRooms.length}
                              </span>
                            </Button>
                          )}
                        </div>
                        {roomMode === "specific" && expanded && checked && (
                          <div
                            id={`rooms-${category.id}`}
                            className="animate-in fade-in slide-in-from-top-1 border-t bg-card p-3.5"
                          >
                            <div className="mb-3 flex items-center justify-between">
                              <span className="text-[10px] text-muted-foreground">
                                Select affected rooms
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleCategoryRooms(category.id)}
                                className="text-[10px] font-bold text-primary"
                              >
                                {selectedCount === categoryRooms.length
                                  ? "Clear all"
                                  : "Select all"}
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {categoryRooms.map((room) => (
                                <label
                                  key={room.number}
                                  className={cn(
                                    "flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-2 text-[11px] font-semibold",
                                    roomNumbers.includes(room.number) &&
                                      "border-primary/40 bg-accent text-accent-foreground",
                                  )}
                                >
                                  <Checkbox
                                    checked={roomNumbers.includes(room.number)}
                                    onCheckedChange={() => toggleRoom(room.number)}
                                    aria-label={`Select room ${room.number}`}
                                  />
                                  {room.number}
                                </label>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {roomMode === "specific" && scopedRooms.length === 0 && (
                  <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Open a category’s room selector to include at least one room.
                  </p>
                )}
              </Section>

              <Section
                number="03"
                title="Set the calculation"
                description="Choose whether to add or deduct, then use a percentage or a fixed amount per night."
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Direction</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-pressed={direction === "increase"}
                        onClick={() => setDirection("increase")}
                        className={cn(
                          "flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-bold",
                          direction === "increase"
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-card hover:bg-accent",
                        )}
                      >
                        <TrendingUp className="h-4 w-4" /> Increase
                      </button>
                      <button
                        type="button"
                        aria-pressed={direction === "decrease"}
                        onClick={() => setDirection("decrease")}
                        className={cn(
                          "flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-bold",
                          direction === "decrease"
                            ? "border-success bg-success text-primary-foreground"
                            : "bg-card hover:bg-accent",
                        )}
                      >
                        <TrendingDown className="h-4 w-4" /> Decrease
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Calculation type</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-pressed={mode === "percent"}
                        onClick={() => setMode("percent")}
                        className={cn(
                          "flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-bold",
                          mode === "percent"
                            ? "border-primary bg-accent text-accent-foreground"
                            : "bg-card",
                        )}
                      >
                        <Percent className="h-4 w-4" /> Percentage
                      </button>
                      <button
                        type="button"
                        aria-pressed={mode === "fixed"}
                        onClick={() => setMode("fixed")}
                        className={cn(
                          "flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-bold",
                          mode === "fixed"
                            ? "border-primary bg-accent text-accent-foreground"
                            : "bg-card",
                        )}
                      >
                        <Banknote className="h-4 w-4" /> Fixed UZS
                      </button>
                    </div>
                  </div>
                </div>
                <div className="mt-4 rounded-2xl border bg-muted/35 p-4">
                  <Label htmlFor="adjustment-value">
                    {direction === "increase" ? "Amount to add" : "Amount to deduct"} per night
                  </Label>
                  <div className="relative mt-2">
                    <Input
                      id="adjustment-value"
                      type="number"
                      min="0"
                      max={mode === "percent" && direction === "decrease" ? 100 : undefined}
                      step={mode === "percent" ? 1 : 1000}
                      value={value}
                      onChange={(event) => {
                        setValue(event.target.value);
                        setError("");
                      }}
                      className="h-14 rounded-xl bg-card pr-20 font-display text-2xl font-extrabold tabular-nums"
                    />
                    <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-extrabold text-muted-foreground">
                      {mode === "percent" ? "%" : "UZS"}
                    </span>
                  </div>
                  {mode === "percent" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {[5, 10, 15, 20, 25].map((percent) => (
                        <button
                          key={percent}
                          type="button"
                          onClick={() => setValue(String(percent))}
                          className={cn(
                            "rounded-lg border bg-card px-3 py-1.5 text-xs font-bold hover:border-primary",
                            numericValue === percent && "border-primary text-primary",
                          )}
                        >
                          {percent}%
                        </button>
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                    {mode === "percent"
                      ? "Calculated separately from each selected category’s fixed nightly rate."
                      : "The same UZS amount is added to or deducted from every selected room’s nightly rate."}
                  </p>
                </div>
              </Section>
            </div>

            <aside
              className="border-t bg-muted/45 p-5 lg:border-l lg:border-t-0 lg:overflow-y-auto"
              data-testid="live-price-preview"
            >
              <div className="lg:sticky lg:top-0">
                <div className="mb-4 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <h3 className="font-display text-sm font-extrabold">Live impact preview</h3>
                  <span className="ml-auto rounded-full bg-success-soft px-2 py-1 text-[9px] font-extrabold uppercase tracking-wide text-success">
                    Live
                  </span>
                </div>

                <div className="surface-card rounded-2xl p-4">
                  <p className="font-display text-base font-extrabold">
                    {name.trim() || "Untitled price change"}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <CalendarRange className="h-3.5 w-3.5" />
                    {startDate && endDate ? `${startDate} → ${endDate}` : "Choose dates"}
                  </p>
                  <div className="mt-4 grid grid-cols-3 divide-x rounded-xl bg-muted p-3 text-center">
                    <div>
                      <p className="font-display text-lg font-extrabold">{scopedRooms.length}</p>
                      <p className="text-[9px] uppercase tracking-wide text-muted-foreground">
                        Rooms
                      </p>
                    </div>
                    <div>
                      <p className="font-display text-lg font-extrabold">
                        {previewCategories.length}
                      </p>
                      <p className="text-[9px] uppercase tracking-wide text-muted-foreground">
                        Categories
                      </p>
                    </div>
                    <div>
                      <p className="font-display text-lg font-extrabold">{days}</p>
                      <p className="text-[9px] uppercase tracking-wide text-muted-foreground">
                        Days
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">
                    Nightly price · base rate
                  </p>
                  {previewCategories.length === 0 ? (
                    <div className="rounded-xl border border-dashed p-5 text-center text-xs text-muted-foreground">
                      Your before and after prices will appear here.
                    </div>
                  ) : (
                    previewCategories.map((category) => {
                      const adjusted = calculateAdjustedPrice(category.basePrice, adjustment);
                      return (
                        <div key={category.id} className="rounded-xl border bg-card p-3">
                          <p className="truncate text-xs font-bold">{category.name}</p>
                          <div className="mt-2 flex items-center gap-2 text-xs">
                            <span className="text-muted-foreground line-through">
                              {formatMoney(category.basePrice)}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary" />
                            <span
                              className={cn(
                                "font-extrabold tabular-nums",
                                direction === "decrease" ? "text-success" : "text-primary",
                              )}
                            >
                              {formatMoney(adjusted)}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="mt-4 rounded-xl border border-info/20 bg-info-soft p-3 text-[11px] leading-relaxed text-info">
                  <strong>Fixed prices stay intact.</strong> This adjustment applies only to the
                  selected rooms during the chosen dates.
                </div>
              </div>
            </aside>
          </div>

          <div className="flex shrink-0 flex-col gap-3 border-t bg-card px-5 py-4 sm:flex-row sm:items-center sm:px-7">
            <div className="min-w-0 flex-1" aria-live="polite">
              {error && (
                <p
                  role="alert"
                  className="flex items-start gap-2 text-xs font-semibold text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  {error}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="rounded-xl"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="primary-gradient rounded-xl px-5 font-bold text-primary-foreground shadow-elegant"
                onClick={handleSave}
              >
                {initial ? "Save changes" : "Create price change"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={overlaps.length > 0}
        onOpenChange={(next) => {
          if (!next) {
            setOverlaps([]);
            setPendingInput(null);
          }
        }}
      >
        <AlertDialogContent className="max-w-lg rounded-3xl">
          <AlertDialogHeader>
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-warning-soft text-warning">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <AlertDialogTitle className="font-display">
                  Overlapping price rule detected
                </AlertDialogTitle>
                <AlertDialogDescription className="mt-1 text-xs">
                  This rule intersects with{" "}
                  {overlaps.length === 1 ? "an existing rule" : `${overlaps.length} existing rules`}{" "}
                  on the same dates and rooms. Their adjustments combine as shown below.
                </AlertDialogDescription>
              </div>
            </div>
          </AlertDialogHeader>
          <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
            {overlaps.map((item) => (
              <div
                key={item.existingRule.id}
                className="rounded-2xl border bg-muted/40 p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-bold">
                      {item.existingRule.name}
                      {item.existingRule.paused ? " (Paused)" : ""}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Overlap: {item.overlapStart} — {item.overlapEnd}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border bg-card px-2 py-0.5 font-bold tabular-nums">
                    {formatAdjustment(item.existingRule)}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {item.overlapRooms.slice(0, 6).map((rn) => (
                      <span
                        key={rn}
                        className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
                      >
                        {rn}
                      </span>
                    ))}
                    {item.overlapRooms.length > 6 && (
                      <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-bold">
                        +{item.overlapRooms.length - 6}
                      </span>
                    )}
                  </div>
                  <span className="font-extrabold text-primary tabular-nums">
                    Combined: {item.combinedLabel}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="rounded-xl"
              onClick={() => {
                setOverlaps([]);
                setPendingInput(null);
              }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="primary-gradient rounded-xl font-bold text-primary-foreground"
              onClick={confirmProceedSave}
            >
              Proceed &amp; {initial ? "save" : "create"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Section({
  number,
  title,
  description,
  children,
}: {
  number: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border bg-card p-4 shadow-card sm:p-5">
      <div className="mb-5 flex items-start gap-3">
        <span className="rounded-lg bg-accent px-2.5 py-1.5 font-display text-[10px] font-extrabold text-accent-foreground">
          {number}
        </span>
        <div>
          <h3 className="font-display text-sm font-extrabold">{title}</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function ChoiceButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 text-xs font-bold",
        active
          ? "bg-card text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {active && <Check className="h-3.5 w-3.5 text-primary" />}
      {children}
    </button>
  );
}
