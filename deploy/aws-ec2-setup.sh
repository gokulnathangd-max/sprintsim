#!/usr/bin/env bash
set -euo pipefail

# One-command AWS EC2 (Ubuntu 24.04) setup script for SprintSim
# Run from the repository root: sudo bash deploy/aws-ec2-setup.sh

if [ "${EUID}" -ne 0 ]; then
  echo "Please run as root (e.g. sudo bash deploy/aws-ec2-setup.sh)"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${REPO_DIR}"

echo "[1/6] Installing Docker, Docker Compose plugin, Nginx, and Certbot..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends \
  ca-certificates \
  curl \
  gnupg \
  lsb-release \
  nginx \
  certbot \
  python3-certbot-nginx \
  openssl

if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
    $(. /etc/os-release && echo "${VERSION_CODENAME}") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

systemctl enable --now docker

echo "[2/6] Configuring 4 GB swapfile (/swapfile)..."
if [ ! -f /swapfile ]; then
  fallocate -l 4G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=4096 status=progress
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  if ! grep -q '^/swapfile ' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
fi

echo "[3/6] Ensuring persistent host directories..."
mkdir -p "${REPO_DIR}/data/db" "${REPO_DIR}/data/workspaces"

echo "[4/6] Generating .env if missing..."
if [ ! -f "${REPO_DIR}/.env" ]; then
  SECRET="$(openssl rand -hex 32)"
  cat > "${REPO_DIR}/.env" <<EOF
NODE_ENV=production
PORT=3001
SPRINTSIM_SECRET=${SECRET}
SPRINTSIM_DB_PATH=/app/data/sprintsim.db
EOF
  chmod 600 "${REPO_DIR}/.env"
  echo "Created ${REPO_DIR}/.env with generated SPRINTSIM_SECRET."
else
  echo "Using existing ${REPO_DIR}/.env."
fi

echo "[5/6] Configuring Nginx WebSocket reverse proxy..."
cp "${REPO_DIR}/deploy/nginx-sprintsim.conf" /etc/nginx/sites-available/sprintsim
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/sprintsim /etc/nginx/sites-enabled/sprintsim
nginx -t
systemctl enable --now nginx
systemctl reload nginx

echo "[6/6] Building and starting SprintSim via Docker Compose..."
docker compose up -d --build

echo ""
echo "SprintSim is live! Check status with:"
echo "  docker compose ps"
echo "  curl -s http://127.0.0.1:3001/api/health"
