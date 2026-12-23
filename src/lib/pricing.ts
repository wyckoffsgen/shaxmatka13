import { differenceInCalendarDays, format, isValid, parseISO } from "date-fns";

export type CategoryMode = "all" | "specific";
export type RoomMode = "all" | "specific";
export type AdjustmentDirection = "increase" | "decrease";
export type AdjustmentMode = "percent" | "fixed";
export type RuleStatus = "active" | "scheduled" | "paused" | "expired";

export interface RoomCategory {
  id: string;
  name: string;
  short: string;
  maxGuests: number;
  basePrice: number;
}

export interface HotelRoom {
  number: number;
  categoryId: string;
}

export interface PriceChange {
  id: string;
  name: string;
  note: string;
  startDate: string;
  endDate: string;
  categoryMode: CategoryMode;
  categoryIds: string[];
  roomMode: RoomMode;
  roomNumbers: number[];
  direction: AdjustmentDirection;
  mode: AdjustmentMode;
  value: number;
  paused: boolean;
  createdAt: string;
}

export type PriceChangeInput = Omit<PriceChange, "id" | "createdAt" | "paused">;

export const ROOM_CATEGORIES: RoomCategory[] = [
  {
    id: "standard-double",
    name: "Standard Double",
    short: "Std Dbl",
    maxGuests: 2,
    basePrice: 450_000,
  },
  {
    id: "standard-twin",
    name: "Standard Twin",
    short: "Std Twin",
    maxGuests: 2,
    basePrice: 480_000,
  },
  {
    id: "standard-triple",
    name: "Standard Triple",
    short: "Std Trpl",
    maxGuests: 3,
    basePrice: 650_000,
  },
  {
    id: "standard-quadruple",
    name: "Standard Quadruple",
    short: "Std Quad",
    maxGuests: 4,
    basePrice: 780_000,
  },
  {
    id: "deluxe-double",
    name: "Deluxe Double",
    short: "Dlx Dbl",
    maxGuests: 2,
    basePrice: 850_000,
  },
  { id: "deluxe-twin", name: "Deluxe Twin", short: "Dlx Twin", maxGuests: 2, basePrice: 880_000 },
];

export const HOTEL_ROOMS: HotelRoom[] = ROOM_CATEGORIES.flatMap((category, categoryIndex) =>
  Array.from({ length: 5 }, (_, roomIndex) => ({
    number: (categoryIndex + 1) * 100 + roomIndex + 1,
    categoryId: category.id,
  })),
);

export const SAMPLE_PRICE_CHANGES: PriceChange[] = [
  {
    id: "rule-new-year",
    name: "New Year high season",
    note: "Holiday demand across the whole hotel.",
    startDate: "2026-12-28",
    endDate: "2027-01-05",
    categoryMode: "all",
    categoryIds: [],
    roomMode: "all",
    roomNumbers: [],
    direction: "increase",
    mode: "percent",
    value: 25,
    paused: false,
    createdAt: "2026-12-12T09:00:00.000Z",
  },
  {
    id: "rule-winter-weekends",
    name: "Winter weekends · Deluxe",
    note: "Higher demand for deluxe rooms during the holidays.",
    startDate: "2026-12-18",
    endDate: "2026-12-31",
    categoryMode: "specific",
    categoryIds: ["deluxe-double", "deluxe-twin"],
    roomMode: "all",
    roomNumbers: [],
    direction: "increase",
    mode: "percent",
    value: 15,
    paused: false,
    createdAt: "2026-12-10T11:30:00.000Z",
  },
  {
    id: "rule-direct-booking",
    name: "Direct booking welcome offer",
    note: "Selected standard rooms for direct enquiries.",
    startDate: "2026-12-21",
    endDate: "2027-01-15",
    categoryMode: "specific",
    categoryIds: ["standard-double", "standard-twin"],
    roomMode: "specific",
    roomNumbers: [101, 102, 103, 201, 202],
    direction: "decrease",
    mode: "percent",
    value: 10,
    paused: false,
    createdAt: "2026-12-08T14:00:00.000Z",
  },
  {
    id: "rule-private-event",
    name: "Deluxe private event supplement",
    note: "Two rooms reserved for a private event package.",
    startDate: "2026-12-24",
    endDate: "2026-12-26",
    categoryMode: "specific",
    categoryIds: ["deluxe-double"],
    roomMode: "specific",
    roomNumbers: [501, 502],
    direction: "increase",
    mode: "fixed",
    value: 200_000,
    paused: true,
    createdAt: "2026-12-06T10:00:00.000Z",
  },
  {
    id: "rule-autumn-offer",
    name: "Autumn midweek offer",
    note: "Completed seasonal promotion.",
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    categoryMode: "specific",
    categoryIds: ["standard-triple", "standard-quadruple"],
    roomMode: "all",
    roomNumbers: [],
    direction: "decrease",
    mode: "fixed",
    value: 100_000,
    paused: false,
    createdAt: "2026-10-20T08:00:00.000Z",
  },
];

export function todayISO(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function getRuleStatus(rule: PriceChange, date = todayISO()): RuleStatus {
  if (rule.paused) return "paused";
  if (rule.endDate < date) return "expired";
  if (rule.startDate > date) return "scheduled";
  return "active";
}

export function inclusiveDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate || endDate < startDate) return 0;
  const start = parseISO(startDate);
  const end = parseISO(endDate);
  if (!isValid(start) || !isValid(end)) return 0;
  const days = differenceInCalendarDays(end, start) + 1;
  return Number.isFinite(days) ? Math.max(0, days) : 0;
}

export function calculateAdjustedPrice(
  basePrice: number,
  adjustment: Pick<PriceChange, "direction" | "mode" | "value">,
): number {
  const base = Math.max(0, Number(basePrice) || 0);
  const value = Math.max(0, Number(adjustment.value) || 0);
  const sign = adjustment.direction === "increase" ? 1 : -1;
  const delta = adjustment.mode === "percent" ? base * (value / 100) : value;
  return Math.max(0, Math.round(base + sign * delta));
}

export function getAffectedRooms(
  rule: Pick<PriceChange, "categoryMode" | "categoryIds" | "roomMode" | "roomNumbers">,
  categories: RoomCategory[] = ROOM_CATEGORIES,
  rooms: HotelRoom[] = HOTEL_ROOMS,
): HotelRoom[] {
  const categoryIds =
    rule.categoryMode === "all" ? categories.map((category) => category.id) : rule.categoryIds;
  return rooms.filter(
    (room) =>
      categoryIds.includes(room.categoryId) &&
      (rule.roomMode === "all" || rule.roomNumbers.includes(room.number)),
  );
}

export function formatMoney(value: number): string {
  return `${new Intl.NumberFormat("en-US").format(Math.round(value))} UZS`;
}

export function formatAdjustment(rule: Pick<PriceChange, "direction" | "mode" | "value">): string {
  const sign = rule.direction === "increase" ? "+" : "−";
  return rule.mode === "percent" ? `${sign}${rule.value}%` : `${sign}${formatMoney(rule.value)}`;
}

export function formatDateRange(startDate: string, endDate: string): string {
  const start = format(parseISO(startDate), "d MMM yyyy");
  const end = format(parseISO(endDate), "d MMM yyyy");
  return `${start} — ${end}`;
}

export function sortPriceChanges(rules: PriceChange[], date = todayISO()): PriceChange[] {
  const priority: Record<RuleStatus, number> = { active: 0, scheduled: 1, paused: 2, expired: 3 };
  return [...rules].sort(
    (a, b) =>
      priority[getRuleStatus(a, date)] - priority[getRuleStatus(b, date)] ||
      a.startDate.localeCompare(b.startDate) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

export function validatePriceChange(
  input: PriceChangeInput,
  categories: RoomCategory[] = ROOM_CATEGORIES,
  rooms: HotelRoom[] = HOTEL_ROOMS,
): string | null {
  if (input.name.trim().length < 3)
    return "Give this price change a clear name of at least 3 characters.";
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(input.endDate) ||
    !Number.isFinite(inclusiveDays(input.startDate, input.endDate)) ||
    inclusiveDays(input.startDate, input.endDate) <= 0
  )
    return "Choose a valid start and end date.";
  if (input.categoryMode === "specific" && input.categoryIds.length === 0)
    return "Choose at least one room category.";
  if (getAffectedRooms(input, categories, rooms).length === 0)
    return "Choose at least one affected room.";
  if (!Number.isFinite(input.value) || input.value <= 0)
    return "Enter an adjustment greater than zero.";
  if (input.mode === "percent" && input.direction === "decrease" && input.value > 100)
    return "A percentage deduction cannot be greater than 100%.";
  return null;
}

export interface RuleOverlapInfo {
  existingRule: PriceChange;
  overlapStart: string;
  overlapEnd: string;
  overlapRooms: number[];
  combinedPercent: number;
  combinedFixed: number;
  combinedLabel: string;
}

/**
 * Find every non-expired existing rule that intersects with `candidate` on both
 * dates (inclusive) and room scope, returning combined adjustment summary.
 */
export function findOverlappingRules(
  candidate: PriceChangeInput & { id?: string },
  existingRules: PriceChange[],
  categories: RoomCategory[] = ROOM_CATEGORIES,
  rooms: HotelRoom[] = HOTEL_ROOMS,
  date = todayISO(),
): RuleOverlapInfo[] {
  const candidateRooms = new Set(
    getAffectedRooms(candidate, categories, rooms).map((r) => r.number),
  );
  if (candidateRooms.size === 0) return [];

  const overlaps: RuleOverlapInfo[] = [];

  for (const existing of existingRules) {
    if (candidate.id && existing.id === candidate.id) continue;
    if (existing.endDate < date) continue;

    const overlapStart =
      candidate.startDate > existing.startDate ? candidate.startDate : existing.startDate;
    const overlapEnd = candidate.endDate < existing.endDate ? candidate.endDate : existing.endDate;
    if (overlapStart > overlapEnd) continue;

    const existingRooms = getAffectedRooms(existing, categories, rooms).map((r) => r.number);
    const overlapRooms = existingRooms.filter((n) => candidateRooms.has(n)).sort((a, b) => a - b);
    if (overlapRooms.length === 0) continue;

    let combinedPercent = 0;
    let combinedFixed = 0;
    for (const r of [existing, candidate]) {
      const sign = r.direction === "increase" ? 1 : -1;
      if (r.mode === "percent") combinedPercent += sign * (Number(r.value) || 0);
      else combinedFixed += sign * (Number(r.value) || 0);
    }

    const parts: string[] = [];
    if (combinedPercent !== 0) {
      parts.push(
        `${combinedPercent > 0 ? "+" : "−"}${Math.abs(Math.round(combinedPercent * 10) / 10)}%`,
      );
    }
    if (combinedFixed !== 0) {
      parts.push(`${combinedFixed > 0 ? "+" : "−"}${formatMoney(Math.abs(combinedFixed))}`);
    }
    overlaps.push({
      existingRule: existing,
      overlapStart,
      overlapEnd,
      overlapRooms,
      combinedPercent,
      combinedFixed,
      combinedLabel: parts.length > 0 ? parts.join(" ") : "0% (no net change)",
    });
  }

  return overlaps;
}

/**
 * Compute total stay price by applying active/scheduled (non-paused, non-expired)
 * PriceChange rules per night against the category's base nightly rate.
 */
export function computeStayTotalWithPriceChanges(params: {
  basePerNightRate: number;
  roomNumber: number;
  categoryId: string;
  checkIn: string;
  checkOut: string;
  checkInHalfDay?: boolean;
  checkOutHalfDay?: boolean;
  rules: PriceChange[];
}): {
  total: number;
  baseTotal: number;
  averageNightlyRate: number;
  hasRuleImpact: boolean;
} {
  const {
    basePerNightRate,
    roomNumber,
    categoryId,
    checkIn,
    checkOut,
    checkInHalfDay,
    checkOutHalfDay,
    rules,
  } = params;

  if (!checkIn || !checkOut || basePerNightRate <= 0) {
    return { total: 0, baseTotal: 0, averageNightlyRate: basePerNightRate, hasRuleImpact: false };
  }

  const start = parseISO(checkIn);
  const end = parseISO(checkOut);
  if (!isValid(start) || !isValid(end)) {
    return { total: 0, baseTotal: 0, averageNightlyRate: basePerNightRate, hasRuleImpact: false };
  }

  const dayDiff = Math.max(0, differenceInCalendarDays(end, start));
  const halfAdj = (checkInHalfDay ? 0.5 : 0) + (checkOutHalfDay ? 0.5 : 0);
  const totalNights = dayDiff + halfAdj;
  if (totalNights <= 0) {
    return { total: 0, baseTotal: 0, averageNightlyRate: basePerNightRate, hasRuleImpact: false };
  }

  const today = todayISO();
  const rateForDate = (dateIso: string): { rate: number; impacted: boolean } => {
    const matched = rules.filter((r) => {
      if (r.paused || r.endDate < today) return false;
      if (dateIso < r.startDate || dateIso > r.endDate) return false;
      const catOk = r.categoryMode === "all" || r.categoryIds.includes(categoryId);
      const roomOk = r.roomMode === "all" || r.roomNumbers.includes(roomNumber);
      return catOk && roomOk;
    });
    if (matched.length === 0) return { rate: basePerNightRate, impacted: false };

    let delta = 0;
    for (const r of matched) {
      const sign = r.direction === "increase" ? 1 : -1;
      delta += sign * (r.mode === "percent" ? (basePerNightRate * r.value) / 100 : r.value);
    }
    const next = Math.max(0, Math.round(basePerNightRate + delta));
    return { rate: next, impacted: next !== basePerNightRate };
  };

  let sum = 0;
  let hasRuleImpact = false;
  for (let i = 0; i < dayDiff; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const r = rateForDate(format(d, "yyyy-MM-dd"));
    if (r.impacted) hasRuleImpact = true;
    sum += r.rate;
  }
  if (checkInHalfDay) {
    const r = rateForDate(checkIn);
    if (r.impacted) hasRuleImpact = true;
    sum += r.rate * 0.5;
  }
  if (checkOutHalfDay) {
    const r = rateForDate(checkOut);
    if (r.impacted) hasRuleImpact = true;
    sum += r.rate * 0.5;
  }

  const total = Math.round(sum);
  const baseTotal = Math.round(totalNights * basePerNightRate);
  const averageNightlyRate = totalNights > 0 ? Math.round(total / totalNights) : basePerNightRate;
  return { total, baseTotal, averageNightlyRate, hasRuleImpact };
}
