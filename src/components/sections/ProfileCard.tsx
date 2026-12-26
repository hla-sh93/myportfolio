import { Link } from "@/i18n/navigation";
import type { ProjectCardData } from "@/types";
import { Dribbble, Linkedin, Mail, MapPin } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";

const socials = [
  {
    icon: Dribbble,
    href: "https://dribbble.com/hla-shindeah",
    label: "Dribbble",
  },
  {
    icon: Linkedin,
    href: "https://www.linkedin.com/in/hla-shindeah/",
    label: "LinkedIn",
  },
  { icon: Mail, href: "mailto:hla.shindeah@gmail.com", label: "Email" },
] as const;

/* Drake-style identity card: the fixed left panel that anchors the home page.
   The panel shows a finished piece: it used to repeat the wordmark, so the
   first screen asked for a project before showing one. The call to action is
   in the navbar and the hero beside this card, and is not repeated here. */
export function ProfileCard({ project }: { project?: ProjectCardData }) {
  const t = useTranslations();
  const locale = useLocale();
  const title = project && (locale === "ar" ? project.titleAr : project.titleEn);

  return (
    <aside className="card-line card-line-static relative p-5 md:p-7 xl:p-6 2xl:p-8">
      {/* No header wordmark here: the navbar, the hero heading and the panel
          below already carry the name, and a fourth repeat in one viewport
          reads as a stutter. */}

      {project && (
        <Link
          href={`/projects/detail/${project.slug}`}
          className="group relative mb-5 block aspect-[4/3] w-full overflow-hidden rounded-[22px] border border-border bg-surface xl:aspect-auto xl:h-[clamp(190px,34vh,320px)] 2xl:mb-7"
        >
          <Image
            src={project.coverImage}
            alt={title ?? ""}
            fill
            className="object-cover"
            sizes="(max-width: 480px) 100vw, 420px"
            placeholder={project.blurDataUrl ? "blur" : "empty"}
            blurDataURL={project.blurDataUrl || undefined}
          />
          <span className="absolute bottom-4 start-4 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black transition-colors duration-300 group-hover:bg-accent group-hover:text-white">
            {title}
          </span>
        </Link>
      )}

      {/* Name + contact. A <p>, not an <h1> — the hero heading beside it is
          the page's only H1, and two of them confuses search engines. */}
      <div className="mb-5 text-center xl:mb-5 2xl:mb-7">
        <p className="mb-1 font-display text-2xl font-bold text-text-primary">
          {t("hero.name")}
        </p>
        <p className="mb-3 text-sm font-medium text-accent">{t("hero.available")}</p>
        <a
          href="mailto:hla.shindeah@gmail.com"
          dir="ltr"
          className="block font-mono text-sm text-text-secondary transition-colors hover:text-accent"
        >
          hla.shindeah@gmail.com
        </a>
        <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm text-text-secondary">
          <MapPin size={14} className="text-accent" aria-hidden />
          {t("home.profile.location")}
        </p>
      </div>

      {/* Socials */}
      <ul className="flex items-center justify-center gap-2.5">
        {socials.map(({ icon: Icon, href, label }) => (
          <li key={label}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              className="icon-ring"
            >
              <Icon size={19} />
            </a>
          </li>
        ))}
      </ul>
    </aside>
  );
}
