# studio-backend

Backend API for Studio — yt-dlp + ffmpeg streaming (Hetzner-ready)

## Features
- Streams video directly (yt-dlp → ffmpeg → response), no persistent storage
- Limits concurrent jobs to protect server resources
- Simple `/info` and `/download` endpoints
- PM2 config & GitHub Actions example for deploying to Hetzner

## Quick start (on Hetzner / any Linux server)

1. Install system packages
```bash
sudo apt update
sudo apt install -y git curl build-essential ffmpeg python3 python3-pip
# Install yt-dlp (system)
pip3 install --user yt-dlp
# Make sure ~/.local/bin is in PATH (or install yt-dlp system-wide)
```

2. Clone & Configure
```bash
git clone https://github.com/ahmedraza17260/studio-backend.git
cd studio-backend
cp .env.example .env
# edit .env as needed
npm install
```

3. Start with pm2
```bash
sudo npm install -g pm2
pm2 start pm2.config.js
pm2 save
pm2 startup
```