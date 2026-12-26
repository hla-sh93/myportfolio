export type UploadResult = {
  url: string;
  bytes: number;
  optimized: boolean;
  width?: number;
  height?: number;
  blurDataUrl?: string | null;
  note?: string;
};

/**
 * Sends one file to /api/upload. The host answers an oversized request
 * itself, with a plain-text page, and reading that as JSON showed the editor
 * "Unexpected token R" where the reason should be.
 */
export async function uploadFile(file: File): Promise<UploadResult> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch("/api/upload", { method: "POST", body });
  const json = (await res.json().catch(() => null)) as (UploadResult & { error?: string }) | null;
  if (res.ok && json) return json;
  throw new Error(
    json?.error ??
      (res.status === 413
        ? "This file is over the server's upload limit (about 4.5 MB). Compress it and try again."
        : "Upload failed. Try again.")
  );
}
