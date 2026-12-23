import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const loginSchema = z.object({
  username: z.string().trim().min(1).max(128),
  password: z.string().min(1).max(128),
});

export const loginAppUser = createServerFn({ method: "POST" })
  .inputValidator((input) => loginSchema.parse(input))
  .handler(async ({ data }) => {
    const [{ getRequest }, { getTrustedClientIp }] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("@/lib/client-ip.server"),
    ]);
    const request = getRequest();
    if (!request) throw new Error("Login service unavailable");

    const origin = request.headers.get("origin");
    if (origin) {
      try {
        if (new URL(origin).origin !== new URL(request.url).origin) {
          throw new Error("Cross-origin login request rejected");
        }
      } catch {
        throw new Error("Cross-origin login request rejected");
      }
    }
    if (request.headers.get("sec-fetch-site") === "cross-site") {
      throw new Error("Cross-origin login request rejected");
    }

    const clientIp = getTrustedClientIp(request);
    if (!clientIp && process.env.NODE_ENV === "production") {
      throw new Error("Login service is not correctly configured");
    }

    const [{ supabaseAdmin }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
    ]);
    const { data: result, error } = await supabaseAdmin.rpc("app_login_v2", {
      p_username: data.username,
      p_password: data.password,
      p_client_ip: clientIp ?? "127.0.0.1",
    });

    if (error) {
      console.error("[auth] secure login failed", error);
      throw new Error("Login service unavailable");
    }
    return result;
  });
