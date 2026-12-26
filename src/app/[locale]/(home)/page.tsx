import { setRequestLocale } from "next-intl/server";
import { ViewTracker } from "@/components/features/ViewTracker";
import { ToolsMarquee } from "@/components/sections/ToolsMarquee";
import { getCounters } from "@/lib/counters";
import {
  articleCard,
  getFeaturedProjects,
  getHighlights,
  getPublicArticles,
  getPublicProjects,
  projectCard,
} from "@/lib/content";
import { ProfileCard } from "@/components/sections/ProfileCard";
import { HomeIntro } from "@/components/sections/HomeIntro";
import { AboutSnippet } from "@/components/sections/AboutSnippet";
import { Services } from "@/components/sections/Services";
import { FeaturedProjects } from "@/components/sections/FeaturedProjects";
import { LatestBlog } from "@/components/sections/LatestBlog";
import { CTABanner } from "@/components/sections/CTABanner";

/** The piece shown in the identity card, on the first screen. */
const PANEL_PROJECT = "border-ports-app";

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const projCounters = await getCounters("project");
  const featured = (await getFeaturedProjects()).map((p) =>
    projectCard(p, projCounters[p.slug])
  );
  const articles = (await getPublicArticles())
    .slice(0, 3)
    .map((a) => articleCard(a));
  const stats = await getHighlights(locale);
  const allProjects = await getPublicProjects();
  // Beside the headline, and not one of the pieces featured right below it.
  const panel =
    allProjects.find((p) => p.slug === PANEL_PROJECT) ??
    allProjects.find((p) => p.category === "UIUX" && !p.featured);
  const panelProject = panel && projectCard(panel);

  const categoryCounts = allProjects.reduce<Record<string, number>>(
    (acc, p) => {
      acc[p.category] = (acc[p.category] ?? 0) + 1;
      return acc;
    },
    {}
  );

  return (
    <>
      <ViewTracker type="page" slug="home" />
      {/* Drake split shell: fixed identity card + scrolling content column.
          The split only pays off with a wide content column, so it starts
          at xl.

          DOM order is headline, featured work, profile card, then the rest,
          which is the phone order: the card used to come first, pushing the
          headline to the bottom of the first screen and the work far below.
          On xl the grid puts the card back in its sticky left column
          (spanning all three rows; the 1fr row absorbs its height), without
          changing the reading or tab order. */}
      <div className="mx-auto max-w-[1440px] px-4 pt-6 md:px-6 lg:px-8 xl:pt-10">
        <div className="xl:grid xl:grid-cols-[420px_minmax(0,1fr)] xl:grid-rows-[auto_auto_1fr] xl:items-start xl:gap-x-14 2xl:grid-cols-[460px_minmax(0,1fr)] 2xl:gap-x-16">
          <div className="min-w-0 xl:col-start-2 xl:row-start-1">
            <HomeIntro stats={stats} />
          </div>

          <div className="min-w-0 xl:col-start-2 xl:row-start-2">
            <FeaturedProjects projects={featured} />
          </div>

          <div className="no-scrollbar mx-auto mb-4 w-full max-w-md xl:sticky xl:top-[calc(var(--navbar-height)+16px)] xl:col-start-1 xl:row-span-3 xl:row-start-1 xl:mb-0 xl:max-h-[calc(100vh-var(--navbar-height)-32px)] xl:max-w-none xl:overflow-y-auto">
            <ProfileCard project={panelProject} />
          </div>

          <div className="min-w-0 xl:col-start-2 xl:row-start-3">
            <ToolsMarquee />
            <AboutSnippet />
            <Services counts={categoryCounts} />
            <LatestBlog articles={articles} />
            <CTABanner contained />
          </div>
        </div>
      </div>
    </>
  );
}
