import { createContext, useContext, useCallback, useMemo, type ReactNode } from "react";
import { useSharedState } from "@/lib/hotel-sync";
import { useHotels, type HotelCredentials } from "@/contexts/HotelsContext";

const MAIN_ADMIN_ID = "hc_main_admin";

export interface AdminRecord {
  id: string;
  name: string;
  surname: string;
  idNumber: string;
  username: string;
  password: string;
  fingerprintId: string;
  enabled?: boolean;
  hasPassword?: boolean;
  createdAt: string;
}

export type AdminInput = Omit<AdminRecord, "id" | "createdAt">;

interface AdminsContextValue {
  admins: AdminRecord[];
  addAdmin: (input: AdminInput) => AdminRecord;
  updateAdmin: (id: string, patch: Partial<AdminInput>) => void;
  removeAdmin: (id: string) => void;
  findByUsername: (username: string) => AdminRecord | undefined;
}

function normalize(list: unknown): AdminRecord[] {
  if (!Array.isArray(list)) return [];
  return list.map((item) => {
    const a =
      item && typeof item === "object" && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : {};
    return {
      id: String(a.id ?? `adm_${Math.random().toString(36).slice(2, 9)}`),
      name: String(a.name ?? ""),
      surname: String(a.surname ?? ""),
      idNumber: String(a.idNumber ?? ""),
      username: String(a.username ?? ""),
      password: String(a.password ?? ""),
      fingerprintId: String(a.fingerprintId ?? ""),
      enabled: a?.enabled !== false,
      createdAt: String(a.createdAt ?? new Date().toISOString()),
    };
  });
}

const AdminsContext = createContext<AdminsContextValue | undefined>(undefined);

export function AdminsProvider({ children }: { children: ReactNode }) {
  const { data, setData } = useSharedState<AdminRecord[]>("admins", []);
  const stored = useMemo(() => normalize(data), [data]);
  // Admin logins are linked to the hotel's credentials (main admin + extra
  // admin logins): both sides read and write the same username/password.
  const { activeHotel, updateHotel } = useHotels();
  const creds = activeHotel.credentials;

  const admins = useMemo(() => {
    const byId = new Map(stored.map((a) => [a.id, a]));
    const linked: AdminRecord[] = [];
    const linkedIds = new Set<string>();
    const push = (
      id: string,
      name: string,
      username: string,
      password: string,
      enabled: boolean,
    ) => {
      if (!username) return;
      const prof = byId.get(id);
      const [fn, ...rest] = name.trim().split(/\s+/);
      linked.push({
        id,
        name: prof?.name ?? fn ?? "",
        surname: prof?.surname ?? rest.join(" "),
        idNumber: prof?.idNumber ?? "",
        fingerprintId: prof?.fingerprintId ?? "",
        enabled,
        createdAt: prof?.createdAt ?? activeHotel.createdAt,
        username,
        password,
        hasPassword: (id === MAIN_ADMIN_ID ? creds.admin : creds.extras.find((x) => x.id === id))
          ?.hasPassword,
      });
      linkedIds.add(id);
    };
    push(
      MAIN_ADMIN_ID,
      "Админ",
      creds.admin.username,
      creds.admin.password,
      creds.admin.enabled !== false,
    );
    creds.extras
      .filter((x) => x.role === "admin")
      .forEach((x) => push(x.id, x.name, x.username, x.password, x.enabled !== false));
    const unlinked = stored.filter((a) => !linkedIds.has(a.id) && !a.id.startsWith("lnk_"));
    return [...linked, ...unlinked];
  }, [stored, creds, activeHotel.createdAt]);

  const writeCreds = useCallback(
    (fn: (c: HotelCredentials) => HotelCredentials) => {
      updateHotel(activeHotel.id, { credentials: fn(activeHotel.credentials) });
    },
    [updateHotel, activeHotel],
  );

  const addAdmin = useCallback<AdminsContextValue["addAdmin"]>(
    (input) => {
      const isEnabled = input.enabled !== false;
      const rec: AdminRecord = {
        id: `adm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        name: input.name.trim(),
        surname: input.surname.trim(),
        idNumber: input.idNumber.trim(),
        username: input.username.trim().toLowerCase(),
        password: input.password,
        fingerprintId: input.fingerprintId.trim(),
        enabled: isEnabled,
        createdAt: new Date().toISOString(),
      };
      setData((prev) => [rec, ...normalize(prev)]);
      writeCreds((c) => ({
        ...c,
        extras: [
          ...c.extras,
          {
            id: rec.id,
            role: "admin",
            name: `${rec.name} ${rec.surname}`.trim(),
            username: rec.username,
            password: rec.password,
            enabled: isEnabled,
          },
        ],
      }));
      return rec;
    },
    [setData, writeCreds],
  );

  const updateAdmin = useCallback<AdminsContextValue["updateAdmin"]>(
    (id, patch) => {
      const current = admins.find((a) => a.id === id);
      if (!current) return;
      const isEnabled = patch.enabled !== undefined ? patch.enabled : current.enabled !== false;
      const next: AdminRecord = {
        ...current,
        ...patch,
        enabled: isEnabled,
        username: patch.username ? patch.username.trim().toLowerCase() : current.username,
      };
      setData((prev) => {
        const list = normalize(prev);
        return list.some((a) => a.id === id)
          ? list.map((a) => (a.id === id ? next : a))
          : [next, ...list];
      });
      writeCreds((c) => {
        if (id === MAIN_ADMIN_ID)
          return {
            ...c,
            admin: {
              ...c.admin,
              username: next.username,
              password: next.password,
              enabled: isEnabled,
            },
          };
        const exists = c.extras.some((x) => x.id === id);
        const entry = {
          id,
          role: "admin" as const,
          name: `${next.name} ${next.surname}`.trim(),
          username: next.username,
          password: next.password,
          enabled: isEnabled,
        };
        return {
          ...c,
          extras: exists
            ? c.extras.map((x) => (x.id === id ? { ...x, ...entry } : x))
            : [...c.extras, entry],
        };
      });
    },
    [admins, setData, writeCreds],
  );

  const removeAdmin = useCallback<AdminsContextValue["removeAdmin"]>(
    (id) => {
      setData((prev) => normalize(prev).filter((a) => a.id !== id));
      writeCreds((c) =>
        id === MAIN_ADMIN_ID
          ? { ...c, admin: { ...c.admin, username: "", password: "", hasPassword: false } }
          : { ...c, extras: c.extras.filter((x) => x.id !== id) },
      );
    },
    [setData, writeCreds],
  );

  const findByUsername = useCallback(
    (username: string) => {
      const u = username.trim().toLowerCase();
      return admins.find((a) => a.username.toLowerCase() === u);
    },
    [admins],
  );

  const value = useMemo(
    () => ({ admins, addAdmin, updateAdmin, removeAdmin, findByUsername }),
    [admins, addAdmin, updateAdmin, removeAdmin, findByUsername],
  );
  return <AdminsContext.Provider value={value}>{children}</AdminsContext.Provider>;
}

export function useAdmins() {
  const ctx = useContext(AdminsContext);
  if (!ctx) throw new Error("useAdmins must be used within AdminsProvider");
  return ctx;
}
