#!/bin/bash
# One-time setup for a fresh Ubuntu EC2 server. Paste this whole file into
# "Advanced details > User data" when launching the instance, and it runs on first boot.
set -euxo pipefail

# Install Docker and the Docker Compose plugin.
curl -fsSL https://get.docker.com | sh
systemctl enable --now docker

# Let the default "ubuntu" user run docker without sudo (used by the GitHub deploy job).
usermod -aG docker ubuntu

# Small swap file so the 1 GB free-tier server doesn't run out of memory.
if [ ! -f /swapfile ]; then
  fallocate -l 1G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

mkdir -p /home/ubuntu/game-hub
chown ubuntu:ubuntu /home/ubuntu/game-hub
