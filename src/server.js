// server.js
import express from "express";
import dotenv from "dotenv";
import os from "os";
import cors from "cors";
import ytdl from "@distube/ytdl-core"; // correct package
import ffmpeg from "fluent-ffmpeg";
import ffmpegPath from "ffmpeg-static";

dotenv.config();

const PORT = parseInt(process.env.PORT || "4000", 10);
const HOST = process.env.HOST || "0.0.0.0";
const JOB_TIMEOUT_MS = parseInt(process.env.JOB_TIMEOUT_MS || "900000", 10); // 15 min
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map(s => s.trim())
  .filter(Boolean);

const app = express();
app.use(cors());
app.use(express.json());

/** CORS handling */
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

/** Root route */
app.get("/", (req, res) => {
  res.type("html").send(`
    <h2>✅ Studio Backend - YouTube Downloader API</h2>
    <p>Routes:</p>
    <ul>
      <li><code>/download?url=&lt;VIDEO_URL&gt;</code> → download 4K mp4</li>
      <li><code>/info?url=&lt;VIDEO_URL&gt;</code> → video info + formats</li>
      <li><code>/health</code> → server health</li>
    </ul>
  `);
});

/** /info → returns video metadata + available formats */
app.get("/info", async (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).json({ error: "Missing url parameter" });

  try {
    const info = await ytdl.getInfo(url);

    // 🎵 Audio-only
    const audioStreams = info.formats
      .filter(f => f.mimeType?.includes("audio") && !f.hasVideo)
      .map(f => ({
        itag: f.itag,
        quality: f.audioBitrate ? `${f.audioBitrate}kbps` : "audio",
        url: f.url
      }));

    // 🎥 Video + Audio (progressive) up to 720p
    const videoStreams = info.formats
      .filter(f => f.hasAudio && f.hasVideo && f.qualityLabel && f.mimeType?.includes("video"))
      .filter(f => {
        const q = parseInt(f.qualityLabel); // "720p" → 720
        return !isNaN(q) && q <= 720; // 144–720p only
      })
      .map(f => ({
        itag: f.itag,
        quality: f.qualityLabel,
        url: f.url
      }));

    return res.json({
      title: info.videoDetails.title,
      audioStreams,
      videoStreams
    });
  } catch (err) {
    console.error("ytdl info error:", err?.message || err);
    return res.status(500).json({
      error: "Failed to fetch info",
      audioStreams: [],
      videoStreams: []
    });
  }
});


/** /download → mux highest video + highest audio into mp4 */
// app.get("/download", async (req, res) => {
//   const url = req.query.url;
//   if (!url) return res.status(400).json({ error: "Missing url parameter" });

//   const startTime = Date.now();
//   const safeFilename = (req.query.filename || "video").replace(/[^\w\-_. ]+/g, "");
//   res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}.mp4"`);
//   res.setHeader("Content-Type", "video/mp4");

//   try {
//     const info = await ytdl.getInfo(url);
//     const videoFormat = ytdl.chooseFormat(info.formats, { quality: "highestvideo" });
//     const audioFormat = ytdl.chooseFormat(info.formats, { quality: "highestaudio" });

//     if (!videoFormat || !audioFormat) throw new Error("No suitable video/audio format found");

//     const proc = ffmpeg()
//       .setFfmpegPath(ffmpegPath)
//       .input(videoFormat.url)
//       .input(audioFormat.url)
//       .videoCodec("copy")
//       .audioCodec("aac")
//       .format("mp4")
//       .outputOptions("-movflags frag_keyframe+empty_moov")
//       .on("end", () => {
//         console.info(`[${new Date().toISOString()}] Job finished. Duration: ${Date.now() - startTime} ms`);
//       })
//       .on("error", (err) => {
//         console.error("ffmpeg error:", err?.message || err);
//         if (!res.headersSent) res.status(500).json({ error: "Download failed", details: err?.message || String(err) });
//       });

//     proc.pipe(res, { end: true });

//     // Timeout protection
//     const timeout = setTimeout(() => {
//       console.warn("Job timed out. Killing ffmpeg.");
//       try { proc.kill("SIGKILL"); } catch (e) { }
//     }, JOB_TIMEOUT_MS);

//     req.on("close", () => {
//       clearTimeout(timeout);
//       if (!res.writableEnded) {
//         console.warn("Client disconnected. Killing ffmpeg.");
//         try { proc.kill("SIGKILL"); } catch (e) { }
//       }
//     });
//   } catch (err) {
//     console.error("download error:", err?.message || err);
//     if (!res.headersSent) res.status(500).json({ error: "Unexpected error", details: err?.message || String(err) });
//   }
// });


/** /download → download selected itag */
app.get("/download", async (req, res) => {
  const url = req.query.url;
  const itag = req.query.itag;

  if (!url || !itag) {
    return res.status(400).json({ error: "Missing url or itag parameter" });
  }

  try {
    const info = await ytdl.getInfo(url);
    const format = ytdl.chooseFormat(info.formats, { quality: itag });

    if (!format) {
      return res.status(404).json({ error: "Format not found for itag " + itag });
    }

    const safeFilename = (info.videoDetails.title || "video").replace(/[^\w\-_. ]+/g, "");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}.mp4"`);
    res.setHeader("Content-Type", "video/mp4");

    ytdl(url, { format }).pipe(res);
  } catch (err) {
    console.error("download error:", err?.message || err);
    if (!res.headersSent) {
      res.status(500).json({ error: "Download failed", details: err?.message || String(err) });
    }
  }
});


/** /health → simple server status */
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    cpus: os.cpus().length,
    memoryFreeMB: Math.round(os.freemem() / 1024 / 1024)
  });
});

app.listen(PORT, HOST, () => {
  console.log(`✅ Studio backend listening on http://${HOST}:${PORT}`);
});
