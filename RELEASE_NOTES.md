# V7 — Security and multi-hotel remediation

## Main changes
- Moved hotel shared-state reads/writes behind session-validated server functions.
- Enforced server-side hotel and chain authorization for every state namespace.
- Closed direct browser access to application tables and legacy CAS RPCs with a final SQL migration.
- Added a server-only compare-and-swap function with an explicit commit result.
- Replaced custom-session Realtime subscriptions with authorized polling.
- Improved session revocation handling and preserved queued changes during first login / hotel switching.
- Preserved chain-wide account deactivation while keeping built-in system accounts active.
- Retained hotel logo upload validation and server-side superuser authorization.
- Added passport expiry date capture and relational Supabase synchronization.
- Fixed TypeScript issues in booking group pricing and hotel receipt category rendering.
- Preserved all project folders, source, dependencies, configuration, SQL setup, and documentation. Removed the populated `.env` and `.git` history from the distributable archive.

## Required database steps
For an existing Supabase project, apply in this order after the previously deployed schema:
1. `supabase.shaxmatka 9 - Copy/migrations/20261221000002_server_authorized_state.sql`
2. `supabase.shaxmatka 9 - Copy/migrations/20261221000003_passport_expiry.sql`

New installations receive both at the end of `full_setup.sql` and `security_and_chains.sql`.

Rotate the service-role key that was present in the original uploaded `.env`. Configure the replacement only in server-side environment variables.

## Checks
- `tsc --noEmit`: passed.
- Full ESLint: 0 errors; 52 React Hook / Fast Refresh warnings remain.
- Prettier across all source TS/TSX/JS/JSX files: passed.
- ZIP integrity: passed.
- Vite build and Vitest: blocked in this Linux runner because the supplied `node_modules` is missing `@rollup/rollup-linux-x64-gnu`. Reinstall dependencies on the target platform before running them.
- No live Supabase migration or end-to-end browser test was possible in this environment. Complete the staging checklist in `SECURITY_AUDIT.md` before production.
