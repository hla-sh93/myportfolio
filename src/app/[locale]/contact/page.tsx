import { ViewTracker } from "@/components/features/ViewTracker";
import { ProjectRequest } from "@/components/features/ProjectRequest";
import { PageHeader } from "@/components/ui/PageHeader";
import { Globe, Mail, MapPin } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { localizedPageMetadata } from "@/lib/seo";
import { whatsappUrl } from "@/lib/whatsapp";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "contact" });
  return localizedPageMetadata({
    locale,
    path: "/contact",
    title: t("metaTitle"),
    description: t("description"),

    card: "contact",
  });
}

export default async function ContactPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("contact");
  const isArabic = locale === "ar";

  const contactInfo = [
    {
      icon: <Mail className="h-5 w-5" />,
      label: t("info.email"),
      value: "hla.shindeah@gmail.com",
      href: "mailto:hla.shindeah@gmail.com",
    },
    {
      icon: <MapPin className="h-5 w-5" />,
      label: t("info.location"),
      value: isArabic ? "اللاذقية، سوريا" : "Lattakia, Syria",
      href: null,
    },
    {
      icon: <Globe className="h-5 w-5" />,
      label: "LinkedIn",
      value: "hla-shindeah",
      href: "https://www.linkedin.com/in/hla-shindeah/",
    },
  ];

  return (
    <>
      <ViewTracker type="page" slug="contact" />
      <PageHeader
        label={t("subtitle")}
        title={t("title")}
        description={t("description")}
        backdrop="HELLO"
      />

      <div className="mx-auto max-w-6xl px-6 pb-24 pt-12 lg:px-8 md:pb-32 md:pt-16">
        <div className="grid grid-cols-1 items-start gap-14 lg:grid-cols-12">
          {/* Contact channels — editorial index rows */}
          <div className="lg:col-span-4">
            <ul>
              {contactInfo.map((info, idx) => (
                <li
                  key={idx}
                  className="flex items-center gap-5 border-b border-border py-6 first:border-t"
                >
                  <span className="icon-ring !h-12 !w-12 shrink-0 !text-accent">
                    {info.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-text-tertiary">
                      {info.label}
                    </p>
                    {info.href ? (
                      <a
                        href={info.href}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 block truncate text-lg font-semibold text-text-primary transition-colors hover:text-accent"
                        dir="ltr"
                      >
                        {info.value}
                      </a>
                    ) : (
                      <p className="mt-1 text-lg font-semibold text-text-primary">
                        {info.value}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* The conversation comes first on a phone, the other channels after it. */}
          <div id="request" className="order-first scroll-mt-28 lg:order-none lg:col-span-8">
            <div className="card-line card-line-static p-6 md:p-12">
              <h2 className="title-display mb-6 font-display text-2xl md:text-3xl">
                {t("request.title")}
              </h2>
              <ProjectRequest />
              <noscript>
                <a href={whatsappUrl("")} className="mt-6 inline-block font-semibold text-accent-text underline underline-offset-4">
                  {t("request.sendWhatsapp")}
                </a>
              </noscript>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
