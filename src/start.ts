import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import { getRequest } from "@tanstack/react-start/server";
import { getTrustedClientIp } from "@/lib/client-ip.server";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }

    console.error(error);

    return new Response(renderErrorPage(), {
      status: 500,
      headers: {
        "content-type": "text/html; charset=utf-8",
      },
    });
  }
});

// Reject requests from an IP that has reached the database-backed lockout.
// This is application-layer enforcement. A hosting-provider WAF is still
// required to drop packets before they reach the application origin.
const authAbuseBlockMiddleware = createMiddleware().server(async ({ next }) => {
  const request = getRequest();
  const clientIp = request ? getTrustedClientIp(request) : null;

  if (!clientIp) {
    if (process.env.NODE_ENV === "production") {
      return new Response("Request filtering is not configured", { status: 503 });
    }
    return next();
  }

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("app_auth_throttles")
      .select("blocked_until")
      .eq("throttle_key", `ip:${clientIp}`)
      .gt("blocked_until", new Date().toISOString())
      .maybeSingle();

    if (error) throw error;
    if (data?.blocked_until) {
      const retryAfter = Math.max(
        1,
        Math.ceil((new Date(data.blocked_until).getTime() - Date.now()) / 1000),
      );
      return new Response("Temporarily blocked after repeated failed sign-in attempts.", {
        status: 429,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "retry-after": String(retryAfter),
          "cache-control": "no-store",
        },
      });
    }
  } catch (error) {
    console.error("[auth] request lockout check failed", error);
    return new Response("Request filtering temporarily unavailable.", {
      status: 503,
      headers: { "cache-control": "no-store" },
    });
  }

  return next();
});

export const startInstance = createStart(() => ({
  requestMiddleware: [errorMiddleware, authAbuseBlockMiddleware],
  functionMiddleware: [attachSupabaseAuth],
}));
