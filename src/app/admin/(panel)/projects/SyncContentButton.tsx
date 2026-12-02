"use client";

import { syncContentAction } from "@/app/admin/actions";
import type { SyncReport } from "@/lib/content-sync";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

/**
 * Imports the repo's JSON content into the database from inside the running
 * deployment — the only place the database can actually be reached from.
 *
 * It used to run on one click and overwrite every entry with the repo copy,
 * undoing panel edits and deleting gallery pictures added in the panel. Now
 * it asks first, adds only what is missing unless told otherwise, never
 * deletes, and lists each entry that failed.
 */
export function SyncContentButton() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<SyncReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  function open() {
    setOverwrite(false);
    setReport(null);
    setError(null);
    dialog.current?.showModal();
  }

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const result = await syncContentAction(overwrite ? "overwrite" : "missing");
      if ("error" in result) {
        setError(result.error);
      } else {
        setReport(result.report);
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  const muted = { color: "var(--panel-muted)" };

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="panel-btn panel-btn-ghost"
        title="Import the content shipped with this deployment into the database"
      >
        <RefreshCw size={16} />
        Import from repo
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="sync-title"
        className="panel-card m-auto w-[min(92vw,520px)] rounded-xl p-6 backdrop:bg-black/50"
        style={{ color: "inherit" }}
      >
        <h2 id="sync-title" className="text-lg font-bold">
          Import from repo
        </h2>

        {!report ? (
          <>
            <p className="mt-2 text-sm leading-relaxed" style={muted}>
              Copies the projects and articles shipped with this deployment into the
              database. Entries the database already has are left as they are, and
              nothing is ever deleted.
            </p>
            <label className="mt-4 flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={overwrite}
                onChange={(e) => setOverwrite(e.target.checked)}
              />
              <span>
                Also replace existing entries with the repo version
                <span className="block text-xs" style={muted}>
                  Edits made in the panel to those entries will be lost. Gallery
                  pictures added in the panel are kept.
                </span>
              </span>
            </label>
            {error && (
              <p role="alert" className="mt-4 text-sm text-red-500">
                {error}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                className="panel-btn panel-btn-ghost"
                onClick={() => dialog.current?.close()}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`panel-btn ${overwrite ? "panel-btn-danger" : "panel-btn-primary"} disabled:opacity-60`}
                onClick={run}
                disabled={busy}
              >
                <RefreshCw size={16} className={busy ? "animate-spin" : undefined} />
                {busy ? "Importing…" : overwrite ? "Import and replace" : "Import missing"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p role="status" className="mt-2 text-sm">
              {report.created} added
              {report.mode === "overwrite" && `, ${report.updated} replaced`}
              {report.skipped > 0 && `, ${report.skipped} already there`}
              {report.failed.length > 0 && `, ${report.failed.length} failed`}.
            </p>
            {report.failed.length > 0 && (
              <ul className="mt-3 max-h-48 list-disc space-y-1 overflow-auto ps-5 text-xs" style={muted}>
                {report.failed.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                className="panel-btn panel-btn-primary"
                onClick={() => dialog.current?.close()}
              >
                Done
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
