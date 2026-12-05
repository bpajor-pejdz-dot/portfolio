"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, Image, KeyRound, LayoutDashboard, MessageSquare, Network, Settings } from "lucide-react";

const sections = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/posts", label: "Posts", icon: FileText },
  { href: "/admin/comments", label: "Comments", icon: MessageSquare },
  { href: "/admin/projects", label: "Projects", icon: Settings },
  { href: "/admin/media", label: "Media", icon: Image },
  { href: "/admin/mcp", label: "MCP", icon: Network },
  { href: "/admin/account", label: "Account", icon: KeyRound }
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="admin-nav" aria-label="Administration">
      {sections.map(({ href, label, icon: Icon }) => {
        const current = pathname === href || (href !== "/admin" && pathname.startsWith(href + "/"));
        return (
          <Link key={href} href={href} aria-current={current ? (pathname === href ? "page" : "location") : undefined}>
            <Icon size={16} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
