import { ViewTracker } from "@/components/features/ViewTracker";
import { BlogExplorer } from "@/components/features/BlogExplorer";
import { articleCard, getPublicArticles } from "@/lib/content";
import { CTABanner } from "@/components/sections/CTABanner";
import { PageHeader } from "@/components/ui/PageHeader";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { localizedPageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "blog" });
  return localizedPageMetadata({
    locale,
    path: "/blog",
    title: t("heading"),
    description: t("description"),

    card: "blog",
  });
}

export default async function BlogPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("blog");
  const articles = (await getPublicArticles()).map((a) =>
    articleCard(a)
  );

  return (
    <>
      <ViewTracker type="page" slug="blog" />
      <PageHeader
        label={t("subtitle")}
        title={t("heading")}
        description={t("description")}
        backdrop="BLOG"
      />

      <div className="mx-auto max-w-6xl px-6 pb-24 pt-10 lg:px-8 md:pb-32 md:pt-12">
        <BlogExplorer articles={articles} locale={locale} />
      </div>

      <CTABanner />
    </>
  );
}
