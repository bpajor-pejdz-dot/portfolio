"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiUrl } from "../../api-url";
import { PageIntro } from "../../_components/site-frame";
import { CommentsSection } from "./comments-section";
import { type PublicPost, formatPublishedDate, hasRenderableRichHtml, markdownSections, readingTime } from "../blog-model";

export function BlogPostClient({ slug, initialPost, allowFixtures }: { slug: string; initialPost: PublicPost | null; allowFixtures: boolean }) {
  const [post, setPost] = useState(initialPost);
  const [missing, setMissing] = useState(!initialPost);
  const [unavailable, setUnavailable] = useState(false);
  const [richHeadings, setRichHeadings] = useState<Array<{ id: string; label: string }>>([]);
  const readRichHeadings = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    setRichHeadings(Array.from(element.querySelectorAll("h2")).map((heading, index) => {
      const id = heading.id || `article-section-${index + 1}`;
      heading.id = id;
      return { id, label: heading.textContent ?? "" };
    }));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    function receive(next: PublicPost | null, failed = false) {
      if (controller.signal.aborted) return;
      setPost(next);
      setMissing(!next);
      setUnavailable(failed && !next);
    }
    fetch(apiUrl(`/posts/${slug}`), { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (response.status === 404) return receive(null);
        if (!response.ok) return receive(allowFixtures ? initialPost : null, true);
        const item = (await response.json()) as PublicPost;
        receive(item.status === "published" ? item : null);
      })
      .catch(() => receive(allowFixtures ? initialPost : null, true));
    return () => controller.abort();
  }, [allowFixtures, initialPost, slug]);

  const crumb = <Link href="/blog" className="crumb">← All writing</Link>;
  if (missing) return <PageIntro eyebrow="WRITING" title={unavailable ? "Writing is temporarily unavailable." : "Post not found"} crumb={crumb} />;
  if (!post) return <p className="site-note" role="status">Loading post…</p>;

  const richHtml = hasRenderableRichHtml(post.contentHtmlSanitized) ? post.contentHtmlSanitized : null;
  const sections = markdownSections(post.contentMarkdown).map((section, index) => ({ ...section, id: `article-section-${index + 1}` }));
  const toc = richHtml ? richHeadings : sections.map(({ id, heading }) => ({ id, label: heading }));

  return (
    <>
      <PageIntro eyebrow={`${formatPublishedDate(post.publishedAt).toUpperCase()} / ${readingTime(richHtml ?? post.contentMarkdown ?? post.excerpt).toUpperCase()}`}
        title={post.title} body={post.excerpt} crumb={crumb} />
      <div className="article-grid">
        {toc.length > 0 && <aside aria-label="On this page">
          <div className="mono">ON THIS PAGE</div>
          {toc.filter(({ label }) => label.trim()).map(({ id, label }) => <a key={id} href={`#${id}`}>{label}</a>)}
        </aside>}
        <article>
          {post.ogImageId && (
            // eslint-disable-next-line @next/next/no-img-element -- Uploaded media has unknown dimensions; preserve its original aspect ratio.
            <img className="article-hero" src={apiUrl(`/media/${post.ogImageId}`)} alt={post.title} />
          )}
          {richHtml ? <div key={richHtml} ref={readRichHeadings} className="rich-copy" dangerouslySetInnerHTML={{ __html: richHtml }} /> :
            sections.map(({ id, heading, body }) => <section key={id} id={id}><h2>{heading}</h2>{body && <p className="whitespace-pre-line">{body}</p>}</section>)}
          {post.tags.length > 0 && <div className="post-tags mono" aria-label="Article tags">{post.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
          <CommentsSection slug={post.slug} />
        </article>
      </div>
    </>
  );
}
