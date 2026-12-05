"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiUrl } from "../../api-url";
import { AdminProject } from "./project-model";

export function ProjectsTable() {
  const [projects, setProjects] = useState<AdminProject[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;

    fetch(apiUrl("/admin/projects"), { credentials: "include" })
      .then((response) => {
        if (!response.ok) {
          throw new Error("projects unavailable");
        }
        return response.json() as Promise<AdminProject[]>;
      })
      .then((nextProjects) => {
        if (!ignore) {
          setProjects(nextProjects);
        }
      })
      .catch(() => {
        if (!ignore) {
          setError("Projects could not be loaded.");
          setProjects([]);
        }
      });

    return () => {
      ignore = true;
    };
  }, []);

  if (error) {
    return <p className="mt-5 text-sm text-red-300">{error}</p>;
  }

  if (projects === null) {
    return <p className="mt-5 text-sm text-slate-400">Loading projects...</p>;
  }

  if (projects.length === 0) {
    return <p className="mt-5 text-sm text-slate-400">No projects yet.</p>;
  }

  return (
    <div className="mt-5 admin-table-frame border border-white/10">
      <table role="table" aria-label="Projects" className="admin-collection w-full text-left text-sm">
        <thead role="rowgroup" className="bg-slate-950 text-xs uppercase admin-muted">
          <tr role="row">
            <th role="columnheader" scope="col" className="px-4 py-3">Title</th>
            <th role="columnheader" scope="col" className="px-4 py-3">Visibility</th>
            <th role="columnheader" scope="col" className="px-4 py-3">Sort</th>
            <th role="columnheader" scope="col" className="px-4 py-3">Action</th>
          </tr>
        </thead>
        <tbody role="rowgroup" className="divide-y divide-white/10">
          {projects.map((project) => (
            <tr role="row" key={project.id} className="bg-slate-900/60">
              <td role="cell" data-label="Title" className="px-4 py-4">
                <p className="font-medium text-white">{project.title}</p>
                <p className="mt-1 text-xs admin-muted">{project.slug}</p>
              </td>
              <td role="cell" data-label="Visibility" className="px-4 py-4 text-emerald-300">{project.isFeatured ? "Featured" : "Archived"}</td>
              <td role="cell" data-label="Sort" className="px-4 py-4 text-slate-400">{project.sortOrder}</td>
              <td role="cell" data-label="Action" className="px-4 py-4">
                <Link href={`/admin/projects/${project.id}`} className="text-sky-300 hover:text-sky-200">Edit</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
