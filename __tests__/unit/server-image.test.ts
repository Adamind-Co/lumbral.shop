import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { InvalidImageError, optimizeImageBuffer } from "@/lib/server-image";

describe("optimizeImageBuffer", () => {
  it("resizes oversized raster images by folder maxWidth and encodes to avif", async () => {
    const rawPng = await sharp({
      create: {
        width: 2400,
        height: 1800,
        channels: 3,
        background: { r: 220, g: 120, b: 80 },
      },
    })
      .png()
      .toBuffer();

    const result = await optimizeImageBuffer({
      body: rawPng,
      mimeType: "image/png",
      ext: "png",
      fileName: "ramo-flores.png",
      folder: "catalogo",
    });

    expect(result.optimized).toBe(true);
    expect(result.mimeType).toBe("image/avif");
    expect(result.ext).toBe("avif");
    expect(result.fileName).toBe("ramo-flores.avif");

    const meta = await sharp(result.body).metadata();
    expect(meta.format).toBe("heif");
    expect(meta.compression).toBe("av1");
    expect(meta.width).toBe(1600);
    expect(meta.height).toBe(1200);
  });

  it("does not enlarge images already smaller than folder maxWidth", async () => {
    const smallJpg = await sharp({
      create: {
        width: 500,
        height: 400,
        channels: 3,
        background: { r: 40, g: 90, b: 140 },
      },
    })
      .jpeg()
      .toBuffer();

    const result = await optimizeImageBuffer({
      body: smallJpg,
      mimeType: "image/jpeg",
      ext: "jpg",
      fileName: "logo.jpg",
      folder: "payment-methods",
    });

    expect(result.optimized).toBe(true);
    const meta = await sharp(result.body).metadata();
    expect(meta.width).toBe(500);
    expect(meta.height).toBe(400);
  });

  it("crops share images to exactly 1200x630 for link previews", async () => {
    const portrait = await sharp({
      create: { width: 900, height: 1600, channels: 3, background: { r: 30, g: 160, b: 90 } },
    })
      .webp()
      .toBuffer();

    const result = await optimizeImageBuffer({
      body: portrait,
      mimeType: "image/webp",
      ext: "webp",
      fileName: "tienda.webp",
      folder: "share",
    });

    const meta = await sharp(result.body).metadata();
    expect(result.mimeType).toBe("image/avif");
    expect(meta.width).toBe(1200);
    expect(meta.height).toBe(630);
  });

  it("rejects SVG uploads with InvalidImageError (prevents stored XSS)", async () => {
    const svgBuffer = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await expect(
      optimizeImageBuffer({
        body: svgBuffer,
        mimeType: "image/svg+xml",
        ext: "svg",
        fileName: "icon.svg",
        folder: "payment-methods",
      })
    ).rejects.toThrow(InvalidImageError);
  });

  it("preserves verified GIF images without re-encoding", async () => {
    const gifBuffer = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: { r: 100, g: 150, b: 200 },
      },
    })
      .gif()
      .toBuffer();

    const result = await optimizeImageBuffer({
      body: gifBuffer,
      mimeType: "image/gif",
      ext: "gif",
      fileName: "anim.gif",
      folder: "catalogo",
    });

    expect(result.optimized).toBe(false);
    expect(result.mimeType).toBe("image/gif");
    expect(result.ext).toBe("gif");
  });

  it("fails closed with InvalidImageError when buffer is corrupted or spoofed", async () => {
    const corruptBuffer = Buffer.from("<html><script>alert(1)</script></html>");
    await expect(
      optimizeImageBuffer({
        body: corruptBuffer,
        mimeType: "image/jpeg",
        ext: "jpg",
        fileName: "spoofed.jpg",
        folder: "catalogo",
      })
    ).rejects.toThrow(InvalidImageError);
  });
});
