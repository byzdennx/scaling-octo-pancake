# Deployment guide

## Railway

Create four independent Railway resources: Central Node service, Central PostgreSQL, School Node service, School PostgreSQL. Set each service root directory to `/central-server` or `/school-server`; set Dockerfile path relative to its root if Railway requires it. Attach only the matching PostgreSQL `DATABASE_URL`. Set `PORT` from Railway, `CENTRAL_URL` on both services, `CENTRAL_HOSTNAME` on Central, `SCHOOL_URL` and `SCHOOL_DOMAIN` on School. Add strong secrets and key material via Railway variables. Configure health check `/health/ready`. Run migrations as a release/pre-deploy command (`npm run migrate`) rather than relying on application startup in a multi-replica deployment. Do not share one database between services.

## VPS / Docker

Copy `.env.example` files, create strong DB passwords and secrets, then from `deploy/` run `docker compose up -d --build`. The example maps services to localhost ports 3100 and 3200; put Nginx in front and provision certificates with Certbot. Replace example hostnames/certificate paths. Restrict PostgreSQL ports from the public internet. `myexam-school.service` is an alternative systemd example; install Node 22 and PostgreSQL separately. PM2 may be used with `pm2 start src/server.js --name myexam-school` after migrations.

## Key generation and rotation

On the Central host run `npm run keys` in `central-server/` in a protected working directory. Put `license-private.pem` into the Central secret store as `LICENSE_PRIVATE_KEY_PEM`; copy only `license-public.pem` to School as `LICENSE_PUBLIC_KEY_PEM`. The example generator refuses to overwrite existing files. For rotation, deploy a verifier that trusts both old and new public keys, switch Central signing key/key ID, reissue licenses, then remove the old public key only after every installation has renewed. Never claim immediate revocation for offline schools.

## Backups and upgrades

Back up each PostgreSQL database independently with `pg_dump -Fc`; restore with `pg_restore` into a fresh database and verify row counts. Encrypt backups and test restores quarterly. Before upgrade: pause room creation, back up both databases, deploy code, run versioned migrations, run smoke tests, then reopen. Never edit applied migration files; add a new numbered migration. Gracefully stop services with SIGTERM.

## Operational checklist

- [ ] HTTPS and trusted CORS origins configured
- [ ] Different database credentials and secrets for each service
- [ ] Central private key protected and backed up offline
- [ ] Initial operator/admin bootstrap passwords rotated
- [ ] Database backup and restore tested
- [ ] Health readiness checks monitored
- [ ] School privacy notice and retention schedule approved
- [ ] Android release disables BODY logging and stores tokens securely
