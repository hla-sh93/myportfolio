import { getCountedStats } from "@/lib/content";
import { HighlightsEditor } from "./HighlightsEditor";
import { requireAdminPage } from "@/lib/admin-guard";

export const metadata = { title: "Highlights | Admin" };
export const dynamic = "force-dynamic";

export default async function AdminHighlightsPage() {
  await requireAdminPage();
  const stats = await getCountedStats();

  return (
    <div className="mx-auto max-w-[1100px] space-y-5">
      <header>
        <h1 className="text-xl font-bold">Highlights</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--panel-muted)" }}>
          The numbers strip on the home and about pages. Every figure should
          match the CV.
        </p>
      </header>

      {/* Remounts on a save, so new rows pick up the ids they were given. */}
      <HighlightsEditor key={JSON.stringify(stats)} initial={stats} />
    </div>
  );
}
