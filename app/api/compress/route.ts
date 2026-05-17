import { NextResponse } from "next/server";
import { del, put } from "@vercel/blob";
import sharp from "sharp";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_FILE_SIZE = 80 * 1024 * 1024;

type CompressRequest = {
  sourceUrl?: string;
  fileName?: string;
  originalSize?: number;
  quality?: number;
  effort?: number;
  resizePercent?: number;
  lossless?: boolean;
  smartSubsample?: boolean;
  stripMetadata?: boolean;
};

function asNumber(value: unknown, fallback: number) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function cleanName(name: string) {
  const withoutExtension = name.replace(/\.[^/.]+$/, "");
  return `${withoutExtension || "compressed"}-compressed.webp`;
}

function isAllowedBlobUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  let uploadedSourceUrl = "";

  try {
    const body = (await request.json()) as CompressRequest;
    const sourceUrl = body.sourceUrl ?? "";
    const fileName = body.fileName ?? "upload.webp";
    const originalSize = body.originalSize ?? 0;

    if (!sourceUrl || !isAllowedBlobUrl(sourceUrl)) {
      return NextResponse.json({ error: "Vercel Blob에 업로드된 WebP URL만 처리할 수 있습니다." }, { status: 400 });
    }

    if (!fileName.toLowerCase().endsWith(".webp")) {
      return NextResponse.json({ error: "animated WebP 또는 WebP 파일만 처리할 수 있습니다." }, { status: 400 });
    }

    uploadedSourceUrl = sourceUrl;

    if (originalSize > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "80MB 이하의 파일만 업로드할 수 있습니다." }, { status: 413 });
    }

    const quality = clamp(Math.round(asNumber(body.quality ?? null, 70)), 1, 100);
    const effort = clamp(Math.round(asNumber(body.effort ?? null, 4)), 0, 6);
    const resizePercent = clamp(Math.round(asNumber(body.resizePercent ?? null, 100)), 10, 100);
    const lossless = body.lossless === true;
    const smartSubsample = body.smartSubsample === true;
    const stripMetadata = body.stripMetadata !== false;

    const sourceResponse = await fetch(sourceUrl);

    if (!sourceResponse.ok) {
      return NextResponse.json({ error: "업로드된 WebP 파일을 불러올 수 없습니다." }, { status: 400 });
    }

    const input = Buffer.from(await sourceResponse.arrayBuffer());
    const image = sharp(input, {
      animated: true,
      limitInputPixels: false
    });

    const metadata = await image.metadata();
    const width = metadata.width ?? null;
    const targetWidth = width && resizePercent < 100 ? Math.max(1, Math.round(width * (resizePercent / 100))) : null;

    let pipeline = image;

    if (targetWidth) {
      pipeline = pipeline.resize({ width: targetWidth });
    }

    if (stripMetadata) {
      pipeline = pipeline.rotate();
    } else {
      pipeline = pipeline.keepMetadata();
    }

    const output = await pipeline
      .webp({
        quality,
        effort,
        lossless,
        smartSubsample,
        loop: metadata.loop,
        delay: metadata.delay
      })
      .toBuffer();

    const name = cleanName(fileName);
    const blob = await put(`compressed/${name}`, output, {
      access: "public",
      addRandomSuffix: true,
      contentType: "image/webp",
      multipart: output.byteLength > 4 * 1024 * 1024
    });

    return NextResponse.json({
      url: blob.downloadUrl ?? blob.url,
      name,
      size: output.byteLength,
      frames: String(metadata.pages ?? 1),
      width: String(metadata.width ?? ""),
      height: String(metadata.pageHeight ?? metadata.height ?? "")
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "압축 중 문제가 발생했습니다.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (uploadedSourceUrl) {
      await del(uploadedSourceUrl).catch(() => undefined);
    }
  }
}
