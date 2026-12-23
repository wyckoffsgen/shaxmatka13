import { useMemo, useState } from "react";
import { Link, useSearch, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarRange,
  DoorOpen,
  Edit3,
  Layers3,
  Pause,
  Play,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { HotelNavbar } from "@/components/hotel/HotelNavbar";
import { Button } from "@/components/ui/button";
import { usePricing } from "./PricingContext";
import { PricingRulesGrid, type ClickedRegionPayload } from "./PricingRulesGrid";
import { PriceChangeDialog } from "./PriceChangeDialog";
import { buildRuleColors, formatCombinedAdjustment } from "@/lib/pricing-grid";
import {
  calculateAdjustedPrice,
  formatAdjustment,
  formatDateRange,
  formatMoney,
  getAffectedRooms,
  getRuleStatus,
  inclusiveDays,
  type PriceChange,
  type PriceChangeInput,
  type RuleStatus,
} from "@/lib/pricing";
import { cn } from "@/lib/utils";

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

export function PricingGridPage({
  embedded = false,
  focusedRuleId,
  onBack,
  onSelectRuleId,
}: {
  embedded?: boolean;
  focusedRuleId?: string | null;
  onBack?: () => void;
  onSelectRuleId?: (ruleId: string) => void;
} = {}) {
  const { rules, rooms, categories, updateRule, toggleRulePause, deleteRule } = usePricing();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { rule?: string };
  const activeRuleId = embedded ? (focusedRuleId ?? undefined) : search.rule;
  const selected = rules.find((rule) => rule.id === activeRuleId);
  const colors = useMemo(() => buildRuleColors(rules), [rules]);
  const gridPath = "/superuser/price-changes-grid";

  const [clickedRegion, setClickedRegion] = useState<ClickedRegionPayload | null>(null);
  const [editing, setEditing] = useState<PriceChange | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const handleSaveEdit = (input: PriceChangeInput) => {
    if (!editing) return;
    updateRule(editing.id, input);
    toast.success("Price change updated", {
      description: `${input.name} · bookings recalculated.`,
    });
    setEditing(null);
  };

  return (
    <div className={embedded ? "w-full" : "min-h-screen"}>
      {!embedded && (
        <HotelNavbar
          totalRooms={rooms.length}
          viewMode="timeline"
          onViewModeChange={() => undefined}
          showViewModeSwitch={false}
        />
      )}
      <main className="page-enter mx-auto max-w-[1600px] px-4 pb-8 pt-6 sm:px-7">
        {onBack ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="mb-5 -ml-2 text-muted-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to price changes
          </Button>
        ) : (
          <Button variant="ghost" size="sm" asChild className="mb-5 -ml-2 text-muted-foreground">
            <Link to="/superuser/price-changes">
              <ArrowLeft className="h-4 w-4" />
              Back to price changes
            </Link>
          </Button>
        )}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-primary">
              <CalendarRange className="h-4 w-4" />
              Manage · Visual schedule
            </p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight">Pricing grid</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              One clear view of every room’s price changes. Split colors show where rules overlap.
            </p>
          </div>
          <span className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-xs font-bold">
            <Layers3 className="h-4 w-4 text-primary" />
            {rules.length} rules · {rooms.length} rooms
          </span>
        </div>

        {selected ? (
          <section
            aria-label="Selected pricing rule"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-accent/50 p-4"
          >
            <div className="min-w-0">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.15em] text-primary">
                Focused price change{selected.paused ? " · Paused" : ""}
              </p>
              <h2 className="mt-1 font-display text-base font-extrabold">{selected.name}</h2>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {formatDateRange(selected.startDate, selected.endDate)} ·{" "}
                {getAffectedRooms(selected, categories, rooms).length} rooms
              </p>
            </div>
            <span className="font-display text-2xl font-extrabold text-primary">
              {formatAdjustment(selected)}
            </span>
          </section>
        ) : activeRuleId ? (
          <p role="status" className="mb-4 rounded-xl bg-warning-soft p-4 text-sm text-warning">
            This rule is no longer available. The remaining rules are shown below.
          </p>
        ) : null}

        <div className="mb-5 flex gap-2 overflow-x-auto pb-1" aria-label="Select a rule to focus">
          {rules.map((rule) =>
            onSelectRuleId ? (
              <button
                key={rule.id}
                type="button"
                onClick={() => onSelectRuleId(rule.id)}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-xl border bg-card px-3 py-2 text-[11px] font-semibold",
                  selected?.id === rule.id && "border-primary bg-accent text-accent-foreground",
                )}
              >
                <span
                  className="h-3 w-3 rounded-sm border"
                  style={{
                    background: colors.get(rule.id)?.bg,
                    borderColor: colors.get(rule.id)?.border,
                  }}
                />
                {rule.name}
                <span className="text-[10px] text-muted-foreground">
                  {formatAdjustment(rule)}
                  {rule.paused ? " · Paused" : ""}
                </span>
              </button>
            ) : (
              <Link
                key={rule.id}
                to={gridPath}
                search={{ rule: rule.id }}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-xl border bg-card px-3 py-2 text-[11px] font-semibold",
                  selected?.id === rule.id && "border-primary bg-accent text-accent-foreground",
                )}
              >
                <span
                  className="h-3 w-3 rounded-sm border"
                  style={{
                    background: colors.get(rule.id)?.bg,
                    borderColor: colors.get(rule.id)?.border,
                  }}
                />
                {rule.name}
                <span className="text-[10px] text-muted-foreground">
                  {formatAdjustment(rule)}
                  {rule.paused ? " · Paused" : ""}
                </span>
              </Link>
            ),
          )}
        </div>

        <PricingRulesGrid
          rules={rules}
          highlightedRuleId={selected?.id ?? null}
          categories={categories}
          rooms={rooms}
          onSelectRule={(id) => {
            if (!id) return;
            if (onSelectRuleId) onSelectRuleId(id);
            else navigate({ to: gridPath, search: { rule: id } });
          }}
          onRegionClick={(payload) => setClickedRegion(payload)}
        />

        <p className="mt-4 text-center text-[11px] text-muted-foreground">
          Combined adjustments add against each category’s original base rate. Synced live with
          Supabase &amp; booking calculations.
        </p>
      </main>

      {/* Compact rule detail modal on click */}
      {clickedRegion && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/25 backdrop-blur-[2px] p-4"
          onClick={() => setClickedRegion(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border bg-card p-5 shadow-elegant"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-primary">
                  {clickedRegion.rules.length > 1
                    ? `${clickedRegion.rules.length} intersecting rules`
                    : "Rule details"}{" "}
                  · {clickedRegion.category.name}
                </p>
                <h3 className="mt-1 font-display text-base font-extrabold">
                  {clickedRegion.rules.map((r) => r.name).join(" + ")}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateRange(clickedRegion.startDate, clickedRegion.endDate)}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-xl"
                onClick={() => setClickedRegion(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {clickedRegion.rules.length > 1 && (
              <div className="flex items-center justify-between rounded-2xl border border-primary/20 bg-accent/50 px-4 py-2.5 text-xs">
                <span className="font-semibold">Combined effect</span>
                <span className="font-extrabold text-primary">
                  {formatCombinedAdjustment(clickedRegion.category.basePrice, clickedRegion.rules)}
                </span>
              </div>
            )}

            <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
              {clickedRegion.rules.map((rule) => {
                const st = getRuleStatus(rule);
                const affected = getAffectedRooms(rule, categories, rooms);
                const nextRate = calculateAdjustedPrice(clickedRegion.category.basePrice, rule);
                return (
                  <div
                    key={rule.id}
                    className="space-y-2 rounded-2xl border bg-muted/40 p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase",
                              statusStyles[st],
                            )}
                          >
                            {statusLabels[st]}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {inclusiveDays(rule.startDate, rule.endDate)} days
                          </span>
                        </div>
                        <p className="mt-1 truncate font-display text-sm font-extrabold">
                          {rule.name}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 font-display text-base font-extrabold",
                          rule.direction === "increase" ? "text-primary" : "text-success",
                        )}
                      >
                        {formatAdjustment(rule)}
                      </span>
                    </div>
                    {rule.note && <p className="text-[11px] text-muted-foreground">{rule.note}</p>}
                    <div className="space-y-1 text-[11px] text-muted-foreground">
                      <p className="flex items-center gap-1.5">
                        <CalendarRange className="h-3.5 w-3.5" />
                        {formatDateRange(rule.startDate, rule.endDate)}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <DoorOpen className="h-3.5 w-3.5" />
                        {affected.length} {affected.length === 1 ? "room" : "rooms"}
                      </p>
                      {clickedRegion.category.basePrice > 0 && (
                        <p className="font-semibold text-foreground">
                          Base: {formatMoney(clickedRegion.category.basePrice)} →{" "}
                          {formatMoney(nextRate)} / night
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 border-t pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 rounded-lg px-2.5 text-[11px]"
                        onClick={() => {
                          setClickedRegion(null);
                          setEditing(rule);
                          setDialogOpen(true);
                        }}
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={st === "expired"}
                        className="h-7 rounded-lg px-2.5 text-[11px]"
                        onClick={() => {
                          toggleRulePause(rule.id);
                          toast.success(
                            rule.paused ? "Price change resumed" : "Price change paused",
                            { description: rule.name },
                          );
                          setClickedRegion(null);
                        }}
                      >
                        {rule.paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                        {rule.paused ? "Resume" : "Pause"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 rounded-lg border-destructive/30 px-2.5 text-[11px] text-destructive hover:bg-destructive/10"
                        onClick={() => {
                          deleteRule(rule.id);
                          toast.success("Price change deleted", { description: rule.name });
                          setClickedRegion(null);
                        }}
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <PriceChangeDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={editing}
        existingRules={rules}
        onSave={handleSaveEdit}
        categories={categories}
        rooms={rooms}
      />
    </div>
  );
}
