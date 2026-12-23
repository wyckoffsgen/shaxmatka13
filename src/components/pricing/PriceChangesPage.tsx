import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  CircleDollarSign,
  Copy,
  DoorOpen,
  Edit3,
  Layers3,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Eye,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { HotelNavbar } from "@/components/hotel/HotelNavbar";
import { PriceChangeDialog } from "@/components/pricing/PriceChangeDialog";
import { usePricing } from "@/components/pricing/PricingContext";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  formatAdjustment,
  formatDateRange,
  getAffectedRooms,
  getRuleStatus,
  inclusiveDays,
  sortPriceChanges,
  type PriceChange,
  type PriceChangeInput,
  type RuleStatus,
} from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";

type StatusFilter = "all" | RuleStatus;

const statusStyles: Record<RuleStatus, string> = {
  active: "bg-success-soft text-success",
  scheduled: "bg-info-soft text-info",
  paused: "bg-warning-soft text-warning",
  expired: "bg-muted text-muted-foreground",
};

const statusLabels: Record<RuleStatus, string> = {
  active: "Active",
  scheduled: "Scheduled",
  paused: "Paused",
  expired: "Expired",
};

export function PriceChangesPage({
  embedded = false,
  onOpenGrid,
}: {
  preview?: boolean;
  embedded?: boolean;
  onOpenGrid?: (ruleId: string) => void;
}) {
  const {
    rules,
    categories,
    rooms,
    addRule,
    updateRule,
    toggleRulePause,
    duplicateRule,
    deleteRule,
  } = usePricing();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PriceChange | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [glowRuleId, setGlowRuleId] = useState<string | null>(null);
  const counts = useMemo(() => {
    const result: Record<StatusFilter, number> = {
      all: rules.length,
      active: 0,
      scheduled: 0,
      paused: 0,
      expired: 0,
    };
    rules.forEach((rule) => {
      result[getRuleStatus(rule)] += 1;
    });
    return result;
  }, [rules]);

  const filteredRules = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return sortPriceChanges(rules).filter((rule) => {
      const matchesStatus = statusFilter === "all" || getRuleStatus(rule) === statusFilter;
      const searchable = [
        rule.name,
        rule.note,
        ...rule.roomNumbers.map(String),
        ...rule.categoryIds.map(
          (id) => categories.find((category) => category.id === id)?.name ?? id,
        ),
      ];
      const matchesQuery =
        !normalizedQuery ||
        searchable.some((value) => value.toLowerCase().includes(normalizedQuery));
      return matchesStatus && matchesQuery;
    });
  }, [rules, query, statusFilter, categories]);

  const roomsCovered = useMemo(() => {
    const numbers = new Set<number>();
    rules
      .filter((rule) => ["active", "scheduled"].includes(getRuleStatus(rule)))
      .forEach((rule) => {
        getAffectedRooms(rule, categories, rooms).forEach((room) => numbers.add(room.number));
      });
    return numbers.size;
  }, [rules, categories, rooms]);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (rule: PriceChange) => {
    setEditing(rule);
    setDialogOpen(true);
  };

  const handleSave = (input: PriceChangeInput) => {
    if (editing) {
      updateRule(editing.id, input);
      setGlowRuleId(editing.id);
      window.setTimeout(() => setGlowRuleId((cur) => (cur === editing.id ? null : cur)), 3000);
      toast.success("Price change updated", {
        description: `${input.name} · bookings recalculated.`,
      });
    } else {
      const created = addRule(input);
      setGlowRuleId(created.id);
      window.setTimeout(() => setGlowRuleId((cur) => (cur === created.id ? null : cur)), 3000);
      toast.success("Price change created", {
        description: `${input.name} is live and synced to Supabase.`,
      });
    }
  };

  const handleDuplicate = (rule: PriceChange) => {
    duplicateRule(rule.id);
    toast.success("Rule duplicated as paused", {
      description: "Review the copy, then resume it when ready.",
    });
  };

  const handlePause = (rule: PriceChange) => {
    toggleRulePause(rule.id);
    toast.success(rule.paused ? "Price change resumed" : "Price change paused", {
      description: rule.name,
    });
  };

  const deletingRule = rules.find((rule) => rule.id === deletingId);

  const stats = [
    {
      label: "Active now",
      value: counts.active,
      note: "Applying today",
      icon: CheckCircle2,
      tone: "bg-success-soft text-success",
    },
    {
      label: "Scheduled",
      value: counts.scheduled,
      note: "Upcoming changes",
      icon: CalendarClock,
      tone: "bg-info-soft text-info",
    },
    {
      label: "Paused",
      value: counts.paused,
      note: "Ready to resume",
      icon: Pause,
      tone: "bg-warning-soft text-warning",
    },
    {
      label: "Rooms covered",
      value: roomsCovered,
      note: "Active + scheduled",
      icon: DoorOpen,
      tone: "bg-accent text-accent-foreground",
    },
  ];

  return (
    <div className={embedded ? "w-full" : "min-h-screen"}>
      {!embedded && (
        <HotelNavbar
          totalRooms={rooms.length}
          viewMode="tiles"
          onViewModeChange={() => undefined}
          showViewModeSwitch={false}
        />
      )}
      <main
        className={cn(
          "page-enter mx-auto w-full max-w-7xl px-4 pb-10 sm:px-6 lg:px-8",
          embedded ? "pt-6" : "pt-7 sm:pt-9",
        )}
      >
        <div className="mb-7 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-primary">
              <CircleDollarSign className="h-4 w-4" />
              Manage · Pricing
            </div>
            <h1 className="text-balance font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Price changes
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Schedule seasonal rates and targeted offers without rewriting your fixed price list.
            </p>
          </div>
          <Button
            onClick={openCreate}
            className="primary-gradient h-11 rounded-xl px-3 font-bold text-primary-foreground shadow-elegant sm:px-5"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Create price change</span>
            <span className="sm:hidden">Create</span>
          </Button>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map(({ label, value, note, icon: Icon, tone }) => (
            <div key={label} className="surface-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-muted-foreground">{label}</p>
                  <p className="mt-2 font-display text-3xl font-extrabold tabular-nums">{value}</p>
                </div>
                <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", tone)}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 hidden text-[11px] text-muted-foreground sm:block">{note}</p>
            </div>
          ))}
        </div>

        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-primary/15 bg-accent/45 p-4">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-card text-primary shadow-sm">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold">Your fixed price list stays safe</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Each rule works only within its dates and room scope. Pause or delete it at any time
              to return to the original fixed rates.
            </p>
          </div>
        </div>

        <section
          aria-label="Price change rules"
          className="surface-card overflow-hidden rounded-3xl"
        >
          <div className="border-b p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="font-display text-lg font-extrabold">
                  Pricing rules{" "}
                  <span className="ml-2 rounded-md bg-success-soft px-2 py-1 font-sans text-[9px] font-semibold text-success">
                    Active first
                  </span>
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {filteredRules.length} of {rules.length} rules shown
                </p>
              </div>
              <div className="relative w-full lg:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name, note or room…"
                  aria-label="Search price changes"
                  className="h-10 rounded-xl pl-9"
                />
              </div>
            </div>
            <div
              className="mt-4 flex gap-1 overflow-x-auto rounded-xl bg-muted p-1"
              aria-label="Filter by status"
            >
              {(["all", "active", "scheduled", "paused", "expired"] as StatusFilter[]).map(
                (status) => (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={statusFilter === status}
                    onClick={() => setStatusFilter(status)}
                    className={cn(
                      "flex min-h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[11px] font-bold capitalize",
                      statusFilter === status
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {status === "all" ? "All rules" : statusLabels[status]}
                    <span className="rounded-full bg-background px-1.5 py-0.5 text-[9px] tabular-nums">
                      {counts[status]}
                    </span>
                  </button>
                ),
              )}
            </div>
          </div>

          {filteredRules.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-muted text-muted-foreground">
                <Search className="h-6 w-6" />
              </span>
              <h3 className="mt-4 font-display text-base font-extrabold">
                No matching price changes
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Try another search or clear the current status filter.
              </p>
              <Button
                variant="outline"
                className="mt-5 rounded-xl"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("all");
                }}
              >
                Clear filters
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 p-4 sm:p-5 xl:grid-cols-2" data-testid="price-change-list">
              {filteredRules.map((rule) => (
                <RuleCard
                  key={rule.id}
                  rule={rule}
                  onEdit={() => openEdit(rule)}
                  onDuplicate={() => handleDuplicate(rule)}
                  onPause={() => handlePause(rule)}
                  onDelete={() => setDeletingId(rule.id)}
                  glowing={glowRuleId === rule.id}
                  onOpenGrid={onOpenGrid}
                  categories={categories}
                  rooms={rooms}
                />
              ))}
            </div>
          )}
        </section>

        <p className="mt-6 text-center text-[11px] text-muted-foreground">
          Synced in real time with Supabase · Non-checked-in bookings recalculate automatically;
          checked-in stays remain locked.
        </p>
      </main>

      <PriceChangeDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={editing}
        existingRules={rules}
        onSave={handleSave}
        categories={categories}
        rooms={rooms}
      />

      <AlertDialog
        open={deletingId !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingId(null);
        }}
      >
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Delete this price change?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deletingRule?.name}” will be removed and eligible bookings will return to their base
              rates.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Keep rule</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deletingRule)
                  toast.success("Price change deleted", { description: deletingRule.name });
                if (deletingId) deleteRule(deletingId);
                setDeletingId(null);
              }}
            >
              Delete rule
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function RuleCard({
  rule,
  onEdit,
  onDuplicate,
  onPause,
  onDelete,
  glowing,
  onOpenGrid,
  categories,
  rooms,
}: {
  rule: PriceChange;
  onEdit: () => void;
  onDuplicate: () => void;
  onPause: () => void;
  onDelete: () => void;
  glowing: boolean;
  onOpenGrid?: (ruleId: string) => void;
  categories: import("@/lib/pricing").RoomCategory[];
  rooms: import("@/lib/pricing").HotelRoom[];
}) {
  const status = getRuleStatus(rule);
  const affectedRooms = getAffectedRooms(rule, categories, rooms);
  const categoryNames =
    rule.categoryMode === "all"
      ? ["All categories"]
      : rule.categoryIds.map((id) => categories.find((category) => category.id === id)?.name ?? id);
  const IncreaseIcon = rule.direction === "increase" ? ArrowUpRight : ArrowDownRight;

  return (
    <article
      aria-label={rule.name}
      data-status={status}
      className="group flex min-w-0 flex-col rounded-2xl border bg-card p-4 transition-all hover:border-primary/30 hover:shadow-card sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "grid h-11 w-11 shrink-0 place-items-center rounded-2xl",
            rule.direction === "increase"
              ? "bg-accent text-primary"
              : "bg-success-soft text-success",
          )}
        >
          <IncreaseIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.12em]",
                statusStyles[status],
              )}
            >
              {statusLabels[status]}
            </span>
            <span className="text-[10px] font-medium text-muted-foreground">
              {inclusiveDays(rule.startDate, rule.endDate)} days
            </span>
          </div>
          <h3 className="mt-2 truncate font-display text-base font-extrabold" title={rule.name}>
            {rule.name}
          </h3>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-xl"
              aria-label={`Actions for ${rule.name}`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 rounded-xl p-1.5">
            <DropdownMenuItem onSelect={onEdit} className="cursor-pointer rounded-lg">
              <Edit3 />
              Edit rule
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onDuplicate} className="cursor-pointer rounded-lg">
              <Copy />
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={onDelete}
              className="cursor-pointer rounded-lg text-destructive focus:text-destructive"
            >
              <Trash2 />
              Delete rule
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {rule.note && (
        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {rule.note}
        </p>
      )}

      <div className="mt-4 flex items-center gap-2 rounded-xl bg-muted/70 px-3 py-2.5 text-xs font-medium">
        <CalendarRange className="h-4 w-4 shrink-0 text-primary" />
        <span className="truncate">{formatDateRange(rule.startDate, rule.endDate)}</span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="min-w-0 space-y-2">
          <p className="flex items-center gap-1.5 truncate text-xs font-semibold">
            <Layers3 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            {categoryNames.join(", ")}
          </p>
          <p className="flex items-center gap-1.5 text-xs font-semibold">
            <DoorOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            {rule.roomMode === "all"
              ? `All ${affectedRooms.length} eligible rooms`
              : `${affectedRooms.length} selected rooms`}
          </p>
          <div className="flex flex-wrap gap-1">
            {affectedRooms.slice(0, 6).map((room) => (
              <span
                key={room.number}
                className="rounded-md bg-secondary px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-secondary-foreground"
              >
                {room.number}
              </span>
            ))}
            {affectedRooms.length > 6 && (
              <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[9px] font-bold text-secondary-foreground">
                +{affectedRooms.length - 6}
              </span>
            )}
          </div>
        </div>
        <div
          className={cn(
            "shrink-0 font-display text-2xl font-extrabold tabular-nums",
            rule.direction === "increase" ? "text-primary" : "text-success",
          )}
        >
          {formatAdjustment(rule)}
          <span className="ml-1 font-body text-[10px] font-semibold text-muted-foreground">
            / night
          </span>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <p className="text-[10px] text-muted-foreground">Base rates remain unchanged</p>
        <div className="flex items-center gap-2">
          {onOpenGrid ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenGrid(rule.id)}
              className={cn(
                "rounded-lg border-primary/25 text-primary hover:bg-accent transition-all",
                glowing && "pricing-rule-cell-highlight border-primary bg-accent font-extrabold",
              )}
            >
              <Eye className="h-3.5 w-3.5" /> Show in grid
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              asChild
              className={cn(
                "rounded-lg border-primary/25 text-primary hover:bg-accent transition-all",
                glowing && "pricing-rule-cell-highlight border-primary bg-accent font-extrabold",
              )}
            >
              <Link to="/superuser/price-changes-grid" search={{ rule: rule.id }}>
                <Eye className="h-3.5 w-3.5" /> Show in grid
              </Link>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={onPause}
            disabled={status === "expired"}
            className="rounded-lg"
          >
            {rule.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {rule.paused ? "Resume" : "Pause"}
          </Button>
        </div>
      </div>
    </article>
  );
}
