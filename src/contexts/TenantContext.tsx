import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * Tenant = the hotel whose workspace is currently open.
 *
 * Every piece of shared state (bookings, grid, admins, guests, audit,
 * auth-history, anketas, passports) is stored under a key that is suffixed
 * with the tenant id, so two hotels never see each other's data while
 * sharing exactly the same functional structure.
 *
 * The original hotel (`sayohat`) keeps the legacy un-suffixed keys so all
 * existing data stays exactly where it was.
 */
export const DEFAULT_TENANT_ID = "sayohat";

const TENANT_KEY = "hotel:active-hotel:v1";

interface TenantContextValue {
  tenantId: string;
  setTenantId: (id: string) => void;
  hydrated: boolean;
}

const TenantContext = createContext<TenantContextValue | undefined>(undefined);

export function TenantProvider({ children }: { children: ReactNode }) {
  const [tenantId, setState] = useState<string>(DEFAULT_TENANT_ID);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(TENANT_KEY);
      if (raw) setState(raw);
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  const setTenantId = useCallback((id: string) => {
    if (!id) return;
    setState(id);
    try {
      window.localStorage.setItem(TENANT_KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(
    () => ({ tenantId, setTenantId, hydrated }),
    [tenantId, setTenantId, hydrated],
  );

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant(): TenantContextValue {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant must be used within TenantProvider");
  return ctx;
}

/** Safe read for modules that may render outside the provider (SSR shells). */
export function useTenantId(): string {
  const ctx = useContext(TenantContext);
  return ctx?.tenantId ?? DEFAULT_TENANT_ID;
}

/** Global (cross-tenant) state keys that must never be namespaced. */
const GLOBAL_KEYS = new Set(["hotels"]);

export function scopeStateKey(key: string, tenantId: string): string {
  if (GLOBAL_KEYS.has(key)) return key;
  if (!tenantId || tenantId === DEFAULT_TENANT_ID) return key;
  // The shared-state table only accepts [a-z0-9_-] keys, so the tenant suffix
  // is sanitised and lowercased before being appended.
  const safeTenant = tenantId
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 40);
  if (!safeTenant) return key;
  return `${key}--${safeTenant}`;
}
