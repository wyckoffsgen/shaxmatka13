import { supabaseAdmin } from "@/integrations/supabase/client.server";

export interface AppAccount {
  account_id: string;
  hotel_id: string | null;
  role: "superuser" | "director" | "admin" | "manager";
  username: string;
  enabled: boolean;
  is_system: boolean;
}

export interface HotelRegistryEntry {
  id: string;
  name?: string;
  city?: string;
  address?: string;
  phone?: string;
  email?: string;
  site?: string;
  logo?: string;
  connected?: boolean;
  chain?: string;
  directorAccess?: string[];
  credentials?: Record<string, { enabled?: boolean }>;
}

export interface AuthorizedSession {
  account: AppAccount;
  hotels: HotelRegistryEntry[];
}

function normalize(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

/** Validate the opaque application session against the database on every request. */
export async function authorizeAppSession(session: string): Promise<AuthorizedSession> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(session)) {
    throw new Error("Authentication required");
  }

  const { data: sessionRow, error: sessionError } = await supabaseAdmin
    .from("app_sessions")
    .select("expires_at, account_id")
    .eq("token", session)
    .maybeSingle();

  if (sessionError || !sessionRow) throw new Error("Invalid or expired session");
  if (new Date(sessionRow.expires_at).getTime() <= Date.now()) {
    throw new Error("Session expired");
  }

  const { data: accountRow, error: accountError } = await supabaseAdmin
    .from("app_accounts")
    .select("account_id, hotel_id, role, username, enabled, is_system")
    .eq("account_id", sessionRow.account_id)
    .maybeSingle();

  if (accountError || !accountRow) throw new Error("Invalid or expired session");

  const role = accountRow.role as AppAccount["role"];
  if (!["superuser", "director", "admin", "manager"].includes(role)) {
    throw new Error("Unsupported account role");
  }

  const account: AppAccount = {
    account_id: accountRow.account_id,
    hotel_id: accountRow.hotel_id,
    role,
    username: accountRow.username,
    enabled: accountRow.enabled,
    is_system: accountRow.is_system,
  };

  if (!account.is_system && !account.enabled) {
    throw new Error("Account disabled");
  }

  const { data: registryRow, error: registryError } = await supabaseAdmin
    .from("hotel_app_state")
    .select("state_data")
    .eq("state_key", "hotels")
    .maybeSingle();

  if (registryError) throw new Error("Could not verify hotel access");
  const hotels = Array.isArray(registryRow?.state_data)
    ? (registryRow.state_data as unknown as HotelRegistryEntry[])
    : [];

  if (!account.is_system) {
    const home = hotels.find((hotel) => hotel.id === account.hotel_id);
    if (!account.hotel_id || !home || home.connected === false) {
      throw new Error("Hotel access disabled");
    }
  }

  return { account, hotels };
}

/** Enforce role, hotel and chain membership for a specific state namespace. */
export async function authorizeHotelState(
  session: string,
  stateKey: string,
): Promise<AuthorizedSession> {
  const { account, hotels } = await authorizeAppSession(session);

  if (stateKey === "hotels") {
    if (account.role !== "superuser" && !account.hotel_id) {
      throw new Error("Hotel access denied");
    }
    return { account, hotels };
  }

  const match =
    /^(anketas|passports|bookings|grid|admins|audit|auth-history|guests|hotel-details|price-changes)(?:--([a-z0-9_-]{1,40}))?$/.exec(
      stateKey,
    );
  if (!match) throw new Error("Invalid state key");
  const targetHotelId = match[2] ?? "sayohat";

  if (account.role === "superuser") return { account, hotels };

  const target = hotels.find((hotel) => hotel.id === targetHotelId);
  if (!target) throw new Error("Hotel unavailable");

  if (account.hotel_id === targetHotelId && (target.connected !== false || account.is_system)) {
    return { account, hotels };
  }
  if (target.connected === false) throw new Error("Hotel unavailable");
  if (account.role !== "director") throw new Error("Hotel access denied");

  const home = hotels.find((hotel) => hotel.id === account.hotel_id);
  const sameChain =
    !!home && normalize(home.chain) === normalize(target.chain);
  const granted =
    Array.isArray(target.directorAccess) &&
    target.directorAccess.map(normalize).includes(normalize(account.username));
  const builtInDirector = account.is_system && normalize(account.username) === "director";

  if (!(builtInDirector || (granted && sameChain))) {
    throw new Error("Director is not authorized for this hotel");
  }

  return { account, hotels };
}
