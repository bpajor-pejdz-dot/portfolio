"use client";

import { useEffect, useState } from "react";
import {useProjectCopy} from "./project-copy";

export default function Search({ records, dynamicWriting = false }) {
  const [query, setQuery] = useState("");
  const [published, setPublished] = useState([]);
  useEffect(() => {
    if (!dynamicWriting) return;
    const controller = new AbortController();
    fetch("/api/posts", { signal: controller.signal, credentials: "omit" })
      .then(response => response.ok ? response.json() : [])
      .then(items => {
        if (!Array.isArray(items) || controller.signal.aborted) return;
        setPublished(items.filter(item => item && item.status === "published" &&
          typeof item.slug === "string" && item.slug.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug) &&
          typeof item.title === "string" && typeof item.excerpt === "string")
          .slice(0, 100).map(item => {
            const path = "/blog/" + item.slug + "/";
            return { url: path, id: "main", path, title: item.excerpt, text: item.excerpt, article: item.title };
          }));
      }).catch(() => { /* Keep approved built-in results available during an API outage. */ });
    return () => controller.abort();
  }, [dynamicWriting]);
  const projects = useProjectCopy();
  const combined = records.map(record => {
    const project = record.source && projects[record.path];
    return project ? { ...record, title: project.title, text: project.summary } : record;
  });
  const addedProjects = Object.values(projects).filter(project => project.managed === true).map(project => ({
    url: project.path, id: "main", path: project.path, title: project.title, text: project.summary, source: true,
  }));
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const hits = [...combined, ...addedProjects, ...published].filter(record => words.every(word =>
    (record.title + " " + record.text + " " + (record.article || "")).toLowerCase().includes(word)));
  return <div className="search-layout">
    <div className="form search-form">
      <label>Search public sources
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
    </div>
    <p className="small search-count" aria-live="polite">{hits.length} {hits.length === 1 ? "result" : "results"}</p>
    <div className="rows search-results">{hits.map(record =>
      <article key={record.url}><a href={record.path + "#" + record.id}>
        <span className="mono">{record.article ? "Writing" : record.source ? "Project" : "Profile"}</span>
        <div><strong>{record.article || (record.id === "name" ? record.text : record.id === "role" ? "Role" : record.title)}</strong>
          {record.id !== "name" && <p>{record.article ? record.title : record.text}</p>}</div>
        <span className="arr" aria-hidden="true">→</span>
      </a></article>)}</div>
  </div>;
}
