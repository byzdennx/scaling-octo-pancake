# API Documentation

Base URLs: Central defaults to `https://scaling-octo-pancake-production.up.railway.app`; School is the verified HTTPS hostname returned by Central. All JSON endpoints accept `Content-Type: application/json`. IDs are path parameters. Authentication uses `Authorization: Bearer <dashboard-jwt>` unless stated. Responses omit secrets. Validation errors are HTTP 400, unauthenticated 401, forbidden 403, missing 404, conflicts 409, and unexpected server errors 500.

## Central API

| Method | Path | Access | Parameters / body | Purpose and response |
|---|---|---|---|---|
| POST | `/api/auth/login` | Public, rate-limited | `{email,password}` | Login; returns `{user,token}` and secure session cookies. Invalid credentials 401. |
| POST | `/api/auth/logout` | Operator | none | Clears session cookies; 204. |
| POST | `/api/auth/change-password` | Operator | `{current_password,new_password}` | Changes password; new password min 12. |
| POST | `/api/schools/requests` | Public | `{school_name,domain,school_code,contact,installation_id}` | Creates pending DNS challenge; returns request ID, one-time request token and TXT record. Duplicate 409. |
| GET | `/api/schools/requests/:id` | Request token header `X-Request-Token` | `id` UUID | Returns request status and DNS verification timestamp. |
| POST | `/api/schools/requests/:id/verify-domain` | Request token header | `id` UUID | Resolves DNS TXT; returns verified status or 400. |
| GET | `/api/schools/resolve/:code` | Public | code path | Returns approved, unexpired school URL only; unknown/revoked 404. |
| POST | `/api/heartbeat` | Installation HMAC | JSON `{installation_id,domain,app_version,timestamp,nonce,license_status,health}` and `X-Installation-Signature` | Stores minimal health/version history; stale 401, replay 409. |
| GET | `/api/schools/operator/requests` | Operator | none | Lists applications and DNS status. |
| POST | `/api/schools/operator/requests/:id/approve` | Operator | `{notes?,valid_days?}` | Requires verified DNS; issues Ed25519 license. |
| POST | `/api/schools/operator/requests/:id/reject` | Operator | `{notes?}` | Rejects request. |
| POST | `/api/schools/operator/requests/:id/revoke` | Operator | `{notes?}` | Revokes school and removes it from discovery. |
| POST | `/api/schools/operator/requests/:id/restore` | Operator | `{notes?}` | Restores registry status; license must still be valid. |
| GET | `/api/schools/operator/schools` | Operator | none | School directory with online status derived from last heartbeat. |
| GET | `/api/schools/operator/stats` | Operator | none | Counts request statuses. |
| GET | `/health/live` | Public | none | Process liveness. |
| GET | `/health/ready` | Public | none | Database readiness. |

Request example:
```json
{"school_name":"SMK Contoh","domain":"exam.smkcontoh.sch.id","school_code":"SMK001","contact":"it@smkcontoh.sch.id","installation_id":"d9428888-122b-4a9b-8b7b-8b6a2a3e4f55"}
```
Response includes `dns.record` and `dns.value`; publish that exact TXT value. Never share the one-time request token.

## School API

| Method | Path | Access | Body / query | Purpose and response |
|---|---|---|---|---|
| POST | `/api/auth/login` | Public, rate-limited | `{email,password}` | Dashboard login; returns JWT and user. Invalid credentials 401. |
| GET | `/api/auth/me` | Dashboard user | none | Current profile. |
| POST | `/api/auth/logout` | Dashboard user | none | Clears cookies. |
| POST | `/api/auth/change-password` | Dashboard user | `{current_password,new_password}` | Changes password and invalidates prior sessions. |
| GET | `/api/users` | Admin | none | Lists accounts without hashes. |
| POST | `/api/users` | Admin | `{email,full_name,password,role}` | Creates admin/teacher; duplicate email 409, invalid field 400. |
| DELETE | `/api/users/:id` | Admin | id | Deactivates user and revokes sessions. |
| GET | `/api/subjects` | Dashboard user | none | Lists subjects. |
| POST | `/api/subjects` | Admin | `{code,name}` | Creates subject. |
| PUT | `/api/subjects/:id` | Admin | `{code,name}` | Updates subject. |
| DELETE | `/api/subjects/:id` | Admin | id | Deletes subject when no FK dependency. |
| GET | `/api/participants` | Dashboard user | none | Lists students. |
| POST | `/api/participants` | Dashboard user | `{nis,name,class_name}` | Creates participant; duplicate NIS 409. |
| PUT | `/api/participants/:id` | Dashboard user | `{nis,name,class_name}` | Updates participant. |
| DELETE | `/api/participants/:id` | Admin | id | Deletes participant when no attempt FK. |
| POST | `/api/participants/bulk` | Dashboard user | `{items:[{nis,name,class_name}]}` | Up to 1000 rows; returns per-row success/failure. |
| GET | `/api/questions` | Dashboard user | none | Lists questions without answer keys. |
| POST | `/api/questions` | Dashboard user | Question schema below | Creates PG, PGK or true/false question. |
| PUT | `/api/questions/:id` | Dashboard user | Question schema | Updates question bank; existing attempts retain snapshot. |
| DELETE | `/api/questions/:id` | Admin | id | Deletes question if not referenced by room. |
| POST | `/api/questions/bulk` | Dashboard user | `{items:[question...]}` | Up to 300 validated questions. Essay type rejected by enum. |
| GET | `/api/rooms` | Dashboard user | none | Lists rooms. |
| POST | `/api/rooms` | Dashboard user | Room schema below | Creates draft room and assignments. |
| POST | `/api/rooms/:id/status` | Dashboard user | `{status:"active"|"closed"|"draft"}` | Activating validates question and participant assignments. |
| POST | `/api/rooms/:id/duplicate` | Dashboard user | none | Copies room settings/assignments as draft. |
| DELETE | `/api/rooms/:id` | Admin | id | Deletes room if no active attempt. |
| POST | `/api/exams/join` | Participant | `{room_code,nis,room_token?}` | Starts or resumes one attempt; returns attempt ID and separate attempt token. |
| GET | `/api/exams/:id/status` | Attempt token header | id | Server time, deadline and status. |
| GET | `/api/exams/:id/questions` | Attempt token header | id | Snapshot questions without keys/explanations. |
| POST | `/api/exams/:id/answer` | Attempt token header | `{question_id,answer}` | Autosaves one answer; validates snapshot membership and answer shape. |
| POST | `/api/exams/:id/submit` | Attempt token header | none | Idempotent submit; score included only if room `show_result=true`. |
| POST | `/api/exams/:id/log` | Attempt token header | `{event_type,metadata}` | Accepts investigation signals; not proof of misconduct. |
| GET | `/api/results/rooms/:id` | Dashboard user | id | Submitted attempts for room. |
| GET | `/api/results/rooms/:id/export.csv` | Dashboard user | id | Formula-safe CSV export. |
| GET | `/api/results/analytics/overview` | Dashboard user | none | Submitted-attempt count, average, median, high/low and pass count. |
| GET | `/api/results/attempts/:id` | Dashboard user | id | Attempt details and saved answers. |
| GET | `/api/license/status` | Admin | none | Local license metadata, no secrets. |
| POST | `/api/license/activate` | Admin | `{payload,signature,key_id}` | Verifies Ed25519 signature, domain, installation ID and expiry. |
| GET | `/health/live` | Public | none | Liveness. |
| GET | `/health/ready` | Public | none | DB readiness. |

Question schema:
```json
{"subject_id":1,"type":"mcq","prompt":"2 + 2 = ?","options":{"A":"3","B":"4","C":"5"},"answer":"B","explanation":"Empat.","points":1}
```
For `multi_select`, `answer` is an array of option IDs. For `true_false`, options must be exactly `{ "true": "Benar", "false": "Salah" }`. There is no essay type or text fallback.

Room schema:
```json
{"code":"UAS-MTK-01","title":"Ujian Matematika","subject_id":1,"starts_at":"2027-01-10T01:00:00.000Z","ends_at":"2027-01-10T03:00:00.000Z","duration_minutes":90,"pass_mark":75,"shuffle_questions":true,"shuffle_options":true,"show_result":false,"question_ids":[1,2],"participant_ids":[1,2]}
```

## Android flow

1. User enters school code; GET Central `/api/schools/resolve/{code}`.
2. Require HTTPS, no URL credentials/query/fragment, and optionally pin an expected school domain suffix or certificate policy distributed by the school.
3. Create Retrofit with returned `server_url`; never reuse Central Retrofit for exam calls.
4. POST `/api/exams/join` with room code and NIS; room token only if room requires it.
5. Store `attempt_token` with Android Keystore-backed encrypted storage; add `X-Attempt-Token` to attempt API calls.
6. Render `mcq` radio, `multi_select` checkbox list and `true_false` two-choice controls. Do not expect answer key/explanation fields.
7. Serialize autosave requests per attempt. Retry transient network/5xx failures with bounded backoff and same payload; do not reorder writes.
8. Derive remaining time from server `server_time` and `deadline_at`, not device wall clock.
9. Submit at deadline; repeated submit is idempotent. Do not display score when `show_result=false`.
10. Never enable OkHttp BODY logging in release; redact NIS, room token and attempt token from logs.
