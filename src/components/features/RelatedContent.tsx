import { Link } from "@/i18n/navigation";
import Image from "next/image";

export type RelatedCard = {
  slug: string;
  href: string;
  title: string;
  label: string;
  coverImage: string;
  blurDataUrl?: string | null;
};

/**
 * "Keep reading" / "More work like this" under a case study or article.
 * Server-rendered plain links: the point is that every page links on to
 * related ones, for readers and for crawlers, so nothing here waits for
 * JavaScript (the animated cards render invisible until hydration).
 */
export function RelatedContent({ heading, items }: { heading: string; items: RelatedCard[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="related-heading" className="container mx-auto max-w-6xl px-6 pb-16 md:pb-24">
      <h2 id="related-heading" className="mb-8 font-display text-2xl font-bold md:text-3xl">
        {heading}
      </h2>
      <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li key={item.slug}>
            <Link
              href={item.href}
              className="group block h-full rounded-[30px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <article className="card-line flex h-full flex-col p-3">
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[22px] border border-border bg-surface">
                  <Image
                    src={item.coverImage || "/images/placeholder.jpg"}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    placeholder={item.blurDataUrl ? "blur" : "empty"}
                    blurDataURL={item.blurDataUrl ?? undefined}
                    className="object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                  />
                </div>
                <div className="px-3 pb-2 pt-4">
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-text-tertiary">
                    {item.label}
                  </span>
                  <h3 className="mt-2 text-lg font-semibold leading-snug text-text-primary transition-colors group-hover:text-accent">
                    {item.title}
                  </h3>
                </div>
              </article>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
