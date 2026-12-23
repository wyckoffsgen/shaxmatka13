# Security hardening — authentication abuse protection

## Implemented in this revision

- Login is moved from a browser-callable `app_login` RPC to the server-only `loginAppUser` TanStack server function.
- The server validates input lengths, rejects cross-site login requests, and derives the client IP from reverse-proxy headers.
- `app_login_v2` is executable only by `service_role`; direct `anon` / `authenticated` execution is revoked.
- Five failed attempts within a five-minute window block the source IP and the username/IP pair for three hours. The IP bucket is shared across usernames to make password spraying harder.
- Invalid username and password responses remain generic; lockout duration is returned without confirming whether an account exists.
- Server responses add `nosniff`, clickjacking, referrer, permissions, opener-isolation, and HTTPS HSTS headers. A strict CSP is intentionally not enabled because this app needs a nonce-aware CSP rollout to avoid breaking generated scripts/styles.
- The chart component now validates chart IDs, CSS variable names, and color strings before interpolating them into a generated style element.
- New or changed account passwords require 12–128 characters and use bcrypt cost 12. The admin password generator uses Web Crypto rather than `Math.random()`.
- Added IP parser tests and `npm run test` / `npm run typecheck` scripts. These checks still need to be run in an environment with dependencies installed.
- SQL parameters are passed through Supabase RPC arguments; user values are not concatenated into SQL statements.

## Important deployment requirements

1. Apply `migrations/20261221000004_auth_abuse_protection.sql` after `20261221000002_server_authorized_state.sql`.
2. Ensure the application origin is reachable only through the trusted hosting proxy. The server trusts `CF-Connecting-IP`, then `X-Real-IP`, then the first `X-Forwarded-For` value. If your host uses another trusted header, adapt `getTrustedClientIp` before deployment.
3. Do not accept client-supplied forwarding headers at the origin. Otherwise attackers can spoof IPs and evade IP-based throttling.
4. Deploy `SUPABASE_SERVICE_ROLE_KEY` as a server-only secret. Never use a `VITE_` prefix.
5. The three-hour block is enforced by the application/database on requests; application code cannot make a browser or network send literally zero packets to your server. For network-level rejection before requests reach the app, configure the hosting provider's WAF / firewall with an equivalent IP rule and a managed rate-limit policy.
6. A shared office, hotel, school, or mobile carrier may place many users behind one public IP. The IP-wide block can therefore affect innocent users sharing that address. Tune the threshold or use a managed WAF with bot signals if that risk is unacceptable.

## Coverage matrix for the requested threat classes

| Threat | Application controls / remaining work |
|---|---|
| Credential stuffing | IP and username/IP throttling; use breached-password screening and MFA for stronger protection. |
| Brute force / password spraying | Five-failure IP bucket, three-hour block, generic errors. |
| Phishing / AiTM | Not fully preventable in application code. Enforce phishing-resistant WebAuthn/passkeys or hardware-key MFA and secure recovery. |
| SQL / NoSQL injection | Supabase query builder / parameterized RPC calls and schema validation; review any future raw SQL and dynamic query construction. |
| Default / weak credentials | New or changed passwords require 12–128 characters and bcrypt cost 12; remove default credentials and rotate initial passwords before production. |
| Account enumeration | Generic invalid-login response; review all reset, invite, and account lookup flows similarly. |
| XSS token theft | No complete CSP / Trusted Types / HttpOnly-cookie migration is included. Session tokens currently live in `sessionStorage`, so XSS remains a material risk. |
| Session hijacking / fixation | Opaque server-issued random UUID tokens and server-side session validation. Recommend HttpOnly, Secure, SameSite cookies and token rotation for stronger defense. |
| Password reset / recovery | No complete recovery workflow audit or implementation is included. Keep recovery disabled until verified. |
| MFA bypass | MFA is not implemented by this patch. Require server-verified MFA for privileged accounts before claiming coverage. |
| Forced browsing / broken access control | Existing server-side role, hotel, and chain authorization remains in place; verify every new server function uses it. |
| JWT / cookie tampering | Application session is an opaque DB token, not a JWT; session is checked server-side. Cookie controls still need deployment hardening if cookies are introduced. |
| Rate-limit / CAPTCHA bypass | Database-backed throttling cannot be bypassed by clearing browser storage; add edge WAF controls. CAPTCHA is not a substitute for rate limits. |
| OAuth / SSO misconfiguration | No OAuth / SSO flow is present in the inspected application path; if added, validate issuer, audience, redirect URI, state, nonce, PKCE, and account linking. |

## Limits

This is a source-level hardening change, not a guarantee of complete protection. It requires the correct trusted-proxy configuration and a staging test against the deployed Supabase project. A public-IP block is not a browser fingerprint: browser fingerprints are unreliable and invasive, and can be spoofed. No claim is made that all fourteen threat classes are fully solved by this change.
