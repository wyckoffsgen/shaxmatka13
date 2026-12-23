# Sync Guest Flow (Shaxmatka) — Complete Supabase & Vercel Setup Guide

This guide gives you everything needed to run the entire multi-tenant application cleanly on **your own Supabase project** and **Vercel** — with zero external cloud fallbacks.

---

## 1. Architecture Summary

- **Frontend / SSR**: React 19 + TanStack Router + TanStack Start + Vite + Nitro (`src/`).
- **Multi-Tenant Hotels & Chains**:
  - Every hotel and hotel chain created in the Superuser panel is stored in `public.hotel_app_state` (`state_key = 'hotels'`) AND automatically mirrored into `public.hotels` (unique `hotel_id` PK, `chain_name`, `director_access`, `credentials`, etc.).
  - Every hotel's workspace (`bookings--<hotelId>`, `grid--<hotelId>`, `price-changes--<hotelId>`, `admins--<hotelId>`, `guests--<hotelId>`, `passports--<hotelId>`, `anketas--<hotelId>`, `audit--<hotelId>`, `auth-history--<hotelId>`) is isolated per hotel.
- **Protected Shared State**: `useSharedState()` in `src/lib/hotel-sync.ts` reads and writes through authenticated TanStack server functions. Each request validates the opaque application session and enforces hotel/chain membership before using the server-only Supabase service-role client. Cross-browser updates use authorized polling; the custom app session is not treated as a Supabase JWT for Realtime.
- **Server Functions**: `getHotelState` and `setHotelState` in `src/lib/hotel-state.functions.ts` validate sessions via `src/lib/app-session.server.ts` and use an explicit compare-and-swap RPC. The service-role key is server-only.
- **Relational Mirrors & Views**:
  - Triggers on `public.hotel_app_state` automatically mirror:
    - `hotels` -> `public.hotels`
    - `bookings` & `bookings--<hotelId>` -> `public.guests` + `public.bookings` (linked to `hotel_id` and `main_id`)
    - `passports` & `passports--<hotelId>` -> `public.passports` (linked to `hotel_id`)
    - `price-changes` & `price-changes--<hotelId>` -> `public.price_change_rules` (linked to `hotel_id`)
  - `public.v_booking_sheet` provides the live 18-column booking sheet view across all hotels & chains.
  - `public.side_panel` provides the live per-hotel category / room / price summary view.
  - `public.create_backup(label)` and `public.restore_from_json(payload)` provide full database snapshot & restore.

---

## 2. Supabase Setup (Database, RLS, Realtime, RPCs)

1. Open your Supabase project dashboard: **SQL Editor -> New query**.
2. Open [`supabase/full_setup.sql`](./supabase/full_setup.sql), copy the **entire** contents, paste into the Supabase SQL Editor, and click **Run**.
   - The script is **100% idempotent** (safe to re-run anytime).
3. Run this verification query in the SQL Editor to confirm all tables, views, triggers, and functions exist:

```sql
-- Verify functions
SELECT proname, pg_get_function_identity_arguments(oid) AS args
FROM pg_proc
WHERE pronamespace = 'public'::regnamespace
  AND proname IN (
    'hotel_app_state_cas',
    'hotel_app_state_cas_v2',
    'upsert_guest',
    'create_backup',
    'restore_from_json',
    'sync_hotels_from_state',
    'sync_bookings_from_state',
    'sync_passports_from_state',
    'sync_price_changes_from_state'
  )
ORDER BY proname;

-- Verify tables & views
SELECT table_name, table_type
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_type, table_name;

-- Verify Realtime publication
SELECT schemaname, tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
ORDER BY tablename;
```

### Useful Database Queries

- **View all hotels & chains**:
  ```sql
  SELECT hotel_id, name, chain_name, city, connected FROM public.hotels ORDER BY created_at;
  ```
- **Create a manual backup**:
  ```sql
  SELECT * FROM public.create_backup('before big change');
  ```
- **Inspect live booking sheet**:
  ```sql
  SELECT * FROM public.v_booking_sheet;
  ```
- **Inspect live side panel (all hotels)**:
  ```sql
  SELECT * FROM public.side_panel;
  ```
- **Inspect dynamic price change rules**:
  ```sql
  SELECT rule_id, hotel_id, name, date_from, date_to, direction, calc_type, amount, paused
  FROM public.price_change_rules
  ORDER BY date_from, name;
  ```

### Dynamic Price Change Rules Behavior
- Managed in **Superuser → Manage → Price change** (`/superuser/price-changes`), with the visual **Pricing grid** at `/superuser/price-changes-grid`, AND directly inside the **Manager** panel (**Price Change** tab).
- Powered by the `smart-pricing-grid` frontend components (`src/components/pricing/*` & `src/lib/pricing*.ts`) connected directly to our Supabase backend via `useSharedState('price-changes', [])` in `public.hotel_app_state` (`price-changes` / `price-changes--<hotelId>`) and automatically mirrored to `public.price_change_rules`.
- **Intersection warning**: creating/editing a rule that overlaps an existing non-expired rule on any room/date opens a warning modal showing the overlapping rooms, dates, and combined adjustment (`%` / `UZS`). Users can cancel or proceed.
- **Show in grid**: after creating/updating a rule, its **Show in grid** button glows for 3 seconds. Clicking **Show in grid** on any rule opens `/superuser/price-changes-grid?rule=<id>` and automatically focuses/scrolls directly to that rule with a 3-second highlight animation.
- **Rule detail card**: clicking any rule block (or overlapping intersection block) in the Pricing Grid opens a compact card with status, dates, rooms, base → new rate, combined effect, and quick actions (`Edit`, `Pause/Resume`, `Delete`).
- **Full screen, draggable dates & zoom**: the Pricing Grid supports a Full screen toggle, dragging the top date header left/right to pan across dates, and Ctrl/⌘ + scroll or pinch to zoom.
- **Automatic booking recalculation**: every non-checked-in booking recalculates automatically when rules or base rates change. Bookings already checked in (`in-house`) or completed (`checked-out`, `dirty`, `cleaned`, `maintenance`) remain locked at their original price.
- **Restore from latest backup**:
  ```sql
  SELECT public.restore_from_json(
    (SELECT payload FROM public.backups ORDER BY created_at DESC LIMIT 1)
  );
  ```

---

## Security incident response and required hardening

The original upload contained a populated `.env` with a server-side Supabase service-role key. Treat that key as compromised: rotate it in Supabase before deployment, update server-only environment variables, and remove old secrets from repository history. The new archive excludes `.env` and `.git`; this does not erase any remote Git history.

The final hardening migration closes direct browser access to public-schema tables and functions, revokes browser access to the legacy CAS RPC, and introduces `hotel_app_state_cas_v2` for server-only writes. `getHotelState` and `setHotelState` validate the app session and hotel/chain scope on every request. Browser Realtime subscriptions are replaced by authorized polling because the custom app session is not a Supabase JWT.

For an existing database, apply `migrations/20261221000002_server_authorized_state.sql` and then `migrations/20261221000003_passport_expiry.sql` after all previous schema migrations and before deploying this code. Do not deploy the code without that migration. Verify cross-hotel denial and session revocation in a staging project first.

## 3. Get Your Supabase Keys

In Supabase Dashboard -> **Project Settings -> API**:
- **Project URL**: `https://<YOUR_PROJECT_REF>.supabase.co`
- **Publishable / `anon` public key**: `sb_publishable_...` (or legacy `eyJ...` anon key)
- **Secret / `service_role` key**: `sb_secret_...` (or legacy `eyJ...` service_role key) — **server-only, never expose with `VITE_`**

---

## 4. Local Development Setup

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in `.env` with your Supabase values:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY

   SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
   SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
   ```
3. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```
4. Build for production locally to verify:
   ```bash
   npm run build
   ```

---

## 5. Vercel Deployment Setup

1. Push this project folder to a Git repository (GitHub / GitLab / Bitbucket) or import it directly in Vercel.
2. In **Vercel -> Project Settings -> Build & Development Settings**:
   - **Framework Preset**: `Other` (or Vite)
   - **Install Command**: `npm install`
   - **Build Command**: `npm run build`
3. In **Vercel -> Project Settings -> Environment Variables**, add all **6** variables for **Production**, **Preview**, and **Development**:

| Variable Name | Value | Scope |
|---|---|---|
| `VITE_SUPABASE_URL` | `https://YOUR_PROJECT_REF.supabase.co` | Client + SSR |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Your Supabase `anon` / `sb_publishable_...` key | Client + SSR |
| `SUPABASE_URL` | `https://YOUR_PROJECT_REF.supabase.co` | Server / SSR |
| `SUPABASE_PUBLISHABLE_KEY` | Your Supabase `anon` / `sb_publishable_...` key | Server / SSR |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase `service_role` / `sb_secret_...` key | Server Functions only |
| `NITRO_PRESET` | `vercel` | Build target |

4. Trigger a **Redeploy** after saving environment variables (Vite bakes `VITE_*` variables at build time).

---

## 6. Troubleshooting

- **Missing Supabase env error on startup**: Make sure `.env` (locally) or Vercel Environment Variables are set (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
- **404 on `/rest/v1/rpc/hotel_app_state_cas_v2`**: Apply `migrations/20261221000002_server_authorized_state.sql` and reload the PostgREST schema.
- **Cross-browser updates delayed**: Authorized state polling refreshes other sessions within approximately 2.5 seconds. Do not restore anonymous SELECT policies or custom-session Realtime subscriptions.
- **Passports / Anketas not saving on Vercel**: Verify `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (without `VITE_` prefix) are set in Vercel Environment Variables and redeploy.
- **Wrong Nitro output on Vercel**: Ensure `NITRO_PRESET=vercel` is set in Vercel Environment Variables.

---

## 7. Chains and secure logins (required)

1. SQL Editor → run `full_setup.sql`. For an existing installation, run `security_and_chains.sql`, then migrations `20261221000002_server_authorized_state.sql`, `20261221000003_passport_expiry.sql`, and `20261221000004_auth_abuse_protection.sql` in order.
2. Set the system passwords (12–128 characters, never commit them). Nobody can log in as superuser until you do:
   ```sql
   select public.app_set_password('superuser', 'YOUR-STRONG-PASSWORD');
   -- optional built-in logins of the default hotel:
   select public.app_set_password('director', '...');
   select public.app_set_password('admin',    '...');
   select public.app_set_password('manager',  '...');
   ```
3. Deploy the new code right after step 1 (the old code cannot save hotels once the SQL is applied).
4. Hotel director / admin / manager logins are created in the superuser panel. Existing ones are hashed automatically and keep working.

Tables: `hotel_chains` + `hotels.chain_id` (views `v_chain_hotels`, `v_individual_hotels`), `app_accounts` (hashed, no browser access), `app_sessions`.

**Security:** Rotate the previously exposed service-role key and remove secrets from Git history. Public-schema application tables are closed to browser roles by the final hardening migration.

---

## 8. Logos and access switches (update 2)

1. SQL Editor → run `migrations/20261221000001_logos_and_access.sql` (after section 7) if it has not already been applied. It creates the public `hotel-logos` bucket (20 MB, PNG/JPG/WEBP/GIF) and the views `v_hotel_overview` and `v_hotel_logins`. Then apply `20261221000002_server_authorized_state.sql` and `20261221000003_passport_expiry.sql` if not already included in your setup script.
2. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` must be set on the server (Vercel), or logo upload fails.
3. Redeploy the app.

- Each hotel has one logo at `hotel-logos/<hotel_id>/logo`; a new upload replaces it.
- «Отключить все» and the registry switch turn off every hotel login. The built-in superuser, director, admin and manager stay active.
- Turning a hotel or chain back on enables all of its logins.

---

## 9. Hotel separation, on-duty admins and drag rules (update 3)

**Database:** this revision adds the final server-authorized-state and passport-expiry migrations. Apply both on an existing project after the previous schema migrations. New projects receive both at the end of `full_setup.sql`.

In this archive the database folder is named `supabase.shaxmatka 9 - Copy`; wherever this guide says `supabase/`, use that folder.

- The main grid header shows the logo and name of the open hotel for every role.
- Bookings, history, guests, prices and details stay inside the open hotel, including while you switch hotels. Director withdrawals are kept per hotel (in that browser).
- The **admins on duty** button (superuser, director, manager; wide screens) lists admins of the open hotel who signed in during the current shift and have not signed out.
- **Admin role:** «Перетащите чтобы продлить» works only for checked-in guests (`in-house`). Superuser and manager are unchanged. Past check-outs stay frozen for everyone.
- Dragging changes the stay in half nights (6, 6.5, 7), minimum one night.
- Dragging does not rewrite the saved price of a checked-in booking with a single room. The booking window recalculates the total; save the payment there. Multi-room stays are re-priced on drag.
- Admin accounts are created in the superuser panel. Only a superuser session can save them.

### Check after deploying

1. Create two hotels, each with its own logo and admin.
2. Sign in as each admin: the header must show that hotel's logo and name.
3. In another browser, open each hotel as superuser: only its own admin is listed on duty.
4. As admin, hover a booked stay (no right handle), check the guest in, then drag the right edge.


---

## 10. Authentication abuse protection (update 4)

- Apply `migrations/20261221000004_auth_abuse_protection.sql` after the server-authorized-state migration (and after passport-expiry migration where present).
- Login now goes through a server-only function. Five incorrect attempts within five minutes trigger a three-hour block for the source IP and the username/IP pair. The IP-wide block also makes password spraying across usernames harder.
- During the block, subsequent application-origin requests from that IP receive HTTP 429 with a `Retry-After` header. The browser is not used as the security boundary.
- Configure the hosting proxy so `CF-Connecting-IP`, `X-Real-IP`, or the first `X-Forwarded-For` value is set by a trusted proxy. Prevent direct access to the origin; otherwise clients may spoof forwarded IP headers.
- For a true network-level drop before the application receives a request, configure your hosting provider's WAF / firewall with the same threshold and duration. Application middleware can reject requests only after they reach the application.
- A public IP may be shared by multiple people. An IP-wide lockout can therefore affect other users behind the same office / hotel / carrier NAT.
- Rotate any service-role key that may have appeared in earlier environment files or Git history. Keep the current service-role key server-only.

See `SECURITY_HARDENING.md` for the coverage matrix and the protections that still require MFA, recovery-flow work, secure cookies, CSP, or WAF configuration.

## Update 2026-12-23
1. In Supabase SQL Editor run `shaxmatka 12/migrations/20261223000000_password_rule_and_login_delete.sql` (existing database). New database: `full_setup.sql` already ends with it.
2. Redeploy the app.
- New passwords: 12+ characters with a special character. Staff logins are optional.
- Saved passwords are hashed and cannot be shown; typing a new one replaces it.
- If an older migration is re-run, run this file again afterwards.
