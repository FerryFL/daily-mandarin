import crypto from "crypto";

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string | null;
}

export function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = process.env.R2_BUCKET_NAME?.trim();
  const publicUrl = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, "") || null;

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    return null;
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
  };
}

function sha256Hex(data: Buffer | Uint8Array | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function encodeR2Path(bucket: string, key: string): string {
  const encodedBucket = encodeURIComponent(bucket);
  const encodedKey = key
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  return `/${encodedBucket}/${encodedKey}`;
}

function buildSigV4Headers(
  cfg: R2Config,
  method: "GET" | "PUT",
  canonicalUri: string,
  payload: Buffer | Uint8Array
): Record<string, string> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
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

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = hmacSha256(kSigning, stringToSign).toString("hex");

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    Host: host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: authorization,
  };
}

/**
 * Fetches an object from Cloudflare R2 using SigV4-signed S3 API GET
 * (always consistent with r2PutObject and avoids stale 404 caches).
 * Returns null if not found.
 */
export async function r2GetObject(key: string): Promise<Uint8Array | null> {
  const cfg = getR2Config();
  if (!cfg) return null;

  try {
    const canonicalUri = encodeR2Path(cfg.bucketName, key);
    const headers = buildSigV4Headers(cfg, "GET", canonicalUri, Buffer.alloc(0));
    const res = await fetch(
      `https://${cfg.accountId}.r2.cloudflarestorage.com${canonicalUri}`,
      { method: "GET", headers, cache: "no-store" }
    );
    if (res.status === 404) return null;
    if (!res.ok) {
      console.warn(`R2 GET failed (${res.status}) for ${key}`);
      return null;
    }
    const arrBuf = await res.arrayBuffer();
    return arrBuf.byteLength > 0 ? new Uint8Array(arrBuf) : null;
  } catch (err) {
    console.warn("R2 GET error:", err);
    return null;
  }
}

/**
 * Uploads an object to Cloudflare R2 using SigV4-signed S3 API PUT.
 */
export async function r2PutObject(
  key: string,
  body: Buffer | Uint8Array,
  contentType = "audio/mpeg"
): Promise<boolean> {
  const cfg = getR2Config();
  if (!cfg) return false;

  try {
    const canonicalUri = encodeR2Path(cfg.bucketName, key);
    const headers = buildSigV4Headers(cfg, "PUT", canonicalUri, body);
    const res = await fetch(
      `https://${cfg.accountId}.r2.cloudflarestorage.com${canonicalUri}`,
      {
        method: "PUT",
        cache: "no-store",
        headers: {
          ...headers,
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
        body: Buffer.from(body),
      }
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(`R2 PUT failed (${res.status}):`, errText.slice(0, 300));
      return false;
    }
    return true;
  } catch (err) {
    console.warn("R2 PUT error:", err);
    return false;
  }
}
