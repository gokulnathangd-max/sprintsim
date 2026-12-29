# Deploying SprintSim on AWS EC2 (Ubuntu 24.04)

This guide deploys SprintSim with persistent EBS storage (`./data/db` and `./data/workspaces`), a 4 GB swap cushion, and an Nginx WebSocket reverse proxy tuned for `code-server` across **15–35 concurrent students**.

## 1. Recommended EC2 Instance Specs

| Cohort Size | Instance Type | vCPU / RAM | Region | Root EBS Disk |
|---|---|---|---|---|
| 15–18 concurrent students | `t3.large` | 2 vCPU / 8 GB RAM | `ap-south-1` (Mumbai) | 30 GB `gp3` |
| 30–35 concurrent students | `t3.xlarge` | 4 vCPU / 16 GB RAM | `ap-south-1` (Mumbai) | 30 GB `gp3` |

**EC2 Security Group Inbound Rules**:
- `22` (TCP) — SSH (restrict to your IP)
- `80` (TCP) — HTTP (`0.0.0.0/0`)
- `443` (TCP) — HTTPS (`0.0.0.0/0`)

## 2. One-Command Setup

SSH into your Ubuntu 24.04 instance and run:

```bash
git clone https://github.com/gokulnathangd-max/sprintsim.git
cd sprintsim
sudo bash deploy/aws-ec2-setup.sh
```

What `deploy/aws-ec2-setup.sh` configures:
1. Installs Docker, Docker Compose plugin, Nginx, and Certbot.
2. Creates a 4 GB `/swapfile` (persisted in `/etc/fstab`).
3. Creates `.env` with a randomly generated `SPRINTSIM_SECRET` (if `.env` does not already exist).
4. Installs [deploy/nginx-sprintsim.conf](deploy/nginx-sprintsim.conf) with HTTP/1.1 WebSocket `Upgrade` headers, `proxy_buffering off`, and `3600s` timeouts.
5. Builds and starts `sprintsim` via [docker-compose.yml](docker-compose.yml), persisting SQLite at `./data/db/sprintsim.db` and student workspaces at `./data/workspaces`.

Verify the deployment:

```bash
docker compose ps
curl -s http://127.0.0.1:3001/api/health
```

## 3. Optional HTTPS (Certbot SSL)

Point your domain's `A` record to the EC2 public IP, then run:

```bash
sudo certbot --nginx -d yourdomain.com
```

## 4. Updating the Live App

Student databases (`./data/db`) and workspaces (`./data/workspaces`) are mounted on the host EBS volume and survive container rebuilds:

```bash
cd sprintsim
git pull
sudo docker compose up -d --build
```
