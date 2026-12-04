"use client";

import { applyCorrectionsAction, syncContentAction } from "@/app/admin/actions";
import type { CorrectionsReport, SyncReport } from "@/lib/content-sync";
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
  const [fixes, setFixes] = useState<CorrectionsReport | null>(null);

  function open() {
    setOverwrite(false);
    setReport(null);
    setFixes(null);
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

  /* Sentence-level wording fixes: each applies only where the original
     sentence is still in place, so nothing edited in the panel is undone. */
  async function runFixes() {
    setBusy(true);
    setError(null);
    try {
      const result = await applyCorrectionsAction();
      if (!result.ok) setError(result.error);
      else {
        setFixes(result.report);
        router.refresh();
      }
    } catch {
      setError("The request did not reach the server. Are you still signed in?");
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

            <div className="mt-5 rounded-lg border p-3" style={{ borderColor: "var(--panel-border)" }}>
              <p className="text-sm font-semibold">Wording corrections</p>
              <p className="mt-1 text-xs leading-relaxed" style={muted}>
                Reviewed fixes to the copy (wording and facts), applied sentence by sentence. A sentence you
                have edited in the panel since is skipped, never overwritten.
              </p>
              {fixes ? (
                <div role="status" className="mt-2 text-xs">
                  {fixes.applied} applied, {fixes.already} already in place
                  {fixes.changed + fixes.missing > 0 && `, ${fixes.changed + fixes.missing} skipped`}.
                  {fixes.skipped.length > 0 && (
                    <ul className="mt-2 max-h-32 list-disc space-y-1 overflow-auto ps-5" style={muted}>
                      {fixes.skipped.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  className="panel-btn panel-btn-ghost mt-2 !py-1.5 text-xs disabled:opacity-60"
                  onClick={runFixes}
                  disabled={busy}
                >
                  Apply wording corrections
                </button>
              )}
            </div>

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
