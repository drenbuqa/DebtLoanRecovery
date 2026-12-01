# Disaster Recovery Plan — DLR Platform
**Last updated:** December 2026  
**System:** dlrcollection.org | Server: 89.167.81.140 (Hetzner CX23, Helsinki)

---

## 1. Contacts & Access

| Resource | Location |
|----------|----------|
| Server SSH | `ssh root@89.167.81.140` |
| SSH key | `~/.ssh/id_ed25519` (on developer Mac) |
| GitHub repo | github.com/drenbuqa/DebtLoanRecovery |
| Cloudflare DNS | cloudflare.com |
| Hetzner console | console.hetzner.cloud |
| Neon database | console.neon.tech |
| Betterstack monitoring | betterstack.com |

---

## 2. Scenario: Site is Down

### Step 1 — Check Betterstack
You will receive an email alert. Log in to betterstack.com to see what failed.

### Step 2 — Check if server is reachable
```bash
ping 89.167.81.140
ssh root@89.167.81.140
```

### Step 3 — Check running processes
```bash
pm2 status
```
Both `dlr-api` and `dlr-web` should show `online`. If not:
```bash
pm2 restart dlr-api
pm2 restart dlr-web
```

### Step 4 — Check Caddy
```bash
systemctl status caddy
systemctl restart caddy
```

### Step 5 — Check logs for errors
```bash
pm2 logs dlr-api --lines 50
pm2 logs dlr-web --lines 50
```

---

## 3. Scenario: Server Completely Down / Unresponsive

If the server is unreachable and cannot be rebooted:

1. Log in to **console.hetzner.cloud**
2. Select the `dlr-prod` server
3. Click **Power** → **Power cycle** (force restart)
4. Wait 2-3 minutes, then SSH back in
5. PM2 should auto-start both processes (configured with `pm2 startup`)
6. Verify: `pm2 status`

If the server is permanently lost:

1. Create a new Hetzner CX23 server in Helsinki with Ubuntu 22.04
2. Follow the full deployment steps in the README
3. Update Cloudflare DNS A records to the new server IP
4. DNS propagation takes up to 5 minutes (Cloudflare proxied)

---

## 4. Scenario: Database Issue / Data Loss

The database is hosted on **Neon** (not on the server). Server issues do not affect the database.

### Database connection issues
- Check Neon status at console.neon.tech
- Verify `DATABASE_URL` in `/var/www/dlr/api/.env` is correct
- Restart the API: `pm2 restart dlr-api`

### Accidental data deletion
Neon free plan: **no point-in-time restore** (upgrade to Launch plan for this).  
Neon Launch plan: restore to any point in the last 7 days via console.neon.tech → Branches → Restore.

---

## 5. Scenario: Bad Deployment / Code Bug

If a push to `main` breaks the app:

### Option A — Redeploy previous version
```bash
# On the server
cd /var/www/dlr
git log --oneline -10          # find the last working commit hash
git checkout <commit-hash>     # switch to it
cd api && npm run build && pm2 restart dlr-api
cd ../web && npm run build && pm2 restart dlr-web
```

### Option B — Revert on GitHub
```bash
# On your Mac
git revert HEAD
git push
```
This triggers auto-deploy of the reverted code.

---

## 6. Scenario: SSL Certificate Issue

Caddy handles SSL automatically via Let's Encrypt. Certificates renew automatically.

If the certificate is expired or broken:
```bash
systemctl restart caddy
journalctl -u caddy -n 50     # check for errors
```

Ensure ports 80 and 443 are open:
```bash
ufw status
```

---

## 7. Scenario: Uploaded Files Lost

Uploaded files are stored at `/var/www/dlr/api/uploads/` on the server.  
**These are not backed up automatically.** If the server is lost, uploaded files are lost.

To add backups: set up a nightly `rsync` to Neon Object Storage or Hetzner Storage Box.

---

## 8. Environment Variables

All environment variables are stored in `/var/www/dlr/api/.env` on the server.  
Keep a secure copy of this file offline (e.g., in a password manager).

Key variables:
- `DATABASE_URL` — Neon pooled connection string
- `DIRECT_URL` — Neon direct connection string
- `JWT_SECRET` — Must remain secret; changing it logs out all users
- `AWS_*` — Neon Object Storage credentials

---

## 9. Regular Maintenance Checklist

**Monthly:**
- [ ] Check `pm2 status` — both processes online
- [ ] Run `apt update && apt upgrade -y` on the server
- [ ] Check Betterstack for any past incidents
- [ ] Run `freshclam` to update ClamAV virus definitions

**When going live with paid Neon plan:**
- [ ] Enable point-in-time restore
- [ ] Sign DPAs with Neon, Hetzner, Cloudflare
- [ ] Run Tenable Nessus security scan

---

## 10. Full Redeployment Steps (from scratch)

If you need to rebuild everything from zero:

```bash
# 1. Provision new Hetzner CX23 (Ubuntu 22.04, Helsinki)
# 2. SSH in and run:
apt update && apt upgrade -y
ufw allow 22 && ufw allow 80 && ufw allow 443 && ufw enable
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs git
npm install -g pm2
apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
apt update && apt install caddy
apt install clamav clamav-daemon -y
freshclam
systemctl enable clamav-daemon && systemctl start clamav-daemon

# 3. Clone repo
git clone https://github.com/drenbuqa/DebtLoanRecovery.git /var/www/dlr

# 4. Set up API
cd /var/www/dlr/api
npm install
# Create .env with all variables
npm run build
npx prisma migrate deploy
pm2 start dist/main.js --name dlr-api

# 5. Set up web
cd /var/www/dlr/web
npm install
# Create .env.local with NEXT_PUBLIC_API_URL
npm run build
pm2 start npm --name dlr-web -- start

# 6. Configure Caddy
nano /etc/caddy/Caddyfile
# Add: dlrcollection.org, www.dlrcollection.org { handle /api/* { reverse_proxy localhost:3002 } handle { reverse_proxy localhost:3000 } }
systemctl reload caddy

# 7. Save PM2
pm2 startup && pm2 save

# 8. Update Cloudflare DNS to new server IP
```
