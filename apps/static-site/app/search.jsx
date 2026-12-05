"use client";

import { useState } from "react";

export default function Search({ records }) {
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const hits = records.filter(record => words.every(word =>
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
