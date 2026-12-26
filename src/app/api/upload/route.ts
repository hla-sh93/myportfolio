import { auth } from "@/auth";
import { isAdmin } from "@/lib/admin-guard";
import { blurPlaceholder } from "@/lib/blur";
import { safeName, saveMedia } from "@/lib/media-store";
import { buildRateLimitResponse, uploadRateLimit } from "@/lib/ratelimit";
import { NextResponse } from "next/server";
import sharp from "sharp";

/**
 * Admin media upload.
 *
 * Images are re-encoded to WebP here regardless of what arrived — the client
 * already shrinks big files before sending (Vercel caps a request body at
 * 4.5 MB), and this pass guarantees the result no matter which client did the
 * upload. Video is stored as-is: transcoding needs ffmpeg, which does not fit
 * in a serverless function's size or time budget.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

// Long edge cap — beyond this is wasted bytes for a portfolio.
const MAX_EDGE = 2400;
const WEBP_QUALITY = 82;

const MAX_IMAGE_BYTES = 12 * 1024 * 1024; // post-compression safety net
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

const IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/tiff",
];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

/**
 * The declared type comes from the browser; the first bytes come from the
 * file. Images are re-encoded, which proves them; video is stored as it is,
 * so it is checked here.
 */
function isVideoFile(input: Buffer, type: string): boolean {
  return type === "video/webm"
    ? input.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
    : input.subarray(4, 8).toString("latin1") === "ftyp";
}

export async function POST(req: Request) {
  const session = await auth();
  if (!isAdmin(session)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = buildRateLimitResponse(
    await uploadRateLimit.limit(`upload:${session?.user?.email ?? "admin"}`),
    "upload"
  );
  if (limited) return limited;

  // Refused before the body is read into memory.
  if (Number(req.headers.get("content-length")) > MAX_VIDEO_BYTES + 1024 * 1024) {
    return NextResponse.json(
      { error: "Upload too large for the server. Try a smaller file." },
      { status: 413 }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Upload too large for the server. Try a smaller file." },
      { status: 413 }
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file received" }, { status: 400 });
  }

  const type = file.type || "";
  const isImage = IMAGE_TYPES.includes(type);
  const isVideo = VIDEO_TYPES.includes(type);

  if (!isImage && !isVideo) {
    return NextResponse.json(
      { error: `Unsupported file type: ${type || "unknown"}` },
      { status: 415 }
    );
  }

  const input = Buffer.from(await file.arrayBuffer());
  const originalBytes = input.byteLength;

  try {
    if (isVideo) {
      if (originalBytes > MAX_VIDEO_BYTES) {
        return NextResponse.json(
          {
            error: `Video is ${(originalBytes / 1048576).toFixed(1)} MB — the limit is ${
              MAX_VIDEO_BYTES / 1048576
            } MB. Compress it before uploading.`,
          },
          { status: 413 }
        );
      }
      if (!isVideoFile(input, type)) {
        return NextResponse.json({ error: "This file is not a video." }, { status: 415 });
      }
      const ext = type === "video/webm" ? "webm" : "mp4";
      const saved = await saveMedia(input, safeName(file.name, ext), type);
      return NextResponse.json({
        ...saved,
        originalBytes,
        optimized: false,
        note: "Video stored as uploaded — server-side transcoding is not available.",
      });
    }

    if (originalBytes > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Image is too large even after compression." },
        { status: 413 }
      );
    }

    const image = sharp(input, { animated: type === "image/gif" });

    // Only ever scale down; `withoutEnlargement` keeps small sources sharp.
    const { data: output, info } = await image
      .rotate() // honour EXIF orientation before stripping it
      .resize({
        width: MAX_EDGE,
        height: MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: WEBP_QUALITY, effort: 5 })
      .toBuffer({ resolveWithObject: true });

    const saved = await saveMedia(
      output,
      safeName(file.name, "webp"),
      "image/webp"
    );

    return NextResponse.json({
      ...saved,
      originalBytes,
      optimized: true,
      // The dimensions of what was *stored*, not of the source — the gallery
      // reserves space from these, so a stale source size would shift layout.
      width: info.width,
      height: info.height,
      blurDataUrl: await blurPlaceholder(output),
      saved: originalBytes > 0
        ? Math.round((1 - output.byteLength / originalBytes) * 100)
        : 0,
    });
  } catch (error) {
    if (error instanceof Error && /pixel limit/i.test(error.message)) {
      return NextResponse.json(
        { error: "The picture has too many pixels. Resize it and try again." },
        { status: 413 }
      );
    }
    if (error instanceof Error && /unsupported image format/i.test(error.message)) {
      return NextResponse.json({ error: "This file is not a picture." }, { status: 415 });
    }
    console.error("[upload] failed", error);
    return NextResponse.json(
      { error: "Could not process this file." },
      { status: 500 }
    );
  }
}
