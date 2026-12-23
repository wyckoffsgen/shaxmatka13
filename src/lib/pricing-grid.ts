import type { HotelRoom, PriceChange, RoomCategory } from "./pricing";

export interface PricingRegion {
  start: number;
  end: number;
  firstRoom: number;
  roomCount: number;
  rules: PriceChange[];
}
export function roomMatchesRule(room: HotelRoom, rule: PriceChange): boolean {
  return (
    (rule.categoryMode === "all" || rule.categoryIds.includes(room.categoryId)) &&
    (rule.roomMode === "all" || rule.roomNumbers.includes(room.number))
  );
}
/** Merge identical schedules horizontally, then across adjacent room rows. */
export function buildPricingRegions(
  rooms: HotelRoom[],
  dates: string[],
  rules: PriceChange[],
): PricingRegion[] {
  const regions: PricingRegion[] = [];
  const ordered = [...rules].sort((a, b) => a.id.localeCompare(b.id));
  rooms.forEach((room, row) => {
    const applicable = ordered.filter((rule) => roomMatchesRule(room, rule));
    let start = 0;
    while (start < dates.length) {
      const day = dates[start] ?? "";
      const active = applicable.filter((rule) => rule.startDate <= day && rule.endDate >= day);
      const key = active.map((rule) => rule.id).join("|");
      let end = start + 1;
      while (end < dates.length) {
        const next = dates[end] ?? "";
        if (
          applicable
            .filter((rule) => rule.startDate <= next && rule.endDate >= next)
            .map((rule) => rule.id)
            .join("|") !== key
        )
          break;
        end++;
      }
      if (active.length) {
        const above = regions.find(
          (region) =>
            region.start === start &&
            region.end === end &&
            region.firstRoom + region.roomCount === row &&
            region.rules.map((rule) => rule.id).join("|") === key,
        );
        if (above) above.roomCount++;
        else regions.push({ start, end, firstRoom: row, roomCount: 1, rules: active });
      }
      start = end;
    }
  });
  return regions;
}
/** All percentage and fixed deltas use the unchanged category base rate. */
export function combinedAdjustment(basePrice: number, rules: PriceChange[]): number | null {
  if (basePrice <= 0) return null;
  const delta = rules
    .filter((rule) => !rule.paused)
    .reduce(
      (total, rule) =>
        total +
        (rule.direction === "increase" ? 1 : -1) *
          (rule.mode === "percent" ? (basePrice * rule.value) / 100 : rule.value),
      0,
    );
  return Math.round(Math.max(-100, (delta / basePrice) * 100) * 100) / 100;
}
export function formatCombinedAdjustment(basePrice: number, rules: PriceChange[]): string {
  const value = combinedAdjustment(basePrice, rules);
  if (value === null) return "Base rate needed";
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)}%${value < 0 ? " discount" : value > 0 ? " increase" : " net change"}`;
}
export function buildRuleColors(rules: PriceChange[]) {
  return new Map(
    [...rules]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((rule) => {
        const hash = [...rule.id].reduce(
          (value, character) => (value * 31 + character.charCodeAt(0)) >>> 0,
          0,
        );
        const hue = hash % 360;
        return [
          rule.id,
          { bg: `hsl(${hue} 75% 87%)`, border: `hsl(${hue} 60% 44%)`, text: `hsl(${hue} 65% 23%)` },
        ];
      }),
  );
}
export function categoryForRoom(room: HotelRoom, categories: RoomCategory[]) {
  return categories.find((category) => category.id === room.categoryId);
}
