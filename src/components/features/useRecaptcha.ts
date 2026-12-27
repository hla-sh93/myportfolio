"use client";

import { useCallback, useEffect, useRef } from "react";

interface Grecaptcha {
  ready(callback: () => void): void;
  execute(siteKey: string, options: { action: string }): Promise<string>;
}

declare global {
  interface Window {
    grecaptcha?: Grecaptcha;
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
export const recaptchaConfigured = Boolean(SITE_KEY);

/** Google expires a token after two minutes. */
const REFRESH_MS = 100_000;

function loadScript(siteKey: string): Promise<void> {
  if (window.grecaptcha) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const src = `https://www.google.com/recaptcha/api.js?render=${siteKey}`;
    let script = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = src;
      script.async = true;
      document.body.appendChild(script);
    }
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () => {
      script.remove(); // so that the next try asks again
      reject(new Error("reCAPTCHA did not load"));
    });
  });
}

async function requestToken(): Promise<string | undefined> {
  if (!SITE_KEY) return undefined;
  try {
    await loadScript(SITE_KEY);
    const api = window.grecaptcha!;
    await new Promise<void>((resolve) => api.ready(resolve));
    return await api.execute(SITE_KEY, { action: "submit" });
  } catch (error) {
    console.error("reCAPTCHA:", error);
    return undefined;
  }
}

/**
 * Holds a fresh token while `active`. It has to be there before the send
 * button is pressed: that press opens WhatsApp, and a phone may pause this
 * page at once, before a token asked for then could arrive.
 */
export function useRecaptcha(active: boolean) {
  const token = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!active || !SITE_KEY) return;
    let live = true;
    const refresh = async () => {
      const fresh = await requestToken();
      if (live) token.current = fresh;
    };
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
      token.current = undefined;
    };
  }, [active]);

  /** Each token is good for one request. */
  return useCallback((): string | undefined | Promise<string | undefined> => {
    const ready = token.current;
    token.current = undefined;
    return ready ?? requestToken();
  }, []);
}
