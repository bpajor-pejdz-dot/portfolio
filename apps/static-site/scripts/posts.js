const { readdirSync, readFileSync } = require("node:fs");
const path = require("node:path");
const { marked } = require("marked");

/** @typedef {{ heading: string, body: string, html: string }} StaticArticleSection */
/** @typedef {{ slug: string, title: string, excerpt: string, publishedAt: string, updatedAt?: string, readingTime: string, language: string, tags: string[], sections: StaticArticleSection[] }} BlogPost */

function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function readContentDirectory() {
  const candidates = [
    path.join(process.cwd(), "content", "posts"),
    path.join(process.cwd(), "apps", "static-site", "content", "posts")
  ];
  const directory = candidates.find((candidate) => {
    try { return readdirSync(candidate).length >= 0; } catch { return false; }
  });
  if (!directory) throw new Error("Static article directory content/posts was not found.");
  return directory;
}

const allowedTags = new Set([
  "p", "br", "strong", "em", "del", "code", "pre", "blockquote",
  "ul", "ol", "li", "a", "img", "h3", "h4", "hr"
]);

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function sanitizeHtml(html) {
  const withoutDangerousElements = html.replace(/<(script|style|iframe|object|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  return withoutDangerousElements.replace(/<\/?([a-z][a-z0-9-]*)\b([^>]*)>/gi, (tag, name, rawAttributes) => {
    const lowerName = name.toLowerCase();
    if (!allowedTags.has(lowerName)) return "";
    if (tag.startsWith("</")) return ["br", "img", "hr"].includes(lowerName) ? "" : `</${lowerName}>`;

    const attributes = [];
    if (lowerName === "a") {
      const href = rawAttributes.match(/\bhref=["']([^"']*)["']/i)?.[1] ?? "";
      if (/^(https?:|mailto:|\/|#)/i.test(href)) attributes.push(`href="${escapeHtml(href)}"`);
      attributes.push('rel="nofollow noopener noreferrer"');
    }
    if (lowerName === "img") {
      const src = rawAttributes.match(/\bsrc=["']([^"']*)["']/i)?.[1] ?? "";
      const alt = rawAttributes.match(/\balt=["']([^"']*)["']/i)?.[1] ?? "";
      if (/^\/(?!\/)/.test(src)) attributes.push(`src="${escapeHtml(src)}"`);
      attributes.push(`alt="${escapeHtml(alt)}"`);
      attributes.push('loading="lazy"');
    }
    if (lowerName === "code") {
      const languageClass = rawAttributes.match(/\bclass=["'](language-[a-z0-9_-]+)["']/i)?.[1];
      if (languageClass) attributes.push(`class="${languageClass}"`);
    }
    const suffix = attributes.length ? ` ${attributes.join(" ")}` : "";
    return `<${lowerName}${suffix}>`;
  });
}

/** @param {string} fileName @returns {BlogPost} */
function parsePost(fileName) {
  const baseName = path.basename(fileName);
  const slug = baseName.replace(/\.md$/, "");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`Invalid article filename: ${fileName}`);
  const sourcePath = path.isAbsolute(fileName) ? fileName : path.join(readContentDirectory(), fileName);
  const source = readFileSync(sourcePath, "utf8").replace(/\r\n/g, "\n");
  const match = source.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) throw new Error(`Missing frontmatter in ${fileName}`);

  const metadata = new Map();
  const tags = [];
  let readingTags = false;
  for (const line of match[1].split("\n")) {
    const tag = line.match(/^\s+-\s+(.+)$/);
    if (tag && readingTags) { tags.push(tag[1].trim().replace(/^['"]|['"]$/g, "")); continue; }
    const field = line.match(/^([A-Za-z]+):\s*(.*)$/);
    if (!field) throw new Error(`Invalid frontmatter line in ${fileName}: ${line}`);
    readingTags = field[1] === "tags";
    if (!readingTags) metadata.set(field[1], field[2].trim().replace(/^['"]|['"]$/g, ""));
  }

  for (const key of ["title", "excerpt", "publishedAt", "readingTime"]) {
    if (!metadata.get(key)) throw new Error(`Missing ${key} in ${fileName}`);
  }
  if (!isCalendarDate(metadata.get("publishedAt"))) throw new Error(`Invalid publishedAt in ${fileName}`);
  const updatedAt = metadata.get("updatedAt");
  if (updatedAt && !isCalendarDate(updatedAt)) throw new Error(`Invalid updatedAt in ${fileName}`);

  const sections = [];
  let heading = "";
  let markdownLines = [];
  const flush = () => {
    const markdown = markdownLines.join("\n").trim();
    if (heading && markdown) {
      const html = marked.parse(markdown, { async: false });
      const safeHtml = sanitizeHtml(html);
      const text = safeHtml
        .replace(/<\/(p|li|pre|blockquote|h[3-4])>/gi, " ")
        .replace(/<[^>]*>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, " ")
        .trim();
      sections.push({ heading, body: text, html: safeHtml });
    }
    heading = "";
    markdownLines = [];
  };
  for (const line of match[2].split("\n")) {
    const sectionHeading = line.match(/^##\s+(.+?)\s*$/);
    if (sectionHeading) { flush(); heading = sectionHeading[1]; }
    else markdownLines.push(line);
  }
  flush();
  if (sections.length === 0) throw new Error(`No ## sections found in ${fileName}`);

  return {
    slug,
    title: metadata.get("title"),
    excerpt: metadata.get("excerpt"),
    publishedAt: metadata.get("publishedAt"),
    ...(updatedAt ? { updatedAt } : {}),
    readingTime: metadata.get("readingTime"),
    language: metadata.get("language") ?? "en",
    tags,
    sections
  };
}

/** @returns {BlogPost[]} */
function getPosts() {
  return readdirSync(readContentDirectory())
    .filter((fileName) => fileName.endsWith(".md"))
    .sort()
    .map(parsePost);
}

module.exports = { getPosts, parsePost, isCalendarDate };
