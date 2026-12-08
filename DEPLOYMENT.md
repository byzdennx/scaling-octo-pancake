# Deployment Guide

## Railway: services are separate
1. Create a Railway project. Add PostgreSQL service `CentralDB`.
2. Add GitHub service `myexam-central`; Root Directory `central-server`; Start Command `npm run migrate && npm start`; connect `DATABASE_URL` to `${{CentralDB.DATABASE_URL}}`.
3. Set central env vars from `central-server/.env.example`, generate unique secrets, set `CENTRAL_URL` and `CENTRAL_HOSTNAME` to the public central domain, configure `LICENSE_PRIVATE_KEY_PEM`, and add a domain.
4. Add a second PostgreSQL service `SchoolDB-A`. Add service `myexam-school-A` from the same repo; Root Directory `school-server`; Start Command `npm run migrate && npm start`; connect `DATABASE_URL` to `${{SchoolDB-A.DATABASE_URL}}`.
5. Set school env vars from `school-server/.env.example`, including `CENTRAL_URL`, `SCHOOL_URL`, `SCHOOL_DOMAIN`, unique `INSTALLATION_ID`, JWT secret, and Central Ed25519 public key. Add the school's HTTPS domain.
6. Repeat step 4-5 for every school with a distinct database, domain, installation ID and secrets. Never reuse one school's database for another.
7. Set Railway healthcheck path `/health/ready`. Liveness is `/health/live`.

Railway Root Directory is configured per service, not once for the whole monorepo. The Central and School services must not point at the same root or database. Use the same Git repository with different service root directories.

## Railpack vs Dockerfile
Railpack: select Nixpacks/Railpack and set Start Command to `npm run migrate && npm start`. Do not set `start.sh`; no such script is required. If Railway reports no start command, verify the service root directory and that its `package.json` is at that root.

Docker: choose Dockerfile builder and keep Start Command override empty. The Dockerfile runs migrations then starts Node. Current Dockerfiles use `npm install` because this source package does not include registry-generated lockfiles yet. Once network access to registry.npmjs.org is available, run `./generate-lockfiles.sh`, commit both lockfiles, then change Dockerfile to `npm ci --omit=dev`. Do not fabricate lockfiles.

## VPS / Docker Compose
`deploy/docker-compose.yml` provides an example of isolated central and school services. Copy `.env.example` files to protected `.env` files, set database credentials, bind persistent PostgreSQL volumes, and terminate TLS with Nginx. Use the supplied Nginx configs as starting points and replace domains/cert paths.

## Backups and upgrades
Back up each PostgreSQL database independently with `pg_dump -Fc`; test restores using `pg_restore` into a fresh database. Before upgrades, take backups, deploy code, run versioned migrations, verify `/health/ready`, and retain the prior image for rollback. Configure retention according to school policy and applicable law.
