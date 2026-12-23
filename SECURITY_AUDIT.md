# Security and implementation audit — V7 remediation

## Scope and limits

This review covers the uploaded project source, SQL setup scripts, migrations, and package configuration. The remediation below was implemented in the source tree and statically checked. No live Supabase project, production credentials, or staging database were available, so no migration has been applied to a live database and no browser-to-database integration test is claimed.

## Critical remediation implemented

### Browser data access

- Replaced direct browser reads/writes to `public.hotel_app_state` and the browser-side `hotel_app_state_cas` RPC with TanStack server functions.
- Added `src/lib/app-session.server.ts`. Each server request validates the opaque application session against `app_sessions` and `app_accounts`; it does not trust a role or hotel ID supplied by the browser.
- Enforced server-side hotel scoping:
  - Superuser: all hotel namespaces and the global registry.
  - Admin / manager: only their own hotel.
  - Director: their own hotel plus explicitly granted hotels in the same chain.
  - Built-in system director: connected hotels, consistent with the system director's global behavior.
- Non-superuser registry reads are filtered to accessible hotels and have role credentials stripped from the response.
- Added `hotel_app_state_cas_v2`, which reports an explicit `committed` result so concurrent updates are not mistaken for successful writes.
- Revoked direct `anon` / `authenticated` table and function access in the final hardening migration. Only the login/session/logout RPCs remain public to browser roles.
- Removed the shared-state Realtime subscription. The custom `x-app-session` token is not a Supabase JWT, so it must not be treated as Realtime authorization. Cross-browser state refresh now uses authorized polling.
- Removed the old direct browser `keepalive` CAS request.

### Session and credential handling

- Server-only Supabase service-role access remains in `client.server.ts`; it is not imported by browser components.
- Logo upload URL creation validates a live superuser session server-side.
- Session changes trigger protected state reloads.
- Orphaned and shift-expired browser session tokens are revoked/cleared during auth restoration.
- The populated `.env` and embedded `.git` directory remain excluded from the distributable archive. The old service-role key must still be rotated, and the original Git history must be cleaned separately.

### Hotel and chain behavior reviewed / retained

- Hotel metadata and logo are stored in the shared hotel registry; hotel details page updates the same hotel record for name, phone, site, e-mail, and logo.
- Chain placement is stored on the hotel registry record and mirrored by the existing SQL triggers.
- Chain-wide disable updates every hotel in that chain and all its non-system role credentials. Built-in system accounts remain active.
- Director access picker shows at most six entries initially and supports showing all; ordinary individual hotels do not offer unrelated directors, while chain hotels can offer directors in the same chain.
- Each hotel workspace continues to use its tenant-scoped state keys.
- Admin drag extension remains locked until the booking is in-house; half-night pricing support remains in place.
- Added passport expiry date to the guest details form and the relational passport mirror.

## Files changed in this revision

- `src/lib/app-session.server.ts` — server-side session and hotel/chain authorization.
- `src/lib/hotel-state.functions.ts` — protected state read/write functions and explicit CAS result.
- `src/lib/hotel-sync.ts` — server-mediated state sync, conflict retry, polling, and no-cross-tenant render guard.
- `src/lib/logo.functions.ts` — superuser-validated signed logo upload.
- `src/contexts/AuthContext.tsx` — session lifecycle handling and typed auth RPCs.
- `src/integrations/supabase/types.ts` — app session tables and CAS RPC types.
- `src/components/hotel/CreateHotelDialog.tsx`, `src/pages/SuperuserDashboard.tsx`, `src/pages/HotelDetailsPage.tsx` — previously identified director picker, duplicate chain grouping, logo input, and metadata copy fixes.
- `src/components/hotel/BookingDialog.tsx`, `GuestDetailsWindow.tsx`, `HotelReceiptModal.tsx` — type-safety fixes and passport expiry input.
- `supabase.shaxmatka 9 - Copy/migrations/20261221000002_server_authorized_state.sql` — deny-by-default browser database access and server-only CAS.
- `supabase.shaxmatka 9 - Copy/migrations/20261221000003_passport_expiry.sql` — passport expiry storage and sync.
- `full_setup.sql` and `security_and_chains.sql` include the final migrations for new / existing setup paths.
- `SETUP.shaxmatka 9 - Copy.md` — updated deployment and security instructions.

## Verification performed

- TypeScript: `tsc --noEmit` passed with zero errors after the changes.
- ESLint on changed TypeScript files: zero errors; four existing React Hook / Fast Refresh warnings remain.
- Prettier completed on changed TypeScript files.
- ZIP archive integrity: verified after packaging.
- The Vite production build and Vitest suite could not start in this Linux environment because the archive's `node_modules` is missing the optional native package `@rollup/rollup-linux-x64-gnu`.
- SQL syntax could not be executed or validated against PostgreSQL in this environment (`psql` / Supabase CLI are unavailable).
- No live Supabase migration, login test, Realtime replacement test, storage upload, or cross-tenant browser test has been performed.

## Required before production

1. Rotate the service-role key that was present in the original uploaded `.env`.
2. Apply migrations `20261221000002_server_authorized_state.sql` and `20261221000003_passport_expiry.sql` after the existing schema migrations. New installations receive them at the end of `full_setup.sql`.
3. Redeploy with `SUPABASE_SERVICE_ROLE_KEY` set only as a server environment variable (never `VITE_`).
4. In staging, test login/logout, session expiry, hotel disable, chain-wide disable, director grants, cross-hotel denial, concurrent writes, hotel logos, bookings, guest records, and polling between two browser sessions.
5. Install dependencies cleanly on the deployment platform and run `npm run build`, `npm run lint`, and the Vitest suite. Do not rely on the bundled `node_modules` folder for a production install.

This revision materially closes the identified browser database exposure in the code and provides the required SQL hardening, but it is not honestly described as 100% production-verified until the required staging and deployment tests pass.


## Additional authentication abuse hardening (2026-12-21)

- Added `src/lib/auth.functions.ts`; browser login now invokes a server function rather than the public `app_login` RPC.
- Added `app_login_v2` and `app_auth_throttles` in migration `20261221000004_auth_abuse_protection.sql`.
- Five failed attempts within five minutes block the source IP and username/IP pair for three hours. The IP bucket applies across usernames to slow password spraying.
- Added request middleware that returns HTTP 429 for subsequent application-origin requests from a blocked IP until expiry.
- The block depends on trusted proxy IP headers and cannot stop requests from reaching the origin. Configure the host WAF/firewall to enforce network-level blocking if packets must be dropped before application code runs.
- The expanded threat coverage and known remaining gaps are documented in `SECURITY_HARDENING.md`.

The prior verification statements above describe the original V7 remediation snapshot. The new login flow and middleware require a fresh dependency install, TypeScript/build run, SQL migration test, and staging verification before production.
