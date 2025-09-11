# studio-backend

Backend API for Studio — yt-dlp + ffmpeg streaming (Hetzner-ready)

### Requirements

- Node.js 18+ (LTS recommended)
- ffmpeg (system-wide)
- yt-dlp (Python version installed system-wide)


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
### Environment variables example (`.env`)

```env
PORT=4000
HOST=0.0.0.0
JOB_TIMEOUT_MS=900000
ALLOWED_ORIGINS=http://localhost:3000,https://your-frontend.com
```

3. Start with pm2

```bash
sudo npm install -g pm2
pm2 start pm2.config.js
pm2 save
pm2 startup
```

4. Document API endpoints

So frontend devs (or API users) know how to consume them:

### API Endpoints

- `GET /info?url=<YOUTUBE_URL>`  
  Returns metadata + available formats (audio/video).

- `GET /download?url=<YOUTUBE_URL>&itag=<ITAG>`  
  Downloads the selected format (audio or video).

  5. Add Health check

Since you already built /health, mention it:

- `GET /health` → Returns server status (useful for monitoring with uptime tools).

6. Add Deployment notes

Since you’re using PM2, maybe add restart instructions:

### Common PM2 Commands

```bash
- `pm2 status` → check running processes
- `pm2 restart studio-backend` → restart the app
- `pm2 logs studio-backend` → view logs
```

7. Security reminder

Since this is a YouTube downloader, add a small disclaimer:

⚠️ This project is for educational purposes.  
Respect YouTube’s Terms of Service when using this software.



### Environment variables (`.env`)

```env
PORT=4000
HOST=0.0.0.0
JOB_TIMEOUT_MS=900000
ALLOWED_ORIGINS=http://localhost:3000,https://your-frontend.com
```