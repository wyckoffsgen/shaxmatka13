import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const createLogoUploadUrl = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        hotelId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
        session: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const [{ supabaseAdmin }, { authorizeAppSession }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/lib/app-session.server"),
    ]);
    const { account } = await authorizeAppSession(data.session);
    if (account.role !== "superuser") throw new Error("Superuser session required");

    const { data: signed, error } = await supabaseAdmin.storage
      .from("hotel-logos")
      .createSignedUploadUrl(`${data.hotelId}/logo`, { upsert: true });
    if (error) throw new Error(error.message);
    return { path: signed.path as string, token: signed.token as string };
  });
