import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import type { HotelRegistryEntry } from "@/lib/app-session.server";

const stateKeySchema = z
  .string()
  .regex(
    /^(hotels|anketas|passports|bookings|grid|admins|audit|auth-history|guests|hotel-details|price-changes)(--[a-z0-9_-]{1,40})?$/,
  );
const sessionSchema = z.string().uuid();

const readSchema = z.object({ key: stateKeySchema, session: sessionSchema });
const writeSchema = z.object({
  key: stateKeySchema,
  session: sessionSchema,
  expectedVersion: z.number().int().nonnegative(),
  stateData: z.unknown(),
});

export const getHotelState = createServerFn({ method: "POST" })
  .inputValidator((input) => readSchema.parse(input))
  .handler(async ({ data }) => {
    const [{ supabaseAdmin }, { authorizeHotelState }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/lib/app-session.server"),
    ]);
    const { account, hotels } = await authorizeHotelState(data.session, data.key);
    const { data: row, error } = await supabaseAdmin
      .from("hotel_app_state")
      .select("state_data, version, updated_at")
      .eq("state_key", data.key)
      .maybeSingle();

    if (error) throw new Error("Could not load hotel data");
    if (!row) return null;

    let stateData = row.state_data;
    if (data.key === "hotels" && account.role !== "superuser") {
      const home = hotels.find((hotel) => hotel.id === account.hotel_id);
      const visible =
        account.role === "director"
          ? hotels.filter((hotel) => {
              if (hotel.id === account.hotel_id) return true;
              const sameChain =
                !!home &&
                String(home?.chain ?? "")
                  .trim()
                  .toLowerCase() ===
                  String(hotel.chain ?? "")
                    .trim()
                    .toLowerCase();
              const granted =
                Array.isArray(hotel.directorAccess) &&
                hotel.directorAccess
                  .map((value) => String(value).trim().toLowerCase())
                  .includes(String(account.username).trim().toLowerCase());
              const builtIn =
                account.is_system && String(account.username).trim().toLowerCase() === "director";
              return hotel.connected !== false && (builtIn || (granted && sameChain));
            })
          : hotels.filter((hotel) => hotel.id === account.hotel_id);

      stateData = visible.map((hotel) => ({
        ...hotel,
        credentials: {
          director: { username: "", password: "", enabled: true },
          admin: { username: "", password: "", enabled: true },
          manager: { username: "", password: "", enabled: true },
          extras: [],
        },
      })) as unknown as typeof row.state_data;
    }

    return {
      stateData,
      version: Number(row.version ?? 0),
      updatedAt: String(row.updated_at ?? ""),
    };
  });

export const setHotelState = createServerFn({ method: "POST" })
  .inputValidator((input) => writeSchema.parse(input))
  .handler(async ({ data }) => {
    const [{ supabaseAdmin }, { authorizeHotelState }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/lib/app-session.server"),
    ]);
    await authorizeHotelState(data.session, data.key);

    const { data: rows, error } = await supabaseAdmin.rpc("hotel_app_state_cas_v2", {
      p_key: data.key,
      p_expected_version: data.expectedVersion,
      p_state_data: data.stateData as Json,
    });
    if (error) throw new Error(error.message);
    const row = Array.isArray(rows) ? rows[0] : rows;
    if (!row) throw new Error("State write returned no row");
    return {
      stateData: row.state_data,
      version: Number(row.version ?? 0),
      updatedAt: String(row.updated_at ?? ""),
      committed: row.committed === true,
    };
  });
