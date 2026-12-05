"use client";

import { useEffect, useState } from "react";
import { FileText, MessageSquare, Sparkles } from "lucide-react";
import { apiUrl } from "../api-url";
import { Panel } from "./_components/admin-shell";
import { AdminPost } from "./posts/post-model";
import { AdminProject } from "./projects/project-model";
import { CommentStatusLike, countPendingComments } from "./comments/comment-model";

export { countPendingComments } from "./comments/comment-model";

export function countPublishedPosts(posts: Array<Pick<AdminPost, "status">>) {
  return posts.filter((post) => post.status === "published").length;
}

export function countFeaturedProjects(projects: Array<Pick<AdminProject, "isFeatured">>) {
  return projects.filter((project) => project.isFeatured).length;
}

export function AdminStats() {
  const [publishedPostsCount, setPublishedPostsCount] = useState<number | "unavailable" | null>(null);
  const [featuredProjectsCount, setFeaturedProjectsCount] = useState<number | "unavailable" | null>(null);
  const [pendingCommentsCount, setPendingCommentsCount] = useState<number | "unavailable" | null>(null);

  useEffect(() => {
    let ignore = false;

    fetch(apiUrl("/admin/posts"), { credentials: "include" })
      .then((response) => {
        if (!response.ok) {
          throw new Error("posts unavailable");
        }
        return response.json() as Promise<AdminPost[]>;
      })
      .then((posts) => {
        if (!ignore) {
          setPublishedPostsCount(countPublishedPosts(posts));
        }
      })
      .catch(() => {
        if (!ignore) {
          setPublishedPostsCount("unavailable");
        }
      });

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;

    fetch(apiUrl("/admin/projects"), { credentials: "include" })
      .then((response) => {
        if (!response.ok) {
          throw new Error("projects unavailable");
        }
        return response.json() as Promise<AdminProject[]>;
      })
      .then((projects) => {
        if (!ignore) {
          setFeaturedProjectsCount(countFeaturedProjects(projects));
        }
      })
      .catch(() => {
        if (!ignore) {
          setFeaturedProjectsCount("unavailable");
        }
      });

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;

    fetch(apiUrl("/admin/comments?status=pending"), { credentials: "include" })
      .then((response) => {
        if (!response.ok) {
          throw new Error("comments unavailable");
        }
        return response.json() as Promise<CommentStatusLike[]>;
      })
      .then((comments) => {
        if (!ignore) {
          setPendingCommentsCount(countPendingComments(comments));
        }
      })
      .catch(() => {
        if (!ignore) {
          setPendingCommentsCount("unavailable");
        }
      });

    return () => {
      ignore = true;
    };
  }, []);

  const stats = [
    { label: "Published posts", value: publishedPostsCount === null ? "..." : publishedPostsCount, icon: FileText },
    { label: "Featured projects", value: featuredProjectsCount === null ? "..." : featuredProjectsCount, icon: Sparkles },
    { label: "Pending comments", value: pendingCommentsCount === null ? "..." : pendingCommentsCount, icon: MessageSquare }
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <Panel key={stat.label}>
            <Icon className="admin-metric-icon" size={20} aria-hidden="true" />
            <p className={stat.value === "unavailable" ? "mt-2 text-sm font-semibold admin-muted" : "mt-2 text-3xl font-semibold text-white"}>{stat.value === "unavailable" ? "Unavailable" : stat.value}</p>
            <p className="mt-1 text-sm text-slate-400">{stat.label}</p>
          </Panel>
        );
      })}
    </div>
  );
}
