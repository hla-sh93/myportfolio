"use client"; // Error boundaries must be Client Components

import { AdminErrorCard } from "@/components/admin/AdminErrorCard";

/**
 * The panel layout itself failed (it reads the inbox for the unread count),
 * so (panel)/error.tsx cannot catch it. The console tokens are scoped to
 * .console-shell, which that layout would have supplied.
 */
export default function AdminLayoutError(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      className="console-shell min-h-screen px-4"
      style={{ background: "var(--panel-bg)", color: "var(--panel-text)" }}
    >
      <AdminErrorCard {...props} />
    </div>
  );
}
