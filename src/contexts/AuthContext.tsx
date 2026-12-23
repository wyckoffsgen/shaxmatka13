import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import { useAdmins } from "./AdminsContext";
import { supabase, SESSION_TOKEN_KEY } from "@/integrations/supabase/client";
import { useHotels } from "./HotelsContext";
import { useTenant } from "./TenantContext";
import { useAudit } from "./AuditContext";
import { useAuthHistory } from "./AuthHistoryContext";
import { computeShiftWindow } from "./ShiftContext";
import { loginAppUser } from "@/lib/auth.functions";
import type { UserRole, LoginEvent } from "./auth-types";

// Re-export so all existing imports of UserRole and LoginEvent from AuthContext keep working
export type { UserRole, LoginEvent };

interface AuthUser {
  username: string;
  role: UserRole;
  hotelId?: string;
  canSwitchWorkspaces?: boolean;
  adminId?: string | null;
  displayName?: string;
  loginAt?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  ready: boolean;
  login: (
    username: string,
    password: string,
  ) => Promise<{ ok: true; role: UserRole } | { ok: false; error: string }>;
  switchRole: (role: UserRole) => void;
  logout: () => void;
  history: LoginEvent[];
  clearHistory: () => void;
}

const STORAGE_KEY = "hotel_auth_user";

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { admins } = useAdmins();
  const { hotels, activeHotel, ready: hotelsReady } = useHotels();
  const { tenantId, setTenantId } = useTenant();
  const { log } = useAudit();
  const { history, pushHistory, clearHistory, flushHistory } = useAuthHistory();

  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);

  // Restore session from sessionStorage on mount
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as AuthUser) : null;
      // If this was an admin session and its shift boundary has already
      // passed (e.g. the tab was asleep or the machine was off through the
      // 06:00/18:00 cutoff), don't silently resurrect it — treat it as
      // logged out and record the closing event.
      if (parsed && parsed.role === "admin" && parsed.loginAt) {
        const shiftEnd = computeShiftWindow(new Date(parsed.loginAt)).end;
        if (new Date().getTime() >= shiftEnd.getTime()) {
          try {
            pushHistory({
              username: parsed.username,
              role: "admin",
              action: "logout",
              at: shiftEnd.toISOString(),
              adminId: parsed.adminId,
              displayName: parsed.displayName,
            });
            log({
              actor: { username: parsed.username, role: "admin", adminId: parsed.adminId ?? null },
              category: "auth",
              action: "auth.logout",
              summary: `${parsed.displayName ?? parsed.username} was automatically signed out (shift ended)`,
            });
          } catch {
            /* ignore */
          }
          setUser(null);
          void supabase.rpc("app_logout");
          try {
            sessionStorage.removeItem(STORAGE_KEY);
            sessionStorage.removeItem(SESSION_TOKEN_KEY);
            window.dispatchEvent(new Event("app-session-changed"));
          } catch {
            /* ignore */
          }
          try {
            localStorage.removeItem(STORAGE_KEY);
          } catch {
            /* ignore */
          }
          setReady(true);
          return;
        }
      }
      // Sessions without a server token (old builds) are not trusted.
      if (!sessionStorage.getItem(SESSION_TOKEN_KEY)) return;
      setUser(
        parsed
          ? {
              ...parsed,
              canSwitchWorkspaces: parsed.role === "superuser" || !!parsed.canSwitchWorkspaces,
            }
          : null,
      );
      if (!parsed) {
        void supabase.rpc("app_logout");
        sessionStorage.removeItem(SESSION_TOKEN_KEY);
        window.dispatchEvent(new Event("app-session-changed"));
      }
      // Clean up any legacy persisted session from localStorage.
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
    } catch {
      setUser(null);
    } finally {
      setReady(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist current session to sessionStorage
  useEffect(() => {
    if (user) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    else sessionStorage.removeItem(STORAGE_KEY);
  }, [user]);

  // Auto-logout record when the browser tab/window is closed
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = () => {
      if (!user) return;
      try {
        pushHistory({
          username: user.username,
          role: user.role,
          action: "logout",
          at: new Date().toISOString(),
          adminId: user.adminId,
          displayName: user.displayName,
        });
        flushHistory();
      } catch {
        /* ignore */
      }
      try {
        sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("pagehide", handler);
    window.addEventListener("beforeunload", handler);
    return () => {
      window.removeEventListener("pagehide", handler);
      window.removeEventListener("beforeunload", handler);
    };
  }, [user, pushHistory, flushHistory]);

  // Access is decided by the database: a disabled login, a changed password or a
  // disconnected hotel ends the session (re-checked on hotel changes and every 20s).
  useEffect(() => {
    if (!hotelsReady || !user) return;
    let cancelled = false;
    const check = async () => {
      const { data, error } = await supabase.rpc("app_session");
      if (cancelled || error || data) return;
      // Access revoked: record the sign-out so the admin leaves the "on duty" list.
      pushHistory(
        {
          username: user.username,
          role: user.role,
          action: "logout",
          at: new Date().toISOString(),
          adminId: user.adminId,
          displayName: user.displayName,
        },
        user.hotelId,
      );
      setUser(null);
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
      window.dispatchEvent(new Event("app-session-changed"));
    };
    void check();
    const timer = window.setInterval(check, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [hotelsReady, hotels, user, pushHistory]);

  // An admin or manager always works inside their own hotel, never another one.
  useEffect(() => {
    if (!user?.hotelId || user.canSwitchWorkspaces) return;
    if ((user.role === "admin" || user.role === "manager") && tenantId !== user.hotelId) {
      setTenantId(user.hotelId);
    }
  }, [user, tenantId, setTenantId]);

  const login: AuthContextValue["login"] = useCallback(
    async (username, password) => {
      const INVALID = { ok: false as const, error: "Invalid username or password" };
      let data: Awaited<ReturnType<typeof loginAppUser>>;
      try {
        data = await loginAppUser({ data: { username, password } });
      } catch (error) {
        console.error("[auth] secure login failed", error);
        return { ok: false, error: "Login service unavailable" };
      }
      if (data?.blocked) {
        const minutes = Math.max(1, Math.ceil(Number(data.retryAfter ?? 0) / 60));
        return { ok: false, error: `Too many failed attempts. Access is temporarily blocked. Try again in about ${minutes} minute(s).` };
      }
      if (!data?.token) return INVALID;

      sessionStorage.setItem(SESSION_TOKEN_KEY, data.token);
      window.dispatchEvent(new Event("app-session-changed"));
      const role = data.role as UserRole;
      const u = String(data.username);
      const hotelId: string | undefined = data.hotelId ?? undefined;
      const hotel = hotels.find((h) => h.id === hotelId);
      if (hotelId) setTenantId(hotelId);
      // `admins` belongs to the hotel open right now; another hotel may reuse the same username.
      const profile =
        role === "admin" && hotelId === tenantId
          ? admins.find((a) => a.username.trim().toLowerCase() === u)
          : undefined;
      // The hotel's main admin is listed as `hc_main_admin` on the Admins page.
      const accountId =
        role === "admin" && data.accountId === "admin" ? "hc_main_admin" : data.accountId;
      const fallbackName =
        role === "superuser" ? u : `${data.name || u}${hotel ? ` · ${hotel.name}` : ""}`;
      const next: AuthUser = {
        username: u,
        role,
        hotelId,
        adminId: profile?.id ?? (role === "superuser" ? null : accountId),
        displayName: (profile && `${profile.name} ${profile.surname}`.trim()) || fallbackName,
        canSwitchWorkspaces: role === "superuser",
        loginAt: new Date().toISOString(),
      };
      setUser(next);
      pushHistory(
        {
          username: u,
          role,
          action: "login",
          at: next.loginAt!,
          adminId: next.adminId ?? undefined,
          displayName: next.displayName,
        },
        hotelId,
      );
      log(
        {
          actor: { username: u, role, adminId: next.adminId ?? null },
          category: "auth",
          action: "auth.login",
          summary: `${u} signed in`,
        },
        hotelId,
      );
      return { ok: true, role };
    },
    [admins, hotels, tenantId, setTenantId, log, pushHistory],
  );

  const logout = useCallback(() => {
    if (user) {
      const at = new Date().toISOString();
      pushHistory(
        {
          username: user.username,
          role: user.role,
          action: "logout",
          at,
          adminId: user.adminId,
          displayName: user.displayName,
        },
        user.hotelId,
      );
      log({
        actor: { username: user.username, role: user.role, adminId: user.adminId },
        category: "auth",
        action: "auth.logout",
        summary: `${user.displayName ?? user.username} signed out`,
      });
    }
    setUser(null);
    void Promise.resolve(supabase.rpc("app_logout")).finally(() => {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
      window.dispatchEvent(new Event("app-session-changed"));
    });
  }, [user, log, pushHistory]);

  const switchRole = useCallback(
    (role: UserRole) => {
      if (!user?.canSwitchWorkspaces) return;
      const next: AuthUser = {
        username: user.username,
        role,
        hotelId: activeHotel.id,
        adminId: user.adminId,
        displayName: role,
        canSwitchWorkspaces: true,
        loginAt: user.loginAt,
      };
      setUser(next);
      log({
        actor: { username: user.username, role: user.role, adminId: user.adminId },
        category: "auth",
        action: "auth.role_switch",
        summary: `Switched workspace to ${role}`,
      });
    },
    [user, activeHotel.id, log],
  );

  const value = useMemo(
    () => ({ user, ready, login, switchRole, logout, history, clearHistory }),
    [user, ready, login, switchRole, logout, history, clearHistory],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export const ROLE_HOME = {
  superuser: "/superuser",
  director: "/director",
  admin: "/admin",
  manager: "/manager",
} as const satisfies Record<UserRole, string>;
