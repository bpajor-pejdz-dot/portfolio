import Image from "next/image";
import Link from "next/link";
import { SectionHead, SiteFrame } from "./_components/site-frame";
import { getPublishedPublicPosts } from "./blog/server-posts";
import { getPublicProjects } from "./projects/server-projects";
import { JsonLd, personJsonLd, profilePageJsonLd, websiteJsonLd } from "./seo";

const description = "Błażej Pajor designs and builds backend and AI systems powered by large language models, mostly in Go.";
const writingSlug = "designing-low-cost-production-portfolio";
const projectSlug = "pay-management-system";

export default async function HomePage() {
  const [posts, projects] = await Promise.all([getPublishedPublicPosts(), getPublicProjects()]);
  const note = posts?.find(post => post.slug === writingSlug && post.status === "published");
  const project = projects?.find(item => item.slug === projectSlug);

  return (
    <SiteFrame>
      <JsonLd data={[personJsonLd(), websiteJsonLd(), profilePageJsonLd("/", "Błażej Pajor - Software Engineer", description)]} />
      <section className="home-hero">
        <div>
          <h1 id="name">Błażej Pajor</h1>
          <p className="home-role" id="role">Software engineer · Backend &amp; AI systems</p>
          <p className="lede">I design and build systems powered by large language models, mostly in Go.</p>
          <div className="inline-links">
            <Link className="btn" href="/projects">See my projects →</Link>
            <Link className="textlink contact-cta" href="/contact">Contact me</Link>
          </div>
        </div>
        <aside className="current-work profile-panel" aria-label="Profile">
          <Image src="/images/portfolio-portrait.jpg" width={480} height={480} sizes="(max-width: 620px) 200px, 290px" alt="" preload />
          <Link className="textlink portrait-link" href="/about">View experience →</Link>
        </aside>
      </section>
      {note && (
        <section aria-labelledby="featured-note">
          <SectionHead title="From my notes" id="featured-note" link={<Link className="textlink" href="/blog">All writing →</Link>} />
          <article className="note-spot">
            <div>
              <h3><Link href={`/blog/${note.slug}`}>{note.title}</Link></h3>
              <p>{note.excerpt}</p>
            </div>
            {note.publishedAt && <time className="mono" dateTime={note.publishedAt}>{note.publishedAt.slice(0, 10)}</time>}
          </article>
        </section>
      )}
      {project && (
        <section className="home-project-section" aria-labelledby="personal-projects">
          <SectionHead title="Personal projects" id="personal-projects" link={<Link className="textlink" href="/projects">Project index →</Link>} />
          <div className="home-selected"><article className="project">
            <h3><Link href={`/projects/${project.slug}`}>{project.title} →</Link></h3>
            <p>{project.summary}</p>
          </article></div>
        </section>
      )}
    </SiteFrame>
  );
}
