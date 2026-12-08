# Security and privacy notes

## Data minimization

Central telemetry is limited to installation ID, verified domain, app version, timestamp, license status and configured health metadata. Never send admin email/password, password hashes, student records, questions, answers or results to Central. Admins must be able to review telemetry configuration and retention before enabling heartbeat in a production build.

## Required production controls

- Serve only HTTPS; configure `CORS_ORIGINS` to exact trusted dashboard origins. Do not use wildcard origins with credentials.
- Generate at least 32 random bytes for JWT secrets. Store the Ed25519 private key in a secret manager, restrict access and back it up offline. Never put it in School env.
- Current Central and School dashboards use bearer JWT returned by login; cookies are also set for browser use. Before exposing cookie-authenticated mutations to browsers, enforce the CSRF token header and validate Origin. API clients should use bearer tokens. Avoid storing bearer tokens in localStorage.
- Rate-limit login by IP and account. Exam join uses a higher burst limit; do not add a low global IP limit to autosave because school NAT may aggregate many students.
- Use database roles with least privilege, encrypted backups, patch cadence, log redaction, dependency scanning and periodic restore drills.
- Audit log must never contain passwords, tokens or answer bodies. Apply a retention schedule approved by the school.
- Retention suggestion: heartbeat metadata 90 days, security audit 180 days, exam results per local education/legal policy, then secure deletion. Obtain school authorization and inform participants/guardians as required.
- Configure reverse proxy `trust proxy` only when the service is behind a known proxy; set `TRUST_PROXY=true` only in that topology.

## Known limitations to resolve before high-stakes production

- Central heartbeat receiver expects HMAC with `CENTRAL_SHARED_INSTALLATION_SECRET`; the school-side heartbeat sender and nonce signing key provisioning must be implemented as a managed enrollment operation before enabling heartbeat.
- School license activation verifies Ed25519 locally, but production must enforce cached expiry/grace at the join boundary and provide a signed renewal/revocation synchronization workflow. Central revocation cannot instantly reach an offline server.
- Browser cookie CSRF protection must be enforced at every state-changing dashboard route before using cookie auth; current API bearer auth is the supported path.
- The lightweight dashboard is not a full admin console; use API endpoints or build the complete CRUD frontend before school rollout.
- Excel parsing is frontend-only; validate previewed JSON again server-side. No XLSX parser is bundled server-side.
- The exam engine uses attempt UUID plus a separate random attempt token. Treat both as secrets. Do not log either.
- Legacy essay migration: no essay rows are converted automatically. The schema constraint prevents new essay types; inspect legacy data and preserve original records/backups before any archival migration.

## Anti-cheat and kiosk

Client focus/background/fullscreen events are investigation signals, not proof of cheating. A backend cannot disable the Android keyboard. Essay is not part of this question model, so text-entry is not required for answers. Android Lock Task/kiosk mode must be implemented by the Android app and requires device-owner or managed-device provisioning; it is not guaranteed on unmanaged devices. Watermarking and obfuscation are attribution/deterrence only, not source-code protection.
