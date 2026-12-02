/**
 * The one Vercel Blob store images may come from. next.config.ts uses it for
 * the image optimizer and the CSP; the admin schemas use it to refuse a
 * picture the site could not display anyway. The admin forms run the same
 * schemas in the browser, where BLOB_STORE_HOST is not defined and the
 * default applies; the server check is the one that counts.
 */
export const BLOB_HOST =
  process.env.BLOB_STORE_HOST ?? "bnntde086vfykg7b.public.blob.vercel-storage.com";
