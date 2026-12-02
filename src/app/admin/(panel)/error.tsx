"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { useEffect } from "react";

/**
 * The admin's own error screen. Without it a failure in a panel page fell
 * through to the public site's error page, in the visitor's language and
 * styling, with no way back into the panel.
 */
export default function AdminError({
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
          Something failed on the server. Nothing you were editing has been saved. Try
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
