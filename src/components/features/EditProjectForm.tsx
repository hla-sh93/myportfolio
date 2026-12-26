"use client";

import { LinksEditor, type LinkRow } from "@/components/admin/LinksEditor";
import { MediaManager, type MediaEntry } from "@/components/admin/MediaManager";
import { zodResolver } from "@hookform/resolvers/zod";
import { Save, Trash } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { projectInputSchema } from "@/lib/admin-schemas";
import {
  deleteProjectAction,
  saveProjectAction,
  type ProjectInput,
} from "@/app/admin/actions";

/* The server's own rules (src/lib/admin-schemas.ts), so the form refuses
   exactly what the action would and says it the same way. */
const projectSchema = projectInputSchema.omit({ id: true, mediaMeta: true, coverBlurDataUrl: true });

type ProjectFormData = z.infer<typeof projectSchema>;

const textareaCls = "panel-field resize-y";

/* A case-study outline that works with or without figures: a number goes
   under "Result" when there is one; when there is not, the result is what
   changed for the client. Inserted only into an empty field. */
const OUTLINE_EN = `## The brief
Who the client is, what they needed, and the constraint that shaped the work.

## My role
What I did myself (research, UX, UI, front-end, identity, motion) and who I worked with.

## Key decisions
- A decision, and why it beat the alternative.
- Another decision, and the trade-off it accepted.

## What shipped
The screens, pages or assets delivered, and where they live now.

## Result
A figure if there is one (users, downloads, conversion, time saved). If not: what changed for the client, how it was received, what it made possible next.`;

const OUTLINE_AR = `## المهمة
من هو العميل، وما الذي احتاجه، وما القيد الذي حدّد شكل العمل.

## دوري
ما نفّذته بنفسي (بحث، تجربة مستخدم، واجهات، برمجة أمامية، هوية، حركة) ومع من عملت.

## قرارات أساسية
- قرار، ولماذا كان أفضل من البديل.
- قرار آخر، والتنازل الذي قبله.

## ما تم تسليمه
الشاشات أو الصفحات أو المواد التي سُلّمت، وأين تعمل الآن.

## النتيجة
رقم إن وُجد (مستخدمون، تحميلات، تحويل، وقت مُوفَّر). وإن لم يوجد: ما الذي تغيّر عند العميل، وكيف استُقبل العمل، وما الذي أتاحه بعده.`;
const labelCls = "mb-1.5 block text-xs font-semibold text-[var(--panel-muted)]";
const errCls = "mt-1 block text-xs text-[#ea5455]";

export function EditProjectForm({
  initialData,
  projectId,
}: {
  initialData: Partial<ProjectFormData>;
  projectId?: string;
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState("");
  // What an upload learned about a file. The form itself only carries URLs, so
  // these ride alongside until save, where they spare the site a second pass
  // over every picture just to find out how tall it is.
  const [meta, setMeta] = useState<
    Record<string, { width: number; height: number; blurDataUrl?: string }>
  >({});
  const [coverBlur, setCoverBlur] = useState<string | undefined>();

  const {
    register,
    handleSubmit,
    watch,
    setValue,

    formState: { errors, isSubmitting },
  } = useForm<ProjectFormData>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      slug: "",
      titleEn: "",
      titleAr: "",
      descEn: "",
      descAr: "",
      bodyEn: "",
      bodyAr: "",
      category: "UIUX",
      tags: "",
      coverImage: "",
      client: "",
      role: "",
      links: "",
      tools: "",
      year: "",
      featured: false,
      published: true,
      mediaUrls: "",
      ...initialData,
    },
  });

  const cover = watch("coverImage");
  const mediaUrls = watch("mediaUrls");

  const linkRows: LinkRow[] = (watch("links") ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const at = line.indexOf("|");
      return at === -1
        ? { type: "site" as const, url: line }
        : ({ type: line.slice(0, at) as LinkRow["type"], url: line.slice(at + 1) });
    });

  const mediaItems: MediaEntry[] = mediaUrls
    .split("\n")
    .map((u) => u.trim())
    .filter(Boolean)
    .map((url) => ({ url, ...meta[url] }));

  const onSubmit = async (data: ProjectFormData) => {
    setServerError("");
    try {
      const res = await saveProjectAction({
        ...data,
        id: projectId,
        mediaMeta: meta,
        coverBlurDataUrl: coverBlur,
      } as ProjectInput);
      if (!res.ok) {
        setServerError(res.error);
        return;
      }
      router.push("/admin/projects");
      router.refresh();
    } catch {
      // the action itself never ran — a dropped connection or an expired session
      setServerError("Saving failed — are you still signed in?");
    }
  };

  const onDelete = async () => {
    if (!projectId) return;
    if (!confirm("Delete this project? This cannot be undone.")) return;
    const res = await deleteProjectAction(projectId);
    if (!res.ok) return setServerError(res.error);
    router.push("/admin/projects");
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="space-y-6">
        {serverError && (
          <p className="rounded-lg px-3 py-2.5 text-sm text-[#ea5455]" style={{ background: "rgba(234,84,85,.1)" }}>{serverError}</p>
        )}

        {/* Titles — AR first, side by side (bilingual editing rule) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label htmlFor="f-titleAr" className={labelCls}>العنوان (AR)</label>
            <input id="f-titleAr" dir="rtl" className="panel-field" {...register("titleAr")} />
            {errors.titleAr && <span className={errCls}>{errors.titleAr.message}</span>}
          </div>
          <div>
            <label htmlFor="f-titleEn" className={labelCls}>Title (EN)</label>
            <input id="f-titleEn" className="panel-field" {...register("titleEn")} />
            {errors.titleEn && <span className={errCls}>{errors.titleEn.message}</span>}
          </div>
          <div>
            <label htmlFor="f-descAr" className={labelCls}>الوصف (AR)</label>
            <textarea id="f-descAr" {...register("descAr")} dir="rtl" rows={5} className={textareaCls} />
            {errors.descAr && <span className="text-xs text-red-500">{errors.descAr.message}</span>}
          </div>
          <div>
            <label htmlFor="f-descEn" className={labelCls}>Description (EN)</label>
            <textarea id="f-descEn" {...register("descEn")} rows={5} className={textareaCls} />
            {errors.descEn && <span className="text-xs text-red-500">{errors.descEn.message}</span>}
          </div>
          <div>
            <label htmlFor="f-bodyAr" className={labelCls}>
              تفاصيل العمل (AR) — Markdown
            </label>
            <textarea id="f-bodyAr" {...register("bodyAr")} dir="rtl" rows={14} className={textareaCls} />
            <span className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--panel-muted)]">
              <span>‏## عنوان، و- نقطة، و**عريض**. القسم يختفي إذا تُرك فارغًا.</span>
              {!watch("bodyAr")?.trim() && (
                <button
                  type="button"
                  className="panel-btn panel-btn-ghost !px-2 !py-1 text-xs"
                  onClick={() => setValue("bodyAr", OUTLINE_AR, { shouldDirty: true })}
                >
                  إدراج هيكل دراسة الحالة
                </button>
              )}
            </span>
          </div>
          <div>
            <label htmlFor="f-bodyEn" className={labelCls}>Case study (EN) — Markdown</label>
            <textarea id="f-bodyEn" {...register("bodyEn")} rows={14} className={textareaCls} />
            <span className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--panel-muted)]">
              <span>## heading, - bullet, **bold**. The section is hidden when empty.</span>
              {!watch("bodyEn")?.trim() && (
                <button
                  type="button"
                  className="panel-btn panel-btn-ghost !px-2 !py-1 text-xs"
                  onClick={() => setValue("bodyEn", OUTLINE_EN, { shouldDirty: true })}
                >
                  Insert case-study outline
                </button>
              )}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label htmlFor="f-slug" className={labelCls}>Slug</label>
            <input id="f-slug" className="panel-field" placeholder="my-project" {...register("slug")} />
            {errors.slug && <span className={errCls}>{errors.slug.message}</span>}
          </div>
          <div>
            <label htmlFor="f-category" className={labelCls}>Category</label>
            <select id="f-category"
              {...register("category")}
              className="panel-field"
            >
              <option value="UIUX">UI/UX</option>
              <option value="WEBSITES">Websites</option>
              <option value="GRAPHIC_DESIGN">Graphic Design</option>
              <option value="VIDEOS">Videos</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-year" className={labelCls}>Year</label>
            <input id="f-year" inputMode="numeric" className="panel-field" placeholder="2026" {...register("year")} />
          </div>
          <div>
            <label htmlFor="f-client" className={labelCls}>Client</label>
            <input id="f-client" className="panel-field" placeholder="Client name (optional)" {...register("client")} />
          </div>
          <div>
            <label htmlFor="f-role" className={labelCls}>Role</label>
            <input id="f-role" className="panel-field" placeholder="UI/UX Designer" {...register("role")} />
          </div>
          <div>
            <label htmlFor="f-tools" className={labelCls}>Tools (comma separated)</label>
            <input id="f-tools" className="panel-field" placeholder="Figma, Photoshop" {...register("tools")} />
          </div>
        </div>

        <div>
          <label className={labelCls}>Where it can be visited</label>
          <LinksEditor
            value={linkRows}
            onChange={(rows) =>
              setValue("links", rows.map((r) => `${r.type}|${r.url}`).join("\n"), {
                shouldDirty: true,
              })
            }
          />
        </div>

        <div>
          <label htmlFor="f-tags" className={labelCls}>Tags (comma separated)</label>
          <input id="f-tags" className="panel-field" placeholder="Web Design, RTL, Corporate" {...register("tags")} />
        </div>

        <div>
          <label className={labelCls}>Pictures</label>
          <MediaManager
            items={mediaItems}
            cover={cover}
            onChange={({ items, cover: nextCover, coverBlur }) => {
              setValue("mediaUrls", items.map((m) => m.url).join("\n"), {
                shouldDirty: true,
              });
              setValue("coverImage", nextCover, { shouldDirty: true });
              if (coverBlur !== undefined) setCoverBlur(coverBlur);
              // Dimensions and placeholders only ever arrive with an upload, so
              // merge rather than replace: reordering must not forget them.
              setMeta((prev) => {
                const next = { ...prev };
                for (const m of items) {
                  if (m.width && m.height) {
                    next[m.url] = {
                      width: m.width,
                      height: m.height,
                      blurDataUrl: m.blurDataUrl,
                    };
                  }
                }
                return next;
              });
            }}
          />
          {errors.coverImage && (
            <span className={errCls}>Add at least one picture — it becomes the cover.</span>
          )}

          <details className="mt-3">
            <summary
              className="cursor-pointer text-xs"
              style={{ color: "var(--panel-muted)" }}
            >
              Edit the URLs as text
            </summary>
            <textarea
              {...register("mediaUrls")}
              rows={5}
              className={`${textareaCls} mt-2 font-mono text-sm`}
              placeholder={"/images/projects/my-project/mockup-1.webp\n/images/projects/my-project/mockup-2.webp\n/videos/my-project/clip-1.mp4"}
            />
            <label htmlFor="f-coverImage" className={`${labelCls} mt-3`}>Cover URL</label>
            <input id="f-coverImage"
              className="panel-field font-mono text-sm"
              dir="ltr"
              {...register("coverImage")}
            />
          </details>
        </div>

        <div className="flex flex-wrap items-center gap-6 border-t border-[var(--panel-border)] pt-4">
          <label className="flex cursor-pointer select-none items-center gap-2.5 text-sm font-medium">
            <input
              type="checkbox"
              {...register("published")}
              className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
            />
            Publish publicly
          </label>
          <label className="flex cursor-pointer select-none items-center gap-2.5 text-sm font-medium">
            <input
              type="checkbox"
              {...register("featured")}
              className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
            />
            Featured on home (the grid fits 5)
          </label>
        </div>
      </div>

      <div className="flex justify-between gap-4">
        {projectId ? (
          <button type="button" className="panel-btn panel-btn-danger" onClick={onDelete}>
            <Trash size={16} />
            Delete project
          </button>
        ) : (
          <span />
        )}
        <div className="flex justify-end gap-2">
          <Link href="/admin/projects" className="panel-btn panel-btn-ghost">
            Cancel
          </Link>
          <button type="submit" className="panel-btn panel-btn-primary" disabled={isSubmitting}>
            <Save size={16} />
            {isSubmitting ? "Saving…" : projectId ? "Update project" : "Create project"}
          </button>
        </div>
      </div>
    </form>
  );
}
