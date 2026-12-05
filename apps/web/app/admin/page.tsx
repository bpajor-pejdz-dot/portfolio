import Link from "next/link";
import { AdminHeader, AdminShell, Panel } from "./_components/admin-shell";
import { AdminStats } from "./admin-stats";
import { RecentWriting } from "./recent-writing";

export default function AdminDashboardPage() {
  return (
    <AdminShell>
      <AdminHeader
        title="Publishing dashboard"
        body="Manage posts, portfolio projects, media and comments."
        action={<Link href="/admin/posts/new" className="admin-primary-action">New post</Link>}
      />
      <AdminStats />
      <div className="mt-6">
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Recent writing</h2>
            <Link href="/admin/posts" className="admin-text-action">All posts</Link>
          </div>
          <RecentWriting />
        </Panel>
      </div>
    </AdminShell>
  );
}
