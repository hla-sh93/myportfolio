"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * The admin's error card, shared by the two boundaries: (panel)/error.tsx
 * for a failing page (the sidebar stays), admin/error.tsx for a failing
 * panel layout. Without them a failure fell through to the public site's
 * Arabic error page with no way back into the panel.
 */
export function AdminErrorCard({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <div className="panel-card p-8">
        <h1 className="text-lg font-bold">This page could not load</h1>
        <p className="mt-2 text-sm" style={{ color: "var(--panel-muted)" }}>
          Something failed on the server, so any change in progress was not saved. Try
          again; if it keeps happening, the database may be unreachable.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-xs" style={{ color: "var(--panel-faint)" }}>
            Reference: {error.digest}
          </p>
        )}
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" className="panel-btn panel-btn-primary" onClick={reset}>
            Try again
          </button>
          <Link href="/admin" className="panel-btn panel-btn-ghost">
            Back to overview
          </Link>
        </div>
      </div>
    </div>
  );
}
