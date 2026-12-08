# MyExam — Central + School Server

MyExam is a two-service Node.js monorepo. Deploy `central-server` once and deploy a separate copy of `school-server` plus a separate PostgreSQL database for each school. Do not combine their databases.

## Dashboard
Both servers serve a self-hosted Light Natural web dashboard from `public/`. School dashboard includes overview, rooms, question bank, generator preview, subjects, participants, results, analytics, users/security and license status. Central dashboard includes overview, requests, school directory, and operator password management. Pages explicitly identify API modules not implemented yet; they do not fabricate records.

## Local setup
Requirements: Node.js 22 LTS and PostgreSQL 15+. Create two databases for local central/school testing. Copy `.env.example` to `.env` in each service and set secrets. Then in each service run `npm install`, `npm run migrate`, `npm start`. `npm ci` requires the committed registry-generated package-lock.json; generate it with `npm install --package-lock-only` when npm registry access is available.

## Railway deployment
Create Central PostgreSQL + Central service with Root Directory `/central-server`; create School PostgreSQL + School service with Root Directory `/school-server`. Set start command `npm run migrate && npm start`, or use the included Dockerfile. For every school, create a new service from the same repository and a new PostgreSQL instance. Set `CENTRAL_URL` on each school. Configure a custom HTTPS domain and exact CORS origins.

## Bootstrap
Set `OPERATOR_EMAIL` and `OPERATOR_INITIAL_PASSWORD` for first central boot; set `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` for first school boot. Passwords must be at least 14 characters. These variables are only used when the user table is empty; changing them later does not reset passwords.

## Security and production status
This repository is an implementation baseline, not a certified exam platform. Before high-stakes production use, complete the remaining security and integration work documented in `SECURITY_PRIVACY.md`: authenticated participant attempts, CSRF enforcement, complete audit/announcement APIs, central-school signed heartbeat sender, offline license policy enforcement, import validation and concurrency integration tests. Never treat a green health endpoint as proof of exam readiness.
