"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiUrl } from "../api-url";
import type { PublicPost } from "./blog-model";
const categories = ["All", "MCP", "Cloud"] as const;
const month = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });

export function BlogList({ initialPosts, localFixtures }: { initialPosts: PublicPost[] | null; localFixtures: PublicPost[] | null }) {
  const [posts, setPosts] = useState<PublicPost[] | null>(initialPosts);
  const [unavailable, setUnavailable] = useState(false);
  const [filter, setFilter] = useState<(typeof categories)[number]>("All");

  useEffect(() => {
    const controller = new AbortController();
    function receive(items: PublicPost[] | null) {
      if (controller.signal.aborted) return;
      setPosts(items);
      setUnavailable(items === null);
    }
    fetch(apiUrl("/posts"), { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) return localFixtures;
        const items = (await response.json()) as PublicPost[];
        return items.filter(post => post.status === "published");
      })
      .then(receive)
      .catch(() => receive(localFixtures));
    return () => controller.abort();
  }, [localFixtures]);

  const shown = posts?.filter((post) => filter === "All" || post.tags.some((tag) =>
    filter === "MCP" ? /mcp/i.test(tag) : /cloud|gcp|kubernetes|infrastructure/i.test(tag)
  ));

  return (
    <section aria-label="Articles">
      <div className="subnav" role="group" aria-label="Filter articles">
        {categories.map((category) => <button key={category} type="button" aria-pressed={category === filter} onClick={() => setFilter(category)}>{category}</button>)}
      </div>
      {!shown ? <p className="site-note small" role="status">{unavailable ? "Writing is temporarily unavailable." : "Loading writing…"}</p> :
        shown.length === 0 ? <p className="site-note small" role="status">{filter === "All" ? "No writing published yet." : `No ${filter} articles yet.`}</p> :
          <div className="rows">
            {shown.map((post) => {
              const published = post.publishedAt ? new Date(post.publishedAt) : null;
              return <Link key={post.slug} href={`/blog/${post.slug}`}>
                <time dateTime={post.publishedAt} className="mono">{published && Number.isFinite(published.getTime()) ? month.format(published) : ""}</time>
                <div><strong>{post.title}</strong><small>{post.excerpt}</small></div>
                <span className="arr" aria-hidden="true">→</span>
              </Link>;
            })}
          </div>}
    </section>
  );
}
