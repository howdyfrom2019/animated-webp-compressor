import { NextResponse } from "next/server";
import sharp from "sharp";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_FILE_SIZE = 80 * 1024 * 1024;

function asNumber(value: FormDataEntryValue | null, fallback: number) {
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

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "WebP 파일을 업로드해주세요." }, { status: 400 });
    }

    if (!file.type.includes("webp") && !file.name.toLowerCase().endsWith(".webp")) {
      return NextResponse.json({ error: "animated WebP 또는 WebP 파일만 처리할 수 있습니다." }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "80MB 이하의 파일만 업로드할 수 있습니다." }, { status: 413 });
    }

    const quality = clamp(Math.round(asNumber(form.get("quality"), 70)), 1, 100);
    const effort = clamp(Math.round(asNumber(form.get("effort"), 4)), 0, 6);
    const resizePercent = clamp(Math.round(asNumber(form.get("resizePercent"), 100)), 10, 100);
    const lossless = form.get("lossless") === "true";
    const smartSubsample = form.get("smartSubsample") === "true";
    const stripMetadata = form.get("stripMetadata") !== "false";

    const input = Buffer.from(await file.arrayBuffer());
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
    const responseBody = new ArrayBuffer(output.byteLength);
    new Uint8Array(responseBody).set(output);

    return new Response(responseBody, {
      headers: {
        "Content-Type": "image/webp",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(cleanName(file.name))}"`,
        "X-Original-Size": String(file.size),
        "X-Compressed-Size": String(output.byteLength),
        "X-Frame-Count": String(metadata.pages ?? 1),
        "X-Image-Width": String(metadata.width ?? ""),
        "X-Image-Height": String(metadata.pageHeight ?? metadata.height ?? "")
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "압축 중 문제가 발생했습니다.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
