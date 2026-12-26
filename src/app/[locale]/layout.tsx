import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { MotionProvider } from "@/components/providers/motion-provider";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ToastProvider } from "@/components/ui/Toast";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { JetBrains_Mono } from "next/font/google";
import { JsonLd, personSchema, websiteSchema } from "@/components/seo/JsonLd";
import { pageShareImage } from "@/lib/share";
import { CursorRing } from "@/components/ui/CursorRing";
import { IntroLoader } from "@/components/ui/IntroLoader";
import { RouteProgress } from "@/components/ui/RouteProgress";
import "../globals.css";
import { SITE_URL } from "@/lib/site-url";
import { clientMessages } from "@/i18n/client-messages";
import { SpeedInsights } from "@vercel/speed-insights/next";

/* ─── Fonts ───
   Tajawal, Poppins and Space Grotesk are declared in globals.css. Each page
   preloads only the faces its own first screen is set in, so the text is laid
   out once instead of moving when the font lands. next/font could not do
   that: it preloads every declared face on every page, or none. */
const FIRST_SCREEN_FONTS = {
  ar: ["/fonts/tajawal-700-arabic.woff2", "/fonts/tajawal-400-arabic.woff2"],
  en: ["/fonts/space-grotesk-latin.woff2", "/fonts/poppins-400-latin.woff2"],
};

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
  preload: false,
});

/* ─── Metadata ─── */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "metadata" });

  return {
    title: {
      default: t("title"),
      template: `%s | ${t("siteName")}`,
    },
    description: t("description"),
    metadataBase: new URL(SITE_URL),
    alternates: {
      canonical: `/${locale}`,
      languages: {
        en: "/en",
        ar: "/ar",
        "x-default": "/ar",
      },
      types: { "application/rss+xml": `/${locale}/rss.xml` },
    },
    openGraph: {
      title: t("title"),
      description: t("description"),
      url: `/${locale}`,
      locale: locale === "ar" ? "ar_SA" : "en_US",
      alternateLocale: locale === "ar" ? "en_US" : "ar_SA",
      type: "website",
      siteName: t("siteName"),
      images: [pageShareImage(locale, "home", t("title"))],
    },
    twitter: {
      card: "summary_large_image",
      title: t("title"),
      description: t("description"),
      images: [pageShareImage(locale, "home", t("title")).url],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/* ─── Layout ─── */
export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  // Opts this subtree into static rendering. Without it next-intl reads the
  // locale from the request, every page renders on demand, and Next answers
  // with Cache-Control: no-store — which is why back/forward cache failed.
  setRequestLocale(locale);

  const messages = await getMessages();
  const tA11y = await getTranslations({ locale, namespace: "a11y" });
  const dir = locale === "ar" ? "rtl" : "ltr";
  const isArabic = locale === "ar";

  return (
    <html lang={locale} dir={dir} suppressHydrationWarning>
      <head>
        {FIRST_SCREEN_FONTS[isArabic ? "ar" : "en"].map((href) => (
          <link key={href} rel="preload" href={href} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
      </head>
      <body
        className={`
          
          ${jetbrainsMono.variable}
          antialiased
        `}
      >
        {/* First in the body so the curtain paints on the very first frame,
            before any of the providers below have hydrated. */}
        <IntroLoader />
        <a href="#main" className="skip-link">
          {tA11y("skipToContent")}
        </a>
        <JsonLd data={personSchema(locale)} />
        <JsonLd data={websiteSchema(locale)} />
        {/* Real-visitor Core Web Vitals. Opt-in: the script exists only once
            Speed Insights is enabled for the project in Vercel, so it is
            rendered only when ENABLE_SPEED_INSIGHTS=1 says so. */}
        {process.env.ENABLE_SPEED_INSIGHTS === "1" && <SpeedInsights />}
        <NextIntlClientProvider messages={clientMessages(messages)}>
          <MotionProvider>
          <ThemeProvider>
            <ToastProvider>
              <RouteProgress />
              <CursorRing />
              <div className="grain-overlay" aria-hidden />
              <div className="relative flex min-h-screen flex-col">
                <Navbar />
                <main id="main" tabIndex={-1} className="flex-1 pt-[var(--navbar-height)] outline-none">
                  {children}
                </main>
                <Footer />
              </div>
            </ToastProvider>
          </ThemeProvider>
          </MotionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
