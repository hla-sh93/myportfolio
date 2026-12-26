"use client";

import { Counter } from "@/components/ui/Counter";
import { Link } from "@/i18n/navigation";
import { START_PROJECT_HREF } from "@/lib/start-project";
import { ArrowDownRight } from "lucide-react";
import { useTranslations } from "next-intl";

interface HomeIntroProps {
  stats: { value: number; suffix?: string; label: string }[];
}

/* Drake hero: chip → oversized light heading with a gradient line →
   description → CTAs → giant accent facts.

   The entrance is a CSS animation (.rise-in), not framer-motion. The motion
   version server-rendered the heading at opacity:0 and it stayed that way
   until hydration, so the largest text on the page — the LCP element — was
   painted seconds late on a slow phone, and never without JavaScript. */
export function HomeIntro({ stats }: HomeIntroProps) {
  const t = useTranslations();

  return (
    <section className="relative pb-16 pt-4 md:pb-24 md:pt-8">
      <div className="rise-in">
        <span className="chip-label">{t("home.intro.label")}</span>

        <h1 className="title-display mt-9 font-display text-[clamp(2rem,4.4vw,3.8rem)]">
          {t("hero.greeting")} {t("hero.name")} —
          <br />
          {t("hero.titleL1")} <span>{t("hero.titleL2")}</span>
        </h1>

        <p className="mt-7 max-w-lg leading-relaxed text-text-secondary">
          {t("hero.description")}
        </p>

        <div className="mt-9 flex flex-wrap items-center gap-4">
          <Link href="/projects" className="btn-pill">
            {t("hero.cta")}
            <ArrowDownRight size={16} className="rtl:-scale-x-100" aria-hidden />
          </Link>
          <Link href={START_PROJECT_HREF} className="btn-pill btn-pill-ghost">
            {t("common.startProject")}
          </Link>
        </div>
      </div>

      {/* Facts — Drake's giant accent numerals */}
      <div className="brand-room mt-12 grid grid-cols-2 gap-x-8 gap-y-10 rounded-[30px] px-7 py-9 md:mt-14 md:px-10 md:py-11 xl:grid-cols-4 dark:px-0 dark:py-0 dark:md:px-0 dark:md:py-0">
        {stats.map((stat) => (
          <div key={stat.label}>
            <span className="block font-display text-4xl font-bold leading-none text-accent md:text-5xl">
              <Counter value={stat.value} suffix={stat.suffix} />
            </span>
            <span className="mt-4 block max-w-[180px] text-xs font-medium uppercase leading-relaxed tracking-[0.1em] text-text-secondary">
              {stat.label}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
