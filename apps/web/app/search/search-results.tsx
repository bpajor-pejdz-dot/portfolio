"use client";

import Link from "next/link";
import { useState } from "react";

export type SearchItem = { href: string; title: string; excerpt: string; kind: string };

export function SearchResults({ items }: { items: SearchItem[] }) {
  const [query, setQuery] = useState("");
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const found = items.filter(item => terms.every(term =>
    `${item.title} ${item.excerpt}`.toLowerCase().includes(term)));
  return (
    <div className="search-layout">
      <div className="form search-form">
        <label>Search public sources
          <input type="search" maxLength={100} value={query} onChange={event => setQuery(event.target.value)} />
        </label>
      </div>
      <p className="small search-count" role="status">{found.length} {found.length === 1 ? "result" : "results"}</p>
      <div className="rows search-results">{found.map(item => (
        <article key={item.href}>
          <Link href={item.href}>
            <span className="mono">{item.kind}</span>
            <div><strong>{item.title}</strong><p>{item.excerpt}</p></div>
            <span className="arr" aria-hidden="true">→</span>
          </Link>
        </article>
      ))}</div>
    </div>
  );
}
