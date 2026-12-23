import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { useSharedState } from "@/lib/hotel-sync";
import { useHotelGrid } from "@/hooks/HotelGridContext";
import { useBookingsContext } from "@/hooks/BookingsContext";
import { useAudit } from "@/contexts/AuditContext";
import { useAuth } from "@/contexts/AuthContext";
import { computePerNightRate, repriceSegments, sumSegments } from "@/lib/bookingPricing";
import {
  computeStayTotalWithPriceChanges,
  type HotelRoom,
  type PriceChange,
  type PriceChangeInput,
  type RoomCategory,
} from "@/lib/pricing";

interface PricingContextValue {
  rules: PriceChange[];
  ready: boolean;
  categories: RoomCategory[];
  rooms: HotelRoom[];
  addRule: (input: PriceChangeInput) => PriceChange;
  updateRule: (id: string, input: PriceChangeInput) => void;
  toggleRulePause: (id: string) => void;
  duplicateRule: (id: string) => void;
  deleteRule: (id: string) => void;
  computeBookingPrice: (params: {
    basePerNightRate: number;
    roomNumber: number;
    categoryId: string;
    checkIn: string;
    checkOut: string;
    checkInHalfDay?: boolean;
    checkOutHalfDay?: boolean;
  }) => ReturnType<typeof computeStayTotalWithPriceChanges>;
}

const PricingContext = createContext<PricingContextValue | null>(null);

const LOCKED_BOOKING_STATUSES = new Set([
  "in-house",
  "checked-out",
  "dirty",
  "cleaned",
  "maintenance",
]);

export function PricingProvider({ children }: { children: ReactNode }) {
  const { data, setData, ready } = useSharedState<PriceChange[]>("price-changes", []);
  const { categories: hotelCategories, rooms: hotelRooms, categoryRates } = useHotelGrid();
  const { bookings, updateBooking } = useBookingsContext();
  const { log } = useAudit();
  const { user } = useAuth();

  const rules = useMemo<PriceChange[]>(() => (Array.isArray(data) ? data : []), [data]);

  const categories = useMemo<RoomCategory[]>(
    () =>
      hotelCategories.map((c) => ({
        id: c.id,
        name: c.label.en || c.label.ru || c.label.uz || c.short || c.id,
        short: c.short,
        maxGuests: c.maxGuests,
        basePrice: computePerNightRate(categoryRates, c.id, "resident", 1),
      })),
    [hotelCategories, categoryRates],
  );

  const rooms = useMemo<HotelRoom[]>(
    () => hotelRooms.map((r) => ({ number: r.number, categoryId: r.category })),
    [hotelRooms],
  );

  const actor = useMemo(
    () =>
      user
        ? { username: user.username, role: user.role, adminId: user.adminId ?? null }
        : { username: "superuser", role: "superuser" as const, adminId: null },
    [user],
  );

  const addRule = useCallback(
    (input: PriceChangeInput): PriceChange => {
      const rule: PriceChange = {
        ...input,
        id: `rule-${crypto.randomUUID()}`,
        paused: false,
        createdAt: new Date().toISOString(),
      };
      setData((current) => [rule, ...(Array.isArray(current) ? current : [])]);
      log({
        actor,
        category: "system",
        action: "price_rule.created",
        summary: `Created price change "${rule.name}" (${rule.startDate} — ${rule.endDate})`,
        details: { rule },
      });
      return rule;
    },
    [setData, log, actor],
  );

  const updateRule = useCallback(
    (id: string, input: PriceChangeInput) => {
      setData((current) =>
        (Array.isArray(current) ? current : []).map((rule) =>
          rule.id === id ? { ...rule, ...input } : rule,
        ),
      );
      log({
        actor,
        category: "system",
        action: "price_rule.updated",
        summary: `Updated price change "${input.name}"`,
        details: { id, input },
      });
    },
    [setData, log, actor],
  );

  const toggleRulePause = useCallback(
    (id: string) => {
      const target = rules.find((r) => r.id === id);
      setData((current) =>
        (Array.isArray(current) ? current : []).map((rule) =>
          rule.id === id ? { ...rule, paused: !rule.paused } : rule,
        ),
      );
      log({
        actor,
        category: "system",
        action: "price_rule.toggled",
        summary: target
          ? `${target.paused ? "Resumed" : "Paused"} price change "${target.name}"`
          : `Toggled price change ${id}`,
        details: { id },
      });
    },
    [rules, setData, log, actor],
  );

  const duplicateRule = useCallback(
    (id: string) => {
      setData((current) => {
        const list = Array.isArray(current) ? current : [];
        const source = list.find((rule) => rule.id === id);
        if (!source) return list;
        const copy: PriceChange = {
          ...source,
          id: `rule-${crypto.randomUUID()}-copy`,
          name: `${source.name} copy`,
          paused: true,
          createdAt: new Date().toISOString(),
        };
        return [copy, ...list];
      });
    },
    [setData],
  );

  const deleteRule = useCallback(
    (id: string) => {
      const target = rules.find((r) => r.id === id);
      setData((current) =>
        (Array.isArray(current) ? current : []).filter((rule) => rule.id !== id),
      );
      log({
        actor,
        category: "system",
        action: "price_rule.deleted",
        summary: target ? `Deleted price change "${target.name}"` : `Deleted price change ${id}`,
        details: { id, target },
      });
    },
    [rules, setData, log, actor],
  );

  const computeBookingPrice = useCallback(
    (params: {
      basePerNightRate: number;
      roomNumber: number;
      categoryId: string;
      checkIn: string;
      checkOut: string;
      checkInHalfDay?: boolean;
      checkOutHalfDay?: boolean;
    }) => computeStayTotalWithPriceChanges({ ...params, rules }),
    [rules],
  );

  // Automatically recalculate EVERY booking whenever rules or base rates change,
  // EXCEPT bookings already checked in and living ("in-house") or completed.
  const lastSyncFingerprintRef = useRef<string>("");
  useEffect(() => {
    if (!ready) return;
    if (hotelRooms.length === 0) return;

    const fingerprint = JSON.stringify({
      rules: rules.map((r) => ({
        id: r.id,
        startDate: r.startDate,
        endDate: r.endDate,
        categoryMode: r.categoryMode,
        categoryIds: r.categoryIds,
        roomMode: r.roomMode,
        roomNumbers: r.roomNumbers,
        direction: r.direction,
        mode: r.mode,
        value: r.value,
        paused: r.paused,
      })),
      categoryRates,
      bookingKeys: bookings
        .filter((b) => !LOCKED_BOOKING_STATUSES.has(b.status))
        .map(
          (b) =>
            `${b.id}:${b.roomNumber}:${b.checkIn}:${b.checkOut}:${b.guestCount}:${b.residency ?? "resident"}:${b.status}:${b.checkInHalfDay ? 1 : 0}:${b.checkOutHalfDay ? 1 : 0}`,
        ),
    });

    if (fingerprint === lastSyncFingerprintRef.current) return;
    lastSyncFingerprintRef.current = fingerprint;

    for (const b of bookings) {
      if (LOCKED_BOOKING_STATUSES.has(b.status)) continue;
      const room = hotelRooms.find((r) => r.number === b.roomNumber);
      if (!room) continue;
      const residency = (b.residency ?? "resident") as "resident" | "nonResident";
      const guestCount = Math.max(1, Number(b.guestCount) || 1);

      if (b.segments && b.segments.length > 0) {
        const nextSegs = repriceSegments(b.segments, categoryRates, residency, guestCount, rules);
        const nextTotal = sumSegments(nextSegs);
        if (nextTotal > 0 && (nextTotal !== b.price || nextTotal !== b.paymentAmount)) {
          updateBooking(b.id, {
            segments: nextSegs,
            price: nextTotal,
            paymentAmount: nextTotal,
          });
        }
        continue;
      }

      const baseRate = computePerNightRate(categoryRates, room.category, residency, guestCount);
      if (baseRate <= 0) continue;

      const calc = computeStayTotalWithPriceChanges({
        basePerNightRate: baseRate,
        roomNumber: b.roomNumber,
        categoryId: room.category,
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        checkInHalfDay: b.checkInHalfDay,
        checkOutHalfDay: b.checkOutHalfDay,
        rules,
      });

      if (calc.total > 0 && (calc.total !== b.price || calc.total !== b.paymentAmount)) {
        updateBooking(b.id, {
          price: calc.total,
          paymentAmount: calc.total,
        });
      }
    }
  }, [ready, rules, categoryRates, hotelRooms, bookings, updateBooking]);

  const value = useMemo<PricingContextValue>(
    () => ({
      rules,
      ready,
      categories,
      rooms,
      addRule,
      updateRule,
      toggleRulePause,
      duplicateRule,
      deleteRule,
      computeBookingPrice,
    }),
    [
      rules,
      ready,
      categories,
      rooms,
      addRule,
      updateRule,
      toggleRulePause,
      duplicateRule,
      deleteRule,
      computeBookingPrice,
    ],
  );

  return <PricingContext.Provider value={value}>{children}</PricingContext.Provider>;
}

export function usePricing() {
  const context = useContext(PricingContext);
  if (!context) throw new Error("usePricing must be used inside PricingProvider");
  return context;
}
