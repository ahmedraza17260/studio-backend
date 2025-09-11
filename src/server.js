import express from "express";
import { spawn } from "child_process";
import dotenv from "dotenv";
import os from "os";
import cors from "cors";

dotenv.config();

const PORT = parseInt(process.env.PORT || "4000", 10);
const HOST = process.env.HOST || "0.0.0.0";
const MAX_CONCURRENT_JOBS = parseInt(process.env.MAX_CONCURRENT_JOBS || "2", 10);
const JOB_TIMEOUT_MS = parseInt(process.env.JOB_TIMEOUT_MS || "900000", 10); // 15 min
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);


const app = express();   // ✅ initialize app first

// ✅ CORS middleware
app.use(cors());

// Optional: JSON parser
app.use(express.json());



let activeJobs = 0;

/**
 * Basic CORS handling for allowed origins
 */
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin || ALLOWED_ORIGINS.length === 0 || ALLOWED_ORIGINS.includes(origin)) {
    if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "GET,HEAD,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.get("/", (req, res) => {
  res.type("html").send(`
    <h2>✅ Studio Backend - YouTube Downloader API</h2>
    <p>Routes:</p>
    <ul>
      <li><code>/download?url=&lt;VIDEO_URL&gt;</code> &rarr; streams mp4 (max 720p)</li>
      <li><code>/info?url=&lt;VIDEO_URL&gt;</code> &rarr; returns basic info (using yt-dlp)</li>
    </ul>
    <p>Note: max concurrent jobs: <strong>${MAX_CONCURRENT_JOBS}</strong></p>
  `);
});

/**
 * /info route - run yt-dlp --dump-json (non-blocking metadata)
 */
app.get("/info", async (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).json({ error: "Missing url parameter" });

  const ytdlp = spawn("yt-dlp", ["-j", url]);

  let out = "";
  let err = "";

  ytdlp.stdout.on("data", (d) => (out += d.toString()));
  ytdlp.stderr.on("data", (d) => (err += d.toString()));

  ytdlp.on("close", (code) => {
    if (code !== 0) {
      console.error("yt-dlp info error:", err);
      return res.status(500).json({ error: "Failed to fetch info", details: err.slice(0, 2000) });
    }
    try {
      const parsed = JSON.parse(out);
      return res.json(parsed);
    } catch (e) {
      return res.status(500).json({ error: "Failed to parse yt-dlp output", raw: out.slice(0, 2000) });
    }
  });
});

/**
 * /download route - streams video (yt-dlp -> ffmpeg -> response)
 *
 * Query params:
 *  - url (required)
 *  - filename (optional)
 *
 * Behavior:
 *  - Reject if activeJobs >= MAX_CONCURRENT_JOBS
 *  - Set Content-Disposition and stream binary mp4
 *  - Kill child processes if client disconnects
 */
app.get("/download", (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).json({ error: "Missing url parameter" });

  if (activeJobs >= MAX_CONCURRENT_JOBS) {
    res.setHeader("Retry-After", "5"); // seconds
    return res.status(503).json({ error: "Server busy. Try again shortly." });
  }

  activeJobs++;
  const startTime = Date.now();
  console.info(`[${new Date().toISOString()}] Starting job. Active: ${activeJobs}`);

  // sanitize filename
  const safeFilename = (req.query.filename || "video").replace(/[^\w\-_. ]+/g, "");
  res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}.mp4"`);
  res.setHeader("Content-Type", "video/mp4");

  // yt-dlp outputs to stdout (-o -), limiting to 720p
  // We use '-f best[height<=720]/best' so if exact quality not available it falls back.
  const ytdlp = spawn("yt-dlp", ["-f", "best[height<=720]/best", "-o", "-", url], { stdio: ["ignore", "pipe", "pipe"] });

  // ffmpeg reads from pipe:0 and writes mp4 to pipe:1. Use copy for both codecs if possible for best performance.
  const ffmpeg = spawn("ffmpeg", [
    "-hide_banner",
    "-loglevel", "warning",
    "-i", "pipe:0",
    "-c:v", "copy",
    "-c:a", "aac",
    "-f", "mp4",
    "pipe:1"
  ], { stdio: ["pipe", "pipe", "pipe"] });

  // Pipe ytdlp -> ffmpeg -> response
  ytdlp.stdout.pipe(ffmpeg.stdin);
  ffmpeg.stdout.pipe(res);

  // Collect errors for logging
  ytdlp.stderr.on("data", d => console.error("yt-dlp:", d.toString().slice(0, 500)));
  ffmpeg.stderr.on("data", d => console.error("ffmpeg:", d.toString().slice(0, 500)));

  // Handle normal finish
  ffmpeg.on("close", (code) => {
    console.info(`[${new Date().toISOString()}] Job finished (code ${code}). Duration: ${Date.now() - startTime} ms`);
    cleanup();
    try { res.end(); } catch(e) {}
  });

  // If client disconnects, kill children
  req.on("close", () => {
    if (!res.writableEnded) {
      console.warn("Client disconnected. Killing child processes.");
      cleanup();
    }
  });

  // Timeout safety: force kill if job runs too long
  const timeout = setTimeout(() => {
    console.warn("Job timed out. Killing processes.");
    cleanup();
  }, JOB_TIMEOUT_MS);

  function cleanup() {
    activeJobs = Math.max(0, activeJobs - 1);
    clearTimeout(timeout);
    // kill processes gracefully
    for (const p of [ytdlp, ffmpeg]) {
      try {
        if (!p.killed) p.kill("SIGKILL");
      } catch (e) { /* ignore */ }
    }
  }
});

/**
 * Health & info
 */
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    activeJobs,
    cpus: os.cpus().length,
    memoryFreeMB: Math.round(os.freemem() / 1024 / 1024)
  });
});

app.listen(PORT, HOST, () => {
  console.log(`✅ Studio backend listening on ${HOST}:${PORT}`);
  console.log(`Max concurrent jobs: ${MAX_CONCURRENT_JOBS}`);
});
