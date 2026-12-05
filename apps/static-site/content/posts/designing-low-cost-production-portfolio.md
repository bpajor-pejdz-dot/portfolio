---
title: "Designing a low-cost production portfolio platform"
excerpt: "How I think about shaping a personal website as a real production system, not a static business card."
publishedAt: "2026-04-26"
readingTime: "4 min read"
tags:
  - GCP
  - PostgreSQL
  - Security
---

## The constraint is part of the architecture

A small portfolio does not need heavyweight infrastructure, but it still benefits from production habits. The target is a compact GCP deployment with a Go API, PostgreSQL, backups, TLS, and a threat model that fits the size of the project.

## Keep the moving parts honest

The public website can stay cache-friendly while the backend owns publishing, comments, and agent-facing context. That split keeps costs low and makes the system easier to reason about when traffic is quiet.

## Security before polish

Admin access, comment moderation, database isolation, secure headers, and narrow firewall rules matter even for low-traffic software. Small systems are still systems, and the boring controls are what make later improvements safe.
