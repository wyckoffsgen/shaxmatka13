# Source review manifest

## Archive scope

- Original archive: `shaxmatka_v7_secure_remediation.zip`
- Original ZIP entries: 37,648
- Original project files inspected outside vendored dependencies/build output: 206
- Updated project files: 212
- Updated UTF-8 text lines: 56,265
- Vendored `node_modules`, Git internals, and build output are excluded from the updated distributable ZIP. Install dependencies from the lockfiles on the target platform.

The source tree and SQL/configuration files were inventoried and searched for authentication flows, direct database access, dynamic code execution, unsafe HTML sinks, SQL execution patterns, secret-like literals, and password-handling paths. Third-party dependency implementation files were not manually audited; they remain governed by their package maintainers and need a fresh dependency vulnerability scan at deployment.

## Changes in this revision

- Server-mediated login in `src/lib/auth.functions.ts`.
- IP parsing / trusted-proxy header selection in `src/lib/client-ip.server.ts`, with tests in `src/lib/client-ip.test.ts`.
- Five failed attempts in five minutes cause a three-hour IP and username/IP lockout in `20261221000004_auth_abuse_protection.sql`.
- App request middleware returns HTTP 429 for blocked IPs until the lock expires.
- New/changed account passwords require 12–128 characters and use bcrypt cost 12.
- Cryptographically secure generated admin passwords via Web Crypto.
- Baseline response security headers.
- Validation of generated chart CSS identifiers and colors.
- Updated setup instructions, audit notes, and threat-coverage matrix.

## Checks performed

- ZIP central-directory inventory and original ZIP entry count.
- Source text inventory and line count.
- Static searches for `dangerouslySetInnerHTML`, `outerHTML`, `eval`, `new Function`, `document.cookie`, password storage, Supabase RPC calls, and likely secret patterns.
- TypeScript syntax transpilation passed for 11 changed TypeScript / TSX files using the TypeScript compiler bundled in the original archive.
- Standalone client-IP validation checks passed for IPv4, IPv6, malformed values, and trusted-header precedence.

## Checks not performed

- Full `tsc --noEmit`, ESLint, Vitest, or Vite production build: dependencies were not installed in this environment.
- PostgreSQL parsing/execution or live Supabase migration testing.
- Staging tests for login, concurrent failures, IP lockout expiry, cross-tenant authorization, session lifecycle, and reverse-proxy header behavior.
- Live WAF / firewall rules, CAPTCHA, phishing-resistant MFA, OAuth/SSO, password recovery, CSP, and HttpOnly-cookie rollout.

This is a source-level remediation package, not a certification or a guarantee of 100% protection. Apply the migration and verify the hosting proxy/WAF configuration before production use.
