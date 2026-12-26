import { AdminShell } from "@/components/admin/AdminShell";
import { getMessageCounts } from "@/lib/content-store";
import { requireAdminPage } from "@/lib/admin-guard";

export default async function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdminPage();

  const { unread } = await getMessageCounts();

  return (
    <AdminShell email={session.user.email ?? "admin"} unread={unread}>
      {children}
    </AdminShell>
  );
}
