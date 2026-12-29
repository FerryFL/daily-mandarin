#!/usr/bin/env node
/**
 * Batch pre-generates Mandarin MP3 audio for all HSK vocabulary in hsk-full.json
 * using official Azure AI Speech TTS (zh-CN-XiaoxiaoNeural) and uploads them
 * to Cloudflare R2 using the exact same cache key format as /api/tts.
 *
 * Usage:
 *   node scripts/pregenerate-tts-r2.mjs                # All HSK words (~11k)
 *   node scripts/pregenerate-tts-r2.mjs --limit=20     # Test first 20 words
 *   node scripts/pregenerate-tts-r2.mjs --hsk=1,2,3    # Only HSK 1-3 words
 *   node scripts/pregenerate-tts-r2.mjs --concurrency=4
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// Load .env and .env.local if variables aren't already in process.env
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(ROOT, ".env.local"));
loadEnvFile(path.join(ROOT, ".env"));

const VOICE_NAME = "zh-CN-XiaoxiaoNeural";
// Matches speakMandarin(text, 0.9) used in HSK, Bookmarks, Flashcards, and WordDetailModal
const RATE = "-10%";

const AZURE_KEY = process.env.AZURE_SPEECH_KEY?.trim();
const AZURE_REGION = process.env.AZURE_SPEECH_REGION?.trim() || "southeastasia";

const R2 = {
  accountId: process.env.R2_ACCOUNT_ID?.trim() || "",
  accessKeyId: process.env.R2_ACCESS_KEY_ID?.trim() || "",
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY?.trim() || "",
  bucketName: process.env.R2_BUCKET_NAME?.trim() || "",
};

if (!AZURE_KEY) {
  console.error("❌ AZURE_SPEECH_KEY belum diisi di .env.local");
  process.exit(1);
}
if (!R2.accountId || !R2.accessKeyId || !R2.secretAccessKey || !R2.bucketName) {
  console.error("❌ Variabel R2_* belum lengkap di .env.local");
  process.exit(1);
}

// Parse CLI args
const args = process.argv.slice(2);
let limit = Infinity;
let concurrency = 3;
let hskFilter = null;
for (const arg of args) {
  if (arg.startsWith("--limit=")) {
    limit = Math.max(1, Number(arg.slice(8)) || 1);
  } else if (arg.startsWith("--concurrency=")) {
    concurrency = Math.min(8, Math.max(1, Number(arg.slice(14)) || 3));
  } else if (arg.startsWith("--hsk=")) {
    hskFilter = new Set(
      arg
        .slice(6)
        .split(",")
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isFinite(n) && n > 0)
    );
  }
}

function sha256Hex(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function encodeR2Path(bucket, key) {
  const encodedBucket = encodeURIComponent(bucket);
  const encodedKey = key
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  return `/${encodedBucket}/${encodedKey}`;
}

function buildSigV4Headers(method, canonicalUri, payload) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";
  const host = `${R2.accountId}.r2.cloudflarestorage.com`;
  const payloadHash = sha256Hex(payload);

  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${R2.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = hmacSha256(kSigning, stringToSign).toString("hex");

  return {
    Host: host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${R2.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

async function r2Exists(key) {
  const canonicalUri = encodeR2Path(R2.bucketName, key);
  const headers = buildSigV4Headers("HEAD", canonicalUri, Buffer.alloc(0));
  const res = await fetch(
    `https://${R2.accountId}.r2.cloudflarestorage.com${canonicalUri}`,
    { method: "HEAD", headers }
  );
  return res.status === 200;
}

async function r2Put(key, buffer) {
  const canonicalUri = encodeR2Path(R2.bucketName, key);
  const headers = buildSigV4Headers("PUT", canonicalUri, buffer);
  const res = await fetch(
    `https://${R2.accountId}.r2.cloudflarestorage.com${canonicalUri}`,
    {
      method: "PUT",
      headers: {
        ...headers,
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
      body: buffer,
    }
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`R2 PUT ${res.status}: ${txt.slice(0, 150)}`);
  }
}

function escapeXml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function synthesizeAzure(text, attempt = 1) {
  const ssml = `<speak version="1.0" xml:lang="zh-CN"><voice xml:lang="zh-CN" name="${VOICE_NAME}"><prosody rate="${RATE}">${escapeXml(
    text
  )}</prosody></voice></speak>`;

  const res = await fetch(
    `https://${AZURE_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`,
    {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": AZURE_KEY,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "KawanMandarin-Pregen",
      },
      body: ssml,
    }
  );

  if (res.status === 429 || res.status >= 500) {
    if (attempt <= 5) {
      const retryAfterSec = Number(res.headers.get("retry-after") || "0");
      const waitMs = Math.max(retryAfterSec * 1000, 1200 * attempt);
      await sleep(waitMs);
      return synthesizeAzure(text, attempt + 1);
    }
  }

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Azure HTTP ${res.status}: ${txt.slice(0, 200)}`);
  }

  const arrBuf = await res.arrayBuffer();
  if (arrBuf.byteLength === 0) {
    throw new Error("Azure returned empty audio");
  }
  return Buffer.from(arrBuf);
}

// Load vocabulary from hsk-full.json
const hskPath = path.join(ROOT, "src", "lib", "mandarin", "hsk-full.json");
const hskRaw = JSON.parse(fs.readFileSync(hskPath, "utf8"));

// Sort words by HSK level ascending (HSK 1 first -> HSK 9 last) so beginner words get cached first
const allEntries = Object.entries(hskRaw)
  .map(([word, meta]) => {
    const [lvl2, lvl3] = meta;
    const minLvl = Math.min(lvl2 || 99, lvl3 || 99);
    return { word: word.trim(), lvl2, lvl3, minLvl };
  })
  .filter((e) => {
    if (!e.word) return false;
    if (!hskFilter) return true;
    return hskFilter.has(e.lvl2) || hskFilter.has(e.lvl3);
  })
  .sort((a, b) => a.minLvl - b.minLvl || a.word.localeCompare(b.word));

const words = allEntries.slice(0, limit).map((e) => e.word);

// Local checkpoint file so interrupted runs resume instantly
const checkpointPath = path.join(__dirname, ".tts-r2-done.json");
const doneSet = new Set();
if (fs.existsSync(checkpointPath)) {
  try {
    const saved = JSON.parse(fs.readFileSync(checkpointPath, "utf8"));
    if (Array.isArray(saved)) {
      for (const k of saved) doneSet.add(k);
    }
  } catch {
    // ignore corrupt checkpoint
  }
}

function saveCheckpoint() {
  fs.writeFileSync(checkpointPath, JSON.stringify([...doneSet]), "utf8");
}

let stopRequested = false;
process.on("SIGINT", () => {
  console.log("\n⏹️  Stopping gracefully & saving checkpoint...");
  stopRequested = true;
});

const totalCharsEstimate = words.reduce((sum, w) => sum + w.length, 0);
console.log(
  `🎙️  Pre-generate TTS -> Cloudflare R2 (${R2.bucketName})\n` +
    `   Voice: ${VOICE_NAME} | Rate: ${RATE} | Region: ${AZURE_REGION}\n` +
    `   Target: ${words.length.toLocaleString()} kata (~${totalCharsEstimate.toLocaleString()} karakter)\n` +
    `   Concurrency: ${concurrency} | Checkpoint tersimpan: ${doneSet.size.toLocaleString()} kata\n`
);

let processed = 0;
let uploaded = 0;
let skipped = 0;
let failed = 0;
let charsSent = 0;
const startTime = Date.now();
let cursor = 0;

async function worker() {
  while (!stopRequested) {
    const idx = cursor++;
    if (idx >= words.length) break;

    const word = words[idx];
    const cacheKey = `${VOICE_NAME}|${RATE}|${word}`;
    const objectHash = sha256Hex(cacheKey).slice(0, 32);
    const r2Key = `tts/${objectHash}.mp3`;

    if (doneSet.has(r2Key)) {
      skipped += 1;
      processed += 1;
      continue;
    }

    try {
      const exists = await r2Exists(r2Key);
      if (exists) {
        doneSet.add(r2Key);
        skipped += 1;
      } else {
        const mp3 = await synthesizeAzure(word);
        await r2Put(r2Key, mp3);
        doneSet.add(r2Key);
        uploaded += 1;
        charsSent += word.length;
        // Gentle throttle to stay safely below Azure Free F0 20 TPS limit
        await sleep(160);
      }
    } catch (err) {
      failed += 1;
      console.error(`\n❌ Gagal [${word}]:`, err instanceof Error ? err.message : err);
      // Pause briefly on error
      await sleep(1000);
    }

    processed += 1;

    if (processed % 25 === 0 || processed === words.length) {
      saveCheckpoint();
      const elapsedSec = Math.max(1, (Date.now() - startTime) / 1000);
      const ratePerSec = processed / elapsedSec;
      const remainSec = Math.round((words.length - processed) / Math.max(0.1, ratePerSec));
      const mins = Math.floor(remainSec / 60);
      const secs = remainSec % 60;
      const pct = ((processed / words.length) * 100).toFixed(1);
      process.stdout.write(
        `\r⏳ [${processed}/${words.length} · ${pct}%] uploaded=${uploaded} skipped=${skipped} failed=${failed} chars=${charsSent} | ETA ${mins}m${secs}s   `
      );
    }
  }
}

await Promise.all(Array.from({ length: concurrency }, () => worker()));
saveCheckpoint();

console.log(
  `\n\n✅ Selesai! Uploaded: ${uploaded} | Skipped (sudah ada): ${skipped} | Failed: ${failed} | Total karakter Azure terpakai: ${charsSent.toLocaleString()}`
);
