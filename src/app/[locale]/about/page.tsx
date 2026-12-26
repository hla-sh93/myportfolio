import { ViewTracker } from "@/components/features/ViewTracker";
import { JsonLd, profilePageSchema } from "@/components/seo/JsonLd";
import { CertificatesGrid } from "@/components/features/CertificatesGrid";
import { SkillsGrid } from "@/components/features/SkillsGrid";
import { Timeline } from "@/components/features/Timeline";
import { CTABanner } from "@/components/sections/CTABanner";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Stats } from "@/components/sections/Stats";
import type { TimelineEntry } from "@/types";
import { getCertificates, getExperiences, getHighlights } from "@/lib/content";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { localizedPageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "about" });
  return localizedPageMetadata({
    locale,
    path: "/about",
    title: t("metaTitle"),
    description: t("description"),

    card: "about",
  });
}

export default async function AboutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("about");

  // Career history — admin-managed (seeded from the CV), newest first.
  // "Present"/"الآن" in the period marks the current role.
  const experiences: TimelineEntry[] = (await getExperiences(locale)).map((e) => ({
    ...e,
    current: /present|الآن|حتى الان/i.test(e.period),
  }));
  const certificates = await getCertificates();

  return (
    <>
      <JsonLd data={profilePageSchema(locale)} />
      <ViewTracker type="page" slug="about" />
      {/* Page hero — editorial: giant faint backdrop word + statement */}
      {/* Starts at the top of the page, behind the transparent navbar: it
          clips its overflow, and starting below the navbar cut the glow in a
          straight line along the navbar's edge. */}
      <header className="brand-room rounded-b-[30px] relative -mt-[var(--navbar-height)] overflow-hidden pt-[var(--navbar-height)]">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 top-[var(--navbar-height)]" aria-hidden>
          <div className="glow-accent absolute -end-40 -top-40 h-[480px] w-[480px] opacity-70" />
          <div className="glow-accent absolute bottom-0 -start-40 h-[420px] w-[420px] opacity-50" />
          <span
            className="absolute -top-8 end-0 select-none font-display text-[22vw] font-black leading-none text-text-primary opacity-[0.08] dark:opacity-[0.05] md:text-[12rem]"
            dir="ltr"
          >
            {locale === "ar" ? "حلا" : "HLA"}
          </span>
        </div>
        <div className="relative mx-auto max-w-6xl px-6 pb-16 pt-24 lg:px-8 md:pb-20 md:pt-32">
          <span className="chip-label">{t("subtitle")}</span>
          <h1 className="title-display mt-9 max-w-4xl font-display text-3xl md:text-5xl lg:text-6xl">
            {t("heading")}
            <span className="text-accent">.</span>
          </h1>
          <p className="mt-8 max-w-2xl text-lg leading-relaxed text-text-secondary md:text-xl">
            {t("description")}
          </p>
        </div>
      </header>

      {/* The numbers carry the momentum */}
      <Stats stats={await getHighlights(locale)} />

      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        {/* Experience — a decade drifting behind the timeline */}
        <section className="relative overflow-x-clip border-t border-border py-16 md:py-24">
          <span
            aria-hidden
            className="pointer-events-none absolute -end-8 top-24 select-none font-display text-[9rem] font-black leading-none text-text-primary opacity-[0.04] md:text-[13rem]"
            dir="ltr"
          >
            10+
          </span>
          <div className="relative grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <div className="lg:sticky lg:top-28">
                <SectionHeader
                  index="01"
                  label={t("sections.career")}
                  title={t("experience.title")}
                  className="mb-0 md:mb-0"
                />
              </div>
            </div>
            <div className="lg:col-span-8">
              <Timeline entries={experiences} />
            </div>
          </div>
        </section>

        {/* Skills */}
        <section className="border-t border-border py-16 md:py-24">
          <SectionHeader
            index="02"
            label={t("sections.toolkit")}
            title={t("skills.title")}
          />
          <SkillsGrid />
        </section>

        {/* Certificates — admin-managed; hidden while the list is empty */}
        {certificates.length > 0 && (
          <section className="border-t border-border py-16 md:py-24">
            <SectionHeader
              index="03"
              label={t("certificates.label")}
              title={t("certificates.title")}
              description={t("certificates.description")}
            />
            <CertificatesGrid items={certificates} />
          </section>
        )}
      </div>

      <CTABanner />
    </>
  );
}
