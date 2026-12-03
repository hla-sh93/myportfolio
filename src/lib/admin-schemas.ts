/**
 * What the admin server actions accept, checked on the server.
 *
 * A server action is a public POST endpoint: the panel's form validation
 * only helps the honest client. These schemas mirror what the panel sends
 * (strings from text fields, comma lists, one URL per line), so a request
 * built by hand gets the same limits as the form, and a bad value comes
 * back as a sentence instead of a database error.
 */
import { z } from "zod";
import { BLOB_HOST } from "@/lib/blob-host";
import { LINK_TYPES } from "@/lib/link-types";

const slug = z
  .string()
  .trim()
  .min(1, "Slug is required")
  .max(120, "Slug must be at most 120 characters")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug: lowercase letters, numbers and single hyphens only");

const text = (label: string, max: number) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} must be at most ${max} characters`);
const optionalText = (label: string, max: number) =>
  z.string().trim().max(max, `${label} must be at most ${max} characters`);

/**
 * A picture the site can actually show: a file under public/ ("/images/…")
 * or one in this project's Blob store. Anything else would be refused by the
 * image optimizer and the CSP and render as a broken image.
 */
export function isDisplayableImage(url: string): boolean {
  if (/^\/(?!\/)/.test(url)) return !url.includes("..");
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === BLOB_HOST;
  } catch {
    return false;
  }
}

const imageUrl = (label: string) =>
  z
    .string()
    .trim()
    .max(2048, `${label} URL is too long`)
    .refine((v) => v === "" || isDisplayableImage(v), {
      message: `${label} must be a /images/… path or an upload to this site's Blob store`,
    });

/** Comma-separated list, as typed in the panel. */
const commaList = (label: string, maxItems: number) =>
  z
    .string()
    .max(2000, `${label} is too long`)
    .refine((v) => v.split(",").filter((x) => x.trim()).length <= maxItems, {
      message: `At most ${maxItems} ${label.toLowerCase()}`,
    })
    .refine((v) => v.split(",").every((x) => x.trim().length <= 50), {
      message: `Each of the ${label.toLowerCase()} must be at most 50 characters`,
    });

const id = z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/, "Invalid id");
export const idSchema = id;

const thisYear = new Date().getFullYear();

/** "type|https://…" per line. Only http(s): the URL becomes a link on the public page. */
const linkLines = z
  .string()
  .max(5000, "Too many links")
  .refine(
    (v) =>
      v
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .every((line) => {
          const at = line.indexOf("|");
          const type = at === -1 ? "site" : line.slice(0, at).trim();
          const url = at === -1 ? line : line.slice(at + 1).trim();
          if (!(LINK_TYPES as readonly string[]).includes(type)) return false;
          try {
            return ["http:", "https:"].includes(new URL(url).protocol);
          } catch {
            return false;
          }
        }),
    { message: `Each link must be "type|https://…", with a type of ${LINK_TYPES.join(", ")}` }
  );

const mediaLines = z
  .string()
  .max(50000, "Too many gallery items")
  .refine((v) => v.split("\n").filter((l) => l.trim()).length <= 60, {
    message: "At most 60 gallery items",
  })
  .refine(
    (v) =>
      v
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .every(isDisplayableImage),
    { message: "Every gallery item must be a /images/… path or an upload to this site's Blob store" }
  );

const blurDataUrl = z
  .string()
  .max(10000)
  .regex(/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/, "Invalid placeholder");

export const projectInputSchema = z.object({
  id: id.optional(),
  slug,
  titleEn: text("English title", 200),
  titleAr: text("Arabic title", 200),
  descEn: text("English description", 2000),
  descAr: text("Arabic description", 2000),
  bodyEn: optionalText("English case study", 100000).optional(),
  bodyAr: optionalText("Arabic case study", 100000).optional(),
  category: z.enum(["UIUX", "WEBSITES", "GRAPHIC_DESIGN", "VIDEOS"], { error: "Choose a category" }),
  tags: commaList("Tags", 20),
  coverImage: imageUrl("Cover image"),
  client: optionalText("Client", 200),
  role: optionalText("Role", 200),
  tools: commaList("Tools", 30),
  year: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{4}$/.test(v) && +v >= 2000 && +v <= thisYear + 1), {
      message: `Year must be between 2000 and ${thisYear + 1}`,
    }),
  links: linkLines.optional(),
  featured: z.boolean(),
  published: z.boolean(),
  mediaUrls: mediaLines,
  mediaMeta: z
    .record(
      z.string().max(2048),
      z.object({
        width: z.number().int().positive().max(20000),
        height: z.number().int().positive().max(20000),
        blurDataUrl: blurDataUrl.optional(),
      })
    )
    .optional(),
  coverBlurDataUrl: blurDataUrl.optional(),
});

export const articleInputSchema = z.object({
  id: id.optional(),
  slug,
  titleEn: text("English title", 200),
  titleAr: text("Arabic title", 200),
  excerptEn: text("English excerpt", 500),
  excerptAr: text("Arabic excerpt", 500),
  bodyEn: text("English body", 200000),
  bodyAr: text("Arabic body", 200000),
  coverImage: imageUrl("Cover image"),
  tags: commaList("Tags", 20),
  published: z.boolean(),
});

export const experienceSchema = z.object({
  id: z.union([id, z.literal("")]),
  roleEn: text("English role", 200),
  roleAr: text("Arabic role", 200),
  companyEn: text("English company", 200),
  companyAr: text("Arabic company", 200),
  periodEn: text("English period", 100),
  periodAr: text("Arabic period", 100),
  descEn: optionalText("English description", 5000),
  descAr: optionalText("Arabic description", 5000),
  order: z.coerce.number({ error: "Order must be a number" }).int("Order must be a whole number").min(-1000).max(1000),
});

export const statsSchema = z
  .array(
    z.object({
      id: z.union([id, z.literal("")]),
      value: z.coerce
        .number({ error: "Each highlight needs a number" })
        .min(0, "Highlight numbers cannot be negative")
        .max(1e9, "That highlight number is too large"),
      suffix: optionalText("Suffix", 10),
      labelEn: text("English label", 100),
      labelAr: text("Arabic label", 100),
      source: z.enum(["years", "projects", "clients", "certificates"]).optional(),
    })
  )
  .max(12, "At most 12 highlights");

export const certificateInputSchema = z.object({
  id: id.optional(),
  title: text("Title", 200),
  issuer: optionalText("Issuer", 200),
  date: optionalText("Date", 40),
  category: z.enum(["uiux", "frontend", "marketing", "growth"], { error: "Choose a category" }),
  url: imageUrl("Certificate image").refine((v) => v !== "", { message: "Certificate image is required" }),
  order: z.string().trim().regex(/^-?\d{0,4}$/, "Order must be a whole number"),
});

/** The first problem, as one sentence for the panel. */
export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue?.message ?? "Some fields are not valid.";
}
