import "server-only";
import { parseContactDetail } from "@/lib/contact-detail";
import { subjectLabel } from "@/lib/format";

/**
 * Tells the site owner a contact message arrived. Messages used to land in
 * the panel's inbox and nowhere else, so one could wait unseen for days.
 *
 * Sends through Resend's HTTP API (no SDK) when RESEND_API_KEY and
 * CONTACT_NOTIFY_EMAIL are set; otherwise does nothing. Never throws: the
 * message is already saved, and a failed email must not turn the visitor's
 * "sent" into an error. Called from after(), so the visitor does not wait.
 *
 * Without a verified sending domain, Resend only delivers from
 * onboarding@resend.dev to the account's own address, which is exactly this
 * case; set CONTACT_NOTIFY_FROM once a domain is verified.
 */
type Message = { name: string; email: string; subject: string; message: string };

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function notifyNewMessage(m: Message): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim();
  const to = process.env.CONTACT_NOTIFY_EMAIL?.trim();
  if (!key || !to) return;

  const from = process.env.CONTACT_NOTIFY_FROM?.trim() || "Portfolio <onboarding@resend.dev>";
  // A phone number can be left instead of an address.
  const byEmail = parseContactDetail(m.email)?.kind === "email";
  const replyHint = "Reply to this email to answer them directly.";
  // Header-safe: a newline in a subject is how header injection starts.
  const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").slice(0, 120);

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [to],
        ...(byEmail ? { reply_to: m.email } : {}),
        subject: `New message: ${oneLine(subjectLabel(m.subject))} (${oneLine(m.name)})`,
        text: `${m.name} <${m.email}>\nSubject: ${subjectLabel(m.subject)}\n\n${m.message}${byEmail ? `\n\n${replyHint}` : ""}`,
        html: `<p><strong>${escapeHtml(m.name)}</strong> &lt;${escapeHtml(m.email)}&gt;<br>Subject: ${escapeHtml(subjectLabel(m.subject))}</p><p style="white-space:pre-wrap">${escapeHtml(m.message)}</p>${byEmail ? `<p style="color:#666">${replyHint}</p>` : ""}`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("[notify] Resend answered", res.status, await res.text().catch(() => ""));
  } catch (error) {
    console.error("[notify] sending failed", error);
  }
}
