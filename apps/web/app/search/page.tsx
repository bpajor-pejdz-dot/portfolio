import { PageIntro, SiteFrame } from "../_components/site-frame";
import { getPublishedPublicPosts } from "../blog/server-posts";
import { getPublicProjects } from "../projects/server-projects";
import { profile } from "../site-data";
import { SearchResults } from "./search-results";
import type { SearchItem } from "./search-results";

export const metadata = { title: "Search the portfolio", robots: { index: false, follow: true } };
export const dynamic = "force-dynamic";

export default async function SearchPage() {
  // Search only explicitly selected public pages currently present in the published API.
  // Never send unpublished or administrative content to the browser.
  const [posts, projects] = await Promise.all([
    getPublishedPublicPosts({ fallbackToStatic: false }),
    getPublicProjects({ fallbackToStatic: false })
  ]);
  const items: SearchItem[] = [
    { href: "/contact#email", title: "Contact", kind: "Profile", excerpt: profile.email }
  ];
  for (const project of projects ?? []) {
    if (["pay-management-system", "pol-elections-2023-rest-api"].includes(project.slug)) {
      items.push({ href: `/projects/${project.slug}`, title: project.title, kind: "Project", excerpt: project.summary });
    }
  }
  for (const post of posts ?? []) {
    if (post.slug === "designing-low-cost-production-portfolio" && post.status === "published") {
      items.push({ href: `/blog/${post.slug}`, title: post.title, kind: "Writing", excerpt: post.excerpt });
    }
  }
  return <SiteFrame>
    <PageIntro eyebrow="PORTFOLIO INDEX" title="Search" body="Find a project, an article, or contact details." />
    <SearchResults items={items} />
  </SiteFrame>;
}
