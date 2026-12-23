import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useSharedState } from "@/lib/hotel-sync";
import { DEFAULT_TENANT_ID, useTenant } from "@/contexts/TenantContext";
import {
  applyHotelPlacements,
  withHotelAccess,
  type HotelPlacement,
} from "@/lib/hotel-organization";

/**
 * Hotels registry shared across every browser (backed by `hotel_app_state`,
 * key `hotels`). The director panel lists the hotels that are *connected*;
 * the superuser manages the registry itself (add / edit / connect / remove).
 */
export interface RoleCredential {
  username: string;
  password: string;
  /** When false this login is blocked (cannot sign in). Defaults to true. */
  enabled: boolean;
  /** Set by the database: a password hash exists. The password itself is never sent back. */
  hasPassword?: boolean;
}

export type HotelRoleKey = "director" | "admin" | "manager";

/** Additional staff login for a hotel (added via the "+" button per role). */
export interface ExtraCredential extends RoleCredential {
  id: string;
  role: HotelRoleKey;
  name: string;
}

/**
 * Per-hotel role credentials. `superuser` stays a global role and is never
 * stored here.
 */
export interface HotelCredentials {
  director: RoleCredential;
  admin: RoleCredential;
  manager: RoleCredential;
  extras: ExtraCredential[];
}

export const EMPTY_CREDENTIALS: HotelCredentials = {
  director: { username: "", password: "", enabled: true },
  admin: { username: "", password: "", enabled: true },
  manager: { username: "", password: "", enabled: true },
  extras: [],
};

export interface HotelRecord {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  site: string;
  logo: string; // data URL or empty
  connected: boolean; // visible in the director panel dropdown
  credentials: HotelCredentials;
  /** Hotel chain name; empty = individual hotel. */
  chain: string;
  /** Director usernames (from any hotel) who see this hotel in their switcher. */
  directorAccess: string[];
  createdAt: string;
}

export type HotelInput = Omit<
  HotelRecord,
  "id" | "createdAt" | "credentials" | "chain" | "directorAccess"
> & {
  credentials?: HotelCredentials;
  chain?: string;
  directorAccess?: string[];
  /** Pre-generated id for a new hotel (its logo folder uses it). */
  id?: string;
};

export interface DirectorAccount {
  username: string;
  label: string;
  hotelId: string;
  hotelName: string;
  /** Chain of the director's home hotel; empty = individual. */
  chain: string;
  /** Built-in director: offered for every hotel. */
  system?: boolean;
}

/** Every director login across all hotels (main + extra) plus the built-in one. */
export function listDirectors(hotels: HotelRecord[]): DirectorAccount[] {
  const out: DirectorAccount[] = [];
  const seen = new Set<string>();
  // Built-in entry first so it is always among the visible ones.
  const push = (d: DirectorAccount) => {
    if (!d.username || seen.has(d.username)) return;
    seen.add(d.username);
    out.push(d);
  };
  push({
    username: "director",
    label: "Главный директор",
    hotelId: DEFAULT_TENANT_ID,
    hotelName: "Системный",
    chain: "",
    system: true,
  });
  for (const h of hotels) {
    push({
      username: h.credentials.director.username,
      label: "Директор",
      hotelId: h.id,
      hotelName: h.name,
      chain: h.chain,
    });
    for (const x of h.credentials.extras) {
      if (x.role === "director")
        push({
          username: x.username,
          label: x.name || "Директор",
          hotelId: h.id,
          hotelName: h.name,
          chain: h.chain,
        });
    }
  }
  return out;
}

/** Hotels a signed-in director may switch between. */
export function hotelsForDirector(
  hotels: HotelRecord[],
  username: string,
  homeHotelId?: string,
): HotelRecord[] {
  const u = username.trim().toLowerCase();
  const group = (hotels.find((h) => h.id === homeHotelId)?.chain ?? "").toLowerCase();
  // Granted access only counts inside the director's own group (same chain, or
  // individual-to-individual), so moving a hotel never leaks it to another group.
  return hotels.filter(
    (h) =>
      h.connected &&
      (h.id === homeHotelId ||
        (h.directorAccess.includes(u) && (u === "director" || h.chain.toLowerCase() === group))),
  );
}

export const DEFAULT_HOTEL: HotelRecord = {
  id: DEFAULT_TENANT_ID,
  name: "Отель Саёхат",
  city: "Ташкент",
  address: "",
  phone: "",
  email: "",
  site: "",
  logo: "",
  connected: true,
  credentials: EMPTY_CREDENTIALS,
  chain: "",
  directorAccess: [],
  createdAt: "2026-01-01T00:00:00.000Z",
};

interface HotelsContextValue {
  hotels: HotelRecord[];
  connectedHotels: HotelRecord[];
  activeHotel: HotelRecord;
  activeHotelId: string;
  setActiveHotelId: (id: string) => void;
  addHotel: (input: HotelInput) => HotelRecord;
  updateHotel: (id: string, patch: Partial<HotelInput>) => void;
  removeHotel: (id: string) => void;
  setConnected: (id: string, connected: boolean) => void;
  organizeHotels: (placements: HotelPlacement[]) => void;
  ready: boolean;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function cred(raw: unknown): RoleCredential {
  const value = asRecord(raw);
  return {
    username: String(value.username ?? "")
      .trim()
      .toLowerCase(),
    password: String(value.password ?? ""),
    enabled: value.enabled !== false,
    hasPassword: value.hasPassword === true,
  };
}

function extra(raw: unknown): ExtraCredential {
  const value = asRecord(raw);
  const role: HotelRoleKey =
    value.role === "admin" || value.role === "manager" ? value.role : "director";
  return {
    ...cred(value),
    id: String(value.id ?? `usr_${Math.random().toString(36).slice(2, 9)}`),
    role,
    name: String(value.name ?? ""),
  };
}

export function normalizeCredentials(raw: unknown): HotelCredentials {
  const value = asRecord(raw);
  return {
    director: cred(value.director),
    admin: cred(value.admin),
    manager: cred(value.manager),
    extras: Array.isArray(value.extras) ? value.extras.map(extra) : [],
  };
}

function normalize(list: unknown): HotelRecord[] {
  if (!Array.isArray(list) || list.length === 0) return [DEFAULT_HOTEL];
  return list.map((item) => {
    const hotel = asRecord(item);
    const directorAccess = hotel.directorAccess;
    return {
      id: String(hotel.id ?? `htl_${Math.random().toString(36).slice(2, 9)}`),
      name: String(hotel.name ?? ""),
      city: String(hotel.city ?? ""),
      address: String(hotel.address ?? ""),
      phone: String(hotel.phone ?? ""),
      email: String(hotel.email ?? ""),
      site: String(hotel.site ?? ""),
      logo: String(hotel.logo ?? ""),
      connected: hotel.connected !== false,
      credentials: normalizeCredentials(hotel.credentials),
      chain: String(hotel.chain ?? "").trim(),
      directorAccess: Array.isArray(directorAccess)
        ? Array.from(
            new Set(
              directorAccess.map((value) => String(value).trim().toLowerCase()).filter(Boolean),
            ),
          )
        : [],
      createdAt: String(hotel.createdAt ?? new Date().toISOString()),
    };
  });
}

const HotelsContext = createContext<HotelsContextValue | undefined>(undefined);

export function HotelsProvider({ children }: { children: ReactNode }) {
  const { data, setData, ready } = useSharedState<HotelRecord[]>("hotels", [DEFAULT_HOTEL]);
  const hotels = useMemo(() => normalize(data), [data]);
  const connectedHotels = useMemo(() => hotels.filter((h) => h.connected), [hotels]);

  // The open hotel IS the tenant — one single source of truth, so switching
  // hotels swaps the whole isolated workspace (rooms, bookings, guests, staff).
  const { tenantId: activeHotelId, setTenantId: setActiveHotelId } = useTenant();

  const activeHotel = useMemo(
    () =>
      hotels.find((h) => h.id === activeHotelId) ??
      connectedHotels[0] ??
      hotels[0] ??
      DEFAULT_HOTEL,
    [connectedHotels, hotels, activeHotelId],
  );

  const addHotel = useCallback<HotelsContextValue["addHotel"]>(
    (input) => {
      const rec: HotelRecord = {
        id: input.id ?? `htl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        name: input.name.trim(),
        city: input.city.trim(),
        address: input.address.trim(),
        phone: input.phone.trim(),
        email: input.email.trim(),
        site: input.site.trim(),
        logo: input.logo,
        connected: input.connected,
        credentials: normalizeCredentials(input.credentials),
        chain: (input.chain ?? "").trim(),
        directorAccess: input.directorAccess ?? [],
        createdAt: new Date().toISOString(),
      };
      setData((prev) => [...normalize(prev), rec]);
      return rec;
    },
    [setData],
  );

  const updateHotel = useCallback<HotelsContextValue["updateHotel"]>(
    (id, patch) => {
      setData((prev) =>
        normalize(normalize(prev).map((h) => (h.id === id ? { ...h, ...patch } : h))),
      );
    },
    [setData],
  );

  const removeHotel = useCallback<HotelsContextValue["removeHotel"]>(
    (id) => {
      setData((prev) => {
        const next = normalize(prev).filter((h) => h.id !== id);
        return next.length > 0 ? next : [DEFAULT_HOTEL];
      });
    },
    [setData],
  );

  // Toggling a hotel's connection also enables/disables every login of that
  // hotel (main roles + extra users), so a disconnected hotel has no active
  // users anywhere — and the same state shows in the registry and dashboard.
  const setConnected = useCallback<HotelsContextValue["setConnected"]>(
    (id, connected) => {
      setData((prev) =>
        normalize(prev).map((h) => (h.id === id ? withHotelAccess(h, connected) : h)),
      );
    },
    [setData],
  );

  const organizeHotels = useCallback(
    (placements: HotelPlacement[]) => {
      setData((prev) => applyHotelPlacements(normalize(prev), placements));
    },
    [setData],
  );

  const value = useMemo(
    () => ({
      hotels,
      connectedHotels,
      activeHotel,
      activeHotelId: activeHotel.id,
      setActiveHotelId,
      addHotel,
      updateHotel,
      removeHotel,
      setConnected,
      organizeHotels,
      ready,
    }),
    [
      hotels,
      connectedHotels,
      activeHotel,
      setActiveHotelId,
      addHotel,
      updateHotel,
      removeHotel,
      setConnected,
      organizeHotels,
      ready,
    ],
  );
  return <HotelsContext.Provider value={value}>{children}</HotelsContext.Provider>;
}

export function useHotels() {
  const ctx = useContext(HotelsContext);
  if (!ctx) throw new Error("useHotels must be used within HotelsProvider");
  return ctx;
}
