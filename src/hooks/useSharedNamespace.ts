import { useCallback, useEffect, useMemo, useRef } from "react";
import { useSharedState } from "@/lib/hotel-sync";
import { scopeStateKey, useTenantId } from "@/contexts/TenantContext";

export type RecordMap = Record<string, Record<string, unknown>>;

const memCache: Record<string, RecordMap> = {};

/**
 * Syncs a record-map (keyed by bookingId) through authenticated server
 * functions + compare-and-swap, scoped per hotel.
 * Both `passports` and `anketas` stay identical across every browser/role
 * without losing concurrent edits to different bookings.
 */
export function useSharedNamespace(baseKey: "passports" | "anketas", eventNameBase: string) {
  const tenantId = useTenantId();
  const key = scopeStateKey(baseKey, tenantId);
  const eventName = `${eventNameBase}:${tenantId}`;
  const { data, setData } = useSharedState<RecordMap>(baseKey, {});
  const map = useMemo(
    () => (data && typeof data === "object" && !Array.isArray(data) ? data : {}),
    [data],
  );
  const mapRef = useRef<RecordMap>(map);

  useEffect(() => {
    mapRef.current = map;
    memCache[key] = map;
  }, [key, map]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onLocal = () => {
      /* state is already driven by useSharedState */
    };
    window.addEventListener(eventName, onLocal);
    return () => window.removeEventListener(eventName, onLocal);
  }, [eventName]);

  const setRecord = useCallback(
    (id: string, record: Record<string, unknown>) => {
      setData((prev) => {
        const base = prev && typeof prev === "object" && !Array.isArray(prev) ? prev : {};
        const next = { ...base, [id]: record };
        mapRef.current = next;
        memCache[key] = next;
        return next;
      });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event(eventName));
      }
    },
    [setData, key, eventName],
  );

  return { map, setRecord };
}
