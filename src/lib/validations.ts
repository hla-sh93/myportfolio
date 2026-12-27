import { z } from "zod";
import { parseContactDetail } from "@/lib/contact-detail";

// The admin's project and article rules live in admin-schemas.ts, next to
// the server actions that enforce them.

// ---------------------------------------------------------------------------
// Contact schema
// ---------------------------------------------------------------------------

export const ContactSubject = {
  PROJECT_INQUIRY: "PROJECT_INQUIRY",
  COLLABORATION: "COLLABORATION",
  GENERAL: "GENERAL",
} as const;

/**
 * Whitespace is trimmed before the lengths are checked: with the order the
 * other way round, a name of three spaces passed as two characters and was
 * stored empty.
 */
export const contactSchema = z.object({
  name: z.string().trim().min(2).max(100),

  /** An email address or a phone number, stored in its normal form. */
  contact: z.string().transform((value, ctx) => {
    const detail = parseContactDetail(value);
    if (detail) return detail.value;
    ctx.addIssue({ code: "custom", message: "Expected an email address or a phone number" });
    return z.NEVER;
  }),

  subject: z.enum([ContactSubject.PROJECT_INQUIRY, ContactSubject.COLLABORATION, ContactSubject.GENERAL]),

  message: z.string().trim().min(10).max(5000),

  // Present only when a site key is configured; the route verifies it only
  // when the secret is.
  recaptchaToken: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Login schema
// ---------------------------------------------------------------------------

export const loginSchema = z.object({
  email: z
    .string({ error: "Email is required" })
    .email("Please enter a valid email address")
    .max(254, "Email is too long")
    .toLowerCase()
    .trim(),

  password: z
    .string({ error: "Password is required" })
    .min(8, "Password must be at least 8 characters"),
});

export type LoginFormData = z.infer<typeof loginSchema>;
