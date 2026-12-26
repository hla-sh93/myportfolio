"use client";

import { MediaUpload } from "@/components/admin/MediaUpload";
import { zodResolver } from "@hookform/resolvers/zod";
import { Save, Trash } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { articleInputSchema } from "@/lib/admin-schemas";
import {
  deleteArticleAction,
  saveArticleAction,
  type ArticleInput,
} from "@/app/admin/actions";

/* The server's own rules (src/lib/admin-schemas.ts). */
const articleSchema = articleInputSchema.omit({ id: true });

type ArticleFormData = z.infer<typeof articleSchema>;

const textareaCls = "panel-field resize-y";
const labelCls = "mb-1.5 block text-xs font-semibold text-[var(--panel-muted)]";
const errCls = "mt-1 block text-xs text-[#ea5455]";

export function EditArticleForm({
  initialData,
  articleId,
}: {
  initialData: Partial<ArticleFormData>;
  articleId?: string;
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState("");

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ArticleFormData>({
    resolver: zodResolver(articleSchema),
    defaultValues: {
      slug: "",
      titleEn: "",
      titleAr: "",
      excerptEn: "",
      excerptAr: "",
      bodyEn: "",
      bodyAr: "",
      coverImage: "",
      tags: "",
      published: true,
      ...initialData,
    },
  });

  const onSubmit = async (data: ArticleFormData) => {
    setServerError("");
    try {
      const res = await saveArticleAction({ ...data, id: articleId } as ArticleInput);
      if (!res.ok) {
        setServerError(res.error);
        return;
      }
      router.push("/admin/blog");
      router.refresh();
    } catch {
      setServerError("Saving failed — are you still signed in?");
    }
  };

  const onDelete = async () => {
    if (!articleId) return;
    if (!confirm("Delete this article? This cannot be undone.")) return;
    const res = await deleteArticleAction(articleId);
    if (!res.ok) return setServerError(res.error);
    router.push("/admin/blog");
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="space-y-6">
        {serverError && (
          <p className="rounded-lg px-3 py-2.5 text-sm text-[#ea5455]" style={{ background: "rgba(234,84,85,.1)" }}>{serverError}</p>
        )}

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
            <label htmlFor="f-excerptAr" className={labelCls}>المقتطف (AR)</label>
            <textarea id="f-excerptAr" {...register("excerptAr")} dir="rtl" rows={2} className={textareaCls} />
            {errors.excerptAr && (
              <span className="text-xs text-red-500">{errors.excerptAr.message}</span>
            )}
          </div>
          <div>
            <label htmlFor="f-excerptEn" className={labelCls}>Excerpt (EN)</label>
            <textarea id="f-excerptEn" {...register("excerptEn")} rows={2} className={textareaCls} />
            {errors.excerptEn && (
              <span className="text-xs text-red-500">{errors.excerptEn.message}</span>
            )}
          </div>
          <div>
            <label htmlFor="f-bodyAr" className={labelCls}>
              المحتوى (AR — Markdown)
            </label>
            <textarea id="f-bodyAr"
              {...register("bodyAr")}
              dir="rtl"
              rows={14}
              className={`${textareaCls} meta-mono text-sm`}
            />
          </div>
          <div>
            <label htmlFor="f-bodyEn" className={labelCls}>
              Content (EN — Markdown)
            </label>
            <textarea id="f-bodyEn"
              {...register("bodyEn")}
              rows={14}
              className={`${textareaCls} font-mono text-sm`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label htmlFor="f-slug" className={labelCls}>Slug</label>
            <input id="f-slug" className="panel-field" placeholder="my-article" {...register("slug")} />
            {errors.slug && <span className={errCls}>{errors.slug.message}</span>}
          </div>
          <div>
            <label htmlFor="f-coverImage" className={labelCls}>Cover Image URL</label>
            <input id="f-coverImage" className="panel-field" placeholder="/images/placeholder.jpg" {...register("coverImage")} />
            <div className="mt-2">
              <MediaUpload
                label="Upload cover"
                onUploaded={([url]) =>
                  url && setValue("coverImage", url, { shouldDirty: true })
                }
              />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="f-tags" className={labelCls}>Tags (comma separated)</label>
          <input id="f-tags" className="panel-field" placeholder="Design, RTL, Next.js" {...register("tags")} />
        </div>

        <label className="flex cursor-pointer select-none items-center gap-2.5 border-t border-[var(--panel-border)] pt-4 text-sm font-medium">
          <input
            type="checkbox"
            {...register("published")}
            className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
          />
          Publish publicly
        </label>
      </div>

      <div className="flex justify-between gap-4">
        {articleId ? (
          <button type="button" className="panel-btn panel-btn-danger" onClick={onDelete}>
            <Trash size={16} />
            Delete article
          </button>
        ) : (
          <span />
        )}
        <div className="flex justify-end gap-2">
          <Link href="/admin/blog" className="panel-btn panel-btn-ghost">
            Cancel
          </Link>
          <button type="submit" className="panel-btn panel-btn-primary" disabled={isSubmitting}>
            <Save size={16} />
            {isSubmitting ? "Saving…" : articleId ? "Update article" : "Create article"}
          </button>
        </div>
      </div>
    </form>
  );
}
