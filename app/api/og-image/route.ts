import { NextResponse } from "next/server";
import sharp from "sharp";
import { checkRateLimit, extractClientIpFromHeaders } from "@/lib/rate-limit";
import { isAllowedOgHostname, isPrivateOrLocalHostname } from "@/lib/security/og-url";

const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 5000;
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
/** Largest box a logo may fill on the share card: big enough to read, never upscaled */
const LOGO_MAX_SIZE = 420;
const LOGO_MAX_UPSCALE = 2;
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };

async function readStreamWithLimit(
  body: ReadableStream<Uint8Array>,
  maxBytes: number
): Promise<Buffer | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) return null;
  return Buffer.concat(chunks, totalBytes);
}

/**
 * Transcodes WebP/remote catalog images into a 1200x630 JPEG for WhatsApp & Open Graph crawlers,
 * restricted strictly to allowlisted storage/platform domains with redirect blocking and bounded streaming.
 */
export async function GET(request: Request) {
  const ip = extractClientIpFromHeaders(request.headers);
  const rl = checkRateLimit({
    namespace: "og-image",
    key: ip,
    limit: 60,
    windowMs: 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get("url")?.trim();
  const isLogoMode = searchParams.get("mode") === "logo";

  if (!rawUrl) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }

  const allowHttpInDev = process.env.NODE_ENV !== "production" && parsed.protocol === "http:";
  if (parsed.protocol !== "https:" && !allowHttpInDev) {
    return NextResponse.json({ error: "Unsupported protocol" }, { status: 400 });
  }

  if (isPrivateOrLocalHostname(parsed.hostname) || !isAllowedOgHostname(parsed.hostname)) {
    return NextResponse.json({ error: "Blocked host" }, { status: 403 });
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      redirect: "error",
      headers: {
        Accept: "image/jpeg,image/png,image/webp,image/*;q=0.8",
      },
    });

    if (!upstream.ok) {
      return NextResponse.json({ error: "Upstream image error" }, { status: 502 });
    }

    const contentType = upstream.headers.get("content-type")?.toLowerCase() ?? "";
    if (!contentType.startsWith("image/") || contentType.includes("svg")) {
      return NextResponse.json({ error: "Not a supported raster image" }, { status: 415 });
    }

    const contentLengthHeader = upstream.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredLength = Number(contentLengthHeader);
      if (Number.isFinite(declaredLength) && declaredLength > MAX_SOURCE_BYTES) {
        return NextResponse.json({ error: "Invalid image size" }, { status: 413 });
      }
    }

    if (!upstream.body) {
      return NextResponse.json({ error: "Empty upstream body" }, { status: 502 });
    }

    const buffer = await readStreamWithLimit(upstream.body, MAX_SOURCE_BYTES);
    if (!buffer) {
      return NextResponse.json({ error: "Invalid image size" }, { status: 413 });
    }

    let jpegBuffer: Buffer;
    if (isLogoMode) {
      // Frame the logo on a white card instead of stretching it to 1200x630.
      // Small logos may grow up to 2x (still crisp); never beyond LOGO_MAX_SIZE.
      const source = sharp(buffer, { failOn: "error" }).rotate();
      const { width = LOGO_MAX_SIZE, height = LOGO_MAX_SIZE } = await source.metadata();
      const box = Math.min(LOGO_MAX_SIZE, Math.max(width, height) * LOGO_MAX_UPSCALE);
      const logo = await source
        .resize(box, box, { fit: "inside", kernel: "lanczos3" })
        .png()
        .toBuffer();
      jpegBuffer = await sharp({
        create: { width: OG_WIDTH, height: OG_HEIGHT, channels: 4, background: WHITE },
      })
        .composite([{ input: logo, gravity: "center" }])
        .flatten({ background: WHITE })
        .jpeg({ quality: 88, progressive: true })
        .toBuffer();
    } else {
      jpegBuffer = await sharp(buffer, { failOn: "error" })
        .rotate()
        .resize(OG_WIDTH, OG_HEIGHT, { fit: "contain", background: WHITE })
        .flatten({ background: WHITE })
        .jpeg({ quality: 85, progressive: true, mozjpeg: true })
        .toBuffer();
    }

    return new NextResponse(new Uint8Array(jpegBuffer), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to process image" }, { status: 502 });
  }
}
