# Architecture

Central and School are separate Node.js services with separate PostgreSQL databases. The Android app resolves a case-insensitive school code at Central and then talks directly to the returned HTTPS School URL. Central stores institution registration, domain proof, signed license metadata, heartbeat metadata, announcements and operator audit. School stores all identifiable student, teacher, question, answer and result data.

## Trust boundaries

- Central never receives student NIS, teacher credentials/password hashes, question content, exam answers or scores.
- Domain proof uses `_myexam-challenge.<school-domain>` TXT. Central does not fetch arbitrary school URLs.
- Discovery reads only the server-side approved registry, never a heartbeat-supplied URL.
- Ed25519 license signature covers issuer, audience, domain, installation ID, school code, issue time and expiry. Private signing key exists only on Central. School has a public key.
- Exam attempt tokens are separate from room codes and school codes. They are returned once at join and required in `X-Attempt-Token` for attempt operations.
- Question snapshots and stable seeded order are stored on attempt creation; later edits to the question bank do not change that snapshot.

## Offline behavior

A submitted or in-progress attempt is stored locally in the School database. Central availability is not in the request path for answer saving or submission. A license cache can be checked locally; an operator can configure an offline grace policy. The starter currently verifies the license at activation and stores the signed payload; a production deployment must enforce expiry/grace at join and renewal policy before opening new rooms. Existing attempt completion must remain allowed until its local deadline.

## Database and concurrency

PostgreSQL constraints enforce one attempt per participant per room. Autosave and submit use row locks and a shared transaction path. A background sweeper submits expired attempts. Snapshots contain grading keys only in the School database; participant question responses are projected without keys or explanations.
