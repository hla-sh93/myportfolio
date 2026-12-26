"use client";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { buildContactSchema, ContactSubject, type ContactFormData } from "@/lib/validations";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "@/i18n/navigation";
import { PROJECT_SUBJECT, SUBJECT_PARAM } from "@/lib/start-project";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";

// The reCAPTCHA token is produced during submit, so the client-side resolver
// must not require it — otherwise validation fails on an invisible field and
// the form silently does nothing. The server still validates the full schema.
type ContactFormValues = Omit<ContactFormData, "recaptchaToken">;

interface Grecaptcha {
  ready(callback: () => void): void;
  execute(siteKey: string, options: { action: string }): Promise<string>;
}

declare global {
  interface Window {
    grecaptcha?: Grecaptcha;
  }
}

/**
 * Runs `onProject` when the address says the visitor came from a "start a
 * project" button. On its own, inside Suspense, because reading the query
 * takes the subtree out of the prerendered page and the form must stay in it.
 */
function SubjectFromUrl({ onProject }: { onProject: () => void }) {
  const fromProject = useSearchParams().get(SUBJECT_PARAM) === PROJECT_SUBJECT;
  useEffect(() => {
    if (fromProject) onProject();
  }, [fromProject, onProject]);
  return null;
}

export function ContactForm() {
  const t = useTranslations("contact.form");
  const tv = useTranslations("contact.form.validation");
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // The rules in the page's language; the server keeps its own wording.
  const contactFormSchema = useMemo(
    () =>
      buildContactSchema({
        nameRequired: tv("nameRequired"),
        nameMin: tv("nameMin"),
        nameMax: tv("nameMax"),
        emailRequired: tv("emailRequired"),
        emailInvalid: tv("emailInvalid"),
        emailMax: tv("emailMax"),
        subjectInvalid: tv("subjectInvalid"),
        messageRequired: tv("messageRequired"),
        messageMin: tv("messageMin"),
        messageMax: tv("messageMax"),
      }).omit({ recaptchaToken: true }),
    [tv]
  );
  // Not rendered, so reading the document on the client's first render
  // cannot cause a hydration mismatch.
  const [recaptchaLoaded, setRecaptchaLoaded] = useState(
    () => typeof document !== "undefined" && !!document.querySelector('script[src*="recaptcha/api.js"]')
  );
  const [recaptchaFailed, setRecaptchaFailed] = useState(false);

  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: {
      name: "",
      email: "",
      subject: ContactSubject.GENERAL,
      message: "",
      website: "", // Honeypot
    },
  });

  const openOnProject = useCallback(() => setValue("subject", ContactSubject.PROJECT_INQUIRY), [setValue]);

  // Load reCAPTCHA script
  useEffect(() => {
    if (!siteKey) return;
    
    // Already on the page (another visit to this form): nothing to load.
    if (document.querySelector('script[src*="recaptcha/api.js"]')) return;

    const script = document.createElement("script");
    script.src = `https://www.google.com/recaptcha/api.js?render=${siteKey}`;
    script.async = true;
    script.defer = true;
    script.onload = () => setRecaptchaLoaded(true);
    script.onerror = () => setRecaptchaFailed(true);
    document.body.appendChild(script);

    return () => {
      // Cleanup is tricky with reCAPTCHA, usually we just leave it in the document
    };
  }, [siteKey]);

  /**
   * null: reCAPTCHA is not configured, nothing to send. "": configured but
   * unavailable (blocked, offline, not loaded yet) — the submit stops with a
   * message rather than sending a token the route is bound to refuse.
   */
  const executeRecaptcha = async (): Promise<string | null> => {
    if (!siteKey) return null;
    const api = window.grecaptcha;
    if (recaptchaFailed || !recaptchaLoaded || !api) return "";

    return new Promise((resolve) => {
      api.ready(async () => {
        try {
          const token = await api.execute(siteKey, { action: "submit" });
          resolve(token);
        } catch (error) {
          console.error("reCAPTCHA execution error:", error);
          resolve(""); // Empty token will fail validation on server
        }
      });
    });
  };

  const onSubmit = async (data: ContactFormValues) => {
    setIsSubmitting(true);
    setFailure(null);
    try {
      // 1. Get fresh token (added here because it's not a form field)
      const token = await executeRecaptcha();
      if (token === "") throw new Error(t("verificationUnavailable"));

      // 2. Submit to API
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, ...(token ? { recaptchaToken: token } : {}) }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || t("errorDescription"));
      }

      toast({
        title: t("successTitle"),
        description: t("successDescription"),
        variant: "success",
      });
      // The toast leaves after four seconds; the confirmation stays until
      // the next message is started.
      setSent(true);
      reset();
    } catch (error) {
      // Stays on the form until the next edit, like the confirmation: a
      // four-second toast was the only sign the message had not gone.
      setFailure((error instanceof Error && error.message) || t("errorDescription"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      onChange={() => {
        if (sent) setSent(false);
        if (failure) setFailure(null);
      }}
      // The styled, translated errors do the job; the browser's own bubbles
      // would pre-empt them in whatever language the browser speaks.
      noValidate
      className="space-y-6"
    >
      <Suspense fallback={null}>
        <SubjectFromUrl onProject={openOnProject} />
      </Suspense>

      {sent && (
        <div
          role="status"
          className="rounded-2xl border border-accent/30 bg-accent-light px-5 py-4"
        >
          <p className="font-semibold text-text-primary">{t("successTitle")}</p>
          <p className="mt-1 text-sm text-text-secondary">{t("successDescription")}</p>
        </div>
      )}

      {/* Honeypot field (hidden from screen readers and visual layout) */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="website">Website URL (leave empty)</label>
        <input
          id="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...register("website")}
        />
      </div>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <Input
          variant="line"
          label={t("name")}
          placeholder={t("namePlaceholder")}
          autoComplete="name"
          aria-required="true"
          error={errors.name?.message}
          {...register("name")}
          disabled={isSubmitting}
        />
        <Input
          variant="line"
          label={t("email")}
          type="email"
          placeholder={t("emailPlaceholder")}
          autoComplete="email"
          inputMode="email"
          aria-required="true"
          error={errors.email?.message}
          {...register("email")}
          disabled={isSubmitting}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="subject"
          className="text-xs font-semibold uppercase tracking-[0.14em] text-text-primary"
        >
          {t("subject")}
        </label>
        <select
          id="subject"
          className="input-line cursor-pointer bg-transparent"
          aria-invalid={Boolean(errors.subject)}
          {...register("subject")}
          disabled={isSubmitting}
        >
          <option value={ContactSubject.PROJECT_INQUIRY}>{t("subjectOptions.projectInquiry")}</option>
          <option value={ContactSubject.COLLABORATION}>{t("subjectOptions.collaboration")}</option>
          <option value={ContactSubject.GENERAL}>{t("subjectOptions.general")}</option>
        </select>
        {errors.subject && (
          <p role="alert" className="text-xs text-danger mt-1">
            {errors.subject.message}
          </p>
        )}
      </div>

      <Textarea
        variant="line"
        label={t("message")}
        placeholder={t("messagePlaceholder")}
        rows={5}
        aria-required="true"
        error={errors.message?.message}
        {...register("message")}
        disabled={isSubmitting}
      />

      {failure && (
        <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-5 py-4">
          <p className="font-semibold text-text-primary">{t("errorTitle")}</p>
          <p className="mt-1 text-sm text-text-secondary">{failure}</p>
        </div>
      )}

      <Button
        type="submit"
        variant="accent"
        size="lg"
        className="w-full !rounded-full !shadow-none px-10 text-sm font-semibold uppercase tracking-[0.12em] sm:w-auto"
        loading={isSubmitting}
      >
        {t("submit")}
      </Button>

      <p className="text-xs leading-relaxed text-text-tertiary">
        {t.rich("privacyNote", {
          link: (chunks) => (
            <Link href="/privacy" className="font-semibold underline underline-offset-4 hover:text-text-primary">
              {chunks}
            </Link>
          ),
        })}
      </p>

      {/* Google's required notice, and only when it is true. */}
      {siteKey && (
      <p className="text-xs text-center sm:text-start text-text-tertiary mt-4">
        {t.rich("recaptchaNotice", {
          privacy: (chunks) => (
            <a href="https://policies.google.com/privacy" className="underline hover:text-text-secondary" target="_blank" rel="noreferrer">
              {chunks}
            </a>
          ),
          terms: (chunks) => (
            <a href="https://policies.google.com/terms" className="underline hover:text-text-secondary" target="_blank" rel="noreferrer">
              {chunks}
            </a>
          ),
        })}
      </p>
      )}
    </form>
  );
}
