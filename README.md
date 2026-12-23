# Project Sanctuary

Before making any corrections or implementing any new functionality, you must first completely extract, preserve, and work exclusively with the exact contents of the uploaded ZIP project. Every single file, folder, dependency, configuration, backend function, frontend structure, UI component, styling rule, system behavior, workflow, interaction, and existing logic must remain fully intact exactly as it already exists inside the ZIP file. Nothing may be skipped, omitted, replaced, regenerated, restructured, rewritten, modernized, optimized, or recreated from external sources. You are strictly prohibited from using templates, assumptions, generated logic, code from previous chats, third-party implementations, or your own alternative solutions. The entire objective is to preserve the project as a true 1:1 clone of the original system while applying only the specifically requested modifications directly inside the already existing codebase.

Then afterwards dude can u please now work on with director panel on the navbar where the logo of the hotel which sayohat when it must be dropdown when clicked the dropdown must appear listing all existing connected hotels to the directors panel and can u please adjust the responsive to the tablet mobiles and etc so it would be super cool to use it make the desing super cool as it will be actively used from the phone tablets and etc adjust everytyihg to the very good level so eveyrthing will work smoohtly

Then second task is to make the panel for the superuser for managing hotels so thereofright now nothing you know what listing must be there desides the superuser whenever superuser open ups up from dropdown the panel of the director he will see the hotels as well but also he will have an option to add hotels and whenever superuser goes into that panel the new windows must open which will show the exiting hotels and like what are connected now to the direcotr and other features good ones add form urlsef rememeber that whenever superuser user open the dropdown with directors and goes to it he must be able to see the dropdown with the hotels when clicked and ability to add hotels and when he switches back to other users that fucntion must be deactivitaed only when he is on his page everythign must work

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/de47a002-acc4-4e83-a80b-7e2fc1df5c90).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```


## Security hardening (V6)

The application now accesses shared hotel state through authenticated TanStack server functions. The server validates the opaque app session and hotel/chain scope before using the Supabase service-role client. Direct browser table access and legacy browser CAS writes are revoked by the final SQL migration. Cross-browser state refresh uses authorized polling rather than treating the custom application token as a Supabase Realtime JWT.

**Deployment requirement:** apply `supabase.shaxmatka 9 - Copy/migrations/20261221000002_server_authorized_state.sql` and `supabase.shaxmatka 9 - Copy/migrations/20261221000003_passport_expiry.sql` after the existing schema migrations and before deploying this revision. New installations also receive the migration at the end of `full_setup.sql`. Rotate the previously exposed service-role key; the old `.env` and `.git` history are intentionally excluded from this archive.


## Security update

The latest source adds server-mediated login, database-backed five-failure / three-hour IP throttling, application request blocking while the IP lock is active, baseline HTTP security headers, and a hardened chart-style renderer. Read `SECURITY_HARDENING.md` and the updated setup guide before deployment. The new database migration is `supabase.shaxmatka 9 - Copy/migrations/20261221000004_auth_abuse_protection.sql`.

## Update 2026-12-23
1. In Supabase SQL Editor run `shaxmatka 12/migrations/20261223000000_password_rule_and_login_delete.sql` (existing database). New database: `full_setup.sql` already ends with it.
2. Redeploy the app.
- New passwords: 12+ characters with a special character. Staff logins are optional.
- Saved passwords are hashed and cannot be shown; typing a new one replaces it.
- If an older migration is re-run, run this file again afterwards.
