import { PageHeader } from "@/components/ui/PageHeader";
import { localizedPageMetadata } from "@/lib/seo";
import { getTranslations, setRequestLocale } from "next-intl/server";

const SECTIONS = ["form", "retention", "stats", "browser", "security"] as const;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "privacy" });
  return localizedPageMetadata({
    locale,
    path: "/privacy",
    title: t("title"),
    description: t("description"),
    card: "home",
  });
}

export default async function PrivacyPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("privacy");

  return (
    <>
      <PageHeader label={t("subtitle")} title={t("title")} description={t("description")} />

      <div className="mx-auto max-w-6xl px-6 pb-24 pt-12 lg:px-8 md:pb-32 md:pt-16">
        <div className="card-line card-line-static max-w-3xl divide-y divide-border px-7 md:px-12">
          {SECTIONS.map((key) => (
            <section key={key} className="py-8 md:py-10">
              <h2 className="font-display text-xl font-bold text-text-primary">
                {t(`sections.${key}.title`)}
              </h2>
              <p className="mt-3 leading-loose text-text-secondary">
                {t.rich(`sections.${key}.body`, {
                  email: (chunks) => (
                    <a href="mailto:hla.shindeah@gmail.com" className="font-semibold text-accent">
                      <bdi dir="ltr">{chunks}</bdi>
                    </a>
                  ),
                })}
              </p>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
