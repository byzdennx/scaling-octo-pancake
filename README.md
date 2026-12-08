# MyExam

Dual Node.js server platform: Central Server for school registry/licensing/discovery and School Server for school-owned exams. Node.js 22 LTS, Express, PostgreSQL, JavaScript ESM.

## Repository

- `central-server/` — central operator, DNS TXT verification, school registry, signed license, discovery and heartbeat receiver.
- `school-server/` — local admin/teacher accounts, subjects, participants, question bank, rooms, participant exam endpoints, scoring and result exports.
- `android-example/` — Kotlin Retrofit integration guidance.
- `deploy/` — Docker Compose, Nginx and systemd examples.

## Local setup

Create two independent PostgreSQL databases. Copy each `.env.example` to `.env`, set unique strong secrets, configure HTTPS URLs and allowed browser origins, then run in each directory:

```sh
npm install
npm run migrate
npm start
```

Set `OPERATOR_EMAIL` + `OPERATOR_INITIAL_PASSWORD` only for first Central startup, and `ADMIN_EMAIL` + `ADMIN_INITIAL_PASSWORD` only for first School startup. Bootstrap variables are ignored after the first account exists; changing them does not reset passwords. Never commit `.env` or private keys.

Central default URL: `https://scaling-octo-pancake-production.up.railway.app`. School `CENTRAL_URL` can be set independently; Android central discovery URL is a build-time app configuration.

## Important implementation scope

This repository provides working API foundations and operational flows for the modules listed in `API_DOCUMENTATION.md`. It does not claim to be a complete polished web application: the bundled pages are lightweight operational entry points, while full CRUD workflows are exposed through the documented REST API. Excel binary parsing is intentionally client-side; the server accepts validated JSON bulk imports. The current generator API is not exposed as a universal question generator; mathematical/subject-specific template curation must be reviewed by teachers before use. Do not deploy before completing the production hardening checklist in `SECURITY_PRIVACY.md`.

## Tests

Run `npm test` in each server directory. A generated `package-lock.json` is not included because the build environment could not resolve registry.npmjs.org; run `npm install` once in each service directory to create a registry-accurate lockfile, commit it, then use `npm ci` in CI/CD. Dockerfiles currently use `npm install` for the same reason. Tests cover core scoring, essay rejection and shuffle determinism. The security test matrix in `SECURITY_PRIVACY.md` lists integration tests that must be added before a high-stakes production exam rollout; do not interpret this starter suite as full penetration testing.
