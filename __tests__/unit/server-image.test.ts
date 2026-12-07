import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { optimizeImageBuffer } from "@/lib/server-image";

describe("optimizeImageBuffer", () => {
  it("resizes oversized raster images by folder maxWidth and encodes to webp", async () => {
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
    expect(result.mimeType).toBe("image/webp");
    expect(result.ext).toBe("webp");
    expect(result.fileName).toBe("ramo-flores.webp");

    const meta = await sharp(result.body).metadata();
    expect(meta.format).toBe("webp");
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

  it("passes through SVG and GIF without re-encoding", async () => {
    const svgBuffer = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const svgResult = await optimizeImageBuffer({
      body: svgBuffer,
      mimeType: "image/svg+xml",
      ext: "svg",
      fileName: "icon.svg",
      folder: "payment-methods",
    });

    expect(svgResult.optimized).toBe(false);
    expect(svgResult.mimeType).toBe("image/svg+xml");
    expect(svgResult.ext).toBe("svg");
    expect(svgResult.body.equals(svgBuffer)).toBe(true);
  });

  it("falls back to original buffer when input is corrupted", async () => {
    const corruptBuffer = Buffer.from("not-a-valid-image");
    const result = await optimizeImageBuffer({
      body: corruptBuffer,
      mimeType: "image/jpeg",
      ext: "jpg",
      fileName: "broken.jpg",
      folder: "catalogo",
    });

    expect(result.optimized).toBe(false);
    expect(result.body.equals(corruptBuffer)).toBe(true);
    expect(result.mimeType).toBe("image/jpeg");
    expect(result.ext).toBe("jpg");
  });
});
