# Panduan Deploy MyExam

## A. Railway (paling mudah)
1. Push ke GitHub → Railway → New Project → Deploy from Repo.
2. Add → Database → PostgreSQL.
3. Variables: `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `JWT_SECRET`, `ADMIN_PASSWORD`, `STRICT_SECURITY=true`.
4. Settings → Networking → Generate Domain.

## B. VPS dengan Docker (direkomendasikan)
```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2
git clone <repo> myexam && cd myexam
cp .env.example .env && nano .env        # isi DB_PASSWORD, JWT_SECRET, dll
docker compose up -d --build
docker compose logs -f app
```

## C. VPS tanpa Docker (PM2)
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash -
sudo apt install -y nodejs postgresql
sudo -u postgres psql -c "CREATE USER myexam PASSWORD 'kuat';" \
     -c "CREATE DATABASE myexam OWNER myexam;"
git clone <repo> /opt/myexam && cd /opt/myexam
npm ci --omit=dev
cp .env.example .env && nano .env        # gunakan DB_HOST=127.0.0.1 (tanpa DATABASE_URL)
npm i -g pm2
pm2 start ecosystem.config.js
pm2 save && pm2 startup
```

## D. Nginx + HTTPS
```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo cp deploy/nginx.conf /etc/nginx/sites-available/myexam
sudo ln -s /etc/nginx/sites-available/myexam /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d ujian.domainkamu.id
```

## E. Backup & Restore
```bash
# Backup (docker)
docker compose exec db pg_dump -U myexam myexam > backup-$(date +%F).sql
# Restore
cat backup-2025-01-01.sql | docker compose exec -T db psql -U myexam myexam
```

## F. Update versi baru
```bash
git pull && docker compose up -d --build        # docker
git pull && npm ci --omit=dev && pm2 restart myexam-server   # pm2
```
