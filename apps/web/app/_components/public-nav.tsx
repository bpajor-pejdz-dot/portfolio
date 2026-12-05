"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  ["/projects", "Projects"],
  ["/about", "Experience"],
  ["/blog", "Writing"],
  ["/contact", "Contact"]
];

export function PublicNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main">
      {links.map(([href, label]) => (
        <Link key={href} href={href} aria-current={pathname === href || pathname.startsWith(href + "/") ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
