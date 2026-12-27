"use client";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { recaptchaConfigured, useRecaptcha } from "@/components/features/useRecaptcha";
import { Link } from "@/i18n/navigation";
import { parseContactDetail } from "@/lib/contact-detail";
import { SKIPPED, stepsFor, withAnswer, type Answers, type Step } from "@/lib/request-flow";
import { ContactSubject } from "@/lib/validations";
import { cn } from "@/lib/utils";
import { whatsappUrl } from "@/lib/whatsapp";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";

type Channel = "whatsapp" | "site";
type Delivery = { channel: Channel; state: "saving" | "saved" | "failed" };

const pill = cn(
  "inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2 text-sm font-semibold",
  "outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
);
const quietPill = cn(pill, "border border-border-strong text-text-primary hover:border-accent hover:text-accent-text");
const textButton =
  "min-h-11 shrink-0 px-2 text-sm font-semibold text-accent-text underline-offset-4 hover:underline";
const bubble = "w-fit max-w-[85%] whitespace-pre-wrap rounded-[20px] px-4 py-2.5 leading-relaxed [overflow-wrap:anywhere]";

/**
 * The contact page's guided conversation: one question at a time, then a
 * summary that goes to WhatsApp, or to the panel's inbox for someone without
 * it. The WhatsApp press also saves the request, so one that is never sent
 * from there is not lost.
 */
export function ProjectRequest() {
  const t = useTranslations("contact.request");
  const [answers, setAnswers] = useState<Answers>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const touched = useRef(false);

  const steps = stepsFor(answers);
  const answered = steps.filter((s) => s.id in answers);
  const step = steps.find((s) => s.id === editing) ?? steps.find((s) => !(s.id in answers));
  const takeToken = useRecaptcha(!step && delivery?.state !== "saved");
  const stageKey = delivery ? "delivery" : (step?.id ?? "review");

  // After each answer: newest question in view, keyboard and reader on it.
  // Never on the first render, which would pull the page down to the card.
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
    if (!touched.current) return;
    const target =
      stage.current?.querySelector<HTMLElement>("[data-autofocus]") ?? stage.current;
    target?.focus({ preventScroll: true });
    // A question sits at the foot of the conversation; the summary and the
    // confirmation are read from their heading, clear of the navbar.
    const readFromTop = stageKey === "review" || stageKey === "delivery";
    (readFromTop ? card.current : target)?.scrollIntoView({ block: readFromTop ? "start" : "nearest" });
  }, [stageKey]);

  const label = (id: string) => t(`steps.${id}.label`);
  const answerText = (s: Step) => {
    const value = answers[s.id];
    if (value === SKIPPED) return t(`skipped.${(s.type !== "choice" && s.skip) || "none"}`);
    return s.type === "choice" ? t(`steps.${s.id}.options.${value}`) : value;
  };

  const answer = (id: string, value: string) => {
    touched.current = true;
    setAnswers((current) => withAnswer(current, id, value));
    setEditing(null);
    setDelivery(null);
  };
  const edit = (id: string) => {
    touched.current = true;
    setEditing(id);
    setDelivery(null);
  };
  const restart = () => {
    touched.current = true;
    setAnswers({});
    setEditing(null);
    setDelivery(null);
  };

  const isQuestion = answers.service === "question";
  const summary = steps
    .filter((s) => answers[s.id] !== undefined)
    // The mark keeps a phone number's "+" in front of it in an Arabic line.
    .map((s) => `${label(s.id)}: ${s.id === "contact" ? "\u200E" : ""}${answerText(s)}`)
    .join("\n");
  const whatsappHref = whatsappUrl(`${t(isQuestion ? "messageTitle.question" : "messageTitle.project")}\n\n${summary}`);

  const send = async (channel: Channel) => {
    touched.current = true;
    // Pressed again after a save that worked: only WhatsApp opens again.
    if (delivery?.state === "saved" || delivery?.state === "saving") return;
    setDelivery({ channel, state: "saving" });

    const post = (recaptchaToken?: string) =>
      fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true, // finishes even when the phone switches to WhatsApp
        body: JSON.stringify({
          name: answers.name,
          contact: answers.contact,
          subject: isQuestion ? ContactSubject.GENERAL : ContactSubject.PROJECT_INQUIRY,
          message: summary,
          website: honeypot.current?.value ?? "",
          recaptchaToken,
        }),
      });

    try {
      const token = takeToken();
      const res = await (token instanceof Promise ? token.then(post) : post(token));
      setDelivery({ channel, state: res.ok ? "saved" : "failed" });
    } catch {
      setDelivery({ channel, state: "failed" });
    }
  };

  const whatsappButton = (text: string) => (
    <a
      href={whatsappHref}
      target="_blank"
      rel="noreferrer"
      onClick={() => send("whatsapp")}
      className={cn(pill, "min-h-12 bg-accent px-7 text-white hover:bg-accent-hover")}
    >
      {text}
    </a>
  );

  const position = step ? steps.indexOf(step) + 1 : steps.length;

  return (
    <div ref={card} className="scroll-mt-36">
      <div className="mb-6 flex items-center gap-4">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${(answered.length / steps.length) * 100}%` }}
          />
        </div>
        {/* The total depends on the service, so it waits for the first answer. */}
        {step && answers.service && (
          <p className="text-sm tabular-nums text-text-tertiary">
            {t("progress", { current: position, total: steps.length })}
          </p>
        )}
      </div>

      {/* Hidden from people; a bot that fills it is answered and dropped. */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="website">Website URL (leave empty)</label>
        <input ref={honeypot} id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {step && (
        <div
          ref={log}
          role="group"
          aria-label={t("logLabel")}
          tabIndex={0}
          className="max-h-[22rem] space-y-3 overflow-y-auto overscroll-contain rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <p className={cn(bubble, "bg-accent-light text-text-primary")}>{t("greeting")}</p>
          {answered
            .filter((s) => s.id !== step.id)
            .map((s) => (
              <div key={s.id} className="space-y-3">
                <p className={cn(bubble, "bg-accent-light text-text-primary")}>{t(`steps.${s.id}.question`)}</p>
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => edit(s.id)}
                    aria-label={t("editLabel", { field: label(s.id) })}
                    className={textButton}
                  >
                    {t("edit")}
                  </button>
                  <p dir="auto" className={cn(bubble, "bg-accent text-white")}>
                    {answerText(s)}
                  </p>
                </div>
              </div>
            ))}
        </div>
      )}

      <div ref={stage} tabIndex={-1} className={cn("scroll-mb-6 outline-none", step && "mt-6")} role="group" aria-labelledby="request-stage">
        {step ? (
          <StepAnswer
            key={step.id}
            step={step}
            initial={answers[step.id]}
            onAnswer={(value) => answer(step.id, value)}
          />
        ) : delivery ? (
          <div className="space-y-6">
            <div role="status">
              <h3 id="request-stage" className="font-display text-xl font-bold text-text-primary">
                {t(`delivery.${delivery.channel}.${delivery.state}.title`)}
              </h3>
              <p className="mt-2 leading-relaxed text-text-secondary">
                {t(`delivery.${delivery.channel}.${delivery.state}.body`)}
              </p>
            </div>
            {delivery.state !== "saving" && (
              <div className="flex flex-wrap items-center gap-3">
                {(delivery.channel === "whatsapp" || delivery.state === "failed") &&
                  whatsappButton(t(delivery.channel === "whatsapp" ? "openAgain" : "sendWhatsapp"))}
                {delivery.state === "failed" && delivery.channel === "site" && (
                  <button type="button" className={quietPill} onClick={() => send("site")}>
                    {t("retry")}
                  </button>
                )}
                <button type="button" className={quietPill} onClick={restart}>
                  {t("restart")}
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <h3 id="request-stage" className="font-display text-xl font-bold text-text-primary">
              {t("reviewTitle")}
            </h3>
            <dl className="mt-5 border-t border-border">
              {steps.map((s) => (
                <div
                  key={s.id}
                  className="grid grid-cols-[1fr_auto] items-center gap-x-3 border-b border-border py-2 sm:grid-cols-[9rem_1fr_auto]"
                >
                  <dt className="text-sm text-text-tertiary max-sm:col-start-1">{label(s.id)}</dt>
                  <dd className="min-w-0 whitespace-pre-wrap font-semibold text-text-primary [overflow-wrap:anywhere]">
                    <bdi>{answerText(s)}</bdi>
                  </dd>
                  <dd className="max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1">
                    <button
                      type="button"
                      onClick={() => edit(s.id)}
                      aria-label={t("editLabel", { field: label(s.id) })}
                      className={textButton}
                    >
                      {t("edit")}
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {whatsappButton(t("sendWhatsapp"))}
              <button type="button" className={cn(quietPill, "min-h-12")} onClick={() => send("site")}>
                {t("sendSite")}
              </button>
            </div>
            <p className="mt-6 text-sm leading-relaxed text-text-tertiary">
              {t.rich("privacyNote", {
                link: (chunks) => (
                  <Link href="/privacy" className="font-semibold underline underline-offset-4 hover:text-text-primary">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
            {/* Google's required notice, and only when it is true. */}
            {recaptchaConfigured && (
              <p className="mt-2 text-xs text-text-tertiary">
                {t.rich("recaptchaNotice", {
                  privacy: (chunks) => <GoogleLink path="privacy">{chunks}</GoogleLink>,
                  terms: (chunks) => <GoogleLink path="terms">{chunks}</GoogleLink>,
                })}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function GoogleLink({ path, children }: { path: string; children: React.ReactNode }) {
  return (
    <a
      href={`https://policies.google.com/${path}`}
      className="underline hover:text-text-secondary"
      target="_blank"
      rel="noreferrer"
    >
      {children}
    </a>
  );
}

/** The current question with whatever answers it: option pills or a field. */
function StepAnswer({
  step,
  initial,
  onAnswer,
}: {
  step: Step;
  initial?: string;
  onAnswer: (value: string) => void;
}) {
  const t = useTranslations("contact.request");
  const [value, setValue] = useState(initial === SKIPPED ? "" : (initial ?? ""));
  const [error, setError] = useState<string | null>(null);

  const question = (
    <h3 id="request-stage" className="font-display text-xl font-bold leading-snug text-text-primary">
      {t(`steps.${step.id}.question`)}
    </h3>
  );

  if (step.type === "choice") {
    return (
      <>
        {question}
        <div className="mt-5 flex flex-wrap gap-3">
          {step.options.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={initial === undefined ? undefined : initial === option}
              onClick={() => onAnswer(option)}
              className={cn(quietPill, initial === option && "border-accent text-accent-text")}
            >
              {t(`steps.${step.id}.options.${option}`)}
            </button>
          ))}
        </div>
      </>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = value.trim();
    if (step.id === "contact") {
      const detail = parseContactDetail(text);
      return detail ? onAnswer(detail.value) : setError(t("errors.contact"));
    }
    if (step.id === "name" && text.length < 2) return setError(t("errors.name"));
    if (!text) return step.skip ? onAnswer(SKIPPED) : setError(t("errors.required"));
    onAnswer(text);
  };

  const field = {
    name: step.id,
    "aria-labelledby": "request-stage",
    "data-autofocus": true,
    placeholder: t(`steps.${step.id}.placeholder`),
    // What is typed picks its own direction (a phone number, an address), but
    // the text, like the empty field's hint, stays on the page's own side.
    dir: value ? (step.id === "contact" ? "ltr" : "auto") : undefined,
    className: "rtl:text-right",
    maxLength: step.maxLength,
    value,
    error: error ?? undefined,
    onChange: (event: { target: { value: string } }) => {
      setValue(event.target.value);
      setError(null);
    },
  };

  return (
    <form onSubmit={submit} noValidate>
      {question}
      <div className="mt-5">
        {step.type === "long" ? (
          <Textarea variant="line" rows={3} {...field} />
        ) : (
          <Input
            variant="line"
            autoComplete={step.id === "name" ? "name" : "off"}
            {...field}
          />
        )}
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button type="submit" className="min-h-11 !rounded-full px-7 font-semibold !shadow-none">
          {t("next")}
        </Button>
        {step.skip && (
          <button type="button" className={quietPill} onClick={() => onAnswer(SKIPPED)}>
            {t(`skipped.${step.skip}`)}
          </button>
        )}
      </div>
    </form>
  );
}
