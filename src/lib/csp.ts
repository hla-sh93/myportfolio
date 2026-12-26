import { BLOB_HOST } from "./blob-host";

/**
 * reCAPTCHA is wired only when its site key is set at build time, and the
 * policy opens for it only then. With the hosts always closed, a configured
 * key loaded a script the CSP blocked, the form fell back to a dummy token,
 * and the route refused every message.
 */
const RECAPTCHA_SCRIPT = "https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/";
const RECAPTCHA_FRAME = "https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/";

/**
 * The one Vercel Blob store admin uploads land in. A wildcard over
 * *.public.blob.vercel-storage.com let anyone route any Blob customer's
 * images through this site. R2 was never used.
 */
const MEDIA_HOSTS = `https://${BLOB_HOST}`;

/**
 * Content-Security-Policy.
 *
 * With a `nonce`, only scripts carrying it run inline: the admin console,
 * where a session is at stake and every page renders per request anyway.
 *
 * Without one, `script-src` carries 'unsafe-inline' deliberately: the App
 * Router streams the RSC payload through inline <script> tags, and a
 * per-request nonce would force every public page to render dynamically and
 * throw away the static generation this whole site depends on. The policy
 * still does the work that matters most there: no third-party origin can
 * execute script, nothing can be framed, forms can't be redirected off-site,
 * and data can only be sent back to this origin.
 *
 * Fonts are self-hosted and there are no embeds, so every remaining
 * directive can be locked to 'self' plus the media hosts.
 */
export function buildCsp({ nonce }: { nonce?: string } = {}): string {
  const isDev = process.env.NODE_ENV === "development";
  const recaptcha = !nonce && Boolean(process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY);

  return [
    "default-src 'self'",
    `script-src 'self' ${nonce ? `'nonce-${nonce}'` : "'unsafe-inline'"}${isDev ? " 'unsafe-eval'" : ""}${recaptcha ? ` ${RECAPTCHA_SCRIPT}` : ""}`,
    // Tailwind/next inject <style> tags, and framer-motion writes inline styles.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${MEDIA_HOSTS}`,
    `media-src 'self' blob: ${MEDIA_HOSTS}`,
    "font-src 'self' data:",
    // ws: is the dev-server hot-reload socket.
    `connect-src 'self'${isDev ? " ws: wss:" : ""} ${MEDIA_HOSTS}${recaptcha ? " https://www.google.com/recaptcha/" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    `frame-src ${recaptcha ? RECAPTCHA_FRAME : "'none'"}`,
    "manifest-src 'self'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}
