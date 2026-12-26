"use client";

import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { ProjectCardData } from "@/types";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { LikeButton } from "./LikeButton";

const categoryKeyMap: Record<string, string> = {
  VIDEOS: "videos",
  GRAPHIC_DESIGN: "graphic-design",
  UIUX: "uiux",
  WEBSITES: "websites",
};

type ProjectWithViews = ProjectCardData;

interface ProjectCardProps {
  project: ProjectWithViews;
  view?: "grid" | "list";
  className?: string;
  index?: number;
  /** h2 when the card sits directly under the page H1 (grid pages). */
  titleAs?: "h2" | "h3";
}

/* Drake portfolio item: 30px-radius cover with white category chips pinned
   bottom-start, light-weight title below that underlines on hover. */
export function ProjectCard({
  project,
  view = "grid",
  className,
  index = 0,
  titleAs: TitleTag = "h3",
}: ProjectCardProps) {
  const locale = useLocale();
  const t = useTranslations("projects");
  const isGrid = view === "grid";

  const title = locale === "ar" ? project.titleAr : project.titleEn;
  const description = locale === "ar" ? project.descAr : project.descEn;
  const categoryLabel = t(
    `categories.${categoryKeyMap[project.category] || project.category.toLowerCase()}` as Parameters<
      typeof t
    >[0]
  );

  // Roles are stored once in English; each language reads its own wording.
  const role =
    project.role && t.has(`detail.roles.${project.role}`)
      ? t(`detail.roles.${project.role}` as Parameters<typeof t>[0])
      : project.role;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      // Its own transition: an exit used to inherit the enter stagger, so
      // after a filter the 55th card took 3s to leave and the grid looked
      // unfiltered meanwhile. The cascade in is capped for the same reason.
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2, delay: 0 } }}
      transition={{ duration: 0.4, delay: Math.min(index, 8) * 0.05 }}
      layout
      className={cn("relative", className)}
    >
      <Link
        href={`/projects/detail/${project.slug}`}
        className={cn(
          "group block h-full rounded-[30px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          !isGrid && "card-line card-line-static flex flex-col gap-5 p-4 sm:flex-row"
        )}
      >
        {/* Cover */}
        <div
          className={cn(
            "relative overflow-hidden border border-border bg-surface",
            isGrid
              ? "aspect-[16/11] w-full rounded-[30px]"
              : "aspect-video w-full shrink-0 rounded-[22px] sm:aspect-[4/3] sm:w-72"
          )}
        >
          <Image
            src={project.coverImage || "/images/placeholder.jpg"}
            alt={title}
            fill
            className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
            sizes={
              isGrid
                ? // two columns from 640px, three from 1024, 352px at most
                  "(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 352px"
                : "(max-width: 640px) 100vw, 288px"
            }
            placeholder={project.blurDataUrl ? "blur" : "empty"}
            blurDataURL={project.blurDataUrl || undefined}
          />

          {/* Category chip — Drake white pill on the image */}
          <span className="absolute bottom-4 start-4 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black transition-colors duration-300 group-hover:bg-accent group-hover:text-white">
            {categoryLabel}
          </span>
        </div>

        {/* Content */}
        <div className={cn("flex flex-1 flex-col", isGrid ? "px-1 pt-5" : "py-2")}>
          <div className="flex items-start justify-between gap-3">
            {/* Hover recolours the title instead of underlining it — a rule
                under Arabic type collides with the descenders. */}
            <TitleTag className="line-clamp-2 font-display text-lg font-bold text-text-primary transition-colors duration-300 group-hover:text-accent md:text-xl">
              {title}
            </TitleTag>
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-strong text-text-secondary transition-all duration-300 group-hover:rotate-45 group-hover:border-accent group-hover:text-accent rtl:-scale-x-100 rtl:group-hover:-rotate-45">
              <ArrowUpRight size={14} />
            </span>
          </div>
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-text-secondary">
            {description}
          </p>

          {/* What helps someone choose: the part played, and when. A view
              count stood here; it measured traffic, not the work, and lives
              in the admin panel. */}
          {(role || project.year) && (
            <p className="mt-auto flex flex-wrap items-center gap-x-2 pt-3 text-xs font-semibold text-text-tertiary">
              {role && <span>{role}</span>}
              {role && project.year && <span aria-hidden>·</span>}
              {project.year && <span className="tabular-nums">{project.year}</span>}
            </p>
          )}
        </div>
      </Link>

      {/* Favorite — beside the link, not inside it: a button in an anchor is
          invalid and reads as one control. Pinned over the cover's corner. */}
      <span className={cn("absolute z-10", isGrid ? "end-3 top-3" : "start-7 top-7")}>
        <LikeButton slug={project.slug} variant="overlay" />
      </span>
    </motion.div>
  );
}
