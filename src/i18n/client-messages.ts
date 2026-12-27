import type { AbstractIntlMessages } from "next-intl";

type Tree = Record<string, unknown>;

/**
 * The messages client components read. The whole file used to be serialised
 * into every page, including the About timeline, the page metadata and the
 * project tag names, all of which only server components use.
 */
export function clientMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
  const m = messages as unknown as Record<string, Tree>;
  const pick = (tree: Tree, keys: string[]): Tree =>
    Object.fromEntries(keys.map((key) => [key, tree[key]]));

  return {
    ...pick(m, ["nav", "hero", "home", "blog", "common", "theme", "error", "a11y"]),
    about: pick(m.about, ["skills"]),
    contact: pick(m.contact, ["request"]),
    projects: {
      ...pick(m.projects, ["categories", "filters", "showMore", "empty"]),
      detail: pick(m.projects.detail as Tree, ["roles"]),
    },
  } as AbstractIntlMessages;
}
