import Link from "next/link";
import type { ReactNode } from "react";
import { AdminNav } from "./admin-nav";
import { LogoutButton } from "./logout-button";

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="admin-shell">
      <a href="#admin-main" className="admin-skip">Skip to content</a>
      <header className="admin-top">
        <div className="admin-wrap admin-top-inner">
          <Link href="/admin" className="admin-brand">
            <span className="admin-wordmark" aria-hidden="true">BP</span>
            Portfolio admin
          </Link>
          <div className="admin-top-actions">
            <Link href="/">Public site</Link>
            <LogoutButton />
          </div>
        </div>
      </header>
      <div className="admin-wrap admin-workspace">
        <aside className="admin-sidebar">
          <p>Workspace</p>
          <AdminNav />
        </aside>
        <main className="admin-main" id="admin-main" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}

export function AdminHeader({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <header className="admin-heading">
      <p className="admin-eyebrow">Owner console</p>
      <div className="admin-heading-row">
        <h1>{title}</h1>
        {action}
      </div>
      <p className="admin-description">{body}</p>
    </header>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`admin-panel ${className}`}>{children}</div>;
}
