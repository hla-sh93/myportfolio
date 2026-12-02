import "server-only";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeSlug from "rehype-slug";
import rehypeHighlight from "rehype-highlight";
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";

/**
 * Article markdown → HTML (server-side, cached per request by React).
 * GFM tables/task-lists, heading ids for the ToC, syntax highlighting.
 *
 * Content comes from the admin panel, but it is sanitised anyway: the CSP
 * allows inline script, so a `[x](javascript:…)` link in a body would run
 * on click for every visitor. One hijacked session or one pasted snippet is
 * enough. The schema is GitHub's, plus the classes highlight.js adds; ids
 * are set by rehype-slug after sanitising, so no clobber prefix is needed.
 */
const schema: SanitizeSchema = {
  ...defaultSchema,
  clobberPrefix: "",
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), ["className", /^language-/, /^hljs/] as [string, RegExp, RegExp]],
    span: [...(defaultSchema.attributes?.span ?? []), ["className", /^hljs-/] as [string, RegExp]],
  },
};
export async function renderMarkdown(md: string): Promise<string> {
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeSanitize, schema)
    .use(rehypeSlug)
    .use(rehypeHighlight, { detect: false })
    .use(rehypeStringify)
    .process(md);
  return String(file);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };

/** Named, decimal and hex entities; rehype writes "&" as "&#x26;". */
function decodeEntity(e: string): string {
  if (e[0] === "#") {
    const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : `&${e};`;
  }
  return ENTITIES[e] ?? `&${e};`;
}

/**
 * The h2/h3 headings of rendered article HTML, with the ids rehype-slug gave
 * them, for a table of contents built on the server.
 */
export function extractHeadings(html: string): { id: string; text: string; level: number }[] {
  const out: { id: string; text: string; level: number }[] = [];
  const re = /<h([23])\b([^>]*)>([\s\S]*?)<\/h\1>/g;
  for (const match of html.matchAll(re)) {
    const id = /\sid="([^"]+)"/.exec(match[2])?.[1];
    if (!id) continue;
    const text = match[3]
      .replace(/<[^>]+>/g, "")
      .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (_, e: string) => decodeEntity(e))
      .trim();
    out.push({ id, text, level: Number(match[1]) });
  }
  return out;
}
