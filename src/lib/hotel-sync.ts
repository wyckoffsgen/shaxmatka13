import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { scopeStateKey, useTenantId } from "@/contexts/TenantContext";
import { SESSION_TOKEN_KEY } from "@/integrations/supabase/client";
import { getHotelState, setHotelState } from "@/lib/hotel-state.functions";

export type HotelStateKey =
  | "bookings"
  | "grid"
  | "admins"
  | "audit"
  | "auth-history"
  | "guests"
  | "hotels"
  | "hotel-details"
  | "passports"
  | "anketas"
  | "price-changes";

interface Row<T> {
  stateData: T;
  version: number;
  updatedAt: string;
}
const FLUSH_MS = 180;
const POLL_MS = 2500;

function currentSession(): string {
  try {
    return sessionStorage.getItem(SESSION_TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

const activeReads = new Map<string, Promise<unknown>>();

function readRemoteState<T>(key: string, session: string): Promise<Row<T> | null> {
  const requestKey = `${session}:${key}`;
  const active = activeReads.get(requestKey);
  if (active) return active as Promise<Row<T> | null>;

  const request = getHotelState({ data: { key, session } })
    .then((value) => value as Row<T> | null)
    .finally(() => activeReads.delete(requestKey));
  activeReads.set(requestKey, request);
  return request;
}

function sessionEventVersion(): number {
  return 0;
}

async function persistQueued<T>(
  key: string,
  session: string,
  initialVersion: number,
  initialBase: T,
  updates: Array<(prev: T) => T>,
): Promise<void> {
  let version = initialVersion;
  let base = initialBase;
  for (let attempt = 0; attempt < 6; attempt++) {
    let candidate = base;
    for (const update of updates) candidate = update(candidate);
    const result = (await setHotelState({
      data: { key, session, expectedVersion: version, stateData: candidate },
    })) as Row<T> & { committed: boolean };
    if (result.committed) return;
    version = result.version;
    base = result.stateData;
  }
}

/**
 * Tenant state is read/written only through server functions. Each request
 * validates the opaque app session and the account's hotel/chain membership
 * before the service-role client touches the database. Browser-side direct
 * table access and Realtime subscriptions are intentionally not used.
 */
export function useSharedState<T>(baseKey: HotelStateKey, initial: T) {
  const tenantId = useTenantId();
  const key = scopeStateKey(baseKey, tenantId);
  const [data, setDataState] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const [sessionRevision, setSessionRevision] = useState(sessionEventVersion);
  const initialRef = useRef(initial);
  const versionRef = useRef(0);
  const committedRef = useRef<T>(initial);
  const pendingRef = useRef<Array<(prev: T) => T>>([]);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushingRef = useRef(false);
  const readyRef = useRef(false);
  const keyRef = useRef(key);
  keyRef.current = key;
  const activeKeyRef = useRef(key);
  const dataKeyRef = useRef(key);
  const sessionRef = useRef("");

  useEffect(() => {
    const onSessionChange = () => setSessionRevision((v) => v + 1);
    window.addEventListener("app-session-changed", onSessionChange);
    return () => window.removeEventListener("app-session-changed", onSessionChange);
  }, []);

  const load = useCallback(async (requestedKey: string, session: string, seed: boolean) => {
    const row = await readRemoteState<T>(requestedKey, session);
    if (row) return row;
    if (!seed) return null;
    const created = (await setHotelState({
      data: { key: requestedKey, session, expectedVersion: 0, stateData: initialRef.current },
    })) as Row<T> & { committed: boolean };
    return created;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const session = currentSession();
    const previousKey = activeKeyRef.current;
    const previousSession = sessionRef.current;
    const preservePendingForFirstLogin =
      previousKey === key && !previousSession && Boolean(session);
    if (
      previousKey !== key &&
      pendingRef.current.length &&
      previousSession &&
      !flushingRef.current
    ) {
      const queued = pendingRef.current.slice();
      const base = committedRef.current;
      const version = versionRef.current;
      void persistQueued(previousKey, previousSession, version, base, queued).catch((error) => {
        console.error(`[hotel-sync] could not finish pending save for ${previousKey}`, error);
      });
    }
    if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    activeKeyRef.current = key;
    dataKeyRef.current = key;
    sessionRef.current = session;
    readyRef.current = false;
    setReady(false);
    versionRef.current = 0;
    committedRef.current = initialRef.current;
    if (!preservePendingForFirstLogin) pendingRef.current = [];
    setDataState(initialRef.current);

    if (!session) {
      readyRef.current = true;
      setReady(true);
      return () => {
        cancelled = true;
      };
    }

    const initialize = async () => {
      try {
        const row = await load(key, session, key !== "hotels");
        if (cancelled) return;
        if (row) {
          versionRef.current = row.version;
          committedRef.current = row.stateData;
          let visible = row.stateData;
          for (const update of pendingRef.current) visible = update(visible);
          setDataState(visible);
        }
      } catch (error) {
        if (!cancelled) {
          console.error(`[hotel-sync] initial load failed for ${key}`, error);
          setDataState(initialRef.current);
        }
      } finally {
        if (!cancelled) {
          readyRef.current = true;
          setReady(true);
          if (pendingRef.current.length) {
            if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
            flushTimerRef.current = setTimeout(() => {
              void flushRef.current();
            }, 10);
          }
        }
      }
    };
    void initialize();
    return () => {
      cancelled = true;
    };
  }, [key, sessionRevision, load]);

  const flush = useCallback(async () => {
    if (!readyRef.current || flushingRef.current || pendingRef.current.length === 0) return;
    const session = currentSession();
    if (!session) return;
    flushingRef.current = true;
    try {
      for (let attempt = 0; attempt < 6; attempt++) {
        const queued = pendingRef.current.slice();
        if (!queued.length) return;
        let candidate = committedRef.current;
        for (const update of queued) candidate = update(candidate);
        const result = (await setHotelState({
          data: {
            key,
            session,
            expectedVersion: versionRef.current,
            stateData: candidate,
          },
        })) as Row<T> & { committed: boolean };

        if (keyRef.current !== key || currentSession() !== session) return;
        if (result.committed) {
          pendingRef.current = pendingRef.current.slice(queued.length);
          versionRef.current = result.version;
          committedRef.current = result.stateData;
          let visible = result.stateData;
          for (const update of pendingRef.current) visible = update(visible);
          setDataState(visible);
          if (!pendingRef.current.length) return;
        } else {
          versionRef.current = result.version;
          committedRef.current = result.stateData;
        }
      }
      if (pendingRef.current.length) {
        toast.error("Не удалось сохранить изменения. Повторите попытку.");
      }
    } catch (error) {
      console.error(`[hotel-sync] save failed for ${key}`, error);
      toast.error("Изменения не сохранены: проверьте доступ и подключение.");
    } finally {
      flushingRef.current = false;
    }
  }, [key]);

  const flushRef = useRef(flush);
  flushRef.current = flush;

  const setData = useCallback((updater: T | ((prev: T) => T)) => {
    const update: (prev: T) => T =
      typeof updater === "function" ? (updater as (prev: T) => T) : () => updater;
    pendingRef.current.push(update);
    setDataState((prev) => update(prev));
    if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    flushTimerRef.current = setTimeout(() => {
      void flushRef.current();
    }, FLUSH_MS);
  }, []);

  // Polling replaces Realtime because the custom application session is not
  // a Supabase JWT and cannot safely authorize Postgres Changes subscriptions.
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      const session = currentSession();
      if (!session || session !== sessionRef.current || !readyRef.current) return;
      try {
        const row = await readRemoteState<T>(key, session);
        if (cancelled || !row || row.version <= versionRef.current) return;
        versionRef.current = row.version;
        committedRef.current = row.stateData;
        let visible = row.stateData;
        for (const update of pendingRef.current) visible = update(visible);
        setDataState(visible);
      } catch (error) {
        if (!cancelled) console.warn(`[hotel-sync] refresh failed for ${key}`, error);
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [key, sessionRevision]);

  const flushNow = useCallback(() => {
    void flushRef.current();
  }, []);

  const current = dataKeyRef.current === key;
  return {
    data: current ? data : initialRef.current,
    setData,
    ready: current && ready,
    flushNow,
  } as const;
}

/** Adds one entry to the top of a hotel's list using the same server authorization. */
export async function prependRemote<T>(key: string, item: T, max: number) {
  const session = currentSession();
  if (!session) return;
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const row = await readRemoteState<T[]>(key, session);
      const expected = row?.version ?? 0;
      const list = Array.isArray(row?.stateData) ? row.stateData : [];
      const result = (await setHotelState({
        data: { key, session, expectedVersion: expected, stateData: [item, ...list].slice(0, max) },
      })) as Row<T[]> & { committed: boolean };
      if (result.committed) return;
    }
  } catch (error) {
    console.error("[hotel-sync] prepend failed", error);
  }
}
