# Security and Privacy

## Data boundaries
Central stores operator accounts, school registration/domain proof, signed license payloads, installation health metadata, heartbeat history and operator audit. School stores teacher/admin accounts, participants, question bank, room configuration, attempts, answers, scores and school audit. Central telemetry must never include school passwords/hashes, NIS, student identity, questions, answers or exam results.

## Implemented baseline
- Parameterized PostgreSQL queries in current route implementations.
- bcrypt password hashes; generic login error; initial account bootstrap requires an environment password only when no account exists.
- JWT issuer/audience/HS256 checks and account/session state lookup.
- HttpOnly SameSite session cookie, CSRF token validation for browser mutations, bearer-token bypass for native clients.
- Helmet CSP, no-store on sensitive login flows, bounded JSON body parser, Zod request schemas, role middleware on admin routes.
- Ed25519 license signature verification on School Server; DNS TXT challenge for school domain ownership.
- Exam question projection omits answer/explanation; score computed server-side; CSV formula-prefix escaping.

## Known gaps — do not treat as production-secure
This build is not yet a full implementation of the original threat model. The following work remains required: participant attempt bearer token issuance/verification must be reviewed end-to-end; CSRF cookie rotation and expiry should be hardened; central-school signed heartbeat sender and key provisioning are incomplete; license grace-period enforcement/revocation synchronization is incomplete; announcement/version distribution API is incomplete; full audit read APIs are incomplete; question/participant/room edit workflows and Excel parser/preview need completion; security integration tests for SQL injection, XSS, RBAC, bulk imports, concurrency, timer and score hiding are not comprehensive.

## Operational policy
Require HTTPS in production. Restrict CORS to exact dashboard origins. Use unique secrets and DB credentials per service. Never enable HTTP BODY logging in Android production. Android kiosk/lock-task behavior must be implemented by the Android app and device policy; backend cannot disable the keyboard. Anti-cheat events are investigation signals, not proof. Obfuscation/watermarking is attribution friction, not source-code protection.

Define retention with school leadership before rollout: telemetry 30 days by default, operator/security audit 1 year, exam attempts/results according to school retention and legal requirements. Provide a privacy notice and obtain required consent/authority. Encrypt backups and restrict restore access.
